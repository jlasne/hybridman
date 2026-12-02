import Link from "next/link";
import { categoryBySlug, resourceHref, type ResourceMeta } from "@/lib/resources";

export default function ResourceCard({ r }: { r: ResourceMeta }) {
  const cat = categoryBySlug(r.category);
  return (
    <Link className="rcard" href={resourceHref(r)}>
      <span className="rcard__top">
        <span className="rcard__cat">{cat?.name}</span>
      </span>
      <span className="rcard__title">{r.title}</span>
      <span className="rcard__desc">{r.description}</span>
      <span className="rcard__meta">{r.tool ? "Open the tool →" : `${r.readMinutes} min read →`}</span>
    </Link>
  );
}
