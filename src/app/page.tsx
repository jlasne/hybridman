import { BtnLink } from "@/components/Btn";
import EarlyAccessForm from "@/components/EarlyAccessForm";
import HeroForm from "@/components/HeroForm";
import Interactions from "@/components/Interactions";
import Phone from "@/components/Phone";
import RaceTimeline from "@/components/RaceTimeline";
import { byMonth } from "@/lib/races";

// Re-render daily so the calendar moves with today's date
export const revalidate = 86400;

const COACHING_URL = "https://www.physiquebydiogo.com/";
const INSTAGRAM_URL = "https://www.instagram.com/physiquebydiogo";

// One title per app screen, three lines each
const HERO_TITLES = [
  ["Muscles", "& Miles.", "One plan."],
  ["Every set.", "Every load.", "Explained."],
  ["Lift heavy.", "Run far.", "See it work."],
];

const STEPS = [
  {
    n: "01",
    icon: "/icons/personalized.svg",
    title: "Tell it your week",
    text: "Goal, level, training days and your next race. 3 steps, about 40 seconds.",
  },
  {
    n: "02",
    icon: "/icons/pillar-strength.svg",
    title: "Train both, planned together",
    text: "Lifts and runs sit in one week, so a leg day never lands before a hard run.",
  },
  {
    n: "03",
    icon: "/icons/pillar-progress.svg",
    title: "It adapts after every session",
    text: "Hit your reps and the weight goes up. Bad night or missed days and the plan adjusts.",
  },
  {
    n: "04",
    icon: "/icons/plan-reviews.svg",
    title: "Every change has a reason",
    text: "Each suggestion explains itself in one line, with your own numbers.",
  },
];

const WORDMARK = "HYBRIDMAN".split("");

export default function Home() {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const months = byMonth(6, now);
  const checked = now.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

  return (
    <>
      <Interactions />

      {/* ============ HEADER ============ */}
      <header className="header" data-header>
        <a className="logo" href="#top" aria-label="Hybridman, back to top">
          <span className="logo__word">Hybridman</span>
        </a>
        <nav className="nav" aria-label="Main">
          <button className="nav__toggle" type="button" aria-expanded="false" aria-controls="nav-list" data-nav-toggle>
            <span className="sr-only">Menu</span>
            <span className="nav__bars" aria-hidden="true" />
          </button>
          <ul className="nav__list" id="nav-list">
            <li><a className="link" href="#app">The App</a></li>
            <li><a className="link" href="#races">Race Calendar</a></li>
            <li><a className="link" href={COACHING_URL} target="_blank" rel="noopener">1:1 Coaching ↗</a></li>
            <li className="nav__cta">
              <BtnLink href="#early-access">Get Early Access</BtnLink>
            </li>
          </ul>
        </nav>
        <BtnLink href="#early-access" className="header__cta">Get Early Access</BtnLink>
      </header>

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

            <div className="hero__layout">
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
                  Strength and running in one plan that adapts after every session, and tells you why.
                </p>
                <div data-hero-intro className="hero__formwrap">
                  <HeroForm />
                </div>
              </div>
              <div className="hero__phone" data-hero-intro>
                <Phone />
              </div>
            </div>
            <div className="hero__dots" role="group" aria-label="Choose app screen" data-hero-dots />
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
              Strength + Running in One Plan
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
                Built for people who lift and run. Your week, your race, your numbers.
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
              <BtnLink href="#early-access" data-reveal>Join the Waitlist</BtnLink>
            </div>
          </div>
        </section>

        {/* ============ RACE CALENDAR ============ */}
        <section className="races" id="races" aria-labelledby="races-title">
          <div className="races__headrow">
            <div>
              <p className="serif accent" data-reveal>Race calendar</p>
              <h2 className="big races__title" id="races-title" data-reveal data-sheen>
                Next on the<br />start line
              </h2>
            </div>
            <p className="races__intro" data-reveal>
              HYROX, ATHX and DEKA races across the US and Europe for the next 6 months. Scroll sideways and filter by
              brand or region.
            </p>
          </div>
          <div data-reveal>
            <RaceTimeline months={months} today={today} />
          </div>
          <div className="races__foot">
            <p className="races__note" data-reveal>
              Dates from the official calendars, checked {checked}. Full calendar with registration links coming soon.
            </p>
            <BtnLink href="#early-access" data-reveal>Get Race Updates</BtnLink>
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

        {/* ============ EARLY ACCESS ============ */}
        <section className="early" id="early-access" aria-labelledby="early-title">
          <div className="early__glow" aria-hidden="true" />
          <div className="early__row">
            <div className="early__aside">
              <div className="early__head">
                <p className="serif accent" data-reveal>Be first in line</p>
                <h2 className="big" id="early-title" data-reveal data-sheen>Early Access</h2>
                <p data-reveal>
                  The app opens to the waitlist first. Join now to get the download link on launch day, and the weekly
                  Hybridman newsletter until then.
                </p>
              </div>
              <div className="early__contact" data-reveal>
                <p className="serif">Have a question?</p>
                <a className="early__mail" href="mailto:team@physiquebydiogo.com">
                  <span>team@physiquebydiogo.com</span>
                </a>
              </div>
            </div>
            <EarlyAccessForm />
          </div>
        </section>
      </main>

      {/* ============ FOOTER ============ */}
      <footer className="footer">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="footer__glow" src="/img/glow.webp" alt="" aria-hidden="true" />
        <div className="footer__top">
          <h2 className="footer__title" data-reveal>
            Ready to train<br />for both?
          </h2>
          <div className="footer__right">
            <div className="footer__cta" data-reveal>
              <p>One plan for strength and running, with the reason behind every change. Be first when the app opens.</p>
              <BtnLink href="#early-access">Get Early Access</BtnLink>
            </div>
            <div className="footer__links" data-reveal>
              <a className="insta" href={INSTAGRAM_URL} target="_blank" rel="noopener" aria-label="PHYSIQUE by Diogo on Instagram">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons/instagram.svg" alt="" width={32} height={32} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="insta__hover" src="/icons/instagram-hover.svg" alt="" width={32} height={32} />
              </a>
              <ul>
                <li><a className="link" href="#app">The App</a></li>
                <li><a className="link" href="#races">Race Calendar</a></li>
                <li><a className="link" href="#early-access">Early Access</a></li>
                <li><a className="link" href={COACHING_URL} target="_blank" rel="noopener">1:1 Coaching ↗</a></li>
              </ul>
            </div>
          </div>
        </div>
        <div className="footer__bottom">
          <div className="footer__rule" aria-hidden="true" />
          <div className="footer__legal">
            <p className="footer__by">
              <span>An app by</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/logo-physique.svg" alt="PHYSIQUE" width={110} height={14} />
              <span className="serif">by Diogo</span>
            </p>
            <p>© 2026 PHYSIQUE by Diogo. All Rights Reserved.</p>
          </div>
          <div className="wordmark" aria-hidden="true" data-wordmark>
            {WORDMARK.map((c, i) => (
              <span key={i}>{c}</span>
            ))}
          </div>
        </div>
      </footer>
    </>
  );
}
