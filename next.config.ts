import type { NextConfig } from "next";

const securityHeaders = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
];

const nextConfig: NextConfig = {
  // Standalone build for small, self-contained Docker images (Coolify).
  output: "standalone",
  // Don't advertise the framework.
  poweredByHeader: false,
  // Inline the (small) CSS into the HTML: removes the render-blocking stylesheet round trips.
  experimental: { inlineCss: true },
  // Gallery photos are served pre-sized (scripts/gallery-variants.mjs) instead of the on-demand optimizer.
  images: { loader: "custom", loaderFile: "./lib/image-loader.ts" },
  async rewrites() {
    return {
      beforeFiles: [
        // Agent discovery files live in app/well-known (dot-folders are not routable).
        { source: "/.well-known/:path*", destination: "/well-known/:path*" },
        // Markdown twins of every page.
        { source: "/auth.md", destination: "/auth-md" },
        { source: "/index.md", destination: "/md" },
        { source: "/:path((?!_next/|api/|md/|\\.well-known/|well-known/|auth\\.md$).+)\\.md", destination: "/md/:path" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: "/:p(mcp|a2a|oauth/token|agent/identity|agent/identity/claim)",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
    ];
  },
};

export default nextConfig;
