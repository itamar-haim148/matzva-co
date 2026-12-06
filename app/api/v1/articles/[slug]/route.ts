import { apiError, articleDto, guarded, json, preflight, READ_CACHE } from "@/lib/agent-api";
import { getAllArticles } from "@/lib/articles";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  return guarded(req, () => {
    const a = getAllArticles().find((x) => x.slug === slug);
    if (!a) return apiError(404, "not_found", "No article with this slug.");
    return json(articleDto(a), 200, READ_CACHE);
  });
}
export const OPTIONS = preflight;
