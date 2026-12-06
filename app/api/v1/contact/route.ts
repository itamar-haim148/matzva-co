import { contactDto, guarded, json, preflight, READ_CACHE } from "@/lib/agent-api";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return guarded(req, () => json(contactDto(), 200, READ_CACHE));
}
export const OPTIONS = preflight;
