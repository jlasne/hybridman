import type { Metadata } from "next";
import Interactions from "@/components/Interactions";
import PostCard from "@/components/PostCard";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import SplitsBand from "@/components/SplitsBand";
import { getPosts } from "@/lib/journal";

export const metadata: Metadata = {
  title: "Articles on HYROX and hybrid training",
  description: "Daily articles on HYROX, hybrid races and training for people who lift, run, or both.",
  alternates: { canonical: "/articles" },
};

export default function ArticlesIndex() {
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
            <p className="serif" data-hero-intro>Articles</p>
            <h1 className="big jhero__title" data-hero-intro>Train smarter</h1>
            <p className="jhero__lede" data-hero-intro>
              A new article every day on HYROX, hybrid races and training, for people who lift, run, or both.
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

        <SplitsBand />
      </main>
      <SiteFooter base="/" />
    </>
  );
}
