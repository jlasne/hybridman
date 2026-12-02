import Link from "next/link";
import { formatDate, type PostMeta } from "@/lib/journal";

export default function PostCard({ post }: { post: PostMeta }) {
  return (
    <Link className="pcard" href={`/journal/${post.slug}`}>
      <span className="pcard__art" aria-hidden="true">
        <span className="pcard__cat">{post.category}</span>
      </span>
      <span className="pcard__body">
        <span className="pcard__title">{post.title}</span>
        <span className="pcard__desc">{post.description}</span>
        <span className="pcard__meta">
          {formatDate(post.date)} · {post.readMinutes} min read
        </span>
      </span>
    </Link>
  );
}
