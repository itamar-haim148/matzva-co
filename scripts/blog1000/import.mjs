// Imports scheduled posts into the repo.
//   node scripts/blog1000/import.mjs <input root> [site, default matzva.co]
// Reads  <root>/posts/<site>/<slug>.{html,json} and <root>/schedule/<site>.csv (slug,publishAt,category).
// Writes content/scheduled/<slug>.json per post and rebuilds content/scheduled-index.json from that folder.
// Safe to repeat. A refused post is listed and not written (exit code 1); the rest are imported.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [, , root, site = "matzva.co"] = process.argv;
if (!root) {
  console.error("usage: node scripts/blog1000/import.mjs <input root> [site]");
  process.exit(2);
}
const CONTENT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../content");
const OUT = path.join(CONTENT, "scheduled");
const IN = path.join(root, "posts", site);

const TAGS = new Set("p h2 h3 ul ol li table thead tbody tr th td blockquote strong a".split(" "));
const ATTRS = { a: ["href", "target", "rel"], th: ["scope", "colspan", "rowspan"], td: ["colspan", "rowspan"] };
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?([+-]\d\d:\d\d|Z)$/;
// The site shows no prices in articles.
const PRICE = /[₪€]|\$\s?\d|\d\s*(ש["״”]ח|שח(?![א-ת])|שקל|NIS|ILS)/i;

const read = (f) => fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "");
const existing = new Set(fs.readdirSync(path.join(CONTENT, "articles")).map((f) => f.replace(/\.mdx$/, "")));

const schedule = new Map();
for (const line of read(path.join(root, "schedule", `${site}.csv`)).split(/\r?\n/).slice(1)) {
  const [slug, publishAt, category] = line.split(",").map((x) => x.trim().replace(/^"|"$/g, ""));
  if (!slug) continue;
  if (schedule.has(slug)) throw new Error(`duplicate slug in schedule: ${slug}`);
  schedule.set(slug, { publishAt, category });
}

function htmlProblem(html) {
  if (/<!--/.test(html)) return "html comment";
  for (const [, close, name, attrs] of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*)>/g)) {
    const tag = name.toLowerCase();
    if (!TAGS.has(tag)) return `tag <${tag}>`;
    if (close) continue;
    const rest = attrs.replace(/\s+([\w-]+)="([^"]*)"/g, (m, k, v) => {
      if (!ATTRS[tag]?.includes(k)) return m;
      return k === "href" && !/^(https?:\/\/|\/(?!\/)|#|tel:|mailto:)/.test(v) ? m : "";
    });
    if (rest.trim()) return `attribute in <${tag}${attrs}>`;
  }
  // Any "<" left is not part of a well-formed tag.
  return /</.test(html.replace(/<\/?[a-zA-Z][^>]*>/g, "")) ? 'stray "<"' : null;
}

const refused = new Map();
const posts = [];
for (const slug of fs.readdirSync(IN).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5))) {
  const refuse = (why) => refused.set(slug, why);
  const htmlFile = path.join(IN, `${slug}.html`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) { refuse("bad slug"); continue; }
  if (existing.has(slug)) { refuse("slug already exists on the site"); continue; }
  const s = schedule.get(slug);
  if (!s?.publishAt) { refuse("no publishAt"); continue; }
  if (!ISO.test(s.publishAt) || Number.isNaN(Date.parse(s.publishAt))) { refuse(`bad publishAt "${s.publishAt}"`); continue; }
  if (!fs.existsSync(htmlFile)) { refuse("no html file"); continue; }
  let m;
  try { m = JSON.parse(read(path.join(IN, `${slug}.json`))); } catch (e) { refuse(`bad json: ${e.message}`); continue; }
  if (m.slug !== slug) { refuse(`slug in json is "${m.slug}"`); continue; }
  if (!m.title || !m.description) { refuse("no title or description"); continue; }
  const html = read(htmlFile).trim();
  const bad = html ? htmlProblem(html) : "empty html";
  if (bad) { refuse(bad); continue; }
  const faq = (m.faq ?? []).map(({ q, a }) => ({ q, a }));
  const sources = (m.sources ?? []).map(({ url, title }) => ({ url, title }));
  if (faq.some((x) => !x.q || !x.a)) { refuse("incomplete faq"); continue; }
  if (sources.some((x) => !/^https?:\/\//.test(x.url) || !x.title)) { refuse("bad source"); continue; }
  const text = html.replace(/<[^>]+>/g, " ");
  const price = [m.title, m.seo_title, m.description, text, ...faq.flatMap((x) => [x.q, x.a]), ...sources.map((x) => x.title)].join(" \n ").match(PRICE);
  if (price) { refuse(`price "${price[0]}"`); continue; }
  posts.push({
    slug,
    title: m.title,
    seoTitle: m.seo_title || m.title,
    description: m.description,
    category: s.category || "MOFU",
    readingMinutes: Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 200)),
    publishAt: s.publishAt,
    html,
    faq,
    sources,
  });
}

fs.mkdirSync(OUT, { recursive: true });
const n = { new: 0, changed: 0, unchanged: 0 };
for (const p of posts) {
  const f = path.join(OUT, `${p.slug}.json`);
  const next = JSON.stringify(p, null, 1) + "\n";
  const prev = fs.existsSync(f) ? read(f).replace(/\r\n/g, "\n") : null;
  if (prev === next) { n.unchanged++; continue; }
  n[prev === null ? "new" : "changed"]++;
  fs.writeFileSync(f, next);
}

const all = fs.readdirSync(OUT).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(read(path.join(OUT, f))));
all.sort((a, b) => Date.parse(a.publishAt) - Date.parse(b.publishAt) || (a.slug < b.slug ? -1 : 1));
const index = all.map(({ slug, title, description, category, readingMinutes, publishAt }) => ({ slug, title, description, category, readingMinutes, publishAt }));
fs.writeFileSync(path.join(CONTENT, "scheduled-index.json"), JSON.stringify(index, null, 1) + "\n");

// A link to an article that is missing or comes out later is a 404 until then: reported, not refused.
const at = new Map(all.map((p) => [p.slug, Date.parse(p.publishAt)]));
const early = all.flatMap((p) =>
  [...p.html.matchAll(/href="\/articles\/([^"#?/]+)/g)]
    .map((x) => x[1])
    .filter((t) => !existing.has(t) && !(at.get(t) <= at.get(p.slug)))
    .map((t) => `${p.slug} -> ${t}`),
);
const ids = new Set(posts.map((p) => p.slug));
const noPost = [...schedule.keys()].filter((s) => !ids.has(s) && !refused.has(s));

console.log(
  `posts ${posts.length + refused.size} | new ${n.new} | changed ${n.changed} | unchanged ${n.unchanged} | refused ${refused.size} | scheduled without a post ${noPost.length} | total in repo ${all.length}`,
);
if (refused.size) console.log(`REFUSED\n  ${[...refused].map(([s, why]) => `${s}: ${why}`).join("\n  ")}`);
if (early.length) console.log(`LINKS TO A MISSING OR LATER ARTICLE\n  ${early.join("\n  ")}`);
process.exit(refused.size ? 1 : 0);
