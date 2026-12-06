import { randomBytes } from "node:crypto";
import { apiError, json, preflight, rateLimitHeaders } from "@/lib/agent-api";
import { readCapped } from "@/lib/read-capped";

export const dynamic = "force-dynamic";

/** Anonymous client_credentials grant: issues an opaque, unstored token. The public API accepts it but never requires it. */
export async function POST(req: Request) {
  const rl = rateLimitHeaders(req);
  if (!rl.ok) return apiError(429, "rate_limited", "Too many requests.", rl.headers);
  const ct = req.headers.get("content-type") ?? "";
  const raw = await readCapped(req, 4000);
  if (raw === null) return apiError(413, "too_large", "Body too large (max 4 KB).", rl.headers);
  let grant = "";
  if (ct.includes("application/json")) {
    try {
      grant = String((JSON.parse(raw) as { grant_type?: string }).grant_type ?? "");
    } catch {}
  } else grant = new URLSearchParams(raw).get("grant_type") ?? "";
  if (grant !== "client_credentials")
    return json({ error: "unsupported_grant_type", error_description: "Only grant_type=client_credentials (anonymous) is supported." }, 400, { "cache-control": "no-store" });
  return json({ access_token: randomBytes(24).toString("base64url"), token_type: "Bearer", expires_in: 3600, scope: "public:read" }, 200, {
    "cache-control": "no-store",
    pragma: "no-cache",
  });
}
export const GET = () => apiError(405, "method_not_allowed", "POST grant_type=client_credentials.", { allow: "POST, OPTIONS" });
export const OPTIONS = preflight;
