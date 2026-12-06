import { site } from "@/site.config";

export const dynamic = "force-static";

export function GET() {
  return Response.json(
    { protocol_version: "0.1", organization: { name: site.brand, domain: new URL(site.domain).host }, web: {} },
    { headers: { "cache-control": "public, max-age=3600, s-maxage=86400", "access-control-allow-origin": "*" } },
  );
}
