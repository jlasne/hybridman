import type { Extras } from "./extras";
import { COACHING_URL, INSTAGRAM_URL } from "./links";

export const SITE = "https://www.hybridman.app";
export const SITE_NAME = "Hybridman";
const ORG_ID = `${SITE}/#org`;
const DIOGO_ID = `${SITE}/#diogo`;

export const organizationLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": ORG_ID,
  name: SITE_NAME,
  slogan: "Muscles & Miles",
  url: SITE,
  logo: `${SITE}/brand/hybridman-icon-512.png`,
  description: "The home of hybrid racing and training: guides, free tools and race calendars for HYROX, ATHX, DEKA and every hybrid race.",
  founder: { "@id": DIOGO_ID },
  sameAs: [INSTAGRAM_URL],
};

export const websiteLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE}/#website`,
  name: SITE_NAME,
  url: SITE,
  inLanguage: "en",
  publisher: { "@id": ORG_ID },
};

export const diogoLd = {
  "@context": "https://schema.org",
  "@type": "ProfilePage",
  url: COACHING_URL.split("?")[0],
  mainEntity: {
    "@type": "Person",
    "@id": DIOGO_ID,
    name: "Diogo",
    jobTitle: "Hybrid coach",
    description: "Hybrid coach and creator of the PHYSIQUE Hybrid Method®: strength, conditioning, nutrition and recovery in one plan.",
    image: `${SITE}/img/diogo.webp`,
    url: COACHING_URL.split("?")[0],
    sameAs: [INSTAGRAM_URL, COACHING_URL.split("?")[0]],
    knowsAbout: ["HYROX", "Hybrid training", "Strength training", "Running", "Nutrition"],
  },
};

export const personLd = { "@context": "https://schema.org", ...diogoLd.mainEntity };

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: `${SITE}${it.path}` })),
  };
}

export function articleLd(a: {
  path: string; title: string; description: string; date: string; image?: string | null; section?: string; extras: Extras;
}) {
  const e = a.extras;
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    mainEntityOfPage: `${SITE}${a.path}`,
    headline: a.title,
    description: a.description,
    datePublished: a.date,
    dateModified: e.updated ?? a.date,
    image: a.image ? `${SITE}${a.image}` : `${SITE}/opengraph-image.png`,
    articleSection: a.section,
    keywords: e.keywords.length ? e.keywords.join(", ") : undefined,
    inLanguage: "en",
    author: { "@type": "Organization", "@id": ORG_ID, name: "Hybridman editorial team", url: SITE },
    ...(e.reviewedBy === "Diogo" ? { reviewedBy: { "@id": DIOGO_ID } } : {}),
    publisher: { "@id": ORG_ID },
    ...(e.sources.length ? { citation: e.sources.map((s) => ({ "@type": "CreativeWork", name: s.title, url: s.url })) } : {}),
    ...(e.takeaways.length ? { abstract: e.takeaways.join(" ") } : {}),
  };
}

export function faqLd(faq: Extras["faq"]) {
  if (!faq.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}
