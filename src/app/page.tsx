import { BtnLink } from "@/components/Btn";
import EarlyAccessForm from "@/components/EarlyAccessForm";
import Interactions from "@/components/Interactions";
import { formatRange, upcoming, type Race } from "@/lib/races";

// Re-render daily so finished races drop off the list
export const revalidate = 86400;

const COACHING_URL = "https://www.physiquebydiogo.com/";
const INSTAGRAM_URL = "https://www.instagram.com/physiquebydiogo";

// One title per clip, three lines each (same rhythm as physiquebydiogo.com)
const HERO_TITLES = [
  ["Muscles", "& Miles.", "One plan."],
  ["Lift heavy.", "Run far.", "Know why."],
  ["Every session.", "Every load.", "Explained."],
];

const PILLARS = [
  {
    n: "01",
    icon: "/icons/pillar-strength.svg",
    title: "Hybrid Week",
    text: "Lifts and runs planned together around your schedule, so one session never wrecks the next.",
  },
  {
    n: "02",
    icon: "/icons/pillar-progress.svg",
    title: "Suggested Loads",
    text: "A target weight for every set, based on what you lifted and how it felt last time.",
  },
  {
    n: "03",
    icon: "/icons/pillar-recovery.svg",
    title: "Planned Recovery",
    text: "Easy days and deload weeks sit in the plan from day one, so you progress without breaking down.",
  },
  {
    n: "04",
    icon: "/icons/plan-reviews.svg",
    title: "Clear Logic",
    text: "Every suggestion explains itself in one line, with your own numbers. Like a coach, in your pocket.",
  },
];

const BRANDS: { brand: Race["brand"]; desc: string }[] = [
  { brand: "HYROX", desc: "8 × 1 km runs, each followed by one workout station." },
  { brand: "ATHX", desc: "Strength, conditioning and endurance zones in one race day." },
  { brand: "DEKA", desc: "10 zones of functional fitness, with short runs in between." },
];

const WORDMARK = "HYBRIDMAN".split("");

export default function Home() {
  const next = upcoming();
  const byBrand = BRANDS.map((b) => ({ ...b, races: next.filter((r) => r.brand === b.brand).slice(0, 2) }));

  return (
    <>
      <Interactions />

      {/* ============ HEADER ============ */}
      <header className="header" data-header>
        <a className="logo" href="#top" aria-label="Hybridman by PHYSIQUE, back to top">
          <span className="logo__word">Hybridman</span>
          <span className="logo__by">
            <span>by</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/logo-physique.svg" alt="PHYSIQUE" width={199} height={26} />
          </span>
        </a>
        <nav className="nav" aria-label="Main">
          <button className="nav__toggle" type="button" aria-expanded="false" aria-controls="nav-list" data-nav-toggle>
            <span className="sr-only">Menu</span>
            <span className="nav__bars" aria-hidden="true" />
          </button>
          <ul className="nav__list" id="nav-list">
            <li><a className="link" href="#app">The App</a></li>
            <li><a className="link" href="#races">Races</a></li>
            <li><a className="link" href="#coach">Coach</a></li>
            <li><a className="link" href="#early-access">Early Access</a></li>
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

            <div className="hero__content">
              <div className="hero__bottom">
                <p className="serif accent hero__eyebrow" data-hero-intro>The hybrid training app by Diogo</p>
                <h1 className="hero__stack hero__titles" data-hero-intro aria-live="off">
                  {HERO_TITLES.map((lines, i) => (
                    <span key={i} className={`hero__title ${i === 0 ? "is-active" : ""}`} data-hero-text>
                      {lines.map((l) => (
                        <span key={l} className="line">{l}</span>
                      ))}
                    </span>
                  ))}
                </h1>
                <div className="hero__actions" data-hero-intro>
                  <BtnLink href="#early-access">Get Early Access</BtnLink>
                  <p className="hero__alt">
                    Want a coach now?{" "}
                    <a className="uline" href={COACHING_URL} target="_blank" rel="noopener">
                      <span>Apply for 1:1 coaching</span>
                    </a>
                  </p>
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
                <img src="/icons/personalized.svg" alt="" width={24} height={24} />
              </span>
              Strength + Running, One Plan
            </li>
            <li className="pill" data-reveal>
              <span className="pill__icon">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons/plan-reviews.svg" alt="" width={24} height={24} />
              </span>
              Every Session Explained
            </li>
            <li className="pill" data-reveal>
              <span className="pill__icon">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons/coach-support.svg" alt="" width={24} height={24} />
              </span>
              Built by Diogo for Men 35+
            </li>
          </ul>
          <div className="benefits__rule" aria-hidden="true" />
        </section>

        {/* ============ THE APP ============ */}
        <section className="app" id="app" aria-labelledby="app-title">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="app__glow" src="/img/glow.webp" alt="" aria-hidden="true" />
          <div className="app__inner">
            <div className="app__head">
              <div className="app__titles">
                <p className="serif" data-reveal>The app</p>
                <h2 className="app__title" id="app-title" data-reveal data-sheen>
                  Hybridman:<br />Muscles &amp; Miles
                </h2>
              </div>
              <p className="app__lede" data-reveal>
                The PHYSIQUE Hybrid Method<sup>®</sup> in your pocket. One plan for the gym and the road, built around
                your week.
              </p>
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
              <BtnLink href="#early-access" data-reveal>Join the Waitlist</BtnLink>
            </div>
          </div>
        </section>

        {/* ============ RACES ============ */}
        <section className="races" id="races" aria-labelledby="races-title">
          <div className="races__row">
            <p className="serif accent" data-reveal>On the start line</p>
            <div className="races__main">
              <h2 className="sr-only" id="races-title">Upcoming hybrid races</h2>
              <ul className="races__list">
                {byBrand.map((b) => (
                  <li key={b.brand} className="races__group">
                    <span className="grad-rule" data-rule aria-hidden="true" />
                    <div className="races__item">
                      <div>
                        <h3 className="races__h" data-reveal data-sheen>{b.brand}.</h3>
                        <p className="races__desc" data-reveal>{b.desc}</p>
                      </div>
                      <div className="races__chips">
                        {b.races.map((r) => (
                          <p className="races__chip" key={r.city + r.start} data-reveal>
                            <span>{r.label ? `${r.city} · ${r.label}` : r.city}</span>
                            <span>{formatRange(r)}</span>
                          </p>
                        ))}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <span className="grad-rule" data-rule aria-hidden="true" />
              <div className="races__foot">
                <p className="races__note" data-reveal>
                  The full calendar for the US and Europe is coming soon. Join the waitlist and tell us your next race.
                </p>
                <BtnLink href="#early-access" data-reveal>Get Race Updates</BtnLink>
              </div>
            </div>
          </div>
        </section>

        {/* ============ COACH ============ */}
        <section className="coach" id="coach" aria-labelledby="coach-name">
          <div className="coach__bg" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/diogo.webp" alt="" data-parallax="coach" loading="lazy" />
          </div>
          <div className="coach__inner">
            <p className="serif accent" data-reveal>Meet Your Coach</p>
            <div className="coach__row">
              <div className="coach__name">
                <h2 className="big" id="coach-name" data-reveal data-sheen>Diogo</h2>
                <span className="coach__vline" data-vline aria-hidden="true" />
                <p className="serif coach__tag" data-reveal>The coach behind Hybridman.</p>
              </div>
              <div className="coach__bio" data-reveal>
                <p>Hybridman runs on the PHYSIQUE Hybrid Method®, the same system Diogo uses with his 1:1 clients.</p>
                <p>
                  He coaches driven men 35+ who train hard and want strength, conditioning, nutrition and recovery in one
                  plan.
                </p>
                <p>
                  <strong>Want Diogo in your corner now?</strong> His 1:1 coaching includes a personal plan, reviews every 2
                  weeks and WhatsApp support.
                </p>
                <BtnLink href={COACHING_URL} target="_blank" rel="noopener">Apply for Coaching</BtnLink>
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
                  The app opens to the waitlist first. Join now to get the download link on launch day and the weekly
                  Hybrid Brief until then.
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
              <p>One plan for strength and running, with the logic behind every session. Be first when the app opens.</p>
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
                <li><a className="link" href="#races">Races</a></li>
                <li><a className="link" href="#coach">Coach</a></li>
                <li><a className="link" href={COACHING_URL} target="_blank" rel="noopener">1:1 Coaching</a></li>
              </ul>
            </div>
          </div>
        </div>
        <div className="footer__bottom">
          <div className="footer__rule" aria-hidden="true" />
          <div className="footer__legal">
            <p>© 2026 PHYSIQUE by Diogo</p>
            <p>All Rights Reserved.</p>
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
