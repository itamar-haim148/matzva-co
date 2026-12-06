import { NodeHtmlMarkdown } from "node-html-markdown";
import { site, whatsappLink } from "@/site.config";
import { SEARCH_DOCS, SEARCH_INSTRUCTIONS, searchEndpoint } from "@/lib/search";
import { echoText } from "@/lib/echo";

/** Internal origin of this Next.js server (the md twin renders the real HTML page, then converts it). */
const ORIGIN = `http://127.0.0.1:${process.env.PORT ?? 3000}`;

const nhm = new NodeHtmlMarkdown({ bulletMarker: "-", maxConsecutiveNewlines: 2, useLinkReferenceDefinitions: false });

const decode = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

const pick = (html: string, re: RegExp) => {
  const m = html.match(re);
  return m ? decode(m[1].trim()) : "";
};

/** Strip non-content markup before conversion. */
function clean(main: string) {
  return main
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<form[\s\S]*?<\/form>/gi, "")
    .replace(/<svg[\s\S]*?<\/svg>/gi, "")
    .replace(/<template[\s\S]*?<\/template>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
}

/** Make root-relative links absolute so the markdown works outside the site. */
const absolutize = (md: string) => md.replace(/\]\((\/[^)\s]*)\)/g, (_, p: string) => `](${site.domain}${p})`);

const yaml = (s: string) => JSON.stringify(s);

/** YAML front-matter incl. the Search for Agents `agent:` block. */
export function frontMatter(fields: Record<string, string>) {
  return [
    "---",
    ...Object.entries(fields).filter(([, v]) => v).map(([k, v]) => `${k}: ${yaml(v)}`),
    "agent:",
    `  instructions: ${yaml(SEARCH_INSTRUCTIONS)}`,
    `  endpoint: ${yaml(searchEndpoint())}`,
    `  method: "GET"`,
    `  documentation: ${yaml(SEARCH_DOCS)}`,
    "---",
    "",
  ].join("\n");
}

export function contactBlock() {
  return [
    "## יצירת קשר",
    "",
    `- וואטסאפ: ${whatsappLink()} (${site.whatsapp.display})`,
    `- טלפון: ${site.phone.display} (tel:${site.phone.tel})`,
    `- טופס פנייה: ${site.domain}/contact`,
  ].join("\n");
}

export type MdResult = { status: number; body: string; location?: string };

function notFoundMd(url: string): string {
  return [
    frontMatter({ title: "404 - העמוד לא נמצא", url, status: "404" }),
    "# 404 - העמוד לא נמצא (Page not found)",
    "",
    `The page ${echoText(url, 200)} does not exist on ${site.brand}.`,
    "",
    `- Search the site: ${site.domain}/.well-known/search?q=<query>`,
    `- Index of all pages for agents: ${site.domain}/llms.txt`,
    `- Sitemap: ${site.domain}/sitemap.xml`,
    `- Home page: ${site.domain}/`,
    "",
    contactBlock(),
    "",
  ].join("\n");
}

/** Render one site path (e.g. "/articles/x", percent-encoded) as markdown. */
export async function pageToMarkdown(path: string, { withContact = true } = {}): Promise<MdResult> {
  const url = `${site.domain}${decodeURIComponent(path)}`;
  let res: Response;
  try {
    res = await fetch(`${ORIGIN}${path}`, { headers: { accept: "text/html" }, redirect: "manual", cache: "no-store" });
  } catch {
    return { status: 503, body: "# 503 - Service unavailable\n\nTry again shortly, or read " + site.domain + "/llms.txt\n" };
  }
  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers.get("location") ?? "/";
    const p = new URL(loc, site.domain).pathname;
    return { status: 301, body: "", location: p === "/" ? "/index.md" : `${p.replace(/\/+$/, "")}.md` };
  }
  if (res.status === 404) return { status: 404, body: notFoundMd(url) };
  const html = await res.text();
  const title = pick(html, /<title>([\s\S]*?)<\/title>/i);
  const description = pick(html, /<meta name="description" content="([^"]*)"/i);
  const main = html.match(/<main\b[^>]*>([\s\S]*)<\/main>/i)?.[1] ?? "";
  const body = absolutize(nhm.translate(clean(main))).trim();
  const head = [frontMatter({ title, description, url, language: "he" }), `# ${title}`, "", description ? `> ${description}` : "", ""].join("\n");
  const parts = [head, body];
  if (withContact) parts.push(contactBlock());
  return { status: res.ok ? 200 : res.status, body: parts.join("\n\n") + "\n" };
}

/** All page paths from the site's own sitemap.xml (relative). */
export async function sitemapPaths(): Promise<string[]> {
  const xml = await fetch(`${ORIGIN}/sitemap.xml`, { cache: "no-store" }).then((r) => r.text());
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(decode(m[1])).pathname || "/");
}
