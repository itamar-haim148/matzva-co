import { guarded, json, preflight, READ_CACHE, servicesDto } from "@/lib/agent-api";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return guarded(req, () => json(servicesDto(), 200, READ_CACHE));
}
export const OPTIONS = preflight;
