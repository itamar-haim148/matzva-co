import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { MDXRemote } from "next-mdx-remote/rsc";
import c from "@/components/Content.module.css";
import { site } from "@/site.config";
import { getArticle, getMdxSlugs } from "@/lib/articles";
import Breadcrumbs from "@/components/Breadcrumbs";
import Faq from "@/components/Faq";
import LeadSection from "@/components/LeadSection";
import JsonLd from "@/components/JsonLd";
import { fitMeta } from "@/lib/seo-meta";
import { plain } from "@/lib/meta-fit";

type Params = { slug: string };

/** Scheduled posts are rendered on the first request after their time (proxy.ts answers 404 before it). */
export const dynamicParams = true;
export const revalidate = 3600;

export function generateStaticParams(): Params[] {
  return getMdxSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;
  const a = getArticle(slug);
  if (!a) return {};
  const { title, description } = fitMeta(
    a.post?.seoTitle ?? a.title,
    a.description,
    (a.post ? plain(a.post.html.replace(/<(h[23]|table)[\s\S]*?<\/\1>/g, " ")) : a.content).slice(0, 4000),
  );
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `/articles/${a.slug}` },
    openGraph: {
      title,
      description,
      type: "article",
      url: `/articles/${a.slug}`,
    },
  };
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { slug } = await params;
  const a = getArticle(slug);
  if (!a) notFound();

  const trail = [
    { name: "בית", path: "/" },
    { name: "מאמרים", path: "/articles" },
    { name: a.title, path: `/articles/${a.slug}` },
  ];

  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: a.title,
    description: a.description,
    datePublished: a.date || undefined,
    author: { "@type": "Organization", name: site.brand },
    publisher: { "@type": "Organization", name: site.brand },
    mainEntityOfPage: `${site.domain}/articles/${a.slug}`,
  };

  return (
    <>
      <Breadcrumbs trail={trail} />
      <div className="container">
        <header className={c.head}>
          <h1>{a.title}</h1>
          <p className={c.lead}>{a.description}</p>
          <p style={{ color: "var(--muted)", fontSize: "0.9rem" }}>
            {a.readingMinutes} דק׳ קריאה
          </p>
        </header>
        <article className={c.prose} style={{ paddingBottom: 48 }}>
          {a.post ? (
            <>
              {/* Tags and attributes are allow-listed by scripts/blog1000/import.mjs. */}
              <div
                dangerouslySetInnerHTML={{
                  __html: a.post.html
                    .replace(/<table>/g, `<div class="${c.tableWrap}" tabindex="0"><table>`)
                    .replace(/<\/table>/g, "</table></div>"),
                }}
              />
              <Faq items={a.post.faq} />
              {a.post.sources.length > 0 && (
                <section>
                  <h2>מקורות</h2>
                  <ul>
                    {a.post.sources.map((s) => (
                      <li key={s.url}>
                        <a href={s.url} target="_blank" rel="noopener">
                          {s.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          ) : (
            <MDXRemote source={a.content} />
          )}
        </article>
      </div>
      <LeadSection
        title="מתלבטים? נשמח לעזור לכם להחליט"
        subtitle="השאירו פרטים ונציג רגיש ומקצועי יחזור אליכם עם מידע, אפשרויות והכוונה — ללא התחייבות."
        formHeading="קבלת ייעוץ והצעת מחיר"
      />
      <JsonLd data={articleSchema} />
    </>
  );
}
