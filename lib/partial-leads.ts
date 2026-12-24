import { sendBrevo } from "./brevo";
import { ensureSchema, getPool } from "./db";
import { hasRoom, take } from "./partial-guard";
import { PARTIAL_ID, normalizePhone, oneLine } from "./partial-shared";
import { shabbatWindow } from "./shabbat";

/**
 * Partial leads: name and phone are saved as soon as they are typed. If the full form does not
 * arrive within LEAD_ABANDON_MINUTES the owner gets one email. Stored in Postgres (partial_leads).
 */
export type PartialInput = { id: string; name: string; phone: string; fields: Record<string, string>; page: string };
type Row = PartialInput & { attempts: number; created_at: Date };

const MAX_ATTEMPTS = 3;
const MAILS_PER_HOUR = 20;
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
  const name = oneLine(r.name);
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
    subject: `ליד שלא הושלם באתר מצבה יהודית – ${name} ${oneLine(r.phone)}`,
    html: `<div dir="rtl" style="font-family:Arial,sans-serif"><h2>ליד שלא הושלם באתר מצבה יהודית</h2><p>המבקר/ת מילא/ה שם וטלפון אך לא שלח/ה את הטופס.</p><table cellpadding="6">${rows
      .map(([k, v]) => `<tr><th align="right">${esc(k)}</th><td>${esc(v)}</td></tr>`)
      .join("")}</table><p><a href="tel:${esc(phone)}">חיוג</a> · <a href="https://wa.me/${esc(intl)}">וואטסאפ</a></p></div>`,
  };
}

/** Emails the owner about every due draft. Waits out Shabbat / Yom Tov. */
export async function sweepPartials(): Promise<void> {
  const pool = await db();
  if (!pool) return;
  const set = (id: string, sql: string) => pool.query(`update partial_leads set ${sql}, updated_at = now() where id = $1`, [id]);
  // Housekeeping runs before every gate, so a closed gate never piles up old drafts to be mailed later.
  await pool.query("delete from partial_leads where created_at < now() - interval '7 days'");
  await pool.query("update partial_leads set status = 'done' where status = 'partial' and due_at < now() - interval '24 hours'");
  // A crash between claim and send leaves a row in "sending": give it back.
  await pool.query("update partial_leads set status = 'partial' where status = 'sending' and updated_at < now() - interval '10 minutes'");
  const closed = shabbatWindow();
  if (closed) {
    // Due drafts move to the end of the closure, so a long one does not make them "overdue".
    await pool.query("update partial_leads set due_at = to_timestamp($1) where status = 'partial' and due_at <= now()", [closed[1] + 60]);
    return;
  }
  if (process.env.PARTIAL_LEADS === "0" || !process.env.BREVO_API_KEY) return;
  const due = await pool.query<{ id: string }>("select id from partial_leads where status = 'partial' and due_at <= now() order by due_at limit 25");
  for (const { id } of due.rows) {
    if (!hasRoom("mail:partial", MAILS_PER_HOUR)) break; // waits for the next hour, no attempt used
    try {
      // Claiming by status flip: two processes can never send the same draft.
      const claim = await pool.query<Row & { phone_key: string }>(
        "update partial_leads set status = 'sending', updated_at = now() where id = $1 and status = 'partial' returning *",
        [id],
      );
      const r = claim.rows[0];
      if (!r) continue;
      const handled =
        (await pool.query(COMPLETED, [r.phone_key])).rowCount ||
        (await pool.query("select 1 from partial_leads where status = 'sent' and phone_key = $1 and updated_at > now() - interval '24 hours'", [r.phone_key])).rowCount;
      if (handled) {
        await set(id, "status = 'done'");
        continue;
      }
      take("mail:partial", MAILS_PER_HOUR);
      const { subject, html } = email(r);
      if (await sendBrevo(subject, html)) await set(id, "status = 'sent'");
      else if (r.attempts + 1 >= MAX_ATTEMPTS) await set(id, "status = 'failed'");
      else await set(id, "status = 'partial', attempts = attempts + 1, due_at = now() + interval '5 minutes'");
    } catch (err) {
      console.error("[partial] sweep failed", (err as Error).message); // a row left in "sending" is reclaimed
    }
  }
}
