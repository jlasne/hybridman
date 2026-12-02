import type { Metadata } from "next";
import Interactions from "@/components/Interactions";
import PostCard from "@/components/PostCard";
import SignupForm from "@/components/SignupForm";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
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
              Training, races and recovery for people who lift, run, or both. New articles every week.
            </p>
          </div>
        </section>

        <section className="jlist" aria-label="Articles">
          <ul className="jgrid">
            {posts.map((p) => (
              <li key={p.slug} data-reveal>
                <PostCard post={p} />
              </li>
            ))}
          </ul>
        </section>

        <section className="nl" id="newsletter" aria-labelledby="nl-title">
          <div className="nl__glow early__glow" aria-hidden="true" />
          <div className="nl__row">
            <div>
              <p className="serif accent" data-reveal>One email a week</p>
              <h2 className="big" id="nl-title" data-reveal data-sheen>Get the Journal</h2>
            </div>
            <div className="nl__form" data-reveal>
              <p className="nl__text">New articles, the next races and early access to the app when it opens.</p>
              <SignupForm source="journal" label="Subscribe" />
            </div>
          </div>
        </section>
      </main>
      <SiteFooter base="/" />
    </>
  );
}
