"use client";

import { useMemo, useState } from "react";

// Race mode: Riegel formula, T2 = T1 × (D2 / D1)^1.06 (the constant used by
// the Runner's World calculator, cited in Vickers & Vertosick 2016).
// Easy mode: Daniels & Gilbert VO2 equations, with easy runs at 59 to 74% of
// VO2max (Daniels' Running Formula). A rough estimate, flagged as such.
const K = 1.06;
const MILE = 1609.344;
const EASY_LO = 0.59;
const EASY_HI = 0.74;

const DISTANCES = [
  { id: "1k", label: "1 km", m: 1000, note: "1 HYROX run" },
  { id: "mile", label: "1 mile", m: MILE },
  { id: "5k", label: "5K", m: 5000 },
  { id: "8k", label: "8 km", m: 8000, note: "all 8 HYROX runs, fresh" },
  { id: "10k", label: "10K", m: 10000 },
  { id: "half", label: "Half", m: 21097.5, full: "Half marathon" },
  { id: "marathon", label: "Marathon", m: 42195, note: "often 10+ min slower" },
];
const INPUTS = DISTANCES.filter((d) => d.id !== "8k");

// Daniels & Gilbert: oxygen cost of running at v (m/min), and the share of
// VO2max a runner can hold for t minutes.
const vo2 = (v: number) => -4.6 + 0.182258 * v + 0.000104 * v * v;
const pct = (t: number) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
const vdotFromRace = (m: number, sec: number) => vo2(m / (sec / 60)) / pct(sec / 60);
const raceFromVdot = (vdot: number, m: number) => {
  let lo = 60, hi = 60 * 60 * 12;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (vdotFromRace(m, mid) > vdot) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
};
// Speed (m/min) at which running costs a given VO2.
const speedAt = (v: number) => (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (v + 4.6))) / (2 * 0.000104);

const pad = (n: number) => String(n).padStart(2, "0");
const fmt = (s: number) => {
  const r = Math.round(s);
  const h = Math.floor(r / 3600);
  const m = Math.floor((r % 3600) / 60);
  const sec = r % 60;
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
};
// Reads "25:00", "1:55:00", "1h42", "1h42m05", "42min30", "4'30", "25" (minutes)
// → seconds; NaN if unreadable.
const UNIT: Record<string, number> = { h: 3600, m: 60, min: 60, mn: 60, "'": 60, s: 1, sec: 1, '"': 1, "''": 1 };
const parse = (txt: string) => {
  const t = txt.trim().toLowerCase().replace(/\s+/g, "");
  if (/[a-z'"]/.test(t)) {
    const tokens = [...t.matchAll(/(\d+(?:[.,]\d+)?)(h|min|mn|m|sec|s|''|'|")?/g)];
    if (!tokens.length || tokens.map((x) => x[0]).join("") !== t) return NaN;
    let total = 0;
    let prev = 0;
    for (const [, num, u] of tokens) {
      // A number with no unit takes the next unit down: "1h42" = 1 h 42 min, "4m30" = 4 min 30 s.
      const mult = u ? UNIT[u] : prev === 3600 ? 60 : prev === 60 ? 1 : 60;
      if (prev && mult >= prev) return NaN;
      total += parseFloat(num.replace(",", ".")) * mult;
      prev = mult;
    }
    return total;
  }
  const parts = t.split(/[:.,]+/).filter(Boolean).map(Number);
  if (!parts.length || parts.some((n) => !Number.isFinite(n) || n < 0)) return NaN;
  if (parts.length === 1) return parts[0] * 60;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return NaN;
};

function TimeField({ label, value, onChange, step, unit }: { label: string; value: string; onChange: (v: string) => void; step: number; unit?: string }) {
  const s = parse(value);
  const bump = (d: number) => onChange(fmt(Math.max(step, (Number.isFinite(s) ? s : 0) + d)));
  return (
    <label className="tfield">
      <span className="tfield__label">{label}</span>
      <span className={`tfield__box${Number.isFinite(s) && s > 0 ? "" : " is-bad"}`}>
        <button type="button" onClick={() => bump(-step)} aria-label={`${label}: ${step} seconds less`}>−</button>
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => Number.isFinite(s) && s > 0 && onChange(fmt(s))}
          inputMode="text" autoComplete="off" spellCheck={false} aria-label={label} />
        {unit ? <em>{unit}</em> : null}
        <button type="button" onClick={() => bump(step)} aria-label={`${label}: ${step} seconds more`}>+</button>
      </span>
    </label>
  );
}

export default function PredictorTool() {
  const [mode, setMode] = useState<"race" | "easy">("race");
  const [dist, setDist] = useState("5k");
  const [time, setTime] = useState("25:00");
  const [unit, setUnit] = useState<"km" | "mile">("km");
  const [easyFast, setEasyFast] = useState("6:00");
  const [easySlow, setEasySlow] = useState("6:45");

  const base = INPUTS.find((d) => d.id === dist) ?? INPUTS[2];
  const t = parse(time);
  const raceStep = t < 15 * 60 ? 5 : t < 3600 ? 10 : 60;
  const unitM = unit === "km" ? 1000 : MILE;

  const out = useMemo(() => {
    const row = (d: (typeof DISTANCES)[number], lo: number, hi: number) => ({ ...d, lo, hi });
    if (mode === "race") {
      if (!(t > 0) || t / (base.m / 1000) < 150) return null;
      const vdot = vdotFromRace(base.m, t);
      // Easy pace per km at 74% (fast end) and 59% (slow end) of VDOT.
      const easy = [EASY_HI, EASY_LO].map((p) => 1000 / speedAt(p * vdot) * 60);
      return { rows: DISTANCES.map((d) => { const x = t * Math.pow(d.m / base.m, K); return row(d, x, x); }), easy };
    }
    const f = parse(easyFast), s = parse(easySlow);
    if (!(f > 0 && s > 0)) return null;
    const [fast, slow] = f <= s ? [f, s] : [s, f];
    if (fast / (unitM / 1000) < 180) return null;
    // Fast end of the range ≈ 74% of VO2max, slow end ≈ 59%.
    const a = vo2(unitM / (fast / 60)) / EASY_HI;
    const b = vo2(unitM / (slow / 60)) / EASY_LO;
    const [vLo, vHi] = a <= b ? [a, b] : [b, a];
    if (vLo < 15) return null;
    return { rows: DISTANCES.map((d) => row(d, raceFromVdot(vHi, d.m), raceFromVdot(vLo, d.m))), easy: null };
  }, [mode, t, base.m, easyFast, easySlow, unitM]);

  return (
    <div className="tool">
      <div className="seg" role="tablist" aria-label="What do you know?">
        <button type="button" role="tab" aria-selected={mode === "race"} className={mode === "race" ? "is-on" : ""} onClick={() => setMode("race")}>
          A race time <small>most accurate</small>
        </button>
        <button type="button" role="tab" aria-selected={mode === "easy"} className={mode === "easy" ? "is-on" : ""} onClick={() => setMode("easy")}>
          My easy run pace <small>rough estimate</small>
        </button>
      </div>

      {mode === "race" ? (
        <div className="tool__inputs">
          <div className="tfield">
            <span className="tfield__label">Distance</span>
            <div className="chips" role="radiogroup" aria-label="Race distance">
              {INPUTS.map((d) => (
                <button key={d.id} type="button" role="radio" aria-checked={d.id === dist} className={d.id === dist ? "is-on" : ""} onClick={() => setDist(d.id)}>
                  {d.label}
                </button>
              ))}
            </div>
          </div>
          <TimeField label="Your time" value={time} onChange={setTime} step={raceStep} />
        </div>
      ) : (
        <div className="tool__inputs">
          <div className="tfield">
            <span className="tfield__label">Pace per</span>
            <div className="chips" role="radiogroup" aria-label="Pace unit">
              {(["km", "mile"] as const).map((u) => (
                <button key={u} type="button" role="radio" aria-checked={unit === u} className={unit === u ? "is-on" : ""} onClick={() => setUnit(u)}>
                  {u}
                </button>
              ))}
            </div>
          </div>
          <TimeField label="Easy pace, from" value={easyFast} onChange={setEasyFast} step={5} unit={`/${unit}`} />
          <TimeField label="to" value={easySlow} onChange={setEasySlow} step={5} unit={`/${unit}`} />
        </div>
      )}

      {mode === "easy" ? (
        <p className="tool__note">No race yet? This guesses your race times from the pace you can chat at. It is far less precise than a race: use it to pick a first goal, then race a 5K and switch tabs.</p>
      ) : null}

      {out ? (
        <>
          <div className="predict" role="table" aria-label="Equivalent times">
            <div className="predict__row predict__head" role="row">
              <span role="columnheader">Distance</span>
              <span role="columnheader">Time</span>
              <span role="columnheader">Per km</span>
              <span role="columnheader">Per mile</span>
            </div>
            {out.rows.map((r) => {
              const you = mode === "race" && r.id === base.id;
              const range = Math.round(r.hi) - Math.round(r.lo) >= 1;
              const per = (u: number) => (range ? `${fmt(r.lo / (r.m / u))} to ${fmt(r.hi / (r.m / u))}` : fmt(r.lo / (r.m / u)));
              return (
                <div key={r.id} className={`predict__row${you ? " is-you" : ""}${range ? " is-range" : ""}`} role="row">
                  <span role="cell">
                    <b>{r.full ?? r.label}</b>
                    {you ? <small>your race</small> : r.note ? <small>{r.note}</small> : null}
                  </span>
                  <span role="cell" className="predict__time">{range ? `${fmt(r.lo)} to ${fmt(r.hi)}` : fmt(r.lo)}</span>
                  <span role="cell">{per(1000)}</span>
                  <span role="cell">{per(MILE)}</span>
                </div>
              );
            })}
          </div>
          {out.easy ? (
            <p className="tool__easy">
              Your easy runs: <b>{fmt(out.easy[0])} to {fmt(out.easy[1])}</b> per km ({fmt(out.easy[0] * MILE / 1000)} to {fmt(out.easy[1] * MILE / 1000)} per mile).
            </p>
          ) : null}
        </>
      ) : (
        <p className="tool__warn">{mode === "race" ? "Type a time like 25:00, 1:42:00 or 1h42, slower than 2:30 per km." : "Type 2 paces like 6:00 and 6:45, slower than 3:00 per km."}</p>
      )}
      <p className="tool__foot">
        {mode === "race"
          ? "Use a recent race or an all-out time trial, not an easy run. Race times: Riegel formula (k = 1.06). Easy pace: 59 to 74% of VO2max (Daniels)."
          : "Easy pace = 59 to 74% of VO2max (Daniels and Gilbert). The faster your easy pace for the same effort, the faster you race."}
      </p>
    </div>
  );
}
