import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { getScheduled, publishedScheduled, type ScheduledPost } from "@/lib/scheduled";

export type ArticleMeta = {
  slug: string;
  title: string;
  description: string;
  date: string;
  category: "TOFU" | "MOFU" | "BOFU" | string;
  readingMinutes: number;
};

/** `content` is MDX; a scheduled post has `post` instead, with its body as HTML. */
export type Article = ArticleMeta & { content: string; post?: ScheduledPost };

const DIR = path.join(process.cwd(), "content", "articles");

function readDir(): string[] {
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter((f) => f.endsWith(".mdx"));
}

function parse(file: string): Article {
  const raw = fs.readFileSync(path.join(DIR, file), "utf8");
  const { data, content } = matter(raw);
  const words = content.split(/\s+/).filter(Boolean).length;
  return {
    slug: file.replace(/\.mdx$/, ""),
    title: data.title ?? file,
    description: data.description ?? "",
    date: data.date ?? "",
    category: data.category ?? "MOFU",
    readingMinutes: Math.max(1, Math.round(words / 200)),
    content,
  };
}

/** Slugs of the MDX articles only (prerendered at build; scheduled posts never are). */
export function getMdxSlugs(): string[] {
  return readDir().map((f) => f.replace(/\.mdx$/, ""));
}

/** MDX articles plus the scheduled posts whose time has come. */
export function getAllArticles(): ArticleMeta[] {
  return readDir()
    .map((f): ArticleMeta => {
      const { content: _c, ...meta } = parse(f);
      return meta;
    })
    .concat(publishedScheduled().map(({ publishAt, ...meta }) => ({ ...meta, date: publishAt })))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function getArticle(slug: string): Article | null {
  const file = `${slug}.mdx`;
  if (readDir().includes(file)) return parse(file);
  const post = getScheduled(slug);
  if (!post) return null;
  const { title, description, category, readingMinutes, publishAt } = post;
  return { slug, title, description, category, readingMinutes, date: publishAt, content: "", post };
}
