import { areasDto, guarded, json, preflight, READ_CACHE } from "@/lib/agent-api";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return guarded(req, () => json(areasDto(new URL(req.url).searchParams.get("city") ?? ""), 200, READ_CACHE));
}
export const OPTIONS = preflight;
