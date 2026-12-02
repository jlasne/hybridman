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

type Params = { slug: string };

export function generateStaticParams() {
  return getPosts().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return {};
  return {
    title: post.title,
    alternates: { canonical: `/articles/${post.slug}` },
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
            <Link className="post__back link" href="/articles" data-hero-intro>← All articles</Link>
            <p className="serif accent" data-hero-intro>{post.category}</p>
            <h1 className="post__title" data-hero-intro>{post.title}</h1>
            <p className="post__desc" data-hero-intro>{post.description}</p>
            <p className="post__meta" data-hero-intro>
              {post.author} · {formatDate(post.date)} · {post.readMinutes} min read
            </p>
            <span className="grad-rule" aria-hidden="true" />
          </header>

          <div className="prose" dangerouslySetInnerHTML={{ __html: post.html }} />

          <aside className="post__cta" aria-label="Get the newsletter">
            <p className="serif accent">Free newsletter</p>
            <p className="post__cta-title">One training rule, the next races and the best articles of the week. Twice a week.</p>
            <SignupForm source="splits" />
          </aside>
        </article>

        {more.length > 0 && (
          <section className="jlist jlist--more" aria-labelledby="more-title">
            <div className="jprev__head">
              <h2 className="post__more" id="more-title" data-reveal>Keep reading</h2>
              <BtnLink href="/articles" data-reveal>All Articles</BtnLink>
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
