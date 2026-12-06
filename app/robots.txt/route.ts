import { site } from "@/site.config";

export const dynamic = "force-static";

/** Content signals (https://contentsignals.org): search, AI answers and AI training are all permitted. */
export function GET() {
  const body = [
    "# Content signals (https://contentsignals.org): search, AI answers and AI training are all permitted.",
    "User-agent: *",
    "Content-Signal: search=yes, ai-input=yes, ai-train=yes",
    "Allow: /",
    "",
    `Sitemap: ${site.domain}/sitemap.xml`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600, s-maxage=86400" } });
}
