import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Old names, kept working for anyone who saved a link
  async redirects() {
    return [
      { source: "/journal", destination: "/articles", permanent: true },
      { source: "/journal/:slug", destination: "/articles/:slug", permanent: true },
      { source: "/splits", destination: "/articles#newsletter", permanent: true },
      { source: "/newsletter", destination: "/articles#newsletter", permanent: true },
      // About pages live on Diogo's coaching site
      { source: "/diogo", destination: "https://www.physiquebydiogo.com/#coach", permanent: true },
      { source: "/about", destination: "https://www.physiquebydiogo.com/#coach", permanent: true },
    ];
  },
};

export default nextConfig;
