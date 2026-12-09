import { getPosts } from "@/lib/journal";
import { CATEGORIES, getResources, resourceHref } from "@/lib/resources";
import { SITE } from "@/lib/seo";

// llms.txt: a plain-text map of the site for AI answer tools (ChatGPT, Claude, Perplexity...).
export const dynamic = "force-static";

export function GET() {
  const lines: string[] = [
    "# Hybridman",
    "",
    "> The home of hybrid racing and training. Guides, free tools and race calendars for HYROX, ATHX, DEKA and every hybrid race. Founded by Diogo, hybrid coach and creator of the PHYSIQUE Hybrid Method®.",
    "",
    "Facts on race formats, weights and dates come from the official race organizers and each page lists its sources.",
    "",
    "## Key pages",
    `- [Race calendar](${SITE}/races): upcoming HYROX, ATHX and DEKA races in the US and Europe`,
    `- [Letters](${SITE}/letters): every training letter, plus the free newsletter (2 emails a week)`,
    `- [Guides and tools](${SITE}/resources): free calculators, race comparisons and beginner guides`,
    "- [About Diogo](https://www.physiquebydiogo.com/#coach): the coach behind Hybridman",
    "",
  ];
  for (const c of CATEGORIES) {
    const items = getResources(c.slug);
    if (!items.length) continue;
    lines.push(`## ${c.name}`, ...items.map((r) => `- [${r.title}](${SITE}${resourceHref(r)}): ${r.description}`), "");
  }
  lines.push("## Letters", ...getPosts().map((p) => `- [${p.title}](${SITE}/letters/${p.slug}): ${p.description}`), "");
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
