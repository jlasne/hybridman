import type { NextConfig } from "next";

// The site is built as plain files (out/) and served by Cloudflare.
// Redirects, rewrites and headers live in vercel.json, the single source:
// scripts/cf-routes.mjs turns them into Cloudflare's _redirects and _headers at each build,
// and worker/index.js reads the rewrites (PostHog proxy on /ingest).
const nextConfig: NextConfig = {
  output: "export",
  // Keep PostHog calls that end in / (e.g. /ingest/e/) from being redirected on Vercel
  skipTrailingSlashRedirect: true,
};

export default nextConfig;
