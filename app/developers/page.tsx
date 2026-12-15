import type { Metadata } from "next";
import c from "@/components/Content.module.css";
import { site } from "@/site.config";
import Breadcrumbs from "@/components/Breadcrumbs";
import { mcpTools } from "@/lib/agent-api";

export const metadata: Metadata = {
  title: "API ו-MCP למפתחים ולסוכני AI",
  description: "מצבה יהודית API: ממשק JSON ציבורי לקריאה בלבד, חיפוש באתר, שרת MCP וסוכן A2A עבור סוכני AI. ללא הרשמה, עם מפרט OpenAPI ותיעוד מלא לשילוב באפליקציות.",
  alternates: { canonical: "/developers" },
};

const d = site.domain;
const endpoints: [string, string][] = [
  [`GET ${d}/.well-known/search?q={query}`, "Search for Agents: חיפוש בכל האתר, תשובה ב-Markdown (או JSON עם Accept: application/json)"],
  [`GET ${d}/api/v1/search?q=`, "חיפוש בכל האתר (JSON): מאמרים, סוגי מצבות, אזורים ועמודים"],
  [`GET ${d}/api/v1/articles?q=`, "רשימת מאמרים וחיפוש בהם"],
  [`GET ${d}/api/v1/articles/{slug}`, "פרטי מאמר אחד"],
  [`GET ${d}/api/v1/services`, 'סוגי מצבות ומחירי "החל מ-" להמחשה'],
  [`GET ${d}/api/v1/areas?city=`, "אזורי שירות"],
  [`GET ${d}/api/v1/contact`, "פרטי יצירת קשר"],
  [`POST ${d}/mcp`, "שרת MCP (Streamable HTTP, JSON-RPC 2.0)"],
  [`POST ${d}/a2a`, "סוכן A2A (JSON-RPC, message/send)"],
];

const discovery: [string, string][] = [
  ["/openapi.json", "OpenAPI 3.1"],
  ["/.well-known/api-catalog", "API catalog (RFC 9727)"],
  ["/.well-known/ard.json", "ARD / AI catalog"],
  ["/.well-known/mcp/server-card.json", "MCP server card"],
  ["/.well-known/agent-card.json", "A2A agent card"],
  ["/.well-known/agent-skills/index.json", "Agent skills"],
  ["/auth.md", "Auth.md (גישה אנונימית)"],
  ["/llms.txt", "llms.txt"],
  ["/llms-full.txt", "כל התוכן במסמך אחד"],
];

export default function DevelopersPage() {
  const trail = [
    { name: "בית", path: "/" },
    { name: "API למפתחים", path: "/developers" },
  ];
  return (
    <>
      <Breadcrumbs trail={trail} />
      <div className="container">
        <header className={c.head}>
          <h1>{site.brand} API ו-MCP למפתחים</h1>
          <p className={c.lead}>
            ממשק ציבורי לקריאה בלבד לתוכן האתר, עבור מפתחים וסוכני AI. אין צורך
            במפתח או בהרשמה. הממשק אינו כותב נתונים ואינו יוצר קשר עם אף אחד.
          </p>
        </header>
        <article className={c.prose} style={{ paddingBottom: 48 }}>
          <h2>נקודות קצה</h2>
          <ul>
            {endpoints.map(([e, t]) => (
              <li key={e}>
                <code dir="ltr">{e}</code>: {t}
              </li>
            ))}
          </ul>

          <h2>כלי MCP</h2>
          <ul>
            {mcpTools.map((t) => (
              <li key={t.name}>
                <code dir="ltr">{t.name}</code>: {t.description}
              </li>
            ))}
          </ul>

          <h2>Markdown לכל עמוד</h2>
          <p>
            כל עמוד זמין גם כ-Markdown: הוסיפו <code dir="ltr">.md</code> לכתובת
            (למשל <a href="/index.md">/index.md</a>) או שלחו את הכותרת{" "}
            <code dir="ltr">Accept: text/markdown</code>.
          </p>

          <h2>גילוי (Discovery)</h2>
          <ul>
            {discovery.map(([p, t]) => (
              <li key={p}>
                <a href={p} dir="ltr">
                  {p}
                </a>
                : {t}
              </li>
            ))}
          </ul>

          <h2>מדיניות גרסאות ומגבלות</h2>
          <p>
            הגרסה הראשית מופיעה בנתיב (<code dir="ltr">/api/v1</code>). שינויים
            שוברים יפורסמו כ-<code dir="ltr">/api/v2</code>, ו-v1 יישאר זמין
            לפחות 6 חודשים לאחר הודעה במסמך OpenAPI. כל תשובה כוללת את הכותרת{" "}
            <code dir="ltr">x-api-version</code>. מגבלת קצב: 60 בקשות לדקה לכל
            כתובת IP (כותרות <code dir="ltr">RateLimit-*</code>). שגיאות מוחזרות
            תמיד במבנה JSON אחיד.
          </p>

          <h2>יצירת קשר עם העסק</h2>
          <p>
            סוכנים אינם שולחים את טופס יצירת הקשר בשם המשתמש. כדי ליצור קשר,
            העבירו למשתמש את הקישור לוואטסאפ או את מספר הטלפון{" "}
            {site.phone.display}, או הפנו אותו ל<a href="/contact">עמוד יצירת הקשר</a>.
          </p>
        </article>
      </div>
    </>
  );
}
