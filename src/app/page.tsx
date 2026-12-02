import Link from "next/link";
import { BtnLink } from "@/components/Btn";
import Interactions from "@/components/Interactions";
import PostCard from "@/components/PostCard";
import RaceTimeline from "@/components/RaceTimeline";
import ResourceCard from "@/components/ResourceCard";
import SignupForm from "@/components/SignupForm";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import SplitsBand from "@/components/SplitsBand";
import { getPosts } from "@/lib/journal";
import { COACHING_URL } from "@/lib/links";
import { upcoming } from "@/lib/races";
import { getResource, getResources, type ResourceMeta } from "@/lib/resources";

// Re-render daily so the race teaser moves with today's date
export const revalidate = 86400;

const START_HERE: [string, string][] = [
  ["side-by-side", "hyrox-vs-athx-vs-deka"],
  ["stations", "the-8-hyrox-stations"],
  ["tools", "hyrox-weights"],
  ["made-for-you", "your-first-hyrox"],
];

export default function Home() {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const horizon = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 6, 1)).toISOString().slice(0, 10);
  const races = upcoming(now).filter((r) => r.start < horizon);
  const [latest, ...others] = getPosts();
  const startHere = START_HERE.map(([c, s]) => getResource(c, s)).filter(Boolean) as ResourceMeta[];
  const tools = getResources("tools");

  return (
    <>
      <Interactions />
      <SiteHeader />

      <main id="main">
        {/* ============ HERO ============ */}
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
                <p className="serif accent" data-hero-intro>The home of hybrid racing and training</p>
                <h1 className="hero__h1" data-hero-intro>
                  <span>Become a</span>
                  <span className="hero__h1-last">Hybridman.</span>
                </h1>
                <p className="hero__lede" data-hero-intro>
                  Guides, free tools and race calendars for HYROX and every hybrid race. Plus The Splits: 2 short emails a
                  week.
                </p>
                <div className="hero__formwrap" data-hero-intro id="splits-hero">
                  <SignupForm source="splits" label="Get The Splits" hint="Free. 2 emails a week. Unsubscribe in 1 click." />
                </div>
                <p className="hero__credit" data-hero-intro>
                  <span className="hero__avatar" aria-hidden="true" />
                  <span>
                    Founded by hybrid coach Diogo.{" "}
                    <Link className="uline" href="/diogo">
                      <span>Meet Diogo →</span>
                    </Link>
                  </span>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ============ START HERE ============ */}
        <section className="rlist rlist--home" aria-labelledby="start-title">
          <div className="jprev__head">
            <h2 className="jprev__title" id="start-title" data-reveal>New to hybrid? Start here</h2>
            <Link className="link" href="/resources" data-reveal>All resources →</Link>
          </div>
          <ul className="rgrid rgrid--4">
            {startHere.map((r) => (
              <li key={r.slug} data-reveal>
                <ResourceCard r={r} />
              </li>
            ))}
          </ul>
        </section>

        {/* ============ LATEST FROM THE JOURNAL ============ */}
        {latest && (
          <section className="jprev" id="journal" aria-labelledby="jprev-title">
            <div className="jprev__head">
              <h2 className="jprev__title" id="jprev-title" data-reveal>Latest from the Journal</h2>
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

        {/* ============ FREE TOOLS ============ */}
        <section className="app" id="tools" aria-labelledby="tools-title">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="app__glow" src="/img/glow.webp" alt="" aria-hidden="true" />
          <div className="app__inner">
            <div className="app__head">
              <div className="app__titles">
                <p className="serif" data-reveal>Free tools</p>
                <h2 className="app__title" id="tools-title" data-reveal data-sheen>
                  Plan your<br />race in seconds
                </h2>
              </div>
              <p className="app__lede" data-reveal>Your loads, your run pace and your countdown to race day. Nothing to download, nothing saved.</p>
            </div>
            <ul className="tools3">
              {tools.map((t, i) => (
                <li key={t.slug} data-pillar>
                  <Link className="toolcard" href={`/resources/tools/${t.slug}`}>
                    <span className="serif">{String(i + 1).padStart(2, "0")}</span>
                    <span className="toolcard__title">{t.title}</span>
                    <span className="toolcard__desc">{t.description}</span>
                    <span className="toolcard__go">Open the tool →</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ============ NEXT RACES ============ */}
        <section className="rteaser" id="races" aria-labelledby="rteaser-title">
          <div className="rteaser__row">
            <div className="rteaser__aside">
              <p className="serif accent" data-reveal>Race calendar</p>
              <h2 className="rteaser__title" id="rteaser-title" data-reveal>Next on the start line</h2>
              <p className="rteaser__text" data-reveal>HYROX, ATHX and DEKA across the US and Europe.</p>
              <BtnLink href="/races" data-reveal>Full Race Calendar</BtnLink>
            </div>
            <div className="rteaser__graph" data-reveal>
              <RaceTimeline races={races} today={today} compact={5} />
            </div>
          </div>
        </section>

        {/* ============ FOUNDER ============ */}
        <section className="coachband" id="founder" aria-labelledby="founder-title">
          <div className="coachband__card" data-reveal>
            <div className="coachband__photo" aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/img/diogo.webp" alt="" loading="lazy" />
            </div>
            <div className="coachband__body">
              <p className="serif accent">The founder</p>
              <h2 className="coachband__title" id="founder-title">Built by a hybrid coach</h2>
              <p className="coachband__text">
                Diogo created the PHYSIQUE Hybrid Method®: strength, conditioning, nutrition and recovery in one plan. Hybridman
                brings that method to every hybrid athlete.
              </p>
              <div className="coachband__actions">
                <BtnLink href="/diogo">Meet Diogo</BtnLink>
                <a className="uline coachband__url" href={COACHING_URL} target="_blank" rel="noopener">
                  <span>1:1 coaching ↗</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        <SplitsBand />
      </main>

      <SiteFooter />
    </>
  );
}
