// Seed list for the race calendar. Source: official calendars (hyrox.com, athxgames.com,
// spartan.com), read 2026-12-02. Dates can move: the calendar will refresh weekly.
export type Brand = "HYROX" | "ATHX" | "DEKA";

export type Race = {
  brand: Brand;
  city: string;
  country: string; // ISO 3166-1 alpha-2
  region: "EU" | "US" | "INT";
  start: string; // ISO date
  end: string; // ISO date
  label?: string;
  url?: string; // official event page, only when listed on the organizer's race finder
};

/** Day the dates and event pages were last checked against the official calendars. */
export const RACES_CHECKED = "2026-12-09";
const HX = (slug: string) => `https://hyrox.com/event/${slug}/`;

export const RACES: Race[] = [
  { brand: "HYROX", city: "London", country: "GB", region: "EU", start: "2026-12-02", end: "2026-12-06" },
  { brand: "HYROX", city: "Milan", country: "IT", region: "EU", start: "2026-12-04", end: "2026-12-06" },
  { brand: "DEKA", city: "Fort Worth", country: "US", region: "US", start: "2026-12-10", end: "2026-12-13", label: "World Championship" },
  { brand: "HYROX", city: "Frankfurt", country: "DE", region: "EU", start: "2026-12-10", end: "2026-12-13", url: HX("fitness-first-hyrox-frankfurt") },
  { brand: "HYROX", city: "Paris", country: "FR", region: "EU", start: "2026-12-12", end: "2026-12-20", url: HX("hyrox-paris-s26-27") },
  { brand: "HYROX", city: "Gent", country: "BE", region: "EU", start: "2026-12-17", end: "2026-12-20", url: HX("hyrox-gent") },
  { brand: "HYROX", city: "Manchester", country: "GB", region: "EU", start: "2027-01-20", end: "2027-01-31", url: HX("hyrox-manchester") },
  { brand: "HYROX", city: "Amsterdam", country: "NL", region: "EU", start: "2027-01-22", end: "2027-01-31", url: HX("hyrox-amsterdam") },
  { brand: "ATHX", city: "London", country: "GB", region: "EU", start: "2027-01-23", end: "2027-01-24" },
  { brand: "HYROX", city: "Toulouse", country: "FR", region: "EU", start: "2027-02-03", end: "2027-02-07", url: HX("hyrox-toulouse-s26-27") },
  { brand: "HYROX", city: "Bilbao", country: "ES", region: "EU", start: "2027-02-05", end: "2027-02-07", url: HX("hyrox-bilbao") },
  { brand: "ATHX", city: "Paris", country: "FR", region: "EU", start: "2027-02-13", end: "2027-02-14" },
  { brand: "ATHX", city: "Valencia", country: "ES", region: "EU", start: "2027-02-20", end: "2027-02-20" },
  { brand: "HYROX", city: "Glasgow", country: "GB", region: "EU", start: "2027-03-10", end: "2027-03-14", url: HX("hyrox-glasgow-2") },
  { brand: "HYROX", city: "Las Vegas", country: "US", region: "US", start: "2027-03-12", end: "2027-03-13", label: "Elite 15" },
  { brand: "HYROX", city: "Madrid", country: "ES", region: "EU", start: "2027-03-17", end: "2027-03-21", url: HX("hyrox-madrid") },
  { brand: "HYROX", city: "Paris Grand Palais", country: "FR", region: "EU", start: "2027-04-08", end: "2027-04-12", url: HX("hyrox-paris-grand-palais-s26-27") },
  { brand: "HYROX", city: "Málaga", country: "ES", region: "EU", start: "2027-04-15", end: "2027-04-18", url: HX("hyrox-malaga") },
  { brand: "HYROX", city: "London Olympia", country: "GB", region: "EU", start: "2027-04-24", end: "2027-05-02", url: HX("hyrox-london-olympia-2") },
  { brand: "HYROX", city: "Minneapolis", country: "US", region: "US", start: "2027-05-07", end: "2027-05-09", url: HX("hyrox-minneapolis-26-27") },
  { brand: "ATHX", city: "Madrid", country: "ES", region: "EU", start: "2027-05-08", end: "2027-05-09" },
  { brand: "HYROX", city: "Lyon", country: "FR", region: "EU", start: "2027-05-12", end: "2027-05-16", url: HX("hyrox-lyon-s26-27") },
  { brand: "HYROX", city: "Cardiff", country: "GB", region: "EU", start: "2027-05-20", end: "2027-05-29", url: HX("hyrox-cardiff-2") },
  { brand: "DEKA", city: "Liverpool", country: "GB", region: "EU", start: "2027-05-28", end: "2027-05-30", label: "EMEA Championship" },
  { brand: "ATHX", city: "Montpellier", country: "FR", region: "EU", start: "2027-05-28", end: "2027-05-29" },
  { brand: "ATHX", city: "Glasgow", country: "GB", region: "EU", start: "2027-06-05", end: "2027-06-06" },
  { brand: "HYROX", city: "Hong Kong", country: "HK", region: "INT", start: "2027-06-10", end: "2027-06-13", label: "World Championships", url: HX("puma-hyrox-world-championships-hong-kong") },
  { brand: "ATHX", city: "Lisbon", country: "PT", region: "EU", start: "2027-06-26", end: "2027-06-27" },
];

const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const d = (iso: string) => new Date(iso + "T00:00:00Z");

export function formatRange(r: Race) {
  const s = d(r.start);
  const e = d(r.end);
  if (r.start === r.end) return fmt.format(s);
  if (s.getUTCMonth() === e.getUTCMonth()) return `${fmt.format(s)}–${e.getUTCDate()}`;
  return `${fmt.format(s)} – ${fmt.format(e)}`;
}

export function upcoming(today = new Date()) {
  const t = today.toISOString().slice(0, 10);
  return RACES.filter((r) => r.end >= t).sort((a, b) => a.start.localeCompare(b.start));
}

export function weeksAway(r: Race, today = new Date()) {
  const ms = d(r.start).getTime() - Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round(ms / (7 * 86400000));
}

/** Upcoming races grouped by month, for the visual timeline. */
export function byMonth(months: number, today = new Date()) {
  const list = upcoming(today);
  const out: { key: string; label: string; year: number; races: Race[] }[] = [];
  for (let i = 0; i < months; i++) {
    const m = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + i, 1));
    const key = m.toISOString().slice(0, 7);
    out.push({
      key,
      label: m.toLocaleString("en-US", { month: "long", timeZone: "UTC" }),
      year: m.getUTCFullYear(),
      races: list.filter((r) => r.start.slice(0, 7) === key || (i === 0 && r.start < key)),
    });
  }
  return out;
}
