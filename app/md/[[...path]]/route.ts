import { site } from "@/site.config";
import { pageToMarkdown } from "@/lib/markdown";

/** Markdown twin of any page: /x.md, /index.md and `Accept: text/markdown` are rewritten here (proxy.ts + next.config.ts). */
export const dynamic = "force-dynamic";

const safe = (s: string) => {
  try {
    return encodeURIComponent(decodeURIComponent(s));
  } catch {
    return encodeURIComponent(s);
  }
};

export async function GET(req: Request, ctx: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await ctx.params;
  const segs = path.filter(Boolean);
  const blocked = segs.some((s) => s === "md" || s === "api" || s.startsWith("_next"));
  const htmlPath = segs.length ? `/${segs.map(safe).join("/")}` : "/";
  const r = await pageToMarkdown(blocked ? "/__not-found__" : htmlPath);
  if (r.status === 301 && r.location) return new Response(null, { status: 301, headers: { location: r.location, "cache-control": "private, no-store" } });
  return new Response(r.body, {
    status: r.status,
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      vary: "Accept",
      link: `<${site.domain}${htmlPath}>; rel="canonical"; type="text/html"`,
      // Distinct /x.md URLs may be shared-cached; Accept-negotiated responses on the HTML URL never are.
      "cache-control":
        r.status !== 200 || req.headers.get("x-md-negotiated") ? "private, no-store" : "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
