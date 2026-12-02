import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Interactions from "@/components/Interactions";
import ResourceCard from "@/components/ResourceCard";
import SignupForm from "@/components/SignupForm";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import ToolEmbed from "@/components/tools/ToolEmbed";
import { formatDate } from "@/lib/journal";
import { categoryBySlug, getResource, getResources } from "@/lib/resources";

type Params = { category: string; slug: string };

export function generateStaticParams() {
  return getResources().map((r) => ({ category: r.category, slug: r.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { category, slug } = await params;
  const r = getResource(category, slug);
  if (!r) return {};
  return { title: r.title, description: r.description, alternates: { canonical: `/resources/${r.category}/${r.slug}` } };
}

export default async function ResourcePage({ params }: { params: Promise<Params> }) {
  const { category, slug } = await params;
  const r = getResource(category, slug);
  const cat = categoryBySlug(category);
  if (!r || !cat) notFound();
  const more = getResources().filter((x) => !(x.category === r.category && x.slug === r.slug)).slice(0, 3);

  return (
    <>
      <Interactions />
      <SiteHeader base="/" />
      <main id="main">
        <article className={`post ${r.tool ? "post--tool" : ""}`}>
          <header className="post__head">
            <Link className="post__back link" href={`/resources/${cat.slug}`} data-hero-intro>
              ← {cat.name}
            </Link>
            <h1 className="post__title" data-hero-intro>{r.title}</h1>
            <p className="post__desc" data-hero-intro>{r.description}</p>
            <p className="post__meta" data-hero-intro>
              Updated {formatDate(r.updated)} · {r.readMinutes} min read
            </p>
            <span className="grad-rule" aria-hidden="true" />
          </header>

          {r.tool && (
            <div className="post__tool" data-hero-intro>
              <ToolEmbed id={r.tool} />
            </div>
          )}

          <div className="prose" dangerouslySetInnerHTML={{ __html: r.html }} />

          <aside className="post__cta" aria-label="Get the newsletter">
            <p className="serif accent">Free newsletter</p>
            <p className="post__cta-title">One training rule, the next races and the best articles of the week. Twice a week.</p>
            <SignupForm source="splits" />
          </aside>
        </article>

        {more.length > 0 && (
          <section className="rlist rlist--more" aria-labelledby="more-title">
            <h2 className="rlist__title" id="more-title" data-reveal>More guides &amp; tools</h2>
            <ul className="rgrid">
              {more.map((m) => (
                <li key={m.category + m.slug} data-reveal>
                  <ResourceCard r={m} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <SiteFooter base="/" />
    </>
  );
}
