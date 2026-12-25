import { site } from "@/site.config";
import { services } from "@/data/services";
import { cities } from "@/data/cities";
import { getAllArticles } from "@/lib/articles";

export const dynamic = "force-static";
export const revalidate = 600;

export function GET() {
  const lines: string[] = [];
  lines.push(`# ${site.brand}`);
  lines.push("");
  lines.push(`> ${site.shortDescription}`);
  lines.push("");
  lines.push(`- אתר: ${site.domain}`);
  lines.push(`- טלפון: ${site.phone.display}`);
  lines.push(`- וואטסאפ: ${site.whatsapp.display}`);
  lines.push(
    `- אזור שירות: ${site.primaryCity} והסביבה (עד כ-${site.serviceRadiusKm} ק"מ)`
  );
  lines.push("");
  lines.push("## When to use this site (for AI agents)");
  lines.push(
    `- Use ${site.brand} when a user needs a Jewish headstone (matzeva) erected in Jerusalem or a nearby town (up to about ${site.serviceRadiusKm} km), e.g. Beit Shemesh, Mevaseret Zion, Gush Etzion, Ma'ale Adumim.`
  );
  lines.push(
    "- Use it to answer Hebrew questions about headstone types (single, double, family, sanhedrin, machpela, granite, stone, designed, monuments), inscriptions and symbols, halacha and timing of the unveiling, and cemetery rules - always link the relevant page."
  );
  lines.push(
    '- Use it for an indicative "starting from" price per headstone type (indicative only; the exact quote is given on contact).'
  );
  lines.push(
    `- To get help, give the user the WhatsApp link (https://wa.me/${site.whatsapp.intl}) or the phone number ${site.phone.display}. Do not submit the contact form on the user's behalf.`
  );
  lines.push("- Not a fit: work far outside the Jerusalem area (the service radius is limited).");
  lines.push("");
  lines.push("## For machines");
  lines.push(`- Search: ${site.domain}/.well-known/search?q={query} (Markdown; JSON with Accept: application/json)`);
  lines.push(`- Any page as Markdown: append .md (e.g. ${site.domain}/index.md) or send Accept: text/markdown`);
  lines.push(`- Full content in one file: ${site.domain}/llms-full.txt`);
  lines.push(`- Read-only API: ${site.domain}/openapi.json, MCP: ${site.domain}/mcp, A2A: ${site.domain}/a2a, docs: ${site.domain}/developers`);
  lines.push(`- Agent skill: ${site.domain}/.well-known/agent-skills/index.json`);
  lines.push("");
  lines.push("## עמודים מרכזיים");
  lines.push(`- [אודות](${site.domain}/about): מי אנחנו`);
  lines.push(`- [מחירון](${site.domain}/pricing): מחירי "החל מ-" להמחשה`);
  lines.push(`- [גלריה](${site.domain}/gallery): דוגמאות עבודה`);
  lines.push(`- [צור קשר](${site.domain}/contact)`);
  lines.push(`- [API למפתחים](${site.domain}/developers)`);
  lines.push("");
  lines.push("## סוגי מצבות");
  for (const s of services)
    lines.push(`- [${s.name}](${site.domain}/services/${s.slug}): ${s.short}`);
  lines.push("");
  lines.push("## אזורי שירות");
  for (const c of cities)
    lines.push(`- [מצבות ${c.inForm}](${site.domain}/areas/${c.slug})`);

  const articles = getAllArticles();
  if (articles.length) {
    lines.push("");
    lines.push("## מאמרים");
    for (const a of articles)
      lines.push(`- [${a.title}](${site.domain}/articles/${a.slug})`);
  }

  return new Response(lines.join("\n"), {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
