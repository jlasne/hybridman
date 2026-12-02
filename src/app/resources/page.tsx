import type { Metadata } from "next";
import Link from "next/link";
import Interactions from "@/components/Interactions";
import ResourceCard from "@/components/ResourceCard";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import SplitsBand from "@/components/SplitsBand";
import { CATEGORIES, getResources } from "@/lib/resources";

export const metadata: Metadata = {
  title: "Resources for HYROX and hybrid racing · Hybridman",
  description:
    "Free tools, race comparisons, the HYROX station library and guides for your situation. Everything you need before your next hybrid race.",
};

export default function ResourcesHub() {
  const all = getResources();
  const cats = CATEGORIES.map((c) => ({ ...c, count: all.filter((r) => r.category === c.slug).length })).filter((c) => c.count > 0);
  const newest = [...all].sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 9);

  return (
    <>
      <Interactions />
      <SiteHeader base="/" />
      <main id="main">
        <section className="phead">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="app__glow" src="/img/glow.webp" alt="" aria-hidden="true" />
          <div className="phead__inner">
            <p className="serif accent" data-hero-intro>Resources</p>
            <h1 className="big phead__title" data-hero-intro>Everything before race day</h1>
            <p className="phead__lede" data-hero-intro>
              Free tools, races side by side, every HYROX station explained and guides for your situation.
            </p>
          </div>
        </section>

        <section className="rhub" aria-label="Categories">
          <ul className="rhub__cats">
            {cats.map((c) => (
              <li key={c.slug} data-reveal>
                <Link className="rcat" href={`/resources/${c.slug}`}>
                  <span className="rcat__name">{c.name}</span>
                  <span className="rcat__count">{c.count} {c.count === 1 ? "page" : "pages"}</span>
                  <span className="rcat__blurb">{c.blurb}</span>
                  <span className="rcat__go" aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="rlist" aria-labelledby="newest-title">
          <h2 className="rlist__title" id="newest-title" data-reveal>Newest pages</h2>
          <ul className="rgrid">
            {newest.map((r) => (
              <li key={r.category + r.slug} data-reveal>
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
