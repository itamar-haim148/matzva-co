import Link from "next/link";
import c from "@/components/Content.module.css";
import { getAllArticles } from "@/lib/articles";
import Breadcrumbs from "@/components/Breadcrumbs";
import CtaBand from "@/components/CtaBand";

const PER_PAGE = 48;

export const articlePages = () => Math.max(1, Math.ceil(getAllArticles().length / PER_PAGE));
const pageHref = (n: number) => (n === 1 ? "/articles" : `/articles/page/${n}`);

/** One page of the articles index (/articles and /articles/page/N). */
export default function ArticlesList({ page = 1 }: { page?: number }) {
  const all = getAllArticles();
  const articles = all.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const pages = Math.ceil(all.length / PER_PAGE);
  const trail = [
    { name: "בית", path: "/" },
    { name: "מאמרים", path: "/articles" },
    ...(page > 1 ? [{ name: `עמוד ${page}`, path: pageHref(page) }] : []),
  ];
  return (
    <>
      <Breadcrumbs trail={trail} />
      <div className="container">
        <header className={c.head}>
          <h1>{page > 1 ? `מאמרים ומדריכים - עמוד ${page}` : "מאמרים ומדריכים"}</h1>
          <p className={c.lead}>
            מידע, הלכה ועצות מעשיות על הקמת מצבות — כדי שתוכלו לקבל החלטות בראש
            שקט.
          </p>
        </header>
        <section style={{ paddingBlock: "16px 48px" }}>
          {articles.length === 0 ? (
            <p>מאמרים יתווספו בקרוב.</p>
          ) : (
            <>
            <h2 className="visually-hidden">כל המאמרים</h2>
            <div className={c.cardGrid}>
              {articles.map((a) => (
                <Link
                  key={a.slug}
                  href={`/articles/${a.slug}`}
                  className={c.card}
                >
                  <h3>{a.title}</h3>
                  <p>{a.description}</p>
                  <p style={{ marginTop: 8, fontSize: "0.85rem" }}>
                    {a.readingMinutes} דק׳ קריאה
                  </p>
                </Link>
              ))}
            </div>
            </>
          )}
          {pages > 1 && (
            <nav aria-label="עמודי מאמרים">
              <ul className={c.linkGrid} style={{ marginTop: 28 }}>
                {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                  <li key={n}>
                    <Link href={pageHref(n)} className={c.linkChip} aria-label={`עמוד ${n}`} aria-current={n === page ? "page" : undefined}>
                      {n}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </section>
      </div>
      <CtaBand />
    </>
  );
}
