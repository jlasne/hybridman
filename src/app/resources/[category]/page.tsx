import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Interactions from "@/components/Interactions";
import ResourceCard from "@/components/ResourceCard";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import SplitsBand from "@/components/SplitsBand";
import { CATEGORIES, categoryBySlug, getResources } from "@/lib/resources";
import JsonLd from "@/components/JsonLd";
import { breadcrumbLd } from "@/lib/seo";

type Params = { category: string };

export function generateStaticParams() {
  return CATEGORIES.filter((c) => getResources(c.slug).length > 0).map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { category } = await params;
  const cat = categoryBySlug(category);
  if (!cat) return {};
  return { title: `${cat.name} for HYROX and hybrid racing`, description: cat.blurb, alternates: { canonical: `/resources/${cat.slug}` } };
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
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/letters" }, { name: "Guides & tools", path: "/resources" }, { name: cat.name, path: `/resources/${cat.slug}` }])} />
      <SiteHeader base="/" />
      <main id="main">
        <section className="phead phead--sm">
          <div className="phead__inner">
            <Link className="post__back link" href="/resources" data-hero-intro>← Guides &amp; tools</Link>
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
        <SplitsBand />
      </main>
      <SiteFooter base="/" />
    </>
  );
}
