import type { MetadataRoute } from "next";
import { getPosts } from "@/lib/journal";
import { CATEGORIES, getResources, resourceHref } from "@/lib/resources";

const BASE = "https://www.hybridman.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const postList = getPosts();
  const newest = postList.length
    ? new Date(Math.max(...postList.map((p) => new Date((p.updated ?? p.date) + "T00:00:00Z").getTime())))
    : now;
  const fixed = ["/letters", "/resources", "/races"].map((p) => ({
    url: `${BASE}${p}`,
    lastModified: p === "/letters" ? newest : now,
    changeFrequency: p === "/letters" || p === "/races" ? ("daily" as const) : ("weekly" as const),
    priority: p === "/letters" ? 1 : 0.8,
  }));
  const cats = CATEGORIES.filter((c) => getResources(c.slug).length > 0).map((c) => ({
    url: `${BASE}/resources/${c.slug}`,
    lastModified: now,
  }));
  const res = getResources().map((r) => ({ url: `${BASE}${resourceHref(r)}`, lastModified: new Date(r.updated + "T00:00:00Z") }));
  const posts = postList.map((p) => ({ url: `${BASE}/letters/${p.slug}`, lastModified: new Date((p.updated ?? p.date) + "T00:00:00Z") }));
  return [...fixed, ...cats, ...res, ...posts];
}
