import { agentSkillsIndex } from "@/lib/agent";

export const dynamic = "force-static";

export function GET() {
  return Response.json(agentSkillsIndex(), { headers: { "cache-control": "public, max-age=3600, s-maxage=86400", "access-control-allow-origin": "*" } });
}
