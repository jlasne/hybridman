import type { MetadataRoute } from "next";
import { getPosts } from "@/lib/journal";
import { CATEGORIES, getResources, resourceHref } from "@/lib/resources";

const BASE = "https://www.hybridman.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const fixed = ["/", "/articles", "/resources", "/races", "/newsletter", "/diogo"].map((p) => ({
    url: `${BASE}${p}`,
    lastModified: now,
    changeFrequency: p === "/" || p === "/articles" || p === "/races" ? ("daily" as const) : ("weekly" as const),
    priority: p === "/" ? 1 : 0.8,
  }));
  const cats = CATEGORIES.filter((c) => getResources(c.slug).length > 0).map((c) => ({
    url: `${BASE}/resources/${c.slug}`,
    lastModified: now,
  }));
  const res = getResources().map((r) => ({ url: `${BASE}${resourceHref(r)}`, lastModified: new Date(r.updated + "T00:00:00Z") }));
  const posts = getPosts().map((p) => ({ url: `${BASE}/articles/${p.slug}`, lastModified: new Date((p.updated ?? p.date) + "T00:00:00Z") }));
  return [...fixed, ...cats, ...res, ...posts];
}
