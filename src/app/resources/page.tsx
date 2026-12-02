import type { Metadata } from "next";
import Link from "next/link";
import Interactions from "@/components/Interactions";
import ResourceCard from "@/components/ResourceCard";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import SplitsBand from "@/components/SplitsBand";
import { CATEGORIES, getResources } from "@/lib/resources";

export const metadata: Metadata = {
  title: "Guides and free tools for HYROX and hybrid racing",
  alternates: { canonical: "/resources" },
  description:
    "Free tools, race comparisons, the HYROX station library and guides for your situation. Everything you need before your next hybrid race.",
};

export default function ResourcesHub() {
  const all = getResources();
  const cats = CATEGORIES.map((c) => ({ ...c, count: all.filter((r) => r.category === c.slug).length })).filter((c) => c.count > 0);

  return (
    <>
      <Interactions />
      <SiteHeader base="/" />
      <main id="main">
        <section className="phead">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="app__glow" src="/img/glow.webp" alt="" aria-hidden="true" />
          <div className="phead__inner">
            <p className="serif accent" data-hero-intro>Guides &amp; tools</p>
            <h1 className="big phead__title" data-hero-intro>Everything before race day</h1>
            <p className="phead__lede" data-hero-intro>
              Free tools, race comparisons, every HYROX station explained and guides for beginners.
            </p>
          </div>
        </section>

        <nav className="rhub" aria-label="Jump to a category">
          <ul className="rhub__jump">
            {cats.map((c) => (
              <li key={c.slug}>
                <a className="rjump" href={`#${c.slug}`}>
                  {c.name} <span>{c.count}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {cats.map((c) => (
          <section key={c.slug} className="rsec" id={c.slug} aria-labelledby={`${c.slug}-title`}>
            <div className="rsec__head">
              <div>
                <h2 className="rsec__title" id={`${c.slug}-title`} data-reveal>{c.name}</h2>
                <p className="rsec__blurb" data-reveal>{c.blurb}</p>
              </div>
              <Link className="link" href={`/resources/${c.slug}`} data-reveal>
                All {c.name.toLowerCase()} →
              </Link>
            </div>
            <ul className="rgrid">
              {all
                .filter((r) => r.category === c.slug)
                .map((r) => (
                  <li key={r.slug} data-reveal>
                    <ResourceCard r={r} />
                  </li>
                ))}
            </ul>
          </section>
        ))}

        <SplitsBand />
      </main>
      <SiteFooter base="/" />
    </>
  );
}
