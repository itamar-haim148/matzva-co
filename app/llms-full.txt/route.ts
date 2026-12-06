import { site } from "@/site.config";
import { contactBlock, pageToMarkdown, sitemapPaths } from "@/lib/markdown";

/** Every page of the site as one markdown document (rendered from the live pages, cached at the edge). */
export const dynamic = "force-dynamic";

/** Programmatic service x city pages are listed in /sitemap.xml but left out here to keep the document a usable size. */
const EXCLUDE = /^\/services\/[^/]+\/[^/]+/;
const MAX_BYTES = 3_000_000;

/** Built at most once per TTL per container; concurrent requests share one build (no per-request fan-out). */
const TTL_MS = 6 * 60 * 60 * 1000;
let cached: { body: string; at: number } | null = null;
let building: Promise<string> | null = null;

export async function GET() {
  if (!cached || Date.now() - cached.at > TTL_MS) {
    building ??= build().finally(() => {
      building = null;
    });
    try {
      cached = { body: await building, at: Date.now() };
    } catch (e) {
      if (!cached) throw e;
    }
  }
  return new Response(cached.body, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800" },
  });
}

async function build(): Promise<string> {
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
  return [`# ${site.brand} - תוכן האתר המלא`, "", `> ${site.shortDescription}`, "", contactBlock(), "", ...kept.map((b) => `---\n\n${b}\n`)].join("\n");
}
