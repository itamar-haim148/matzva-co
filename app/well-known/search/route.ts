import { apiError, corsHeaders, json, preflight, rateLimitHeaders } from "@/lib/agent-api";
import { search, searchMarkdown, SEARCH_INSTRUCTIONS, searchEndpoint } from "@/lib/search";

/** Search for Agents: GET /.well-known/search?q={query}. Markdown by default, JSON with Accept: application/json or ?format=json. */
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  const rl = rateLimitHeaders(req);
  if (!rl.ok) return apiError(429, "rate_limited", "Too many requests.", rl.headers);
  const u = new URL(req.url);
  const q = (u.searchParams.get("q") ?? "").trim().slice(0, 200);
  const accept = req.headers.get("accept") ?? "";
  const wantsJson = u.searchParams.get("format") === "json" || (/application\/json/i.test(accept) && !/text\/markdown/i.test(accept));
  const limitRaw = u.searchParams.get("limit");
  const limit = limitRaw === null ? 10 : Number(limitRaw);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) return apiError(400, "invalid_limit", "limit must be an integer 1-50.", rl.headers);
  if (!q) return apiError(400, "missing_query", `Missing q. ${SEARCH_INSTRUCTIONS} Usage: ${searchEndpoint()}`, rl.headers);
  const r = search(q, limit);
  const common = { vary: "Accept", "cache-control": "public, max-age=300, s-maxage=3600", ...rl.headers };
  if (wantsJson) return json(r, 200, common);
  return new Response(searchMarkdown(q, r), { headers: { ...corsHeaders, ...common, "content-type": "text/markdown; charset=utf-8" } });
}
export const OPTIONS = preflight;
