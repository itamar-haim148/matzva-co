import { sendBrevo } from "./brevo";
import { ensureSchema, getPool } from "./db";
import { PARTIAL_ID, normalizePhone } from "./partial-shared";
import { shabbatWindow } from "./shabbat";

/**
 * Partial leads: name and phone are saved as soon as they are typed. If the full form does not
 * arrive within LEAD_ABANDON_MINUTES the owner gets one email. Stored in Postgres (partial_leads).
 */
export type PartialInput = { id: string; name: string; phone: string; fields: Record<string, string>; page: string };
type Row = PartialInput & { attempts: number; created_at: Date };

const MAX_ATTEMPTS = 3;
const phoneKey = (phone: string) => normalizePhone(phone).replace(/^\+?972/, "0");
/* The same normalisation in SQL, applied to completed leads. */
const COMPLETED = `select 1 from leads where regexp_replace(regexp_replace(phone, '[^0-9+]', '', 'g'), '^[+]?972', '0') = $1 and created_at > now() - interval '24 hours'`;

async function db() {
  const pool = getPool();
  if (pool) await ensureSchema(pool);
  return pool;
}

export async function upsertPartial(input: PartialInput): Promise<void> {
  const pool = await db();
  if (!pool) return;
  const key = phoneKey(input.phone);
  if ((await pool.query(COMPLETED, [key])).rowCount) return;
  const minutes = Number(process.env.LEAD_ABANDON_MINUTES) || 30;
  // Fields merge so a second form does not wipe the first; due_at is never pushed back.
  await pool.query(
    `insert into partial_leads (id, name, phone, phone_key, fields, page, due_at)
     values ($1, $2, $3, $4, $5, $6, now() + make_interval(secs => $7))
     on conflict (id) do update set name = excluded.name, phone = excluded.phone, phone_key = excluded.phone_key,
       fields = partial_leads.fields || excluded.fields, page = excluded.page
     where partial_leads.status = 'partial'`,
    [input.id, input.name, input.phone, key, JSON.stringify(input.fields), input.page, minutes * 60],
  );
}

export async function completePartial(id: string, phone: string): Promise<void> {
  const pool = await db();
  if (!pool) return;
  await pool.query("update partial_leads set status = 'done' where status = 'partial' and (id = $1 or phone_key = $2)", [
    PARTIAL_ID.test(id) ? id : "",
    phoneKey(phone),
  ]);
}

const LABELS: Record<string, string> = { address: "יישוב / כתובת", notes: "הערות" };

const esc = (v: string) =>
  v.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" })[c]!);

function email(r: Row): { subject: string; html: string } {
  const name = r.name.replace(/\s+/g, " ");
  const phone = normalizePhone(r.phone);
  const intl = `972${phone.replace(/^\+?972|^0/, "")}`;
  const rows: [string, string][] = [
    ["שם", name],
    ["טלפון", r.phone],
    ["זמן התחלה", r.created_at.toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" })],
    ["עמוד מקור", r.page],
    ...Object.entries(r.fields)
      .filter(([, v]) => v)
      .map(([k, v]): [string, string] => [LABELS[k] ?? k, v]),
  ];
  return {
    subject: `ליד שלא הושלם באתר מצבה יהודית – ${name} ${r.phone}`,
    html: `<div dir="rtl" style="font-family:Arial,sans-serif"><h2>ליד שלא הושלם באתר מצבה יהודית</h2><p>המבקר/ת מילא/ה שם וטלפון אך לא שלח/ה את הטופס.</p><table cellpadding="6">${rows
      .map(([k, v]) => `<tr><th align="right">${esc(k)}</th><td>${esc(v)}</td></tr>`)
      .join("")}</table><p><a href="tel:${esc(phone)}">חיוג</a> · <a href="https://wa.me/${esc(intl)}">וואטסאפ</a></p></div>`,
  };
}

/** Emails the owner about every due draft. Waits out Shabbat / Yom Tov. */
export async function sweepPartials(): Promise<void> {
  if (shabbatWindow()) return;
  const pool = await db();
  if (!pool) return;
  await pool.query("delete from partial_leads where created_at < now() - interval '7 days'");
  // Claiming by status flip: two processes can never send the same draft.
  const { rows } = await pool.query<Row & { phone_key: string }>(
    `update partial_leads set status = 'sent' where id in
       (select id from partial_leads where status = 'partial' and due_at <= now() limit 25 for update skip locked)
     returning *`,
  );
  for (const r of rows) {
    if ((await pool.query(COMPLETED, [r.phone_key])).rowCount) {
      await pool.query("update partial_leads set status = 'done' where id = $1", [r.id]);
      continue;
    }
    const { subject, html } = email(r);
    if (!(await sendBrevo(subject, html)) && r.attempts + 1 < MAX_ATTEMPTS) {
      await pool.query(
        "update partial_leads set status = 'partial', attempts = attempts + 1, due_at = now() + interval '5 minutes' where id = $1",
        [r.id],
      );
    }
  }
}
