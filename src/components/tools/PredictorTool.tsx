"use client";

import { useMemo, useState } from "react";

// Riegel formula: T2 = T1 × (D2 / D1)^k, with k = 1.06 (the constant used by
// the Runner's World calculator, cited in Vickers & Vertosick 2016).
const K = 1.06;
const MILE = 1609.344;

const DISTANCES = [
  { id: "1k", label: "1 km", m: 1000, note: "1 HYROX run" },
  { id: "mile", label: "1 mile", m: MILE },
  { id: "5k", label: "5K", m: 5000 },
  { id: "8k", label: "8 km", m: 8000, note: "all 8 HYROX runs, fresh" },
  { id: "10k", label: "10K", m: 10000 },
  { id: "half", label: "Half marathon", m: 21097.5 },
  { id: "marathon", label: "Marathon", m: 42195, note: "often 10+ min slower" },
];

const INPUTS = DISTANCES.filter((d) => d.id !== "8k");

const pad = (n: number) => String(n).padStart(2, "0");
const fmt = (s: number) => {
  const r = Math.round(s);
  const h = Math.floor(r / 3600);
  const m = Math.floor((r % 3600) / 60);
  const sec = r % 60;
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
};
const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Math.floor(+v || 0)));

export default function PredictorTool() {
  const [dist, setDist] = useState("5k");
  const [h, setH] = useState(0);
  const [m, setM] = useState(25);
  const [s, setS] = useState(0);

  const base = INPUTS.find((d) => d.id === dist) ?? INPUTS[2];
  const t = h * 3600 + m * 60 + s;
  // Guard against typos: below 2:30 per km is elite pace.
  const ok = t > 0 && t / (base.m / 1000) >= 150;

  const rows = useMemo(
    () =>
      DISTANCES.map((d) => {
        const time = t * Math.pow(d.m / base.m, K);
        return { ...d, time, perKm: time / (d.m / 1000), perMile: time / (d.m / MILE) };
      }),
    [t, base.m],
  );

  return (
    <div className="tool">
      <div className="tool__inputs">
        <label className="tf">
          <span>Your recent race</span>
          <span className="tf__row">
            <select value={dist} onChange={(e) => setDist(e.target.value)} aria-label="Race distance">
              {INPUTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </span>
        </label>
        <label className="tf">
          <span>Your time</span>
          <span className="tf__row">
            <input type="number" min={0} max={9} value={h} onChange={(e) => setH(clamp(+e.target.value, 9))} aria-label="Hours" />
            <em>h</em>
            <input type="number" min={0} max={59} value={m} onChange={(e) => setM(clamp(+e.target.value, 59))} aria-label="Minutes" />
            <em>min</em>
            <input type="number" min={0} max={59} value={s} onChange={(e) => setS(clamp(+e.target.value, 59))} aria-label="Seconds" />
            <em>s</em>
          </span>
        </label>
      </div>

      {ok ? (
        <div className="predict" role="table" aria-label="Equivalent times">
          <div className="predict__row predict__head" role="row">
            <span role="columnheader">Distance</span>
            <span role="columnheader">Time</span>
            <span role="columnheader">Per km</span>
            <span role="columnheader">Per mile</span>
          </div>
          {rows.map((r) => (
            <div key={r.id} className={`predict__row${r.id === base.id ? " is-you" : ""}`} role="row">
              <span role="cell">
                <b>{r.label}</b>
                {r.id === base.id ? <small>your race</small> : r.note ? <small>{r.note}</small> : null}
              </span>
              <span role="cell" className="predict__time">{fmt(r.time)}</span>
              <span role="cell">{fmt(r.perKm)}</span>
              <span role="cell">{fmt(r.perMile)}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="tool__warn">Enter a time slower than 2:30 per km.</p>
      )}
      <p className="tool__foot">Use a recent race or an all-out time trial, not an easy run. Example values pre-filled. Formula: Riegel, k = 1.06.</p>
    </div>
  );
}
