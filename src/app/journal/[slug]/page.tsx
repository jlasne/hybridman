import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BtnLink } from "@/components/Btn";
import Interactions from "@/components/Interactions";
import PostCard from "@/components/PostCard";
import SignupForm from "@/components/SignupForm";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { formatDate, getPost, getPosts } from "@/lib/journal";
import { COACHING_URL } from "@/lib/links";

type Params = { slug: string };

export function generateStaticParams() {
  return getPosts().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return {};
  return {
    title: `${post.title} · Hybridman Journal`,
    description: post.description,
    openGraph: { title: post.title, description: post.description, type: "article", publishedTime: post.date },
  };
}

export default async function PostPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();
  const more = getPosts().filter((p) => p.slug !== slug).slice(0, 2);

  return (
    <>
      <Interactions />
      <SiteHeader base="/" />
      <main id="main" className="jpage">
        <article className="post">
          <header className="post__head">
            <Link className="post__back link" href="/journal" data-hero-intro>← Journal</Link>
            <p className="serif accent" data-hero-intro>{post.category}</p>
            <h1 className="post__title" data-hero-intro>{post.title}</h1>
            <p className="post__desc" data-hero-intro>{post.description}</p>
            <p className="post__meta" data-hero-intro>
              {post.author} · {formatDate(post.date)} · {post.readMinutes} min read
            </p>
            <span className="grad-rule" aria-hidden="true" />
          </header>

          <div className="prose" dangerouslySetInnerHTML={{ __html: post.html }} />

          <aside className="post__cta" aria-label="Get the app">
            <p className="serif accent">Hybridman: Muscles &amp; Miles</p>
            <p className="post__cta-title">One plan that adapts after every session</p>
            <SignupForm source="journal" />
            <p className="post__coach">
              Want a coach, not just an app?{" "}
              <a className="uline" href={COACHING_URL} target="_blank" rel="noopener">
                <span>Train 1:1 with Diogo ↗</span>
              </a>
            </p>
          </aside>
        </article>

        {more.length > 0 && (
          <section className="jlist jlist--more" aria-labelledby="more-title">
            <div className="jprev__head">
              <h2 className="post__more" id="more-title" data-reveal>Keep reading</h2>
              <BtnLink href="/journal" data-reveal>All Articles</BtnLink>
            </div>
            <ul className="jgrid jgrid--2">
              {more.map((p) => (
                <li key={p.slug} data-reveal>
                  <PostCard post={p} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <SiteFooter base="/" />
    </>
  );
}
