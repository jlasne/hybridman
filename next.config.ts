import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Old names, kept working for anyone who saved a link
  async redirects() {
    return [
      { source: "/journal", destination: "/articles", permanent: true },
      { source: "/journal/:slug", destination: "/articles/:slug", permanent: true },
      { source: "/splits", destination: "/newsletter", permanent: true },
    ];
  },
};

export default nextConfig;
