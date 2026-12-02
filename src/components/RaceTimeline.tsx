"use client";

import { useMemo, useState } from "react";
import type { Brand, Race } from "@/lib/races";

type Month = { key: string; label: string; year: number; races: Race[] };

const BRANDS: Brand[] = ["HYROX", "ATHX", "DEKA"];
const REGIONS = [
  { value: "ALL", label: "US & Europe" },
  { value: "EU", label: "Europe" },
  { value: "US", label: "US" },
] as const;

const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const dt = (iso: string) => new Date(iso + "T00:00:00Z");

function range(r: Race) {
  const s = dt(r.start);
  const e = dt(r.end);
  if (r.start === r.end) return fmt.format(s);
  if (s.getUTCMonth() === e.getUTCMonth()) return `${fmt.format(s)}–${e.getUTCDate()}`;
  return `${fmt.format(s)} – ${fmt.format(e)}`;
}

export default function RaceTimeline({ months, today }: { months: Month[]; today: string }) {
  const [brands, setBrands] = useState<Brand[]>(BRANDS);
  const [region, setRegion] = useState<(typeof REGIONS)[number]["value"]>("ALL");
  const todayMs = dt(today).getTime();

  const filtered = useMemo(
    () =>
      months.map((m) => ({
        ...m,
        races: m.races.filter((r) => brands.includes(r.brand) && (region === "ALL" || r.region === region || (region === "EU" && r.region === "INT"))),
      })),
    [months, brands, region],
  );

  const toggle = (b: Brand) =>
    setBrands((cur) => (cur.includes(b) ? (cur.length === 1 ? cur : cur.filter((x) => x !== b)) : [...cur, b]));

  return (
    <div className="tl">
      <div className="tl__filters" role="group" aria-label="Filter races">
        <div className="tl__group">
          {BRANDS.map((b) => (
            <button
              key={b}
              type="button"
              className={`tl__filter tl__filter--${b.toLowerCase()}`}
              aria-pressed={brands.includes(b)}
              onClick={() => toggle(b)}
            >
              <span className="tl__swatch" aria-hidden="true" />
              {b}
            </button>
          ))}
        </div>
        <div className="tl__group">
          {REGIONS.map((r) => (
            <button key={r.value} type="button" className="tl__filter" aria-pressed={region === r.value} onClick={() => setRegion(r.value)}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="tl__scroller" data-lenis-prevent>
        <ol className="tl__months">
          {filtered.map((m) => {
            const first = dt(m.key + "-01");
            const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
            const isThisMonth = today.slice(0, 7) === m.key;
            const todayPos = isThisMonth ? ((dt(today).getUTCDate() - 1) / (days - 1)) * 100 : null;
            return (
              <li key={m.key} className="tl__month">
                <div className="tl__mhead">
                  <p className="tl__mname">
                    {m.label} <span>{m.year}</span>
                  </p>
                  <p className="tl__count">
                    {m.races.length} {m.races.length === 1 ? "race" : "races"}
                  </p>
                </div>

                {/* Day ruler: one tick per day, a dot on each race's start day */}
                <div className="tl__ruler" aria-hidden="true">
                  <span className="grad-rule" />
                  {m.races.map((r) => {
                    const day = r.start.slice(0, 7) === m.key ? dt(r.start).getUTCDate() : 1;
                    return (
                      <i
                        key={r.brand + r.city + r.start}
                        className={`tl__pin tl__pin--${r.brand.toLowerCase()}`}
                        style={{ left: `${((day - 1) / (days - 1)) * 100}%` }}
                      />
                    );
                  })}
                  {todayPos !== null && (
                    <b className="tl__today" style={{ left: `${todayPos}%` }}>
                      Today
                    </b>
                  )}
                </div>

                <ul className="tl__races">
                  {m.races.length === 0 && <li className="tl__empty">No race with these filters.</li>}
                  {m.races.map((r) => {
                    const weeks = Math.round((dt(r.start).getTime() - todayMs) / (7 * 86400000));
                    const live = r.start <= today && r.end >= today;
                    return (
                      <li key={r.brand + r.city + r.start} className={`tl__race tl__race--${r.brand.toLowerCase()}`}>
                        <div className="tl__race-top">
                          <span className="tl__brand">{r.brand}</span>
                          <span className="tl__when">{live ? "Live now" : weeks <= 0 ? "This week" : `In ${weeks} wk`}</span>
                        </div>
                        <p className="tl__city">{r.city}</p>
                        <p className="tl__meta">
                          <span>{range(r)}</span>
                          <span>{r.country}</span>
                        </p>
                        {r.label && <p className="tl__label serif">{r.label}</p>}
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
