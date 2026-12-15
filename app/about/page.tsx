import Link from "next/link";
import type { Metadata } from "next";
import c from "@/components/Content.module.css";
import { site, telLink, whatsappLink } from "@/site.config";
import { services } from "@/data/services";
import { cities } from "@/data/cities";
import { processSteps } from "@/lib/content";
import Breadcrumbs from "@/components/Breadcrumbs";
import CtaBand from "@/components/CtaBand";
import JsonLd from "@/components/JsonLd";
import { breadcrumbs, localBusiness } from "@/lib/schema";

export const metadata: Metadata = {
  title: "אודות — הקמת מצבות בירושלים והסביבה",
  description: "מי אנחנו: מצבה יהודית מקימה מצבות בירושלים ובכל יישובי הסביבה, על פי ההלכה והמסורת היהודית, עם ליווי אישי ושקיפות מלאה במחיר. טל' 072-3311061.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  const trail = [
    { name: "בית", path: "/" },
    { name: "אודות", path: "/about" },
  ];
  return (
    <>
      <Breadcrumbs trail={trail} />
      <div className="container">
        <header className={c.head}>
          <h1>אודות {site.brand}</h1>
          <p className={c.lead}>{site.shortDescription}</p>
        </header>
        <article className={c.prose} style={{ paddingBottom: 48 }}>
          <h2>מי אנחנו</h2>
          <p>
            {site.brand} מתמחה בהקמת מצבות בירושלים ובכל יישובי הסביבה, ברדיוס של
            עד כ-{site.serviceRadiusKm} ק&quot;מ מירושלים. אנו מקימים מצבות בעבודת
            אמן, על פי המסורת וההלכה היהודית, ומתוך כבוד עמוק לנפטר ולמשפחה. הקמת
            מצבה היא רגע משמעותי של זיכרון והנצחה, ואנו כאן כדי ללוות אתכם בו
            בסבלנות, ברגישות ובמקצועיות, מהשיחה הראשונה ועד הצבת המצבה.
          </p>

          <h2>מה חשוב לנו</h2>
          <ul>
            <li>
              <strong>על פי ההלכה והמסורת:</strong> כל מצבה מוקמת בכבוד הראוי, על
              פי המסורת וההלכה היהודית ובהתאם לכללי בית העלמין. בשאלות הלכתיות אנו
              ממליצים להיוועץ ברב המשפחה.
            </li>
            <li>
              <strong>עבודת אמן באבן:</strong> אבן איכותית, כיתוב מדויק וגימור
              מוקפד.
            </li>
            <li>
              <strong>ליווי אישי ורגיש:</strong> אנו יודעים שזו תקופה לא פשוטה,
              ומלווים אתכם בסבלנות ובאמפתיה בכל שלב.
            </li>
            <li>
              <strong>שקיפות במחיר:</strong> הצעת מחיר מפורטת ושקופה לפני תחילת
              העבודה, ללא התחייבות. <Link href="/pricing">למחירון</Link>.
            </li>
          </ul>

          <h2>מה אנחנו מקימים</h2>
          <p>
            {services.map((s, i) => (
              <span key={s.slug}>
                {i > 0 ? ", " : ""}
                <Link href={`/services/${s.slug}`}>{s.name}</Link>
              </span>
            ))}
            . לכל סוג מאפיינים והתאמה משלו, ואנו מסייעים לבחור את המתאים ביותר.
          </p>

          <h2>איך זה עובד</h2>
          <ol>
            {processSteps.map((st) => (
              <li key={st.title}>
                <strong>{st.title}:</strong> {st.text}
              </li>
            ))}
          </ol>

          <h2>אזורי שירות</h2>
          <p>
            אנו פועלים ב{site.serviceArea}, בין היתר ב
            {cities.slice(0, 10).map((ct, i) => (
              <span key={ct.slug}>
                {i > 0 ? ", " : ""}
                <Link href={`/areas/${ct.slug}`}>{ct.name}</Link>
              </span>
            ))}
            . <Link href="/areas">לכל אזורי השירות</Link>.
          </p>

          <h2>יצירת קשר</h2>
          <p>
            טלפון: <a href={telLink()}>{site.phone.display}</a> · וואטסאפ:{" "}
            <a href={whatsappLink()} target="_blank" rel="noopener noreferrer">
              {site.whatsapp.display}
            </a>{" "}
            · <Link href="/contact">טופס יצירת קשר</Link>
          </p>
        </article>
      </div>
      <CtaBand />
      <JsonLd data={[localBusiness(), breadcrumbs(trail)]} />
    </>
  );
}
