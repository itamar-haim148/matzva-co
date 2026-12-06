import { abs, json } from "@/lib/agent-api";

export const dynamic = "force-dynamic";

const claim = () => json({ claimable: false, explanation: "Anonymous agent identities carry no data or permissions, so there is nothing to claim.", docs: abs("/auth.md") });
export const GET = claim;
export const POST = claim;
