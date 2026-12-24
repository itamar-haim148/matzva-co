/** Server-only guards for partial leads: signed draft ids, rate limits and mail caps (per process). */
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

const HOUR = 3_600_000;
const g = globalThis as typeof globalThis & { __guardHits?: Map<string, number[]>; __guardSecret?: string };
const hits = (g.__guardHits ??= new Map<string, number[]>());

const recent = (key: string, windowMs: number) => (hits.get(key) ?? []).filter((t) => t > Date.now() - windowMs);

export const hasRoom = (key: string, max: number, windowMs = HOUR) => recent(key, windowMs).length < max;

/** Counts one use; false when the key is over its limit. A full table drops the least recently used key. */
export function take(key: string, max: number, windowMs = HOUR): boolean {
  const list = recent(key, windowMs);
  const ok = list.length < max;
  if (ok) list.push(Date.now());
  hits.delete(key);
  hits.set(key, list);
  if (hits.size > 5000) hits.delete(hits.keys().next().value!);
  return ok;
}

/** Cloudflare's header, else the address the nearest proxy appended (the leftmost one is client-controlled). */
export const clientIp = (h: Headers) =>
  h.get("cf-connecting-ip")?.trim() || h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || h.get("x-real-ip") || "unknown";

/* Keyed by an existing server secret so ids survive a redeploy. */
const secret = () => process.env.BREVO_API_KEY || (g.__guardSecret ??= randomBytes(32).toString("hex"));
const sign = (raw: string) => createHmac("sha256", secret()).update(`partial:${raw}`).digest("hex").slice(0, 24);

export function issueId(): string {
  const raw = randomUUID();
  return `${raw}-${sign(raw)}`;
}

export function isIssuedId(id: unknown): id is string {
  if (typeof id !== "string" || id.length !== 61) return false;
  const a = Buffer.from(id.slice(37));
  const b = Buffer.from(sign(id.slice(0, 36)));
  return a.length === b.length && timingSafeEqual(a, b);
}
