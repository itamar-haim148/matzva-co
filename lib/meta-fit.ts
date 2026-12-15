/**
 * Fit <title> and meta description to SEO lengths using only the page's own text
 * (no invented copy): title <= 60 chars, description 140-155 chars.
 */

const STOP = new Set([
  "של", "על", "עם", "את", "אל", "או", "גם", "כי", "אם", "מה", "זה", "זו", "כל", "לא", "יש", "אין", "הוא", "היא", "הם",
  "בין", "לפי", "כמו", "עד", "אחרי", "לפני", "תוך", "מול", "ללא", "בלי", "רק", "עוד", "כך", "כן", "שלא", "אשר", "וגם",
  "the", "a", "an", "of", "to", "in", "for", "and", "or", "with", "on", "at", "by", "vs",
]);
const TRAIL = /[\s,;:\-–—|/(·•]+$/u;

const len = (s: string) => [...s].length;

/** Decode the few entities that leak from WP content, strip tags, collapse spaces. */
export function plain(s: string | null | undefined): string {
  return String(s ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&hellip;|&#8230;/g, "…")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;|&#0?34;/g, '"')
    .replace(/&#0?39;|&apos;|&#8217;|&rsquo;/g, "'")
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#8212;|&mdash;/g, "—")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[*_#>`]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Cut to <= max chars at a word boundary; never end on a stopword, dangling punctuation or open paren. */
function cutWords(s: string, max: number): string {
  const words = s.split(" ");
  const out: string[] = [];
  for (const w of words) {
    if (len([...out, w].join(" ")) > max) break;
    out.push(w);
  }
  let r = out.join(" ").replace(TRAIL, "");
  for (;;) {
    const ws = r.split(" ");
    const last = ws[ws.length - 1]?.replace(/[.,!?"'״׳]+$/u, "");
    if (ws.length > 1 && (STOP.has(last) || /^[ובלמהשכ]$/.test(last))) r = ws.slice(0, -1).join(" ").replace(TRAIL, "");
    else break;
  }
  const open = (r.match(/\(/g) ?? []).length, close = (r.match(/\)/g) ?? []).length;
  if (open > close) r = r.slice(0, r.lastIndexOf("(")).replace(TRAIL, "");
  return r;
}

/**
 * Final document title (use as `title: { absolute }`).
 * Keeps "title + suffix" when it fits, drops the brand suffix when it does not, then cuts at a word boundary.
 */
export function fitTitle(title: string, suffix = "", max = 60): string {
  const t = plain(title);
  if (suffix && len(t + suffix) <= max) return t + suffix;
  if (len(t) <= max) return t;
  // Prefer cutting at a natural separator (" | ", " – ", ": ") before a raw word cut.
  for (const sep of [" | ", " – ", " - ", ": ", " — "]) {
    const i = t.lastIndexOf(sep, max);
    if (i >= 25) return t.slice(0, i).replace(TRAIL, "");
  }
  return cutWords(t, max);
}

const sentences = (s: string) =>
  plain(s)
    .split(/(?<=[.!?])\s+/u)
    .map((x) => x.trim())
    .filter((x) => len(x) >= 25 && len(x) <= 170 && !/https?:|www\.|\{|\}|…|\.\.\./.test(x));

/**
 * Meta description of 140-155 chars built from the page's own text.
 * `desc` is the page's description; `extra` is page body/intro text (and/or site description) to borrow
 * whole sentences from when `desc` is short; `tags` are short factual fillers (brand, phone) used last.
 */
export function fitDescription(desc: string, extra: string | string[] = [], min = 140, max = 155, tags: string[] = []): string {
  // WP excerpts end with "…" / "[...]": drop the marker and close the sentence.
  let d = plain(desc).replace(/\s*(\[\s*(…|\.{3})\s*\]|…|\.{3,})\s*$/u, "").replace(/\s*(…|\.{3,})\s*/gu, ", ").trim();
  if (!/[.!?]$/.test(d) && d) d += ".";
  if (len(d) >= min && len(d) <= max) return d;
  if (len(d) > max) {
    let acc = "";
    for (const s of sentences(d)) {
      const next = acc ? `${acc} ${s}` : s;
      if (len(next) > max) break;
      acc = next;
    }
    if (len(acc) >= min) return acc;
    return cutWords(d, max - 1) + ".";
  }
  const pool = ([] as string[]).concat(extra).flatMap(sentences);
  const fill = (base: string) => {
    let r = base;
    for (const s of pool) {
      if (len(r) >= min) break;
      if (r.includes(s.slice(0, 24))) continue;
      const next = r ? `${r} ${s}` : s;
      if (len(next) <= max) r = next;
    }
    if (len(r) < min) {
      // Short factual tags (brand, phone) close the remaining gap.
      const fresh = tags.filter((t) => t && !r.includes(t));
      const combos = [...fresh, fresh.join(" ")].filter(Boolean);
      const hit = combos.find((t) => len(`${r} ${t}.`) >= min && len(`${r} ${t}.`) <= max);
      if (hit) r = `${r} ${hit}.`;
    }
    if (len(r) < min) {
      // The leading clause (up to a comma) of an unused sentence - never a bare word cut.
      const room = max - 1 - len(r) - 1;
      for (const s of pool) {
        if (r.includes(s.slice(0, 24))) continue;
        const i = s.lastIndexOf(",", room);
        const part = i > 0 ? s.slice(0, i).trim() : "";
        if (len(part) >= 15 && len(r) + 2 + len(part) >= min) { r = `${r} ${part}.`; break; }
      }
    }
    return r.replace(/\.\.$/, ".");
  };
  // Fill from the full description first; if nothing fits the gap, drop its trailing sentences one by one
  // and fill again (a longer borrowed sentence often fits where a short gap could not be closed).
  const own = d.split(/(?<=[.!?])\s+/u);
  let best = fill(d);
  for (let k = 1; len(best) < min && k < own.length; k++) {
    const base = own.slice(0, own.length - k).join(" ");
    if (len(base) < 50) break;
    const r = fill(base);
    if (len(r) >= min && len(r) <= max) best = r;
  }
  // Still short: left for a hand-written description (meta-check lists it).
  return best;
}
