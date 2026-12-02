import type { Metadata } from "next";
import Interactions from "@/components/Interactions";
import RaceTimeline from "@/components/RaceTimeline";
import SignupForm from "@/components/SignupForm";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { upcoming } from "@/lib/races";

export const revalidate = 86400;

export const metadata: Metadata = {
  title: "Hybrid Race Calendar · HYROX, ATHX, DEKA · Hybridman",
  description: "Upcoming HYROX, ATHX and DEKA races across the US and Europe for the next 6 months, with the weeks left before each one.",
};

export default function RacesPage() {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const horizon = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 6, 1)).toISOString().slice(0, 10);
  const races = upcoming(now).filter((r) => r.start < horizon);
  const checked = now.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

  return (
    <>
      <Interactions />
      <SiteHeader base="/" />
      <main id="main">
        <section className="races races--page" aria-labelledby="races-title">
          <div className="races__grid">
            <div className="races__aside">
              <p className="serif accent" data-hero-intro>Race calendar</p>
              <h1 className="big races__title" id="races-title" data-hero-intro>
                Next on the<br />start line
              </h1>
              <p className="races__intro" data-hero-intro>
                HYROX, ATHX and DEKA races across the US and Europe for the next 6 months. One line per race brand.
              </p>
              <p className="races__note" data-hero-intro>
                Dates from the official calendars, checked {checked}. Registration links coming soon.
              </p>
            </div>
            <div data-hero-intro>
              <RaceTimeline races={races} today={today} />
            </div>
          </div>
        </section>

        <section className="nl" id="newsletter" aria-labelledby="nl-title">
          <div className="nl__glow early__glow" aria-hidden="true" />
          <div className="nl__row">
            <div>
              <p className="serif accent" data-reveal>One email a week</p>
              <h2 className="big" id="nl-title" data-reveal data-sheen>Get race updates</h2>
            </div>
            <div className="nl__form" data-reveal>
              <p className="nl__text">New race dates, Journal articles and early access to the app when it opens.</p>
              <SignupForm source="newsletter" label="Subscribe" />
            </div>
          </div>
        </section>
      </main>
      <SiteFooter base="/" />
    </>
  );
}
