import { createHash } from "node:crypto";
import { site, whatsappLink } from "@/site.config";
import { abs, API_VERSION } from "@/lib/agent-api";

/** Agent discovery documents. Honest capabilities only: read/search content, contact via WhatsApp/phone. */
const host = new URL(site.domain).host;
export const skillName = "contact-matzva";
export const SKILL_MEDIA_TYPE = 'text/markdown; profile="urn:air:agent-skills"';

export const cacheHeaders = { "cache-control": "public, max-age=3600, s-maxage=86400" };

export function skillMd() {
  return [
    "---",
    `name: ${skillName}`,
    `description: Use when a user needs a Jewish headstone (matzeva) erected in Jerusalem or nearby towns, or has a question about headstone types, inscriptions, halacha, cemeteries or prices - search ${site.brand} (${host}), check service areas, or contact the business by WhatsApp or phone.`,
    "---",
    "",
    `# ${site.brand}`,
    "",
    site.shortDescription,
    "",
    "## When to use",
    `- The user is arranging a headstone (matzeva) for a grave in ${site.serviceArea} (up to about ${site.serviceRadiusKm} km from Jerusalem).`,
    "- The user asks about headstone types (single, double, family, sanhedrin, granite, stone, designed), inscriptions, symbols, the unveiling (hakamat matzeva) or cemetery rules, in Hebrew.",
    '- The user wants an indicative "starting from" price or a quote.',
    "",
    "## Read and search",
    `- Search: ${abs("/.well-known/search")}?q=<query> (Markdown) or ${abs("/api/v1/search")}?q=<query> (JSON)`,
    `- Index for LLMs: ${abs("/llms.txt")}; full content: ${abs("/llms-full.txt")}`,
    "- Any page as markdown: append `.md` to the URL, or send `Accept: text/markdown`.",
    `- REST: ${abs("/api/v1/articles")}, ${abs("/api/v1/services")}, ${abs("/api/v1/areas")}, ${abs("/api/v1/contact")} (OpenAPI: ${abs("/openapi.json")})`,
    `- MCP (Streamable HTTP, JSON-RPC over POST): ${abs("/mcp")}`,
    `- Docs: ${abs("/developers")}`,
    "",
    "## Contact (in order of preference)",
    `1. WhatsApp: ${whatsappLink()} (${site.whatsapp.display}) - open the link for the user; never send messages without the user's explicit consent.`,
    `2. Phone: ${site.phone.display} (tel:${site.phone.tel})`,
    `3. Contact form (the user fills it in themselves): ${abs("/contact")}`,
    "",
    `Prices on the site are indicative only: ${site.priceNote}`,
    "",
  ].join("\n");
}

export const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

export function agentSkillsIndex() {
  return {
    $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
    skills: [
      {
        name: skillName,
        type: "skill-md",
        description: `Use when a user needs a Jewish headstone in the Jerusalem area: search ${site.brand}'s guides, check service areas and indicative prices, or contact the business by WhatsApp or phone.`,
        url: `/.well-known/agent-skills/${skillName}/SKILL.md`,
        digest: `sha256:${sha256(skillMd())}`,
      },
    ],
  };
}

export function apiCatalog() {
  const doc = [{ href: abs("/developers"), type: "text/html" }];
  const desc = [{ href: abs("/openapi.json"), type: "application/openapi+json" }];
  const privacy = [{ href: abs("/terms"), type: "text/html" }];
  return {
    linkset: [
      { anchor: abs("/api/v1"), "service-desc": desc, "service-doc": doc, "privacy-policy": privacy },
      { anchor: abs("/.well-known/search"), "service-desc": desc, "service-doc": doc },
      { anchor: abs("/mcp"), "service-desc": [{ href: abs("/.well-known/mcp/server-card.json"), type: "application/json" }], "service-doc": doc },
      { anchor: abs("/a2a"), "service-desc": [{ href: abs("/.well-known/agent-card.json"), type: "application/json" }], "service-doc": doc },
    ],
  };
}

/** ARD manifest (/.well-known/ard.json, legacy alias /.well-known/ai-catalog.json). */
export function aiCatalog() {
  const urn = (kind: string, name: string) => `urn:air:${host}:${name}:${kind}`;
  return {
    specVersion: "1.0",
    host: {
      name: site.brand,
      url: site.domain,
      description: site.shortDescription,
      language: "he-IL",
      contact: { phone: site.phone.tel, whatsapp: whatsappLink() },
    },
    entries: [
      {
        identifier: urn("api", "site-api"),
        displayName: `${site.brand} read-only API`,
        description: "Search the site, list headstone types with indicative prices and service areas, get contact options. JSON, no auth.",
        type: "application/openapi+json",
        url: abs("/openapi.json"),
        representativeQueries: ["מחיר מצבה בירושלים", "סוגי מצבות", "הקמת מצבה בבית שמש"],
      },
      {
        identifier: urn("search", "site-search"),
        displayName: `${site.brand} site search`,
        description: "Search for Agents endpoint: GET /.well-known/search?q={query}, Markdown results (JSON with Accept: application/json).",
        type: "application/json",
        url: abs("/.well-known/search"),
        representativeQueries: ["מה כותבים על מצבה", "מצבה זוגית", "מתי מקימים מצבה"],
      },
      {
        identifier: urn("mcp", "site-mcp"),
        displayName: "MCP server (read-only)",
        description: "Streamable HTTP MCP server: search_site, list_memorial_types, list_service_areas, get_contact_options.",
        type: "application/mcp-server-card+json",
        url: abs("/.well-known/mcp/server-card.json"),
        representativeQueries: ["search Jewish headstone guides", "headstone prices Jerusalem", "matzeva service areas"],
      },
      {
        identifier: urn("a2a", "site-agent"),
        displayName: "A2A agent",
        description: "Agent2Agent JSON-RPC endpoint answering site-search and contact-info requests.",
        type: "application/a2a-agent-card+json",
        url: abs("/.well-known/agent-card.json"),
        representativeQueries: ["find a guide about headstone inscriptions", "contact a matzeva company in Jerusalem"],
      },
      {
        identifier: urn("skill", skillName),
        displayName: "Contact skill",
        description: "When to use this site and how to contact the business (WhatsApp, phone).",
        type: SKILL_MEDIA_TYPE,
        url: abs(`/.well-known/agent-skills/${skillName}/SKILL.md`),
        representativeQueries: [`איך ליצור קשר עם ${site.brand}`, "הקמת מצבה בירושלים"],
      },
    ],
  };
}

const errorRef = { $ref: "#/components/schemas/Error" };
const errResp = (description: string) => ({ description, content: { "application/json": { schema: errorRef } } });
const rlHeaders = {
  "RateLimit-Limit": { $ref: "#/components/headers/RateLimit-Limit" },
  "RateLimit-Remaining": { $ref: "#/components/headers/RateLimit-Remaining" },
  "RateLimit-Reset": { $ref: "#/components/headers/RateLimit-Reset" },
  "x-api-version": { $ref: "#/components/headers/x-api-version" },
};
const ok = (description: string, schema: object) => ({ description, headers: rlHeaders, content: { "application/json": { schema } } });
const e429 = errResp("Rate limited (see Retry-After)");
const readErrors = { "400": errResp("Invalid query parameter"), "404": errResp("Not found"), "429": e429 };
const limitParam = { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 50, default: 10 } };

export function openApi() {
  return {
    openapi: "3.1.0",
    info: {
      title: `${site.brand} API`,
      version: API_VERSION,
      summary: "Read-only search, content, pricing-indication, service-area and contact data.",
      description:
        "Public, read-only JSON API over the Hebrew content of " + site.domain + ": guides about Jewish headstones, headstone types with indicative prices, service areas and contact options. " +
        "Versioning: the major version is in the path (/api/v1); breaking changes ship as /api/v2 and v1 stays available for at least 6 months after notice in this document. Every response carries `x-api-version`. " +
        "Errors always use the Error schema. Rate limit: 60 requests per minute per IP, reported in RateLimit-* headers. No authentication is required (see /auth.md). Nothing in this API writes data.",
      contact: { name: site.brand, url: abs("/developers") },
      termsOfService: abs("/terms"),
    },
    externalDocs: { description: "Developer documentation", url: abs("/developers") },
    servers: [{ url: site.domain }],
    tags: [
      { name: "search", description: "Site search" },
      { name: "content", description: "Guides (Hebrew)" },
      { name: "services", description: "Headstone types and indicative prices" },
      { name: "areas", description: "Service areas" },
      { name: "contact", description: "Contact options" },
    ],
    components: {
      headers: {
        "RateLimit-Limit": { description: "Requests allowed per window", schema: { type: "integer" } },
        "RateLimit-Remaining": { description: "Requests left in the current window", schema: { type: "integer" } },
        "RateLimit-Reset": { description: "Seconds until the window resets", schema: { type: "integer" } },
        "x-api-version": { description: "API version that served the response", schema: { type: "string" } },
      },
      schemas: {
        Error: {
          type: "object",
          required: ["error"],
          properties: {
            error: {
              type: "object",
              required: ["code", "message", "status"],
              properties: { code: { type: "string" }, message: { type: "string" }, status: { type: "integer" }, docs: { type: "string", format: "uri" } },
            },
          },
        },
        SearchResults: {
          type: "object",
          required: ["query", "results"],
          properties: {
            query: { type: "string" },
            total: { type: "integer" },
            results: {
              type: "array",
              items: {
                type: "object",
                required: ["title", "url", "snippet"],
                properties: { title: { type: "string" }, url: { type: "string", format: "uri" }, snippet: { type: "string" }, type: { type: "string", enum: ["article", "service", "area", "page"] }, score: { type: "number", description: "Relevance 0-1" } },
              },
            },
          },
        },
        Article: {
          type: "object",
          required: ["slug", "title", "url"],
          properties: {
            slug: { type: "string" },
            title: { type: "string" },
            description: { type: "string" },
            date: { type: "string" },
            reading_minutes: { type: "integer" },
            url: { type: "string", format: "uri" },
            markdown_url: { type: "string", format: "uri" },
          },
        },
        ArticleList: {
          type: "object",
          properties: { query: { type: "string" }, total: { type: "integer" }, count: { type: "integer" }, articles: { type: "array", items: { $ref: "#/components/schemas/Article" } } },
        },
        Service: {
          type: "object",
          properties: {
            slug: { type: "string" },
            name: { type: "string" },
            summary: { type: "string" },
            description: { type: "string" },
            price_from_ils: { type: ["integer", "null"], description: "Indicative starting price in ILS, null = quote on request" },
            price_text: { type: "string" },
            url: { type: "string", format: "uri" },
            markdown_url: { type: "string", format: "uri" },
          },
        },
        Area: {
          type: "object",
          properties: { slug: { type: "string" }, city: { type: "string" }, approx_km_from_jerusalem: { type: "number" }, url: { type: "string", format: "uri" }, markdown_url: { type: "string", format: "uri" } },
        },
        Contact: { type: "object", additionalProperties: true },
      },
    },
    paths: {
      "/api/v1/search": {
        get: {
          operationId: "searchSite",
          tags: ["search"],
          summary: "Search the whole site (guides, headstone types, areas, pages)",
          parameters: [
            { name: "q", in: "query", required: true, schema: { type: "string" }, description: "Keywords or a question (Hebrew works best)" },
            { name: "type", in: "query", schema: { type: "string", enum: ["article", "service", "area", "page"] } },
            limitParam,
          ],
          responses: { "200": ok("Search results", { $ref: "#/components/schemas/SearchResults" }), "400": readErrors["400"], "429": e429 },
        },
      },
      "/.well-known/search": {
        get: {
          operationId: "searchForAgents",
          tags: ["search"],
          summary: "Search for Agents endpoint (Markdown by default, JSON with Accept: application/json)",
          parameters: [{ name: "q", in: "query", required: true, schema: { type: "string" } }, limitParam],
          responses: {
            "200": { description: "Results", content: { "text/markdown": { schema: { type: "string" } }, "application/json": { schema: { $ref: "#/components/schemas/SearchResults" } } } },
            "400": readErrors["400"],
            "429": e429,
          },
        },
      },
      "/api/v1/articles": {
        get: {
          operationId: "listArticles",
          tags: ["content"],
          summary: "List or search the guides",
          parameters: [{ name: "q", in: "query", schema: { type: "string" } }, limitParam],
          responses: { "200": ok("Guides", { $ref: "#/components/schemas/ArticleList" }), "400": readErrors["400"], "429": e429 },
        },
      },
      "/api/v1/articles/{slug}": {
        get: {
          operationId: "getArticle",
          tags: ["content"],
          summary: "Get one guide's metadata",
          parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": ok("The guide", { $ref: "#/components/schemas/Article" }), ...readErrors },
        },
      },
      "/api/v1/services": {
        get: {
          operationId: "listServices",
          tags: ["services"],
          summary: "Headstone types with indicative starting prices",
          responses: { "200": ok("Services", { type: "object", properties: { price_note: { type: "string" }, services: { type: "array", items: { $ref: "#/components/schemas/Service" } } } }), "429": e429 },
        },
      },
      "/api/v1/areas": {
        get: {
          operationId: "listAreas",
          tags: ["areas"],
          summary: "List service areas",
          parameters: [{ name: "city", in: "query", schema: { type: "string" }, description: "Filter by city name" }],
          responses: { "200": ok("Areas", { type: "object", properties: { total: { type: "integer" }, areas: { type: "array", items: { $ref: "#/components/schemas/Area" } } } }), "429": e429 },
        },
      },
      "/api/v1/contact": {
        get: {
          operationId: "getContact",
          tags: ["contact"],
          summary: "Contact options (phone, WhatsApp, contact page)",
          responses: { "200": ok("Contact options", { $ref: "#/components/schemas/Contact" }), "429": e429 },
        },
      },
    },
  };
}
