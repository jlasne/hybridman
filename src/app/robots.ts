export const dynamic = "force-static";
import type { MetadataRoute } from "next";

// Search engines and AI answer tools are welcome: being quoted by them is part of the plan.
const AI_BOTS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "PerplexityBot", "Google-Extended", "Applebot-Extended", "Bingbot"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/api/", "/ingest/"] },
      ...AI_BOTS.map((userAgent) => ({ userAgent, allow: "/", disallow: ["/api/", "/ingest/"] })),
    ],
    sitemap: "https://www.hybridman.app/sitemap.xml",
  };
}
