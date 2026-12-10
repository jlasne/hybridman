import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PostHog analytics goes through our own domain, so ad blockers don't drop it
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [
      { source: "/ingest/static/:path*", destination: "https://eu-assets.i.posthog.com/static/:path*" },
      { source: "/ingest/:path*", destination: "https://eu.i.posthog.com/:path*" },
    ];
  },
  // Old names, kept working for anyone who saved a link
  async redirects() {
    return [
      { source: "/", destination: "/letters", permanent: true },
      { source: "/articles", destination: "/letters", permanent: true },
      { source: "/articles/:slug", destination: "/letters/:slug", permanent: true },
      { source: "/journal", destination: "/letters", permanent: true },
      { source: "/journal/:slug", destination: "/letters/:slug", permanent: true },
      { source: "/splits", destination: "/letters#newsletter", permanent: true },
      { source: "/newsletter", destination: "/letters#newsletter", permanent: true },
      // About pages live on Diogo's coaching site
      { source: "/diogo", destination: "https://www.physiquebydiogo.com/#coach", permanent: true },
      { source: "/about", destination: "https://www.physiquebydiogo.com/#coach", permanent: true },
    ];
  },
};

export default nextConfig;
