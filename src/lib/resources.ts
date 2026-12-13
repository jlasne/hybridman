import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { marked } from "marked";
import { enhanceHtml, parseExtras, type Extras } from "./extras";

// Resources live as Markdown files in /content/resources/<category>/<slug>.md.
// A page can embed an interactive tool with `tool: <id>` in its frontmatter.
const ROOT = path.join(process.cwd(), "content", "resources");

export const CATEGORIES = [
  {
    slug: "tools",
    name: "Free tools",
    blurb: "Calculators and planners for race day. Answers in seconds, nothing saved.",
  },
  {
    slug: "side-by-side",
    name: "Comparisons",
    blurb: "Races, divisions and formats compared, so you can pick with the facts in front of you.",
  },
  {
    slug: "stations",
    name: "HYROX stations",
    blurb: "Every HYROX station explained: distance, weight, standard and the mistakes that cost time.",
  },
  {
    slug: "made-for-you",
    name: "Beginner guides",
    blurb: "Start here: your first race, and how to add running or lifting to your training.",
  },
  {
    slug: "plans",
    name: "Training plans",
    blurb: "Week-by-week training plans by goal time.",
  },
] as const;

export type CategorySlug = (typeof CATEGORIES)[number]["slug"];

export type ResourceMeta = {
  category: CategorySlug;
  slug: string;
  title: string;
  description: string;
  updated: string; // ISO
  tool: string | null;
  cover: string | null; // photo cover, /covers/<slug>.jpg (node scripts/cover.mjs)
  readMinutes: number;
  order: number;
};
export type Resource = ResourceMeta & { html: string; extras: Extras };

export function categoryBySlug(slug: string) {
  return CATEGORIES.find((c) => c.slug === slug) ?? null;
}

function read(category: CategorySlug, file: string): Resource {
  const raw = fs.readFileSync(path.join(ROOT, category, file), "utf8");
  const { data, content } = matter(raw);
  const words = content.split(/\s+/).filter(Boolean).length;
  return {
    category,
    slug: file.replace(/\.md$/, ""),
    title: String(data.title ?? file),
    description: String(data.description ?? ""),
    updated: String(data.updated ?? data.date ?? ""),
    tool: data.tool ? String(data.tool) : null,
    cover: data.cover ? String(data.cover) : null,
    readMinutes: Math.max(1, Math.round(words / 200)),
    order: Number(data.order ?? 99),
    extras: parseExtras(data),
    html: enhanceHtml(marked.parse(content, { async: false }) as string),
  };
}

export function getResources(category?: CategorySlug): ResourceMeta[] {
  const cats = category ? [category] : CATEGORIES.map((c) => c.slug);
  const out: ResourceMeta[] = [];
  for (const c of cats) {
    const dir = path.join(ROOT, c);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".md"))) {
      const { html: _h, extras: _x, ...meta } = read(c, f);
      void _h;
      void _x;
      out.push(meta);
    }
  }
  return out.sort((a, b) => a.order - b.order || b.updated.localeCompare(a.updated));
}

export function getResource(category: string, slug: string): Resource | null {
  const cat = categoryBySlug(category);
  if (!cat || !/^[a-z0-9-]+$/.test(slug)) return null;
  const file = path.join(ROOT, cat.slug, `${slug}.md`);
  if (!fs.existsSync(file)) return null;
  return read(cat.slug, `${slug}.md`);
}

export function resourceHref(r: Pick<ResourceMeta, "category" | "slug">) {
  return `/resources/${r.category}/${r.slug}`;
}
