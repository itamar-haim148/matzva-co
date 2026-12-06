import { cacheHeaders, skillMd, skillName } from "@/lib/agent";

export const dynamicParams = false;
export const generateStaticParams = () => [{ name: skillName }];

export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  if (name !== skillName) return new Response("Not found", { status: 404 });
  return new Response(skillMd(), { headers: { ...cacheHeaders, "content-type": "text/markdown; charset=utf-8" } });
}
