import { apiError, preflight } from "@/lib/agent-api";

export const dynamic = "force-dynamic";

export const GET = () => apiError(404, "not_found", "Unknown API route. See /openapi.json.");
export const POST = () => apiError(405, "method_not_allowed", "This API is read-only. See /openapi.json.", { allow: "GET, OPTIONS" });
export const OPTIONS = preflight;
