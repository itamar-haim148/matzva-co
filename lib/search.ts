import { site } from "@/site.config";
import { services } from "@/data/services";
import { cities } from "@/data/cities";
import { getAllArticles, getArticle } from "@/lib/articles";
import { echoText } from "@/lib/echo";
import { plain } from "@/lib/meta-fit";

/**
 * Site search over the site's own content (articles incl. body text, service
 * types, service areas, key pages). Used by /.well-known/search, /api/v1/search,
 * MCP and A2A. Built once per server process; scheduled posts are added when their time comes.
 */
export type SearchDoc = { kind: "article" | "service" | "area" | "page"; title: string; path: string; snippet: string; body: string };
export type SearchResult = { title: string; url: string; snippet: string; type: SearchDoc["kind"]; score: number };

/** `en` = English aliases so English queries (e.g. "about", "price") also match. */
const STATIC_PAGES: { title: string; path: string; snippet: string; en: string }[] = [
  { title: `${site.brand} — דף הבית`, path: "/", snippet: site.shortDescription, en: "home jewish headstones matzeva matzevot jerusalem" },
  { title: "אודות", path: "/about", snippet: `מי אנחנו: ${site.shortDescription}`, en: "about us who we are company" },
  { title: "סוגי מצבות", path: "/services", snippet: "כל סוגי המצבות: יחיד, זוגית, משפחתית, סנהדרין, מכפלה, גרניט, אבן, מעוצבת ואנדרטה.", en: "services headstone types gravestone tombstone" },
  { title: "מחירון מצבות", path: "/pricing", snippet: 'מחירי "החל מ-" לפי סוג המצבה. הצעת מחיר מדויקת בפנייה.', en: "pricing price prices cost quote" },
  { title: "גלריית מצבות", path: "/gallery", snippet: "דוגמאות עבודה: מצבות אבן, גרניט, זוגיות ומעוצבות.", en: "gallery photos examples" },
  { title: "אזורי שירות", path: "/areas", snippet: `הקמת מצבות ב${site.serviceArea}, ברדיוס של עד כ-${site.serviceRadiusKm} ק"מ.`, en: "service areas locations cities jerusalem" },
  { title: "מאמרים ומדריכים", path: "/articles", snippet: "מדריכים, מידע והלכה על הקמת מצבות.", en: "articles guides blog halacha" },
  { title: "צור קשר", path: "/contact", snippet: `טלפון ${site.phone.display}, וואטסאפ ${site.whatsapp.display}.`, en: "contact phone whatsapp call" },
  { title: "תקנון ומדיניות פרטיות", path: "/terms", snippet: "תקנון השימוש ומדיניות הפרטיות של האתר.", en: "terms privacy policy" },
  { title: "הצהרת נגישות", path: "/accessibility", snippet: "הצהרת הנגישות של האתר.", en: "accessibility statement" },
  { title: "API ו-MCP למפתחים", path: "/developers", snippet: "ממשק JSON לקריאה בלבד, חיפוש, שרת MCP וסוכן A2A.", en: "developers api mcp a2a openapi agents" },
];

const stripMd = (s: string) =>
  s
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

type IndexedDoc = SearchDoc & { nTitle: string; nBody: string };
const indexed = (d: SearchDoc): IndexedDoc => ({ ...d, nTitle: norm(d.title), nBody: norm(`${d.snippet} ${d.body}`) });

let cache: IndexedDoc[] | null = null;
const inIndex = new Set<string>();
export function searchIndex(): IndexedDoc[] {
  cache ??= baseDocs().map(indexed);
  for (const m of getAllArticles()) {
    if (inIndex.has(m.slug)) continue;
    const a = getArticle(m.slug);
    const body = a?.post ? plain([a.post.html, ...a.post.faq.flatMap((f) => [f.q, f.a])].join(" ")) : a ? stripMd(a.content) : m.description;
    cache.push(indexed({ kind: "article", title: m.title, path: `/articles/${m.slug}`, snippet: m.description, body }));
    inIndex.add(m.slug);
  }
  return cache;
}

function baseDocs(): SearchDoc[] {
  const docs: SearchDoc[] = [];
  for (const p of STATIC_PAGES) docs.push({ kind: "page", title: p.title, path: p.path, snippet: p.snippet, body: `${p.snippet} ${p.en}` });
  for (const s of services) docs.push({ kind: "service", title: s.name, path: `/services/${s.slug}`, snippet: s.short, body: `${s.short} ${s.intro} ${s.slug}` });
  for (const c of cities)
    docs.push({ kind: "area", title: `מצבות ${c.inForm}`, path: `/areas/${c.slug}`, snippet: `הקמת מצבות ${c.inForm} (${c.name}).`, body: `${c.name} ${c.slug}` });
  return docs;
}

const norm = (s: string) => s.toLowerCase().replace(/[֑-ׇ"'׳״]/g, "").trim();
/** Strip common Hebrew one-letter prefixes (ה, ו, ב, ל, מ, ש, כ) for a looser match. */
const stem = (t: string) => (t.length > 3 && /^[הובלמשכ]/.test(t) ? t.slice(1) : t);

function excerpt(body: string, term: string): string {
  const i = norm(body).indexOf(term);
  if (i < 0) return "";
  const start = Math.max(0, i - 80);
  return (start > 0 ? "…" : "") + body.slice(start, i + 160).trim() + "…";
}

export function search(q: string, limit = 10, kind?: SearchDoc["kind"]): { query: string; total: number; results: SearchResult[] } {
  const terms = norm(q).split(/\s+/).filter((t) => t.length > 1);
  const lim = Math.min(Math.max(1, Number.isFinite(limit) ? limit : 10), 50);
  const pool = kind ? searchIndex().filter((d) => d.kind === kind) : searchIndex();
  if (!terms.length) return { query: q, total: 0, results: [] };
  const scored = pool
    .map((d) => {
      const { nTitle: title, nBody: body } = d;
      let score = 0;
      let hit = "";
      for (const t of terms) {
        const s = stem(t);
        if (title.includes(t)) score += 5;
        else if (title.includes(s)) score += 3;
        if (body.includes(t) || body.includes(s)) {
          score += 1;
          if (!hit) hit = body.includes(t) ? t : s;
        }
      }
      return { d, score, hit };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  // Relevance normalised to 0..1 against the best possible score for this query.
  const best = terms.length * 6;
  return {
    query: q,
    total: scored.length,
    results: scored.slice(0, lim).map(({ d, hit, score }) => ({
      title: d.title,
      url: `${site.domain}${d.path}`,
      snippet: d.kind === "article" && hit && !norm(d.snippet).includes(hit) ? excerpt(d.body, hit) || d.snippet : d.snippet,
      type: d.kind,
      score: Math.round(Math.min(1, score / best) * 1000) / 1000,
    })),
  };
}

export const SEARCH_INSTRUCTIONS =
  "Use this search API to find relevant content across this site with keywords or natural-language queries (Hebrew works best), instead of crawling individual pages. Results are returned in Markdown (or JSON with Accept: application/json).";
export const searchEndpoint = () => `${site.domain}/.well-known/search?q={query}`;
export const SEARCH_DOCS = "https://developers.cloudflare.com/ai-search/how-to/search-for-agents/";

/** Search for Agents Markdown format: `# Search results for: <query>`, then `## [title](url) (score: n)` + snippet. */
export function searchMarkdown(q: string, r: ReturnType<typeof search>): string {
  const lines = [`# Search results for: ${echoText(q)}`, "", `${r.total} result(s) on ${site.brand} (${site.domain}).`, ""];
  if (!r.results.length) {
    lines.push(`No results on ${site.brand}. Browse ${site.domain}/llms.txt or call ${site.phone.display}.`, "");
  } else {
    for (const x of r.results) lines.push(`## [${x.title}](${x.url}) (score: ${x.score.toFixed(3)})`, "", x.snippet, "");
  }
  return lines.join("\n");
}
