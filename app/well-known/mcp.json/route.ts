import { mcpServerCard } from "@/lib/agent-api";

export const dynamic = "force-static";

export function GET() {
  return Response.json(mcpServerCard(), { headers: { "cache-control": "public, max-age=3600, s-maxage=86400", "access-control-allow-origin": "*" } });
}
