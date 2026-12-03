import type { Metadata } from "next";
import { BtnLink } from "@/components/Btn";
import Interactions from "@/components/Interactions";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import SplitsBand from "@/components/SplitsBand";
import { COACHING_URL, INSTAGRAM_URL } from "@/lib/links";
import JsonLd from "@/components/JsonLd";
import { diogoLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Diogo, hybrid coach and founder of Hybridman",
  alternates: { canonical: "/diogo" },
  description:
    "Diogo is the hybrid coach behind Hybridman and the creator of the PHYSIQUE Hybrid Method®: strength, conditioning, nutrition and recovery in one plan.",
};

// The 4 pillars, worded as on physiquebydiogo.com
const PILLARS = [
  { n: "01", icon: "/icons/pillar-strength.svg", title: "Hybrid Strength", text: "Build strength and conditioning through personalized training tailored to your goals, schedule and equipment." },
  { n: "02", icon: "/icons/pillar-nutrition.svg", title: "Precision Nutrition", text: "Support fat loss and muscle development with personalized nutrition that fits your daily routine." },
  { n: "03", icon: "/icons/pillar-recovery.svg", title: "Recovery Foundation", text: "Make sleep and recovery part of your plan, so they support the work you put into training." },
  { n: "04", icon: "/icons/pillar-progress.svg", title: "Progress Intelligence", text: "See how you are progressing and use those insights to decide what comes next." },
];

export default function DiogoPage() {
  return (
    <>
      <Interactions />
      <JsonLd data={diogoLd} />
      <SiteHeader base="/" />
      <main id="main">
        {/* Hero: full-bleed photo, as on physiquebydiogo.com */}
        <section className="coach coach--page" aria-labelledby="diogo-name">
          <div className="coach__bg" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/diogo.webp" alt="" />
          </div>
          <div className="coach__inner">
            <p className="serif accent" data-hero-intro>The founder of Hybridman</p>
            <div className="coach__row">
              <div className="coach__name">
                <h1 className="big" id="diogo-name" data-hero-intro>Diogo</h1>
                <span className="coach__vline" data-vline aria-hidden="true" />
                <p className="serif coach__tag" data-hero-intro>Hybrid coach. Creator of the PHYSIQUE Hybrid Method®.</p>
              </div>
              <div className="coach__bio" data-hero-intro>
                <p>Diogo coaches people who train hard and want to look and perform like athletes: strong in the gym, fit on the road.</p>
                <p>His method brings strength, conditioning, nutrition and recovery into one plan, reviewed every 2 weeks with each client.</p>
                <p>
                  <strong>Hybridman is the next step:</strong> the guides, tools and race knowledge behind his coaching, open to every
                  hybrid athlete.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* The method */}
        <section className="app" aria-labelledby="method-title">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="app__glow" src="/img/glow.webp" alt="" aria-hidden="true" />
          <div className="app__inner">
            <div className="app__head">
              <div className="app__titles">
                <p className="serif" data-reveal>The</p>
                <h2 className="app__title" id="method-title" data-reveal data-sheen>
                  PHYSIQUE<br />Hybrid Method®
                </h2>
              </div>
            </div>
            <div className="app__panel">
              <ul className="app__grid">
                {PILLARS.map((p) => (
                  <li className="pillar" key={p.n} data-pillar>
                    <div className="pillar__top">
                      <span className="serif">{p.n}</span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.icon} alt="" />
                    </div>
                    <div className="pillar__body">
                      <h3 className="serif pillar__title">{p.title}</h3>
                      <p>{p.text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Result */}
        <section className="result" aria-labelledby="result-title">
          <div className="result__row">
            <div className="result__photos" data-reveal>
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/img/before.webp" alt="Client before coaching" loading="lazy" />
                <figcaption>Before</figcaption>
              </figure>
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/img/after.webp" alt="Client after 6 months of coaching" loading="lazy" />
                <figcaption>After 6 months</figcaption>
              </figure>
            </div>
            <div className="result__body">
              <p className="serif accent" data-reveal>A client result</p>
              <h2 className="result__title" id="result-title" data-reveal>220 lbs to 157 lbs in 6 months</h2>
              <ul className="result__stats" data-reveal>
                <li><b>−63</b><span>lbs lost</span></li>
                <li><b>9.5%</b><span>body fat, down from 30%</span></li>
                <li><b>6</b><span>months of coaching</span></li>
              </ul>
              <p className="result__note" data-reveal>One client of Diogo&rsquo;s 1:1 coaching, as published on physiquebydiogo.com. Results vary from person to person.</p>
              <div className="coachband__actions" data-reveal>
                <BtnLink href={COACHING_URL} target="_blank" rel="noopener">Apply for 1:1 Coaching ↗</BtnLink>
                <a className="uline coachband__url" href={INSTAGRAM_URL} target="_blank" rel="noopener">
                  <span>@physiquebydiogo</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        <SplitsBand />
      </main>
      <SiteFooter base="/" />
    </>
  );
}
