import { a2aReply, agentCard, apiError, json, preflight, rateLimitHeaders } from "@/lib/agent-api";
import { readCapped } from "@/lib/read-capped";

export const dynamic = "force-dynamic";

export function GET() {
  return json(agentCard(), 200, { "cache-control": "public, max-age=3600" });
}

export async function POST(req: Request) {
  const rl = rateLimitHeaders(req);
  if (!rl.ok) return apiError(429, "rate_limited", "Too many requests.", rl.headers);
  const raw = await readCapped(req, 20_000);
  if (raw === null) return apiError(413, "too_large", "Body too large (max 20 KB).", rl.headers);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400, { "cache-control": "no-store", ...rl.headers });
  }
  return json(a2aReply(body as Parameters<typeof a2aReply>[0]), 200, { "cache-control": "no-store", ...rl.headers });
}
export const OPTIONS = preflight;
