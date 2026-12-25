import type { Metadata } from "next";
import ArticlesList from "@/components/ArticlesList";

/** Scheduled posts join the list when their time comes, without a build. */
export const revalidate = 600;

export const metadata: Metadata = {
  title: "מאמרים ומדריכים על מצבות",
  description: "מדריכים, מידע והלכה על הקמת מצבות בירושלים והסביבה: סוגי מצבות, מחירים, נוסח הכיתוב ומועד ההקמה לפי ההלכה. מאמרים מבית מצבה יהודית, עם ליווי אישי.",
  alternates: { canonical: "/articles" },
};

export default function ArticlesIndex() {
  return <ArticlesList />;
}
