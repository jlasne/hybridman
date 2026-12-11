import type { Metadata } from "next";
import Interactions from "@/components/Interactions";
import RaceTimeline from "@/components/RaceTimeline";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import PageFaq from "@/components/PageFaq";
import SplitsBand from "@/components/SplitsBand";
import { RACES_CHECKED, upcoming, type Race } from "@/lib/races";
import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import { breadcrumbLd } from "@/lib/seo";

const ORGANIZERS = { HYROX: "https://hyrox.com", ATHX: "https://athxgames.com", DEKA: "https://www.spartan.com/deka" } as const;

// Race formats, from the official sites (see /resources/side-by-side/hyrox-vs-athx-vs-deka)
const FORMATS = {
  HYROX: "8 runs of 1 km, each followed by 1 of 8 workout stations.",
  ATHX: "Strength, conditioning and endurance zones in 1 race.",
  DEKA: "10 functional fitness zones, in the FIT, MILE and STRONG formats.",
} as const;

const longDate = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const raceDates = (r: Race) => {
  const s = longDate.format(new Date(r.start + "T00:00:00Z"));
  return r.start === r.end ? s : `${s} to ${longDate.format(new Date(r.end + "T00:00:00Z"))}`;
};

const RACE_IMAGE = "https://www.hybridman.app/covers/hybrid-race-calendar-2027.jpg";

// Built as a static page: the list of upcoming races refreshes at each daily build.
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Hybrid race calendar: HYROX, ATHX and DEKA dates",
  alternates: { canonical: "/races" },
  description: "Upcoming HYROX, ATHX and DEKA races across the US and Europe for the next 6 months, with the weeks left before each one.",
};

export default function RacesPage() {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const horizon = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 6, 1)).toISOString().slice(0, 10);
  const races = upcoming(now).filter((r) => r.start < horizon);
  const checked = longDate.format(new Date(RACES_CHECKED + "T00:00:00Z"));

  return (
    <>
      <Interactions />
      <JsonLd data={[
        breadcrumbLd([{ name: "Home", path: "/letters" }, { name: "Race calendar", path: "/races" }]),
        ...races.map((r) => ({
          "@context": "https://schema.org",
          "@type": "SportsEvent",
          name: `${r.brand} ${r.city}${r.label ? ` ${r.label}` : ""}`,
          sport: "Hybrid fitness racing",
          startDate: r.start,
          endDate: r.end,
          eventStatus: "https://schema.org/EventScheduled",
          eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
          location: { "@type": "Place", name: r.city, address: { "@type": "PostalAddress", addressLocality: r.city, addressCountry: r.country } },
          description: `${r.brand} race in ${r.city} from ${raceDates(r)}. ${FORMATS[r.brand]} Dates from the official ${r.brand} calendar.`,
          image: [RACE_IMAGE],
          url: r.url ?? "https://www.hybridman.app/races",
          organizer: { "@type": "Organization", name: r.brand, url: ORGANIZERS[r.brand] },
          // Mass-participation race: no performer. Offers only with the official event page, no invented price.
          ...(r.url ? { offers: { "@type": "Offer", url: r.url, category: "Race entry" } } : {}),
        })),
      ]} />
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

        <nav className="races__plan" aria-label="Plan your race">
          <p className="serif accent">Plan your race</p>
          <ul>
            <li><Link className="link" href="/resources/tools/how-long-to-train-for-hyrox">Race countdown: weeks left and your training phase</Link></li>
            <li><Link className="link" href="/letters/hyrox-athx-deka-which-race">HYROX, ATHX or DEKA: pick your first race</Link></li>
            <li><Link className="link" href="/resources/made-for-you/hyrox-training-plan-for-beginners">Your first HYROX: a 12-week plan</Link></li>
            <li><Link className="link" href="/letters/hybrid-race-calendar-2027">The championships to plan before June 2027</Link></li>
          </ul>
        </nav>

        <PageFaq items={[
          { q: "How do I sign up for a HYROX race?", a: "Pick your city on the official HYROX site, choose your division and your start wave. Popular cities sell out, so book early." },
          { q: "How far ahead should I book?", a: "Leave 12 weeks to prepare. Pick a date 12 weeks out or more, then count down with our free race countdown." },
          { q: "How long does a HYROX race last?", a: "Your whole race takes place in 1 start wave. Waves go off every 10 minutes all day, per HYROX." },
          { q: "Can I race with a partner?", a: "Yes. HYROX has Doubles and Relay divisions. DEKA and ATHX also run team formats." },
        ]} />
        <SplitsBand />
      </main>
      <SiteFooter base="/" />
    </>
  );
}
