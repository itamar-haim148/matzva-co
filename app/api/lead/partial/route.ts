import { oneLine, validContact } from "@/lib/partial-shared";
import { clientIp, isIssuedId, issueId, take } from "@/lib/partial-guard";
import { upsertPartial } from "@/lib/partial-leads";
import { readCapped } from "@/lib/read-capped";
import { SHABBAT_CLOSED_MSG_HE, shabbatWindow } from "@/lib/shabbat";

export const runtime = "nodejs";

const MAX_BODY = 16_384;
/** Same-origin only: a browser cross-site POST carries a foreign Origin / Sec-Fetch-Site: cross-site. */
function crossOrigin(req: Request): boolean {
  if (req.headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = req.headers.get("origin");
  if (!origin || origin === "null") return true; // browsers always send Origin on a POST
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(",")[0].trim().toLowerCase();
  try {
    return new URL(origin).host.toLowerCase() !== host;
  } catch {
    return true;
  }
}

/** Flat object of strings, at most 20 keys, each value at most 2000 chars. */
function flatStrings(v: unknown): Record<string, string> | null {
  if (v === undefined) return {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const entries = Object.entries(v);
  if (entries.length > 20 || entries.some(([k, x]) => k.length > 40 || typeof x !== "string" || x.length > 2000)) return null;
  return Object.fromEntries(entries) as Record<string, string>;
}

const reply = (status: number, body: object = { ok: status === 200 }) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: Request) {
  const shg = shabbatWindow();
  if (shg) return reply(423, { ok: false, closed: true, message: SHABBAT_CLOSED_MSG_HE, reopen: shg[1] });
  if (process.env.PARTIAL_LEADS === "0") return reply(200);
  if (crossOrigin(req)) return reply(403);
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return reply(415);
  const ip = clientIp(req.headers);
  if (!take(`partial:${ip}`, 40, 600_000)) return reply(429);

  let data: Record<string, unknown>;
  try {
    const raw = await readCapped(req, MAX_BODY);
    if (raw === null) return reply(413);
    data = JSON.parse(raw) as Record<string, unknown>;
    if (!data || typeof data !== "object" || Array.isArray(data)) return reply(400);
  } catch {
    return reply(400);
  }

  const { name, phone, page, company } = data;
  const fields = flatStrings(data.fields);
  if (
    company ||
    typeof name !== "string" || typeof phone !== "string" || phone.length > 30 || !validContact(name, phone) ||
    !fields
  )
    return reply(400);

  // Ids are issued here: an unknown one counts as a new draft, three an hour per address.
  let id = isIssuedId(data.id) ? data.id : "";
  if (!id) {
    if (!take(`draft:${ip}`, 3)) return reply(429);
    id = issueId();
  }
  try {
    await upsertPartial({ id, name: oneLine(name), phone: oneLine(phone), fields, page: typeof page === "string" ? page.slice(0, 300) : "/" });
  } catch (err) {
    console.error("[partial] save failed", (err as Error).message);
    return reply(500);
  }
  return reply(200, { ok: true, id });
}
