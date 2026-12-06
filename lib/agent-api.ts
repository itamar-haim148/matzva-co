import { randomUUID } from "node:crypto";
import { site, telLink, whatsappLink } from "@/site.config";
import { services } from "@/data/services";
import { cities } from "@/data/cities";
import { priceList, fromText } from "@/data/pricing";
import { getAllArticles, type ArticleMeta } from "@/lib/articles";
import { search, type SearchDoc } from "@/lib/search";
import { echoText } from "@/lib/echo";

/**
 * Public, read-only agent surface: versioned REST (/api/v1), MCP (/mcp), A2A (/a2a).
 * Honest capabilities only: search/read the site's content, list memorial types,
 * indicative prices and service areas, get contact options. Nothing here writes
 * data or contacts anyone; the lead form stays a human-only form on /contact.
 */
export const API_VERSION = "1.0.0";
export const MCP_PROTOCOL = "2025-06-18";
const RL_LIMIT = 60;
const RL_WINDOW_SEC = 60;
export const abs = (p: string) => `${site.domain}${p}`;

const hits = new Map<string, { n: number; reset: number }>();

function ipOf(req: Request): string {
  const h = req.headers;
  // Trusted client IP only: cf-connecting-ip (origin accepts Cloudflare only), else the RIGHTMOST
  // x-forwarded-for hop (appended by our own proxy). x-real-ip / leftmost XFF are client-controlled.
  const cf = h.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const xff = h.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean);
  return xff?.at(-1) || "anon";
}

/** Fixed-window per-IP counter (per container). */
export function rateLimitHeaders(req: Request): { ok: boolean; headers: Record<string, string> } {
  const now = Math.floor(Date.now() / 1000);
  const key = ipOf(req);
  let e = hits.get(key);
  if (!e || e.reset <= now) {
    e = { n: 0, reset: now + RL_WINDOW_SEC };
    hits.set(key, e);
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
    // Hard cap: drop oldest entries (Map keeps insertion order) so memory stays bounded.
    while (hits.size > 5000) hits.delete(hits.keys().next().value as string);
  }
  e.n++;
  const remaining = Math.max(0, RL_LIMIT - e.n);
  const reset = e.reset - now;
  const headers: Record<string, string> = {
    "RateLimit-Limit": String(RL_LIMIT),
    "RateLimit-Remaining": String(remaining),
    "RateLimit-Reset": String(reset),
    "RateLimit-Policy": `${RL_LIMIT};w=${RL_WINDOW_SEC}`,
  };
  if (e.n > RL_LIMIT) headers["Retry-After"] = String(reset);
  return { ok: e.n <= RL_LIMIT, headers };
}

export const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, accept, authorization, mcp-protocol-version, mcp-session-id",
  "access-control-expose-headers": "RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset, Retry-After, Mcp-Protocol-Version",
};

const baseHeaders = (extra: Record<string, string> = {}) => ({
  ...corsHeaders,
  "x-api-version": API_VERSION,
  "content-type": "application/json; charset=utf-8",
  ...extra,
});

export function json(data: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: baseHeaders(extra) });
}

/** Typed error body (components.schemas.Error in /openapi.json). */
export function apiError(status: number, code: string, message: string, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify({ error: { code, message, status, docs: abs("/developers") } }), {
    status,
    headers: baseHeaders({ "cache-control": "no-store", ...extra }),
  });
}

export const preflight = () => new Response(null, { status: 204, headers: { ...corsHeaders, "access-control-max-age": "86400" } });

/** Wraps a GET handler with rate limiting, JSON errors and rate-limit headers. */
export function guarded(req: Request, fn: () => Response): Response {
  const rl = rateLimitHeaders(req);
  if (!rl.ok) return apiError(429, "rate_limited", `Too many requests: limit ${RL_LIMIT} per ${RL_WINDOW_SEC}s.`, rl.headers);
  try {
    const res = fn();
    for (const [k, v] of Object.entries(rl.headers)) res.headers.set(k, v);
    return res;
  } catch {
    return apiError(500, "internal_error", "Unexpected error.", rl.headers);
  }
}

export const READ_CACHE = { "cache-control": "public, max-age=300, s-maxage=3600" };

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

export function articleDto(a: ArticleMeta) {
  return {
    slug: a.slug,
    title: a.title,
    description: a.description,
    date: a.date,
    reading_minutes: a.readingMinutes,
    url: abs(`/articles/${a.slug}`),
    markdown_url: abs(`/articles/${a.slug}.md`),
  };
}

export function listArticles(q = "", limit = 10) {
  const all = getAllArticles();
  const lim = Math.min(Math.max(1, limit), 50);
  if (!q.trim()) return { query: q, total: all.length, count: Math.min(lim, all.length), articles: all.slice(0, lim).map(articleDto) };
  const r = search(q, lim, "article");
  const bySlug = new Map(all.map((a) => [abs(`/articles/${a.slug}`), a]));
  const list = r.results.map((x) => bySlug.get(x.url)).filter((a): a is ArticleMeta => Boolean(a));
  return { query: q, total: r.total, count: list.length, articles: list.map(articleDto) };
}

export function servicesDto() {
  return {
    price_note: site.priceNote,
    currency: "ILS",
    services: services.map((s) => {
      const p = priceList.find((r) => r.serviceSlug === s.slug);
      return {
        slug: s.slug,
        name: s.name,
        summary: s.short,
        description: s.intro,
        price_from_ils: p?.from ?? null,
        price_text: fromText(p?.from ?? null),
        url: abs(`/services/${s.slug}`),
        markdown_url: abs(`/services/${s.slug}.md`),
      };
    }),
    pricing_page: abs("/pricing"),
  };
}

const norm = (s: string) => s.toLowerCase().replace(/[֑-ׇ"'׳״]/g, "").trim();

export function areasDto(q = "") {
  const n = norm(q);
  const list = n ? cities.filter((c) => norm(c.name).includes(n) || c.slug.includes(n)) : cities;
  return {
    service_area: site.serviceArea,
    radius_km: site.serviceRadiusKm,
    total: list.length,
    areas: list.map((c) => ({
      slug: c.slug,
      city: c.name,
      approx_km_from_jerusalem: c.approxKmFromJerusalem,
      url: abs(`/areas/${c.slug}`),
      markdown_url: abs(`/areas/${c.slug}.md`),
    })),
  };
}

export function contactDto() {
  return {
    name: site.brand,
    description: site.shortDescription,
    url: site.domain,
    phone: site.phone.tel,
    phone_display: site.phone.display,
    phone_link: telLink(),
    whatsapp_display: site.whatsapp.display,
    whatsapp_url: whatsappLink(),
    service_area: site.serviceArea,
    contact_page: abs("/contact"),
    contact_form: "Human-only form on the contact page (protected by Turnstile). Agents should hand the user the WhatsApp or phone link instead of submitting on their behalf.",
    terms_and_privacy: abs("/terms"),
  };
}

export function siteSearch(q: string, limit = 10, type?: string) {
  const kinds: SearchDoc["kind"][] = ["article", "service", "area", "page"];
  const k = kinds.includes(type as SearchDoc["kind"]) ? (type as SearchDoc["kind"]) : undefined;
  return search(q, limit, k);
}

/* ------------------------------------------------------------------ */
/* MCP                                                                 */
/* ------------------------------------------------------------------ */

const resultsOut = {
  type: "object",
  properties: {
    query: { type: "string" },
    total: { type: "integer" },
    results: { type: "array", items: { type: "object", properties: { title: { type: "string" }, url: { type: "string" }, snippet: { type: "string" }, type: { type: "string" } } } },
  },
};

export const mcpTools = [
  {
    name: "search_site",
    title: "Search the site",
    description: `Search ${site.brand}'s Hebrew content: guides about matzevot (Jewish headstones), memorial types, service areas around Jerusalem and key pages. Use when the user asks about erecting a headstone, inscriptions, halacha, cemeteries or prices; returns titles, links and snippets.`,
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: { type: "string", description: "Keywords or a question, Hebrew works best (e.g. מצבה זוגית, כיתוב על מצבה)" },
        type: { type: "string", enum: ["article", "service", "area", "page"], description: "Optional filter" },
        limit: { type: "integer", minimum: 1, maximum: 50, default: 10 },
      },
    },
    outputSchema: resultsOut,
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "list_memorial_types",
    title: "List memorial types and indicative prices",
    description: 'List the headstone types the business builds (single, double, family, sanhedrin, granite, stone, designed, monument) with indicative "starting from" prices in ILS. Prices are indicative only; the exact quote is given on contact.',
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "list_service_areas",
    title: "List service areas",
    description: `List the cities and communities served (Jerusalem and up to about ${site.serviceRadiusKm} km around it). Use when the user asks whether the business works in their town.`,
    inputSchema: { type: "object", properties: { city: { type: "string", description: "Optional city name filter (Hebrew)" } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "get_contact_options",
    title: "Get contact options",
    description: "Phone, WhatsApp link and contact page. Use when the user wants a quote or to talk to the business. Never contact the business on the user's behalf without explicit consent.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

export const mcpServerInfo = { name: "matzva-co", title: `${site.brand} (read-only)`, version: API_VERSION };
export const mcpInstructions = `Read-only access to ${site.brand} (${site.domain}), a Jerusalem-area business that erects Jewish headstones (matzevot) according to halacha. Content is Hebrew. Use search_site to answer questions with links, list_memorial_types for types and indicative prices, list_service_areas for coverage, get_contact_options to help the user reach the business. No tool writes data or contacts anyone.`;

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

function runTool(name: string, args: Record<string, unknown>): unknown | null {
  switch (name) {
    case "search_site":
      return siteSearch(String(args.query ?? "").slice(0, 200), Number(args.limit ?? 10), args.type ? String(args.type) : undefined);
    case "list_memorial_types":
      return servicesDto();
    case "list_service_areas":
      return areasDto(String(args.city ?? "").slice(0, 100));
    case "get_contact_options":
      return contactDto();
  }
  return null;
}

export function mcpOne(r: Rpc): object | null {
  if (!r || typeof r !== "object" || typeof r.method !== "string") return { jsonrpc: "2.0", id: r?.id ?? null, error: { code: -32600, message: "Invalid Request" } };
  if (!("id" in r)) return null; // notification
  const id = r.id ?? null;
  const p = (r.params ?? {}) as Record<string, unknown>;
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id, result });
  const err = (code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });
  switch (r.method) {
    case "initialize": {
      const supported = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
      const want = String(p.protocolVersion ?? MCP_PROTOCOL);
      return ok({
        protocolVersion: supported.includes(want) ? want : MCP_PROTOCOL,
        capabilities: { tools: { listChanged: false } },
        serverInfo: mcpServerInfo,
        instructions: mcpInstructions,
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: mcpTools });
    case "resources/list":
      return ok({ resources: [] });
    case "resources/templates/list":
      return ok({ resourceTemplates: [] });
    case "prompts/list":
      return ok({ prompts: [] });
    case "tools/call": {
      const name = String(p.name ?? "");
      const res = runTool(name, (p.arguments ?? {}) as Record<string, unknown>);
      if (res === null) return err(-32602, `Unknown tool: ${name}`);
      return ok({ content: [{ type: "text", text: JSON.stringify(res) }], structuredContent: res, isError: false });
    }
  }
  return err(-32601, "Method not found");
}

export function mcpServerCard() {
  return {
    $schema: "https://static.modelcontextprotocol.io/schemas/mcp-server-card/v1.json",
    version: "1.0",
    protocolVersion: MCP_PROTOCOL,
    serverInfo: mcpServerInfo,
    name: mcpServerInfo.name,
    title: mcpServerInfo.title,
    description: `Read-only MCP server for ${site.brand}: search Hebrew guides about Jewish headstones, list memorial types with indicative prices, list service areas, get contact options. Public, no authentication.`,
    documentationUrl: abs("/developers"),
    websiteUrl: site.domain,
    transport: { type: "streamable-http", url: abs("/mcp"), endpoint: abs("/mcp") },
    remotes: [{ type: "streamable-http", url: abs("/mcp") }],
    capabilities: { tools: { listChanged: false } },
    authentication: { required: false, schemes: [] },
    instructions: mcpInstructions,
    tools: mcpTools,
  };
}

/* ------------------------------------------------------------------ */
/* A2A                                                                 */
/* ------------------------------------------------------------------ */

export function agentCard() {
  return {
    protocolVersion: "0.3.0",
    name: `${site.brand} site agent`,
    description: `Answers questions about erecting Jewish headstones (matzevot) in the Jerusalem area with links to ${site.brand}'s Hebrew pages, and gives contact options. Read-only: it never books work or contacts anyone.`,
    url: abs("/a2a"),
    preferredTransport: "JSONRPC",
    supportedInterfaces: [{ url: abs("/a2a"), protocolBinding: "JSONRPC", protocolVersion: "0.3.0", transport: "JSONRPC" }],
    additionalInterfaces: [{ url: abs("/a2a"), transport: "JSONRPC" }],
    version: API_VERSION,
    provider: { organization: site.brand, url: site.domain },
    documentationUrl: abs("/developers"),
    iconUrl: abs("/logo.svg"),
    capabilities: { streaming: false, pushNotifications: false, stateTransitionHistory: false },
    defaultInputModes: ["text/plain"],
    defaultOutputModes: ["text/plain", "application/json"],
    supportsAuthenticatedExtendedCard: false,
    skills: [
      {
        id: "site-search",
        name: "Headstone guide search",
        description: "Find pages about headstone types, inscriptions, halacha, cemeteries, prices and service areas. Send keywords or a question in Hebrew.",
        tags: ["matzeva", "headstone", "jerusalem", "מצבות"],
        examples: ["מצבה זוגית", "מה כותבים על מצבה", "מצבות בבית שמש"],
        inputModes: ["text/plain"],
        outputModes: ["text/plain", "application/json"],
      },
      {
        id: "contact-info",
        name: "Contact options",
        description: 'Phone and WhatsApp. Send a message containing "contact", "phone", "טלפון" or "צור קשר".',
        tags: ["contact"],
        examples: ["מה הטלפון?", "contact"],
        inputModes: ["text/plain"],
        outputModes: ["text/plain", "application/json"],
      },
    ],
  };
}

export function a2aReply(req: Rpc): object {
  const id = req?.id ?? null;
  const e = (code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });
  if (!req || typeof req.method !== "string") return e(-32600, "Invalid Request");
  if (req.method === "tasks/get" || req.method === "tasks/cancel") return e(-32001, "Task not found (this agent answers synchronously, no tasks are kept)");
  if (req.method !== "message/send") return e(-32601, "Method not found");
  const msg = ((req.params ?? {}) as { message?: { parts?: { text?: string }[]; contextId?: string } }).message ?? {};
  const text = (msg.parts ?? []).map((p) => (typeof p?.text === "string" ? p.text : "")).join(" ").trim().slice(0, 300);
  if (!text) return e(-32602, "Send a text part with the question or keywords");
  let reply: string;
  let data: unknown;
  if (/\b(contact|phone|whatsapp)\b|טלפון|צור קשר|וואטסאפ/i.test(text)) {
    const c = contactDto();
    data = c;
    reply = `${c.name}: phone ${c.phone_display}, WhatsApp ${c.whatsapp_url}. Contact page: ${c.contact_page}`;
  } else {
    const r = siteSearch(text, 6);
    data = r;
    reply = r.results.length
      ? `${r.total} results for ${echoText(text)}:\n` + r.results.map((a) => `- ${a.title}: ${a.url}`).join("\n")
      : `No pages matched ${echoText(text)}. Browse ${abs("/articles")} or call ${site.phone.display}.`;
  }
  return {
    jsonrpc: "2.0",
    id,
    result: {
      kind: "message",
      messageId: randomUUID(),
      contextId: typeof msg.contextId === "string" ? msg.contextId : randomUUID(),
      role: "agent",
      parts: [
        { kind: "text", text: reply },
        { kind: "data", data },
      ],
    },
  };
}

/* ------------------------------------------------------------------ */
/* Auth metadata (public API: anonymous, no credential needed)         */
/* ------------------------------------------------------------------ */

export function agentAuthBlock() {
  return {
    skill: abs("/auth.md"),
    register_uri: abs("/agent/identity"),
    claim_uri: abs("/agent/identity/claim"),
    identity_types_supported: ["anonymous"],
    anonymous: { credential_types_supported: ["none"], claim_uri: abs("/agent/identity/claim") },
  };
}

export function authServerMetadata() {
  return {
    issuer: site.domain,
    token_endpoint: abs("/oauth/token"),
    grant_types_supported: ["client_credentials"],
    response_types_supported: ["token"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: ["public:read"],
    service_documentation: abs("/auth.md"),
    agent_auth: agentAuthBlock(),
  };
}

export function protectedResourceMetadata() {
  return {
    resource: site.domain,
    resource_name: site.brand,
    authorization_servers: [site.domain],
    scopes_supported: ["public:read"],
    bearer_methods_supported: ["header"],
    resource_documentation: abs("/auth.md"),
  };
}

export function authMd() {
  const o = site.domain;
  const host = new URL(o).host;
  return [
    `# Auth.md: ${host}`,
    "",
    `How AI agents authenticate with ${site.brand}, a business that erects Jewish headstones (matzevot) in Jerusalem and the surrounding area.`,
    "",
    "## Audience",
    "",
    "AI agents and assistants helping a person who needs a headstone, has a question about inscriptions, halacha or cemeteries, wants a price indication, or wants to know whether the business serves their town.",
    "",
    "## Summary",
    "",
    "- Every agent endpoint here is **public and read-only**. No API key, token or registration is required.",
    "- Agents cannot book work, submit the contact form or send messages. Give the user the WhatsApp or phone link instead.",
    "",
    "## Registration (optional, anonymous)",
    "",
    "- Method: `anonymous`",
    `- Register: \`POST ${o}/agent/identity\` returns an \`agent_id\` with credential type \`none\`. Nothing is stored.`,
    `- Token: \`POST ${o}/oauth/token\` with \`grant_type=client_credentials\` returns a short-lived bearer token with scope \`public:read\`. It is accepted but never required.`,
    `- Claim: \`${o}/agent/identity/claim\`: anonymous identities hold no data, so there is nothing to claim.`,
    "",
    "## Public endpoints",
    "",
    `- Search: \`${o}/.well-known/search?q={query}\` (Markdown) and \`${o}/api/v1/search?q=\` (JSON)`,
    `- REST (versioned): \`${o}/api/v1/articles\`, \`${o}/api/v1/services\`, \`${o}/api/v1/areas\`, \`${o}/api/v1/contact\` (OpenAPI: ${o}/openapi.json)`,
    `- MCP (Streamable HTTP, JSON-RPC): \`${o}/mcp\`, server card \`${o}/.well-known/mcp/server-card.json\``,
    `- A2A: \`${o}/a2a\`, agent card \`${o}/.well-known/agent-card.json\``,
    `- Markdown: append \`.md\` to any page or send \`Accept: text/markdown\`; index at ${o}/llms.txt`,
    "",
    "## Metadata",
    "",
    `- Protected resource metadata: ${o}/.well-known/oauth-protected-resource`,
    `- Authorization server metadata: ${o}/.well-known/oauth-authorization-server`,
    `- Agent catalog: ${o}/.well-known/ard.json`,
    "",
    "```json",
    JSON.stringify({ agent_auth: agentAuthBlock() }, null, 2),
    "```",
    "",
    "## Rate limits and conduct",
    "",
    `60 requests per minute per IP (RateLimit-* headers). Identify your agent in the User-Agent header. Contact: ${site.phone.display}.`,
    "",
  ].join("\n");
}
