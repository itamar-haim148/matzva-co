import { PARTIAL_ID, validContact } from "@/lib/partial-shared";
import { upsertPartial } from "@/lib/partial-leads";
import { readCapped } from "@/lib/read-capped";
import { SHABBAT_CLOSED_MSG_HE, shabbatWindow } from "@/lib/shabbat";

export const runtime = "nodejs";

const MAX_BODY = 16_384;
const WINDOW_MS = 10 * 60_000;
const MAX_HITS = 40;
const hits = new Map<string, number[]>();

function rateLimited(req: Request): boolean {
  const ip =
    req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean).at(-1) ||
    "unknown";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return recent.length > MAX_HITS;
}

/** Same-origin only: a browser cross-site POST carries a foreign Origin / Sec-Fetch-Site: cross-site. */
function crossOrigin(req: Request): boolean {
  if (req.headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = req.headers.get("origin");
  if (!origin || origin === "null") return origin === "null";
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
  if (rateLimited(req)) return reply(429);

  let data: Record<string, unknown>;
  try {
    const raw = await readCapped(req, MAX_BODY);
    if (raw === null) return reply(413);
    data = JSON.parse(raw) as Record<string, unknown>;
    if (!data || typeof data !== "object" || Array.isArray(data)) return reply(400);
  } catch {
    return reply(400);
  }

  const { id, name, phone, page, company } = data;
  const fields = flatStrings(data.fields);
  if (
    company ||
    typeof id !== "string" || !PARTIAL_ID.test(id) ||
    typeof name !== "string" || typeof phone !== "string" || phone.length > 30 || !validContact(name, phone) ||
    !fields
  )
    return reply(400);

  try {
    await upsertPartial({ id, name: name.trim(), phone: phone.trim(), fields, page: typeof page === "string" ? page.slice(0, 300) : "/" });
  } catch (err) {
    console.error("[partial] save failed", (err as Error).message);
    return reply(500);
  }
  return reply(200);
}
