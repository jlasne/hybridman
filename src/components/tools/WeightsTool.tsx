"use client";

import { useState } from "react";

type Div = "wo" | "mo" | "wp" | "mp";
const DIVS: { id: Div; label: string }[] = [
  { id: "wo", label: "Women Open" },
  { id: "mo", label: "Men Open" },
  { id: "wp", label: "Women Pro" },
  { id: "mp", label: "Men Pro" },
];

// 2026/27 loads (sled weights include the sled). null = same in every division.
const STATIONS: { name: string; dist: string; kg: Record<Div, number | [number, number] | null>; note?: Partial<Record<Div, string>> }[] = [
  { name: "SkiErg", dist: "1,000 m", kg: { wo: null, mo: null, wp: null, mp: null } },
  { name: "Sled push", dist: "50 m", kg: { wo: 102, mo: 152, wp: 152, mp: 202 } },
  { name: "Sled pull", dist: "50 m", kg: { wo: 78, mo: 103, wp: 103, mp: 153 } },
  { name: "Burpee broad jumps", dist: "80 m", kg: { wo: null, mo: null, wp: null, mp: null } },
  { name: "Rowing", dist: "1,000 m", kg: { wo: null, mo: null, wp: null, mp: null } },
  { name: "Farmers carry", dist: "200 m", kg: { wo: [2, 16], mo: [2, 24], wp: [2, 24], mp: [2, 32] } },
  { name: "Sandbag lunges", dist: "100 m", kg: { wo: 10, mo: 20, wp: 20, mp: 30 } },
  {
    name: "Wall balls",
    dist: "100 reps",
    kg: { wo: 4, mo: 6, wp: 6, mp: 9 },
    note: { wo: "to 2.70 m", mo: "to 3.00 m", wp: "to 2.70 m", mp: "to 3.00 m" },
  },
];

const toLb = (kg: number) => Math.round(kg * 2.20462);

export default function WeightsTool() {
  const [div, setDiv] = useState<Div>("mo");
  const [unit, setUnit] = useState<"kg" | "lb">("kg");

  const fmt = (v: number | [number, number] | null) => {
    if (v === null) return null;
    if (Array.isArray(v)) return `${v[0]} × ${unit === "kg" ? v[1] : toLb(v[1])} ${unit}`;
    return `${unit === "kg" ? v : toLb(v)} ${unit}`;
  };

  return (
    <div className="tool">
      <div className="tool__bar">
        <div className="seg" role="tablist" aria-label="Division">
          {DIVS.map((d) => (
            <button key={d.id} type="button" role="tab" aria-selected={div === d.id} className="seg__btn" onClick={() => setDiv(d.id)}>
              {d.label}
            </button>
          ))}
        </div>
        <div className="seg seg--sm" role="group" aria-label="Unit">
          {(["kg", "lb"] as const).map((u) => (
            <button key={u} type="button" aria-pressed={unit === u} className="seg__btn" onClick={() => setUnit(u)}>
              {u}
            </button>
          ))}
        </div>
      </div>

      <ol className="wt">
        {STATIONS.map((s, i) => {
          const load = fmt(s.kg[div]);
          return (
            <li key={s.name} className={`wt__row ${load ? "" : "is-same"}`}>
              <span className="wt__n">{String(i + 1).padStart(2, "0")}</span>
              <span className="wt__name">
                {s.name}
                <small>{s.dist}</small>
              </span>
              <span className="wt__load">
                {load ?? "Same in every division"}
                {load && s.note?.[div] ? <small>{s.note[div]}</small> : null}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="tool__foot">Sled weights include the sled. Pounds rounded to the nearest pound.</p>
    </div>
  );
}
