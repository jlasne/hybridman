import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BtnLink } from "@/components/Btn";
import Interactions from "@/components/Interactions";
import PostCard from "@/components/PostCard";
import SignupForm from "@/components/SignupForm";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import JsonLd from "@/components/JsonLd";
import { AuthorBox, FaqBlock, LevelTag, Sources, Takeaways } from "@/components/PostExtras";
import { articleLd, breadcrumbLd, faqLd } from "@/lib/seo";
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
  const more = getPosts().filter((p) => p.slug !== slug).slice(0, 2);
  const x = post.extras;
  const path = `/articles/${post.slug}`;

  return (
    <>
      <Interactions />
      <JsonLd data={[
        articleLd({ path, title: post.title, description: post.description, date: post.date, image: post.cover, section: post.category, extras: x }),
        breadcrumbLd([{ name: "Home", path: "/" }, { name: "Articles", path: "/articles" }, { name: post.title, path }]),
        faqLd(x.faq),
      ]} />
      <SiteHeader base="/" />
      <main id="main" className="jpage">
        <article className="post">
          <header className="post__head">
            <Link className="post__back link" href="/articles" data-hero-intro>← All articles</Link>
            <p className="serif accent" data-hero-intro>{post.category}</p>
            {x.level && <span data-hero-intro><LevelTag level={x.level} /></span>}
            <h1 className="post__title" data-hero-intro>{post.title}</h1>
            <p className="post__desc" data-hero-intro>{post.description}</p>
            <p className="post__meta" data-hero-intro>
              {post.author} · {formatDate(post.date)}{x.updated && x.updated !== post.date ? ` · Updated ${formatDate(x.updated)}` : ""} · {post.readMinutes} min read
            </p>
            <span className="grad-rule" aria-hidden="true" />
          </header>

          <Takeaways items={x.takeaways} />
          <div className="prose" dangerouslySetInnerHTML={{ __html: post.html }} />
          <FaqBlock faq={x.faq} />
          <Sources sources={x.sources} updated={x.updated ?? post.date} />
          <AuthorBox reviewedBy={x.reviewedBy} />

          <aside className="post__cta" aria-label="Get the newsletter">
            <p className="serif accent">Free newsletter</p>
            <p className="post__cta-title">One training rule, the next races and the best articles of the week. Twice a week.</p>
            <SignupForm />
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
