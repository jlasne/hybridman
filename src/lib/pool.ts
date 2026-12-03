import { getPost, getPosts } from "./journal";
import { categoryBySlug, getResource, getResources, resourceHref } from "./resources";
import type { Linkable } from "./linker";

/** Every article and guide, in one list, for related links. */
export function allPages(): Linkable[] {
  const posts = getPosts().map((p) => ({
    path: `/articles/${p.slug}`,
    title: p.title,
    description: p.description,
    kind: "Article",
    category: p.category,
    keywords: getPost(p.slug)?.extras.keywords ?? [],
  }));
  const res = getResources().map((r) => ({
    path: resourceHref(r),
    title: r.title,
    description: r.description,
    kind: categoryBySlug(r.category)?.name ?? "Guide",
    category: r.category,
    keywords: getResource(r.category, r.slug)?.extras.keywords ?? [],
  }));
  return [...posts, ...res];
}
