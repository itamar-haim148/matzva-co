import { NextResponse, type NextRequest } from "next/server";
import { SHABBAT_CLOSED_MSG_HE, shabbatWindow } from "@/lib/shabbat";

/** Routes that are not HTML pages (no markdown twin, no discovery Link headers). */
const NON_PAGE = /^\/(api|md|well-known|\.well-known|mcp|a2a|oauth|agent|auth-md)(\/|$)|\.[a-z0-9]+$/i;

const LINKS = [
  `</llms.txt>; rel="describedby"; type="text/plain"`,
  `</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"`,
  `</openapi.json>; rel="service-desc"; type="application/openapi+json"`,
  `</developers>; rel="service-doc"; type="text/html"`,
  `</.well-known/ard.json>; rel="ard"; type="application/ai-catalog+json"`,
  `</.well-known/agent-skills/index.json>; rel="agent-skills"; type="application/json"`,
].join(", ");

/**
 * 1. Shabbat / Yom Tov gate (hard server layer): reject Server Action POSTs (the
 *    lead form) with 423 while closed. Page GETs are never blocked (pages stay 200).
 *    Kill: SHABBAT_GATE=0. Test: SHABBAT_FORCE=closed|open.
 * 2. Markdown for agents: `Accept: text/markdown` on a page is rewritten to its
 *    markdown twin (/md/...), same URL, `Vary: Accept`. Pages also get discovery
 *    Link headers.
 */
export function proxy(req: NextRequest) {
  if (req.method === "POST" && req.headers.has("next-action")) {
    const w = shabbatWindow();
    if (w) {
      return NextResponse.json(
        { ok: false, closed: true, message: SHABBAT_CLOSED_MSG_HE, reopen: w[1] },
        { status: 423, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  const { pathname } = req.nextUrl;
  if (req.method !== "GET" && req.method !== "HEAD") return NextResponse.next();
  if (NON_PAGE.test(pathname)) return NextResponse.next();

  const clean = pathname.replace(/\/+$/, "");
  const mdPath = clean === "" ? "/index.md" : `${clean}.md`;
  const wantsMd = /text\/markdown/i.test(req.headers.get("accept") ?? "");
  let res: NextResponse;
  if (wantsMd) {
    const reqHeaders = new Headers(req.headers);
    // Negotiated markdown shares the HTML URL: the md route marks it private/no-store.
    reqHeaders.set("x-md-negotiated", "1");
    res = NextResponse.rewrite(new URL(`/md${clean}`, req.url), { request: { headers: reqHeaders } });
  } else {
    res = NextResponse.next();
  }
  // Keep Next's own RSC vary keys (HTML vs RSC payload on the same URL) and add Accept.
  res.headers.set("Vary", "Accept, rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch");
  res.headers.set("Link", `<${mdPath}>; rel="alternate"; type="text/markdown", ${LINKS}`);
  return res;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|images/|favicon.ico).*)",
      missing: [{ type: "header", key: "next-router-prefetch" }],
    },
  ],
};
