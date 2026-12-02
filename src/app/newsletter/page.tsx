import type { Metadata } from "next";
import Link from "next/link";
import Interactions from "@/components/Interactions";
import SignupForm from "@/components/SignupForm";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { SPLITS } from "@/lib/links";

export const metadata: Metadata = {
  title: "Free newsletter on HYROX and hybrid training",
  description: "2 short emails a week: one training rule, the next races and the best articles of the week. Free. Unsubscribe in 1 click.",
  alternates: { canonical: "/newsletter" },
};

const INSIDE = [
  { n: "01", title: "One training rule", text: "A session, a pacing rule or a station fix you can use this week." },
  { n: "02", title: "The next races", text: "New dates and cities across the US and Europe, and when to start your prep." },
  { n: "03", title: "The best articles of the week", text: "The 1 or 2 articles worth your time, out of the 7 published on the site." },
];

const FAQ = [
  { q: "Is it free?", a: "Yes. The newsletter is free." },
  { q: "How often will I hear from you?", a: "Twice a week. Each email takes about 3 minutes to read." },
  { q: "What's the difference with the articles?", a: "The site publishes a new article every day. The newsletter arrives in your inbox twice a week with the best of them, plus a training rule and the next races." },
  { q: "Do I need to race?", a: "No. The newsletter covers physique-only training too: muscle, conditioning and recovery." },
  { q: "Who writes it?", a: "The Hybridman team. Hybridman was founded by hybrid coach Diogo, creator of the PHYSIQUE Hybrid Method®." },
  { q: "How do I unsubscribe?", a: "Every email has a 1-click unsubscribe link at the bottom." },
];

export default function NewsletterPage() {
  return (
    <>
      <Interactions />
      <SiteHeader base="/" />
      <main id="main">
        <section className="phead splits-hero" id="splits">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="app__glow" src="/img/glow.webp" alt="" aria-hidden="true" />
          <div className="phead__inner">
            <p className="serif accent" data-hero-intro>Free, {SPLITS.cadence}</p>
            <h1 className="big phead__title" data-hero-intro>The Hybridman newsletter</h1>
            <p className="phead__lede" data-hero-intro>
              Free, twice a week, straight to your inbox: {SPLITS.pitch.split(": ")[1]}
            </p>
            <div className="splits-hero__form" data-hero-intro>
              <SignupForm source="splits" />
            </div>
          </div>
        </section>

        <section className="rsec" id="inside" aria-labelledby="inside-title">
          <div className="rsec__head">
            <h2 className="rsec__title" id="inside-title" data-reveal>What&rsquo;s inside</h2>
          </div>
          <ul className="rgrid">
            {INSIDE.map((i) => (
              <li key={i.n} data-reveal>
                <div className="rcard rcard--static">
                  <span className="rcard__cat">{i.n}</span>
                  <span className="rcard__title">{i.title}</span>
                  <span className="rcard__desc">{i.text}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="rsec faq" id="faq" aria-labelledby="faq-title">
          <div className="rsec__head">
            <h2 className="rsec__title" id="faq-title" data-reveal>Questions</h2>
            <Link className="link" href="/articles" data-reveal>Read the articles →</Link>
          </div>
          <div className="faq__list2">
            {FAQ.map((f) => (
              <details key={f.q} className="qa2" data-reveal>
                <summary>
                  {f.q}
                  <span aria-hidden="true">+</span>
                </summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter base="/" />
    </>
  );
}
