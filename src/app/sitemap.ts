export const dynamic = "force-static";
import type { MetadataRoute } from "next";
import { getPosts } from "@/lib/journal";
import { RACES_CHECKED } from "@/lib/races";
import { CATEGORIES, getResources, resourceHref } from "@/lib/resources";

const BASE = "https://www.hybridman.app";
const day = (iso: string) => new Date(iso + "T00:00:00Z");
const newest = (dates: string[]) => day(dates.filter(Boolean).sort().at(-1) ?? RACES_CHECKED);

// Every public, indexable page with the date its content last changed.
// Left out on purpose: "/" and old paths (they redirect), /privacy and /terms (noindex while drafts).
export default function sitemap(): MetadataRoute.Sitemap {
  const posts = getPosts();
  const resources = getResources();
  const postDates = posts.map((p) => p.updated ?? p.date);

  const fixed: MetadataRoute.Sitemap = [
    { url: `${BASE}/letters`, lastModified: newest(postDates), changeFrequency: "daily", priority: 1 },
    { url: `${BASE}/resources`, lastModified: newest(resources.map((r) => r.updated)), changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE}/races`, lastModified: day(RACES_CHECKED), changeFrequency: "weekly", priority: 0.8 },
  ];
  const cats = CATEGORIES.map((c) => ({ c, list: resources.filter((r) => r.category === c.slug) }))
    .filter(({ list }) => list.length > 0)
    .map(({ c, list }) => ({ url: `${BASE}/resources/${c.slug}`, lastModified: newest(list.map((r) => r.updated)) }));
  const res = resources.map((r) => ({ url: `${BASE}${resourceHref(r)}`, lastModified: day(r.updated) }));
  const letters = posts.map((p) => ({ url: `${BASE}/letters/${p.slug}`, lastModified: day(p.updated ?? p.date) }));
  return [...fixed, ...cats, ...res, ...letters];
}
