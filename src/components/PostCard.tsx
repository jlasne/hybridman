import Link from "next/link";
import { formatDate, postLabel } from "@/lib/format";
import type { PostMeta } from "@/lib/journal";

export default function PostCard({ post, featured = false }: { post: PostMeta; featured?: boolean }) {
  return (
    <Link className={`pcard ${featured ? "pcard--featured" : ""}`} href={`/letters/${post.slug}`}>
      <span className="pcard__art" aria-hidden="true">
        {post.cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.cover} alt="" loading="lazy" />
        )}
      </span>
      <span className="pcard__body">
        <span className="pcard__meta">
          <span className="pcard__cat">{postLabel(post)}</span>
          {formatDate(post.date)} · {post.readMinutes} min
        </span>
        <span className="pcard__title">{post.title}</span>
        <span className="pcard__desc">{post.description}</span>
        <span className="pcard__read">
          {featured ? "Read the latest" : "Read"} <span aria-hidden="true">→</span>
        </span>
      </span>
    </Link>
  );
}
