import Link from "next/link";
import { categoryBySlug, resourceHref, type ResourceMeta } from "@/lib/resources";
import { formatDate } from "@/lib/journal";

export default function ResourceCard({ r }: { r: ResourceMeta }) {
  const cat = categoryBySlug(r.category);
  return (
    <Link className="rcard" href={resourceHref(r)}>
      <span className="rcard__top">
        <span className="rcard__cat">{cat?.name}</span>
        {r.tool && <span className="rcard__tool">Interactive</span>}
      </span>
      <span className="rcard__title">{r.title}</span>
      <span className="rcard__desc">{r.description}</span>
      <span className="rcard__meta">
        Updated {formatDate(r.updated)} · {r.readMinutes} min read
      </span>
    </Link>
  );
}
