"use client";

import { Fragment, useMemo, useState } from "react";
import type { Brand, Race } from "@/lib/races";

/* Git-graph style race calendar: one coloured lane per brand running down the page,
   one dot per race on its lane, and just the city and date next to it. */

const BRANDS: Brand[] = ["HYROX", "ATHX", "DEKA"];
const REGIONS = [
  { value: "ALL", label: "US & Europe" },
  { value: "EU", label: "Europe" },
  { value: "US", label: "US" },
] as const;
const FIRST = 14; // rows shown before "Show all"

const dt = (iso: string) => new Date(iso + "T00:00:00Z");
const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

function range(r: Race) {
  const s = dt(r.start);
  const e = dt(r.end);
  if (r.start === r.end) return day.format(s);
  if (s.getUTCMonth() === e.getUTCMonth()) return `${day.format(s)}–${e.getUTCDate()}`;
  return `${day.format(s)} – ${day.format(e)}`;
}

export default function RaceTimeline({ races, today, compact = 0 }: { races: Race[]; today: string; compact?: number }) {
  const [brands, setBrands] = useState<Brand[]>(BRANDS);
  const [region, setRegion] = useState<(typeof REGIONS)[number]["value"]>("ALL");
  const [all, setAll] = useState(false);
  const todayMs = dt(today).getTime();

  const list = useMemo(
    () =>
      races.filter(
        (r) => brands.includes(r.brand) && (region === "ALL" || r.region === region || (region === "EU" && r.region === "INT")),
      ),
    [races, brands, region],
  );
  const shown = compact ? list.slice(0, compact) : all ? list : list.slice(0, FIRST);

  const toggle = (b: Brand) =>
    setBrands((cur) => (cur.includes(b) ? (cur.length === 1 ? cur : cur.filter((x) => x !== b)) : [...cur, b]));

  const lanes = (active?: Brand) => (
    <span className="rg__lanes" aria-hidden="true">
      {BRANDS.map((b) => (
        <span key={b} className={`rg__lane rg__lane--${b.toLowerCase()} ${brands.includes(b) ? "" : "is-off"}`}>
          {active === b && <i className="rg__node" />}
        </span>
      ))}
    </span>
  );

  let lastMonth = "";

  return (
    <div className={`rg ${compact ? "rg--compact" : ""}`}>
      {!compact && (
      <div className="rg__filters" role="group" aria-label="Filter races">
        <div className="rg__group">
          {BRANDS.map((b) => (
            <button
              key={b}
              type="button"
              className={`rg__filter rg__filter--${b.toLowerCase()}`}
              aria-pressed={brands.includes(b)}
              onClick={() => toggle(b)}
            >
              <span className="rg__swatch" aria-hidden="true" />
              {b}
            </button>
          ))}
        </div>
        <div className="rg__group">
          {REGIONS.map((r) => (
            <button key={r.value} type="button" className="rg__filter" aria-pressed={region === r.value} onClick={() => setRegion(r.value)}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
      )}

      <ol className="rg__list">
        <li className="rg__row rg__row--today">
          <span className="rg__date">Today</span>
          {lanes()}
          <span className="rg__todayline" aria-hidden="true" />
        </li>

        {shown.map((r) => {
          const m = r.start.slice(0, 7);
          const newMonth = m !== lastMonth;
          lastMonth = m;
          const weeks = Math.round((dt(r.start).getTime() - todayMs) / (7 * 86400000));
          const live = r.start <= today && r.end >= today;
          return (
            <Fragment key={r.brand + r.city + r.start}>
              {newMonth && (
                <li className="rg__row rg__row--month" aria-hidden="true">
                  <span className="rg__date" />
                  {lanes()}
                  <span className="rg__month serif">{monthLabel.format(dt(m + "-01"))}</span>
                </li>
              )}
              <li className={`rg__row rg__row--race rg__row--${r.brand.toLowerCase()} ${r.label ? "is-major" : ""}`}>
                <span className="rg__date">{range(r)}</span>
                {lanes(r.brand)}
                <span className="rg__label">
                  <span className="rg__city">{r.city}</span>
                  <span className="rg__meta">
                    {r.brand}
                    {r.label ? ` · ${r.label}` : ""} · {r.country}
                  </span>
                </span>
                <span className="rg__when">{live ? "Live now" : weeks <= 0 ? "This week" : `${weeks} wk`}</span>
              </li>
            </Fragment>
          );
        })}
      </ol>

      {!compact && list.length > FIRST && (
        <button type="button" className="rg__more link" onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer races" : `Show all ${list.length} races`}
        </button>
      )}
    </div>
  );
}
