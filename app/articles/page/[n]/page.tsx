import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import ArticlesList, { articlePages } from "@/components/ArticlesList";

/** Rendered per request, so a 404 for a page number that does not exist yet is never cached. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ n: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { n } = await params;
  return {
    title: `מאמרים ומדריכים על מצבות - עמוד ${n}`,
    description: `עמוד ${n} ברשימת המאמרים של מצבה יהודית: מדריכים, מידע והלכה על הקמת מצבות בירושלים והסביבה, סוגי מצבות, נוסח הכיתוב ומועד ההקמה לפי ההלכה.`,
    alternates: { canonical: `/articles/page/${n}` },
  };
}

export default async function ArticlesIndexPage({ params }: Props) {
  const { n } = await params;
  if (n === "1") permanentRedirect("/articles");
  if (!/^[1-9]\d{0,3}$/.test(n) || Number(n) > articlePages()) notFound();
  return <ArticlesList page={Number(n)} />;
}
