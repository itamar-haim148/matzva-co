import { apiError, guarded, json, listArticles, preflight, READ_CACHE } from "@/lib/agent-api";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return guarded(req, () => {
    const u = new URL(req.url);
    const limitRaw = u.searchParams.get("limit");
    const limit = limitRaw === null ? 10 : Number(limitRaw);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) return apiError(400, "invalid_limit", "limit must be an integer 1-50.");
    return json(listArticles(u.searchParams.get("q") ?? "", limit), 200, READ_CACHE);
  });
}
export const OPTIONS = preflight;
