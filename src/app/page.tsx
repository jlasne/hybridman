import Link from "next/link";
import { BtnLink } from "@/components/Btn";
import Interactions from "@/components/Interactions";
import PostCard from "@/components/PostCard";
import RaceTimeline from "@/components/RaceTimeline";
import SignupForm from "@/components/SignupForm";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getPosts } from "@/lib/journal";
import { COACHING_URL } from "@/lib/links";
import { upcoming } from "@/lib/races";

// Re-render daily so the race teaser moves with today's date
export const revalidate = 86400;

const STEPS = [
  {
    n: "01",
    icon: "/icons/personalized.svg",
    title: "Tell it your goal",
    text: "Build muscle, run faster or both. Add a race date if you have one. 3 steps, about 40 seconds.",
  },
  {
    n: "02",
    icon: "/icons/pillar-strength.svg",
    title: "Lifts and runs, one week",
    text: "Train physique only, or mix in runs. When you do both, a leg day never lands before a hard run.",
  },
  {
    n: "03",
    icon: "/icons/pillar-progress.svg",
    title: "It adapts after every session",
    text: "Hit your reps and the weight goes up. A bad night or missed days and the plan adjusts.",
  },
  {
    n: "04",
    icon: "/icons/plan-reviews.svg",
    title: "Every change has a reason",
    text: "Each suggestion explains itself in one line, with your own numbers.",
  },
];

export default function Home() {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const horizon = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 6, 1)).toISOString().slice(0, 10);
  const races = upcoming(now).filter((r) => r.start < horizon);
  const [latest, ...others] = getPosts();

  return (
    <>
      <Interactions />
      <SiteHeader />

      <main id="main">
        {/* ============ HERO: one promise, one field ============ */}
        <section className="hero" id="top" aria-label="Introduction">
          <div className="hero__card hero__card--v3" data-hero>
            <div className="hero__media" data-hero-media>
              <div className="hero__clip is-on">
                <video className="hero__video" data-hero-clip src="/media/lunge.mp4" poster="/media/lunge.jpg"
                  autoPlay muted playsInline preload="auto" aria-hidden="true" />
              </div>
              <div className="hero__clip hero__clip--runner">
                <video className="hero__video" data-hero-clip data-src="/media/run.mp4" poster="/media/run.jpg"
                  muted playsInline preload="none" aria-hidden="true" />
              </div>
              <div className="hero__clip">
                <video className="hero__video" data-hero-clip data-src="/media/row.mp4" poster="/media/row.jpg"
                  muted playsInline preload="none" aria-hidden="true" />
              </div>
            </div>

            <div className="hero__content">
              <div className="hero__bottom">
                <p className="serif accent" data-hero-intro>The Hybridman Journal</p>
                <h1 className="hero__h1" data-hero-intro>
                  <span>Build muscle.</span>
                  <span>Run further.</span>
                  <span className="hero__h1-last">Lose neither.</span>
                </h1>
                <p className="hero__lede" data-hero-intro>
                  One short email a week on training strength and endurance together. Plus first access to the Hybridman
                  app.
                </p>
                <div className="hero__formwrap" data-hero-intro>
                  <SignupForm source="hero" label="Get the Journal" hint="Free. 1 email a week. Unsubscribe in 1 click." />
                </div>
                <p className="hero__credit" data-hero-intro>
                  <span className="hero__avatar" aria-hidden="true" />
                  <span>
                    Built on the PHYSIQUE Hybrid Method<sup>®</sup> by coach Diogo.{" "}
                    <a className="uline" href={COACHING_URL} target="_blank" rel="noopener">
                      <span>1:1 coaching ↗</span>
                    </a>
                  </span>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ============ LATEST ARTICLES ============ */}
        {latest && (
          <section className="jprev" id="journal" aria-labelledby="jprev-title">
            <div className="jprev__head">
              <h2 className="jprev__title" id="jprev-title" data-reveal>Read the latest</h2>
              <Link className="link" href="/journal" data-reveal>Every article →</Link>
            </div>
            <ul className="jgrid jgrid--2">
              <li className="jgrid__feat" data-reveal>
                <PostCard post={latest} featured />
              </li>
              {others.slice(0, 2).map((p) => (
                <li key={p.slug} data-reveal>
                  <PostCard post={p} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ============ THE APP (coming soon) ============ */}
        <section className="app" id="app" aria-labelledby="app-title">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="app__glow" src="/img/glow.webp" alt="" aria-hidden="true" />
          <div className="app__inner">
            <div className="app__head">
              <div className="app__titles">
                <p className="serif" data-reveal>The app · coming soon</p>
                <h2 className="app__title" id="app-title" data-reveal data-sheen>
                  One plan<br />that adapts
                </h2>
              </div>
              <p className="app__lede" data-reveal>
                For people who lift, people who run, and people who do both. Journal readers get access first.
              </p>
            </div>

            <div className="app__panel">
              <ul className="app__grid">
                {STEPS.map((p) => (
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
              <BtnLink href="#newsletter" data-reveal>Join the Waitlist</BtnLink>
            </div>
          </div>
        </section>

        {/* ============ NEXT RACES (teaser, full calendar on /races) ============ */}
        <section className="rteaser" id="races" aria-labelledby="rteaser-title">
          <div className="rteaser__row">
            <div className="rteaser__aside">
              <p className="serif accent" data-reveal>Training for a race?</p>
              <h2 className="rteaser__title" id="rteaser-title" data-reveal>Next on the start line</h2>
              <p className="rteaser__text" data-reveal>HYROX, ATHX and DEKA across the US and Europe.</p>
              <BtnLink href="/races" data-reveal>Full Race Calendar</BtnLink>
            </div>
            <div className="rteaser__graph" data-reveal>
              <RaceTimeline races={races} today={today} compact={5} />
            </div>
          </div>
        </section>

        {/* ============ COACHING BAND (redirect) ============ */}
        <section className="coachband" id="coaching" aria-labelledby="coachband-title">
          <div className="coachband__card" data-reveal>
            <div className="coachband__photo" aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/img/diogo.webp" alt="" loading="lazy" />
            </div>
            <div className="coachband__body">
              <p className="serif accent">Want a coach, not just an app?</p>
              <h2 className="coachband__title" id="coachband-title">Train 1:1 with Diogo</h2>
              <p className="coachband__text">
                Diogo&rsquo;s 1:1 coaching adds a personal plan, a review every 2 weeks and direct WhatsApp support. One
                client went from 220 lbs to 157 lbs in 6 months.
              </p>
              <div className="coachband__actions">
                <BtnLink href={COACHING_URL} target="_blank" rel="noopener">Apply for Coaching ↗</BtnLink>
                <span className="coachband__url">physiquebydiogo.com</span>
              </div>
            </div>
          </div>
        </section>

        {/* ============ NEWSLETTER / EARLY ACCESS ============ */}
        <section className="nl" id="newsletter" aria-labelledby="nl-title">
          <div className="nl__glow early__glow" aria-hidden="true" />
          <div className="nl__row">
            <div>
              <p className="serif accent" data-reveal>Free, every week</p>
              <h2 className="big" id="nl-title" data-reveal data-sheen>Get the Journal</h2>
            </div>
            <div className="nl__form" data-reveal>
              <p className="nl__text">
                One short email a week: a training rule, a race to plan for, and first access to the app when it opens.
              </p>
              <SignupForm source="newsletter" label="Get the Journal" hint="Free. 1 email a week. Unsubscribe in 1 click." />
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
