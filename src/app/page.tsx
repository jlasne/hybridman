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

// Re-render daily so the calendar moves with today's date
export const revalidate = 86400;

// One title per clip, three lines each (same rhythm as physiquebydiogo.com)
const HERO_TITLES = [
  ["Muscles", "& Miles.", "One plan."],
  ["Lift heavy.", "Run far.", "Know why."],
  ["Every session.", "Every load.", "Explained."],
];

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
  const checked = now.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  const posts = getPosts().slice(0, 3);

  return (
    <>
      <Interactions />
      <SiteHeader />

      <main id="main">
        {/* ============ HERO ============ */}
        <section className="hero" id="top" aria-label="Introduction">
          <div className="hero__card" data-hero>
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
                <p className="hero__eyebrow" data-hero-intro>
                  <span className="serif accent">The hybrid training app</span>
                  <span className="hero__badge">Coming soon</span>
                </p>
                <h1 className="hero__stack hero__titles" data-hero-intro aria-live="off">
                  {HERO_TITLES.map((lines, i) => (
                    <span key={i} className={`hero__title ${i === 0 ? "is-active" : ""}`} data-hero-text>
                      {lines.map((l) => (
                        <span key={l} className="line">{l}</span>
                      ))}
                    </span>
                  ))}
                </h1>
                <p className="hero__lede" data-hero-intro>
                  Build muscle, run further, or both. One plan that adapts after every session, and tells you why.
                </p>
                <div className="hero__formwrap" data-hero-intro>
                  <SignupForm source="hero" />
                </div>
              </div>
            </div>
            <div className="hero__dots" role="group" aria-label="Choose part of the video" data-hero-dots />
          </div>
        </section>

        {/* ============ BENEFITS ============ */}
        <section className="benefits" aria-label="What the app does">
          <ul className="benefits__list">
            <li className="pill" data-reveal>
              <span className="pill__icon">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons/pillar-strength.svg" alt="" width={24} height={14} />
              </span>
              Muscle, Running or Both
            </li>
            <li className="pill" data-reveal>
              <span className="pill__icon">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons/plan-reviews.svg" alt="" width={24} height={24} />
              </span>
              Every Change Explained
            </li>
            <li className="pill" data-reveal>
              <span className="pill__icon">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons/personalized.svg" alt="" width={24} height={24} />
              </span>
              Built on the PHYSIQUE Hybrid Method®
            </li>
          </ul>
          <div className="benefits__rule" aria-hidden="true" />
        </section>

        {/* ============ HOW IT WORKS ============ */}
        <section className="app" id="app" aria-labelledby="app-title">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="app__glow" src="/img/glow.webp" alt="" aria-hidden="true" />
          <div className="app__inner">
            <div className="app__head">
              <div className="app__titles">
                <p className="serif" data-reveal>How it works</p>
                <h2 className="app__title" id="app-title" data-reveal data-sheen>
                  One plan<br />that adapts
                </h2>
              </div>
              <p className="app__lede" data-reveal>
                For people who lift, people who run, and people who do both. Your goal, your week, your numbers.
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

        {/* ============ RACE CALENDAR ============ */}
        <section className="races" id="races" aria-labelledby="races-title">
          <div className="races__grid">
            <div className="races__aside">
              <p className="serif accent" data-reveal>Training for a race?</p>
              <h2 className="big races__title" id="races-title" data-reveal data-sheen>
                Next on the<br />start line
              </h2>
              <p className="races__intro" data-reveal>
                HYROX, ATHX and DEKA races across the US and Europe for the next 6 months. One line per race brand.
              </p>
              <p className="races__note" data-reveal>
                Dates from the official calendars, checked {checked}. Registration links coming soon.
              </p>
            </div>
            <div data-reveal>
              <RaceTimeline races={races} today={today} />
            </div>
          </div>
        </section>

        {/* ============ JOURNAL PREVIEW ============ */}
        {posts.length > 0 && (
          <section className="jprev" id="journal" aria-labelledby="jprev-title">
            <div className="jprev__head">
              <div>
                <p className="serif accent" data-reveal>From the Journal</p>
                <h2 className="big" id="jprev-title" data-reveal data-sheen>Train smarter</h2>
              </div>
              <BtnLink href="/journal" data-reveal>All Articles</BtnLink>
            </div>
            <ul className="jgrid">
              {posts.map((p) => (
                <li key={p.slug} data-reveal>
                  <PostCard post={p} />
                </li>
              ))}
            </ul>
          </section>
        )}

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
                Hybridman is built on the PHYSIQUE Hybrid Method®. Diogo&rsquo;s 1:1 coaching adds a personal plan, a review
                every 2 weeks and direct WhatsApp support.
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
              <p className="serif accent" data-reveal>Early access + newsletter</p>
              <h2 className="big" id="nl-title" data-reveal data-sheen>Be first in line</h2>
            </div>
            <div className="nl__form" data-reveal>
              <p className="nl__text">
                The app opens to the waitlist first. Until then, get one email a week: a session, an article from the
                Journal and the next races.
              </p>
              <SignupForm source="newsletter" label="Join the Waitlist" />
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
