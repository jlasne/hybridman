import Link from "next/link";
import type { Linkable } from "@/lib/linker";

/** "Next:" line at the end of a page, healthclass style. */
export function NextLine({ page }: { page: Linkable | undefined }) {
  if (!page) return null;
  return (
    <p className="xnext">
      <span>Next:</span> <Link href={page.path}>{page.title}</Link>
    </p>
  );
}

/** Related pages at the bottom: articles, guides and tools mixed by topic. */
export default function ReadNext({ pages, title = "Keep reading" }: { pages: Linkable[]; title?: string }) {
  if (!pages.length) return null;
  return (
    <section className="rnext" aria-labelledby="rnext-title">
      <h2 className="rnext__title" id="rnext-title" data-reveal>{title}</h2>
      <ul className="rnext__list">
        {pages.map((p) => (
          <li key={p.path} data-reveal>
            <Link href={p.path} className="rnext__item">
              <span className="rnext__kind">{p.kind}</span>
              <span className="rnext__name">{p.title}</span>
              <span className="rnext__desc">{p.description}</span>
              <span className="rnext__arrow" aria-hidden="true">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
