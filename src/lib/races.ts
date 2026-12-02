// Seed list for the race ticker. Source: official calendars (hyrox.com, athxgames.com,
// spartan.com), read 2026-12-02. Dates can move: the full calendar page will refresh weekly.
export type Race = {
  brand: "HYROX" | "ATHX" | "DEKA";
  city: string;
  country: string;
  start: string; // ISO date
  end: string; // ISO date
  label?: string;
};

export const RACES: Race[] = [
  { brand: "HYROX", city: "London", country: "UK", start: "2026-12-02", end: "2026-12-06" },
  { brand: "HYROX", city: "Milan", country: "IT", start: "2026-12-04", end: "2026-12-06" },
  { brand: "DEKA", city: "Fort Worth", country: "US", start: "2026-12-10", end: "2026-12-13", label: "World Championship" },
  { brand: "HYROX", city: "Frankfurt", country: "DE", start: "2026-12-10", end: "2026-12-13" },
  { brand: "HYROX", city: "Paris", country: "FR", start: "2026-12-12", end: "2026-12-20" },
  { brand: "HYROX", city: "Amsterdam", country: "NL", start: "2027-01-22", end: "2027-01-31" },
  { brand: "ATHX", city: "London", country: "UK", start: "2027-01-23", end: "2027-01-24" },
  { brand: "ATHX", city: "Paris", country: "FR", start: "2027-02-13", end: "2027-02-14" },
  { brand: "HYROX", city: "Las Vegas", country: "US", start: "2027-03-12", end: "2027-03-13", label: "Elite 15" },
  { brand: "HYROX", city: "Madrid", country: "ES", start: "2027-03-17", end: "2027-03-21" },
  { brand: "HYROX", city: "Paris Grand Palais", country: "FR", start: "2027-04-08", end: "2027-04-12" },
  { brand: "DEKA", city: "Liverpool", country: "UK", start: "2027-05-28", end: "2027-05-30", label: "EMEA Championship" },
  { brand: "HYROX", city: "Hong Kong", country: "HK", start: "2027-06-10", end: "2027-06-13", label: "World Championships" },
  { brand: "ATHX", city: "Lisbon", country: "PT", start: "2027-06-26", end: "2027-06-27" },
];

const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function formatRange(r: Race) {
  const s = new Date(r.start + "T00:00:00Z");
  const e = new Date(r.end + "T00:00:00Z");
  if (r.start === r.end) return fmt.format(s);
  if (s.getUTCMonth() === e.getUTCMonth()) return `${fmt.format(s)}–${e.getUTCDate()}`;
  return `${fmt.format(s)} – ${fmt.format(e)}`;
}

export function upcoming(today = new Date()) {
  const t = today.toISOString().slice(0, 10);
  return RACES.filter((r) => r.end >= t).sort((a, b) => a.start.localeCompare(b.start));
}
