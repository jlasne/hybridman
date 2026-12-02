import type { Metadata } from "next";
import Interactions from "@/components/Interactions";
import PostCard from "@/components/PostCard";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import SplitsBand from "@/components/SplitsBand";
import { getPosts } from "@/lib/journal";

export const metadata: Metadata = {
  title: "Journal · Hybridman: Muscles & Miles",
  description: "Training, races and recovery for people who lift, run, or both. From the team behind the Hybridman app.",
};

export default function JournalIndex() {
  const posts = getPosts();

  return (
    <>
      <Interactions />
      <SiteHeader base="/" />
      <main id="main" className="jpage">
        <section className="jhero">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="app__glow" src="/img/glow.webp" alt="" aria-hidden="true" />
          <div className="jhero__inner">
            <p className="serif" data-hero-intro>The Hybridman Journal</p>
            <h1 className="big jhero__title" data-hero-intro>Train smarter</h1>
            <p className="jhero__lede" data-hero-intro>
              Every article in one place. Training, races and recovery for people who lift, run, or both.
            </p>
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

        <SplitsBand title="Get The Splits" eyebrow="2 emails a week" text="The best of the Journal, the next races and one training rule, twice a week." />
      </main>
      <SiteFooter base="/" />
    </>
  );
}
