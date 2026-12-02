import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Interactions from "@/components/Interactions";
import ResourceCard from "@/components/ResourceCard";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import SplitsBand from "@/components/SplitsBand";
import { CATEGORIES, categoryBySlug, getResources } from "@/lib/resources";

type Params = { category: string };

export function generateStaticParams() {
  return CATEGORIES.filter((c) => getResources(c.slug).length > 0).map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { category } = await params;
  const cat = categoryBySlug(category);
  if (!cat) return {};
  return { title: `${cat.name} · Hybridman Resources`, description: cat.blurb };
}

export default async function CategoryPage({ params }: { params: Promise<Params> }) {
  const { category } = await params;
  const cat = categoryBySlug(category);
  if (!cat) notFound();
  const list = getResources(cat.slug);
  if (!list.length) notFound();

  return (
    <>
      <Interactions />
      <SiteHeader base="/" />
      <main id="main">
        <section className="phead phead--sm">
          <div className="phead__inner">
            <Link className="post__back link" href="/resources" data-hero-intro>← Resources</Link>
            <h1 className="big phead__title" data-hero-intro>{cat.name}</h1>
            <p className="phead__lede" data-hero-intro>{cat.blurb}</p>
          </div>
        </section>
        <section className="rlist" aria-label={cat.name}>
          <ul className="rgrid">
            {list.map((r) => (
              <li key={r.slug} data-reveal>
                <ResourceCard r={r} />
              </li>
            ))}
          </ul>
        </section>
        <SplitsBand title="Get The Splits" eyebrow="2 emails a week" text="New guides, the next races and one training rule, twice a week." />
      </main>
      <SiteFooter base="/" />
    </>
  );
}
