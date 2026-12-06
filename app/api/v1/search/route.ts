import { apiError, guarded, json, preflight, READ_CACHE, siteSearch } from "@/lib/agent-api";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return guarded(req, () => {
    const u = new URL(req.url);
    const q = (u.searchParams.get("q") ?? "").trim().slice(0, 200);
    if (!q) return apiError(400, "missing_query", "q is required.");
    const limitRaw = u.searchParams.get("limit");
    const limit = limitRaw === null ? 10 : Number(limitRaw);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) return apiError(400, "invalid_limit", "limit must be an integer 1-50.");
    const type = u.searchParams.get("type") ?? undefined;
    if (type && !["article", "service", "area", "page"].includes(type)) return apiError(400, "invalid_type", "type must be article, service, area or page.");
    return json(siteSearch(q, limit, type), 200, READ_CACHE);
  });
}
export const OPTIONS = preflight;
