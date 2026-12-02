"use client";

import { useMemo, useState } from "react";

const pad = (n: number) => String(n).padStart(2, "0");
const fmtMS = (s: number) => `${Math.floor(s / 60)}:${pad(Math.round(s % 60))}`;
const fmtHMS = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.round(s % 60);
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
};

export default function PaceTool() {
  const [goalH, setGoalH] = useState(1);
  const [goalM, setGoalM] = useState(30);
  const [stations, setStations] = useState(38);
  const [roxzone, setRoxzone] = useState(7);

  const r = useMemo(() => {
    const goal = goalH * 3600 + goalM * 60;
    const run = goal - stations * 60 - roxzone * 60;
    return { goal, run, pace: run / 8, ok: run > 8 * 150 };
  }, [goalH, goalM, stations, roxzone]);

  let cum = 0;

  return (
    <div className="tool">
      <div className="tool__inputs">
        <label className="tf">
          <span>Goal time</span>
          <span className="tf__row">
            <input type="number" min={0} max={3} value={goalH} onChange={(e) => setGoalH(Math.max(0, Math.min(3, +e.target.value || 0)))} aria-label="Hours" />
            <em>h</em>
            <input type="number" min={0} max={59} value={goalM} onChange={(e) => setGoalM(Math.max(0, Math.min(59, +e.target.value || 0)))} aria-label="Minutes" />
            <em>min</em>
          </span>
        </label>
        <label className="tf">
          <span>Total station time</span>
          <span className="tf__row">
            <input type="number" min={10} max={120} value={stations} onChange={(e) => setStations(Math.max(0, +e.target.value || 0))} />
            <em>min</em>
          </span>
        </label>
        <label className="tf">
          <span>Roxzone time</span>
          <span className="tf__row">
            <input type="number" min={0} max={30} value={roxzone} onChange={(e) => setRoxzone(Math.max(0, +e.target.value || 0))} />
            <em>min</em>
          </span>
        </label>
      </div>

      {r.ok ? (
        <>
          <div className="tool__result">
            <div>
              <p className="tool__k">Pace per 1 km run</p>
              <p className="tool__big">
                {fmtMS(r.pace)}
                <small>/km</small>
              </p>
            </div>
            <div>
              <p className="tool__k">Total running</p>
              <p className="tool__mid">{fmtHMS(r.run)}</p>
            </div>
            <div>
              <p className="tool__k">Goal</p>
              <p className="tool__mid">{fmtHMS(r.goal)}</p>
            </div>
          </div>
          <ol className="splits" aria-label="Run splits">
            {Array.from({ length: 8 }).map((_, i) => {
              cum += r.pace;
              return (
                <li key={i}>
                  <span>Run {i + 1}</span>
                  <b>{fmtMS(r.pace)}</b>
                  <small>{fmtHMS(cum)} of running</small>
                </li>
              );
            })}
          </ol>
        </>
      ) : (
        <p className="tool__warn">Station and Roxzone time leave too little time for 8 km. Raise your goal time or lower the station time.</p>
      )}
      <p className="tool__foot">Example values pre-filled. Replace them with your own station times from training.</p>
    </div>
  );
}
