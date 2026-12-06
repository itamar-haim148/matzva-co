import { abs, apiError, json, MCP_PROTOCOL, mcpOne, preflight, rateLimitHeaders } from "@/lib/agent-api";
import { readCapped } from "@/lib/read-capped";

export const dynamic = "force-dynamic";

export function GET() {
  return json(
    {
      error: { code: "method_not_allowed", message: "This MCP endpoint uses Streamable HTTP with POST (JSON-RPC 2.0). No SSE stream is offered.", status: 405 },
      server_card: abs("/.well-known/mcp/server-card.json"),
    },
    405,
    { allow: "POST, OPTIONS", "cache-control": "no-store" },
  );
}

export async function POST(req: Request) {
  const rl = rateLimitHeaders(req);
  if (!rl.ok) return apiError(429, "rate_limited", "Too many requests.", rl.headers);
  const raw = await readCapped(req, 20_000);
  if (raw === null) return apiError(413, "too_large", "Body too large (max 20 KB).", rl.headers);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400, { "cache-control": "no-store", ...rl.headers });
  }
  const batch = Array.isArray(body);
  const items = (batch ? body : [body]) as Parameters<typeof mcpOne>[0][];
  if (items.length === 0 || items.length > 20)
    return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request: batch must hold 1-20 messages" } }, 400, { "cache-control": "no-store", ...rl.headers });
  const out = items.map(mcpOne).filter((x) => x !== null);
  if (!out.length) return new Response(null, { status: 202, headers: rl.headers });
  return json(batch ? out : out[0], 200, { "cache-control": "no-store", "mcp-protocol-version": MCP_PROTOCOL, ...rl.headers });
}

export const DELETE = () => new Response(null, { status: 405, headers: { allow: "POST, OPTIONS" } });
export const OPTIONS = preflight;
