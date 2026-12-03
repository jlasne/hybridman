import type { Metadata } from "next";
import Link from "next/link";
import Interactions from "@/components/Interactions";
import PageFaq from "@/components/PageFaq";
import PostCard from "@/components/PostCard";
import SignupForm from "@/components/SignupForm";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getPosts } from "@/lib/journal";

export const metadata: Metadata = {
  title: "Articles and free newsletter on HYROX and hybrid training",
  description:
    "Daily articles on HYROX, hybrid races and training. Get the best of them in 2 free emails a week, with 1 training rule and the next races.",
  alternates: { canonical: "/articles" },
};

const INSIDE = ["1 training rule", "The next races", "The best articles of the week"];

const FAQ = [
  { q: "Is the newsletter free?", a: "Yes. 2 emails a week, free, with a 1-click unsubscribe link in each one." },
  { q: "What's in each email?", a: "1 training rule you can use this week, the next race dates and the 1 or 2 best articles of the week. About 3 minutes to read." },
  { q: "How often do you publish articles?", a: "A new article every day on HYROX, hybrid races and training. The newsletter sends you the best of them twice a week." },
  { q: "I'm new to hybrid training. Where do I start?", a: "Start with the 3 rules to pick your first race, then the 12-week plan for your first HYROX. Both are free on this site." },
  { q: "Who writes the articles?", a: "The Hybridman editorial team. Hybridman was founded by hybrid coach Diogo, creator of the PHYSIQUE Hybrid Method®." },
];

export default function ArticlesIndex() {
  const posts = getPosts();

  return (
    <>
      <Interactions />
      <SiteHeader base="/" />
      <main id="main" className="jpage">
        <section className="jhero" id="newsletter">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="app__glow" src="/img/glow.webp" alt="" aria-hidden="true" />
          <div className="jhero__inner">
            <p className="serif accent" data-hero-intro>Free, 2 emails a week</p>
            <h1 className="big jhero__title" data-hero-intro>Train smarter</h1>
            <p className="jhero__lede" data-hero-intro>
              A new article every day on HYROX and hybrid training. The best of them land in your inbox twice a week.
            </p>
            <ul className="jhero__cats" data-hero-intro>
              {INSIDE.map((i) => <li key={i}>{i}</li>)}
            </ul>
            <div className="splits-hero__form" data-hero-intro>
              <SignupForm />
            </div>
          </div>
        </section>

        <section className="jlist" aria-label="Articles">
          <ul className="jgrid jgrid--2">
            {posts.map((p, i) => (
              <li key={p.slug} className={i === 0 ? "jgrid__feat" : undefined} data-reveal>
                <PostCard post={p} featured={i === 0} />
              </li>
            ))}
          </ul>
        </section>

        <PageFaq items={FAQ} />
        <p className="hubmore" data-reveal>
          <Link className="link" href="/resources">Free guides and tools →</Link>
        </p>
      </main>
      <SiteFooter base="/" />
    </>
  );
}
