import { apiCatalog, cacheHeaders } from "@/lib/agent";

export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify(apiCatalog(), null, 2), { headers: { ...cacheHeaders, "content-type": "application/linkset+json" } });
}
