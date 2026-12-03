import type { Metadata } from "next";
import Link from "next/link";
import Interactions from "@/components/Interactions";
import PageFaq from "@/components/PageFaq";
import PostCard from "@/components/PostCard";
import ResourceCard from "@/components/ResourceCard";
import SignupForm from "@/components/SignupForm";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { formatDate, getPost, getPosts } from "@/lib/journal";
import { getResource, getResources, type ResourceMeta } from "@/lib/resources";

export const metadata: Metadata = {
  title: { absolute: "Hybridman letters: HYROX and hybrid training, backed by science" },
  description:
    "1 letter a day on HYROX and hybrid training, built on official race data and peer-reviewed studies. Get the best 2 in your inbox each week. Free.",
  alternates: { canonical: "/letters" },
};

const FAQ = [
  { q: "What is a Hybridman letter?", a: "A short, practical read on HYROX and hybrid training. Every number comes from official race data or a peer-reviewed study, listed at the bottom." },
  { q: "Is the newsletter free?", a: "Yes. 2 emails a week, free, with a 1-click unsubscribe link in each one." },
  { q: "What's in each email?", a: "1 training rule you can use this week, the next race dates and the 2 best letters of the week. About 3 minutes to read." },
  { q: "I'm new to hybrid training. Where do I start?", a: "Start with your first HYROX in 12 weeks, then the 8 HYROX stations. Both are free in Guides & tools." },
  { q: "Who writes the letters?", a: "The Hybridman editorial team. Hybridman was founded by hybrid coach Diogo, creator of the PHYSIQUE Hybrid Method®." },
];

const START_HERE = [
  ["made-for-you", "your-first-hyrox"],
  ["stations", "the-8-hyrox-stations"],
  ["tools", "hyrox-pace-calculator"],
] as const;

const isStudy = (url: string) => /pubmed\.ncbi|pmc\.ncbi|doi\.org|springer|frontiersin|bmj\.com/.test(url);

export default function LettersIndex() {
  const posts = getPosts();
  const [latest, ...rest] = posts;
  const resources = getResources();

  // Data for the proof line, counted from the pages themselves
  const studies = new Set<string>();
  for (const p of posts) getPost(p.slug)?.extras.sources.forEach((s) => isStudy(s.url) && studies.add(s.url));
  for (const r of resources) getResource(r.category, r.slug)?.extras.sources.forEach((s) => isStudy(s.url) && studies.add(s.url));
  const tools = resources.filter((r) => r.category === "tools").length;

  const start = START_HERE.map(([c, s]) => getResource(c, s)).filter(Boolean) as ResourceMeta[];

  return (
    <>
      <Interactions />
      <SiteHeader base="/" />
      <main id="main" className="jpage">
        <section className="lhero" id="newsletter" aria-labelledby="lhero-title">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="app__glow" src="/img/glow.webp" alt="" aria-hidden="true" />
          <div className="lhero__grid">
            <div className="lhero__copy">
              <p className="serif accent lhero__eyebrow" data-hero-intro>The Hybridman letters</p>
              <h1 className="lhero__title" id="lhero-title" data-hero-intro>
                Muscles <span className="lhero__amp">&amp;</span> Miles
              </h1>
              <span className="lhero__rule" aria-hidden="true" data-hero-intro />
              <p className="lhero__lede" data-hero-intro>
                Build muscle and run further in the same plan. 1 letter a day on HYROX and hybrid training, built on race data
                and real studies. The best 2 land in your inbox each week.
              </p>
              <div className="lhero__form" data-hero-intro>
                <SignupForm />
              </div>
              <ul className="lhero__proof" data-hero-intro>
                <li><b>{posts.length}</b> letters</li>
                <li><b>{studies.size}</b> studies cited</li>
                <li><b>{tools}</b> free tools</li>
              </ul>
            </div>

            {latest && (
              <Link className="lhero__latest" href={`/letters/${latest.slug}`} data-hero-intro>
                <span className="lhero__art" aria-hidden="true">
                  {latest.cover && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={latest.cover} alt="" />
                  )}
                </span>
                <span className="lhero__body">
                  <span className="lhero__tag">Latest letter</span>
                  <span className="pcard__meta">
                    <span className="pcard__cat">{latest.category}</span> {formatDate(latest.date)} · {latest.readMinutes} min
                  </span>
                  <span className="lhero__ltitle">{latest.title}</span>
                  <span className="pcard__desc">{latest.description}</span>
                  <span className="pcard__read">Read it now <span aria-hidden="true">→</span></span>
                </span>
              </Link>
            )}
          </div>
        </section>

        {rest.length > 0 && (
          <section className="jlist" aria-labelledby="all-title">
            <div className="rsec__head lhead">
              <h2 className="rsec__title" id="all-title" data-reveal>All letters</h2>
            </div>
            <ul className="jgrid">
              {rest.map((p) => (
                <li key={p.slug} data-reveal>
                  <PostCard post={p} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rsec" aria-labelledby="start-title">
          <div className="rsec__head">
            <div>
              <h2 className="rsec__title" id="start-title" data-reveal>Start here</h2>
              <p className="rsec__blurb" data-reveal>3 free guides and tools every hybrid athlete uses before race day.</p>
            </div>
            <Link className="link" href="/resources" data-reveal>All guides &amp; tools →</Link>
          </div>
          <ul className="rgrid">
            {start.map((r) => (
              <li key={r.slug} data-reveal>
                <ResourceCard r={r} />
              </li>
            ))}
          </ul>
        </section>

        <PageFaq items={FAQ} />
      </main>
      <SiteFooter base="/" />
    </>
  );
}
