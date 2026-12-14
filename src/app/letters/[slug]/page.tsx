import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Interactions from "@/components/Interactions";
import SignupForm from "@/components/SignupForm";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import JsonLd from "@/components/JsonLd";
import { AuthorBox, FaqBlock, LevelTag, Sources, Takeaways } from "@/components/PostExtras";
import { articleLd, breadcrumbLd, faqLd } from "@/lib/seo";
import ReadNext, { NextLine } from "@/components/ReadNext";
import { autoLink, related } from "@/lib/linker";
import { allPages } from "@/lib/pool";
import { formatDate, getPost, getPosts, postLabel } from "@/lib/journal";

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
    alternates: { canonical: `/letters/${post.slug}` },
    description: post.description,
    keywords: post.extras.keywords.length ? post.extras.keywords : undefined,
    openGraph: {
      title: post.title, description: post.description, type: "article", publishedTime: post.date,
      modifiedTime: post.extras.updated ?? post.date, images: post.cover ? [post.cover] : undefined,
    },
  };
}

export default async function PostPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();
  const x = post.extras;
  const path = `/letters/${post.slug}`;
  const pool = allPages();
  const self = pool.find((p) => p.path === path)!;
  const rel = related(self, pool, 5);
  const next = pool.find((p) => p.path === x.next) ?? rel[0];
  const html = autoLink(post.html, path);

  return (
    <>
      <Interactions />
      <JsonLd data={[
        articleLd({ path, title: post.title, description: post.description, date: post.date, image: post.cover, section: post.category, extras: x }),
        breadcrumbLd([{ name: "Letters", path: "/letters" }, { name: post.title, path }]),
        faqLd(x.faq),
      ]} />
      <SiteHeader base="/" />
      <main id="main" className="jpage">
        <article className="post">
          <header className="post__head">
            <Link className="post__back link" href="/letters" data-hero-intro>← All letters</Link>
            <p className="serif accent" data-hero-intro>{postLabel(post)}</p>
            {x.level && <span data-hero-intro><LevelTag level={x.level} /></span>}
            <h1 className="post__title" data-hero-intro>{post.title}</h1>
            <p className="post__desc" data-hero-intro>{post.description}</p>
            <p className="post__meta" data-hero-intro>
              {post.author} · {formatDate(post.date)}{x.updated && x.updated !== post.date ? ` · Updated ${formatDate(x.updated)}` : ""} · {post.readMinutes} min read
            </p>
            <span className="grad-rule" aria-hidden="true" />
          </header>

          {post.cover && (
            <figure className="post__cover">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={post.cover} alt={`Cover photo: ${post.title}`} width={1200} height={844} fetchPriority="high" decoding="async" />
            </figure>
          )}

          <Takeaways items={x.takeaways} />
          <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
          <NextLine page={next} />
          <FaqBlock faq={x.faq} />
          <Sources sources={x.sources} updated={x.updated ?? post.date} />
          <AuthorBox reviewedBy={x.reviewedBy} />

          <aside className="post__cta" aria-label="Get the newsletter">
            <p className="serif accent">Free newsletter</p>
            <p className="post__cta-title">One training rule, the next races and the best articles of the week. Twice a week.</p>
            <SignupForm />
          </aside>
        </article>

        <ReadNext pages={rel.filter((p) => p.path !== next?.path).slice(0, 4)} />
      </main>
      <SiteFooter base="/" />
    </>
  );
}
