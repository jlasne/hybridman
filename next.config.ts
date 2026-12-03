import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Old names, kept working for anyone who saved a link
  async redirects() {
    return [
      { source: "/", destination: "/letters", permanent: false },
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
