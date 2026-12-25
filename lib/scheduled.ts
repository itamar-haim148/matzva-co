import fs from "node:fs";
import path from "node:path";
import type { QA } from "@/lib/schema";

/**
 * Posts with a publish time, written by scripts/blog1000/import.mjs:
 * content/scheduled/<slug>.json (full post) + content/scheduled-index.json (metadata only).
 * A post exists for the site only once publishAt <= now; no build is needed for it to appear.
 */
export type ScheduledMeta = {
  slug: string;
  title: string;
  description: string;
  category: string;
  readingMinutes: number;
  /** ISO with offset */
  publishAt: string;
};
export type Source = { url: string; title: string };
export type ScheduledPost = ScheduledMeta & { seoTitle: string; html: string; faq: QA[]; sources: Source[] };

const CONTENT = path.join(process.cwd(), "content");

/** Test clock: BLOG_NOW (ISO); ignored in production unless BLOG_ALLOW_NOW=1. */
function blogNow(): number {
  const o = process.env.BLOG_NOW;
  if (o && (process.env.NODE_ENV !== "production" || process.env.BLOG_ALLOW_NOW === "1")) {
    const t = Date.parse(o);
    if (!Number.isNaN(t)) return t;
  }
  return Date.now();
}

/** An unreadable date gives NaN, which is never <= now: the post stays hidden. */
const isDue = (p: ScheduledMeta) => Date.parse(p.publishAt) <= blogNow();

let index: Map<string, ScheduledMeta> | null = null;
function load() {
  if (index) return index;
  const file = path.join(CONTENT, "scheduled-index.json");
  const list: ScheduledMeta[] = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
  index = new Map(list.map((p) => [p.slug, p]));
  return index;
}

export function publishedScheduled(): ScheduledMeta[] {
  return [...load().values()].filter(isDue);
}

/** True for a known post whose time has not come. */
export function isUnpublished(slug: string): boolean {
  const p = load().get(slug);
  return !!p && !isDue(p);
}

export function getScheduled(slug: string): ScheduledPost | null {
  const p = load().get(slug);
  if (!p || !isDue(p)) return null;
  return JSON.parse(fs.readFileSync(path.join(CONTENT, "scheduled", `${slug}.json`), "utf8"));
}
