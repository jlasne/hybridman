import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Interactions from "@/components/Interactions";
import SignupForm from "@/components/SignupForm";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import ToolEmbed from "@/components/tools/ToolEmbed";
import JsonLd from "@/components/JsonLd";
import { AuthorBox, FaqBlock, LevelTag, Sources, Takeaways } from "@/components/PostExtras";
import { articleLd, breadcrumbLd, faqLd, SITE } from "@/lib/seo";
import ReadNext, { NextLine } from "@/components/ReadNext";
import { autoLink, related } from "@/lib/linker";
import { allPages } from "@/lib/pool";
import { formatDate } from "@/lib/journal";
import { categoryBySlug, getResource, getResources } from "@/lib/resources";

type Params = { category: string; slug: string };

function Cover({ src, title, first }: { src: string; title: string; first?: boolean }) {
  return (
    <figure className="post__cover">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`Cover photo: ${title}`} width={1200} height={844} fetchPriority={first ? "high" : "auto"} decoding="async" />
    </figure>
  );
}

export function generateStaticParams() {
  return getResources().map((r) => ({ category: r.category, slug: r.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { category, slug } = await params;
  const r = getResource(category, slug);
  if (!r) return {};
  return {
    title: r.title, description: r.description, alternates: { canonical: `/resources/${r.category}/${r.slug}` },
    keywords: r.extras.keywords.length ? r.extras.keywords : undefined,
    openGraph: { title: r.title, description: r.description, type: "article", modifiedTime: r.updated, images: [r.cover ?? "/opengraph-image.png"] },
  };
}

export default async function ResourcePage({ params }: { params: Promise<Params> }) {
  const { category, slug } = await params;
  const r = getResource(category, slug);
  const cat = categoryBySlug(category);
  if (!r || !cat) notFound();
  const x = r.extras;
  const path = `/resources/${r.category}/${r.slug}`;
  const pool = allPages();
  const self = pool.find((p) => p.path === path)!;
  const rel = related(self, pool, 5);
  const next = pool.find((p) => p.path === x.next) ?? rel[0];
  const html = autoLink(r.html, path);
  const toolLd = r.tool
    ? { "@context": "https://schema.org", "@type": "WebApplication", name: r.title, description: r.description, url: `${SITE}${path}`,
        applicationCategory: "SportsApplication", operatingSystem: "Any", isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } }
    : null;

  return (
    <>
      <Interactions />
      <JsonLd data={[
        articleLd({ path, title: r.title, description: r.description, date: r.updated, image: r.cover ?? undefined, section: cat.name, extras: x }),
        breadcrumbLd([{ name: "Home", path: "/letters" }, { name: "Guides & tools", path: "/resources" }, { name: cat.name, path: `/resources/${cat.slug}` }, { name: r.title, path }]),
        faqLd(x.faq),
        toolLd,
      ]} />
      <SiteHeader base="/" />
      <main id="main">
        <article className={`post ${r.tool ? "post--tool" : ""}`}>
          <header className="post__head">
            <Link className="post__back link" href={`/resources/${cat.slug}`} data-hero-intro>
              ← {cat.name}
            </Link>
            {x.level && <span data-hero-intro><LevelTag level={x.level} /></span>}
            <h1 className="post__title" data-hero-intro>{r.title}</h1>
            <p className="post__desc" data-hero-intro>{r.description}</p>
            <p className="post__meta" data-hero-intro>
              Updated {formatDate(r.updated)} · {r.readMinutes} min read
            </p>
            <span className="grad-rule" aria-hidden="true" />
          </header>

          {r.cover && !r.tool && <Cover src={r.cover} title={r.title} first />}

          {r.tool && (
            <div className="post__tool" data-hero-intro>
              <ToolEmbed id={r.tool} />
            </div>
          )}

          {r.cover && r.tool && <Cover src={r.cover} title={r.title} />}

          <Takeaways items={x.takeaways} />
          <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
          <NextLine page={next} />
          <FaqBlock faq={x.faq} />
          <Sources sources={x.sources} updated={x.updated ?? r.updated} />
          <AuthorBox reviewedBy={x.reviewedBy} />

          <aside className="post__cta" aria-label="Get the newsletter">
            <p className="serif accent">Free newsletter</p>
            <p className="post__cta-title">One training rule, the next races and the best articles of the week. Twice a week.</p>
            <SignupForm />
          </aside>
        </article>

        <ReadNext pages={rel.filter((p) => p.path !== next?.path).slice(0, 4)} title="Keep reading" />
      </main>
      <SiteFooter base="/" />
    </>
  );
}
