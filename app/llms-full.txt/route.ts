import { site } from "@/site.config";
import { contactBlock, pageToMarkdown, sitemapPaths } from "@/lib/markdown";

/** Every page of the site as one markdown document (rendered from the live pages, cached at the edge). */
export const dynamic = "force-dynamic";

/** Programmatic service x city pages are listed in /sitemap.xml but left out here to keep the document a usable size. */
const EXCLUDE = /^\/services\/[^/]+\/[^/]+/;
const MAX_BYTES = 3_000_000;

export async function GET() {
  const paths = (await sitemapPaths()).filter((p) => !EXCLUDE.test(p));
  const out: string[] = new Array(paths.length);
  let i = 0;
  async function worker() {
    while (i < paths.length) {
      const n = i++;
      const r = await pageToMarkdown(paths[n], { withContact: false });
      out[n] = r.status === 200 ? r.body.replace(/^---[\s\S]*?\n---\n/, "").trim() : "";
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  let size = 0;
  const kept = out.filter((b) => b && (size += Buffer.byteLength(b)) < MAX_BYTES);
  const body = [`# ${site.brand} - תוכן האתר המלא`, "", `> ${site.shortDescription}`, "", contactBlock(), "", ...kept.map((b) => `---\n\n${b}\n`)].join("\n");
  return new Response(body, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800" },
  });
}
