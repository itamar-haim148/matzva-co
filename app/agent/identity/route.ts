import { randomUUID } from "node:crypto";
import { abs, apiError, json, preflight } from "@/lib/agent-api";

export const dynamic = "force-dynamic";

export function POST() {
  return json(
    {
      agent_id: `anon-${randomUUID()}`,
      identity_type: "anonymous",
      credential: { type: "none" },
      scopes: ["public:read"],
      expires_in: null,
      claim_uri: abs("/agent/identity/claim"),
      usage: "No credential is needed: every agent endpoint here is public and read-only. Nothing is stored about this identity.",
      endpoints: { mcp: abs("/mcp"), a2a: abs("/a2a"), openapi: abs("/openapi.json"), search: abs("/.well-known/search") },
    },
    201,
    { "cache-control": "no-store" },
  );
}
export const GET = () => apiError(405, "method_not_allowed", "POST to register an anonymous agent identity. See /auth.md.", { allow: "POST, OPTIONS" });
export const OPTIONS = preflight;
