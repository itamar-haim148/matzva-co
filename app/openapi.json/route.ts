import { cacheHeaders, openApi } from "@/lib/agent";

export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify(openApi(), null, 2), {
    headers: { ...cacheHeaders, "content-type": "application/openapi+json", "access-control-allow-origin": "*" },
  });
}
