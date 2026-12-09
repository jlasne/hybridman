import type { Metadata } from "next";
import Link from "next/link";
import Interactions from "@/components/Interactions";
import ResourceCard from "@/components/ResourceCard";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import PageFaq from "@/components/PageFaq";
import SplitsBand from "@/components/SplitsBand";
import { CATEGORIES, getResources } from "@/lib/resources";
import JsonLd from "@/components/JsonLd";
import { breadcrumbLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Guides and free tools for HYROX and hybrid racing",
  alternates: { canonical: "/resources" },
  description:
    "Free tools, race comparisons, the HYROX station library and guides for your situation. Everything you need before your next hybrid race.",
};

const FAQ = [
  { q: "What are the 8 HYROX stations?", a: "SkiErg, sled push, sled pull, burpee broad jumps, rowing, farmers carry, sandbag lunges and wall balls. You run 1 km before each one." },
  { q: "What weights does HYROX use?", a: "It depends on your division. Men Open pushes a 152 kg sled, Women Open 102 kg. The full table by division is in our HYROX weights guide." },
  { q: "Are the tools free?", a: "Yes. The pace calculator, the weights table and the race countdown are free, with no sign-up." },
  { q: "Where should a beginner start?", a: "Read your first HYROX in 12 weeks, then learn the 8 stations. If you lift more than you run, start with running for lifters." },
  { q: "HYROX, ATHX or DEKA: which race is for me?", a: "Runners: HYROX or DEKA FIT. Lifters: DEKA STRONG or DEKA MILE. The side-by-side table shows running distance and format for each." },
];

export default function ResourcesHub() {
  const all = getResources();
  const cats = CATEGORIES.map((c) => ({ ...c, count: all.filter((r) => r.category === c.slug).length })).filter((c) => c.count > 0);

  return (
    <>
      <Interactions />
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/letters" }, { name: "Guides & tools", path: "/resources" }])} />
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

        <PageFaq items={FAQ} />
        <SplitsBand />
      </main>
      <SiteFooter base="/" />
    </>
  );
}
