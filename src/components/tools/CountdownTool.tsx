"use client";

import { useMemo, useState } from "react";
import { RACES } from "@/lib/races";

const DAY = 86400000;
const dt = (iso: string) => new Date(iso + "T00:00:00Z");

const PHASES = [
  { id: "base", label: "Base", from: Infinity, to: 12, text: "Build your base. Muscle and running both progress. Fix your weakest station now." },
  { id: "prep", label: "Race prep", from: 12, to: 2, text: "Push your running and race-specific work. Two lifting sessions a week keep your strength." },
  { id: "taper", label: "Taper", from: 2, to: 1, text: "Cut your volume by about half and keep some intensity. Arrive fresh." },
  { id: "race", label: "Race week", from: 1, to: 0, text: "Short, easy sessions. Sleep, eat well, check your division and start time." },
];

export default function CountdownTool() {
  const todayIso = new Date().toISOString().slice(0, 10);
  const options = useMemo(() => RACES.filter((r) => r.start >= todayIso), [todayIso]);
  // Open on the first race about 12 weeks away, so the phases read well
  const first = options.find((r) => dt(r.start).getTime() - dt(todayIso).getTime() >= 70 * DAY) ?? options[0];
  const [date, setDate] = useState(first?.start ?? todayIso);
  const [name, setName] = useState(first ? `${first.brand} ${first.city}` : "My race");

  const days = Math.round((dt(date).getTime() - dt(todayIso).getTime()) / DAY);
  const weeks = days / 7;
  const phase = days < 0 ? null : PHASES.find((p) => weeks <= p.from && weeks > p.to) ?? PHASES[3];
  const progress = Math.max(0, Math.min(1, 1 - weeks / 16));

  function ics() {
    const d = date.replace(/-/g, "");
    const body = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Hybridman//Race countdown//EN",
      "BEGIN:VEVENT",
      `UID:${d}-${name.replace(/\W+/g, "")}@hybridman.app`,
      `DTSTART;VALUE=DATE:${d}`,
      `SUMMARY:${name}`,
      "DESCRIPTION:Race day. Planned with hybridman.app",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([body], { type: "text/calendar" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "race-day.ics";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="tool">
      <div className="tool__inputs">
        <label className="tf tf--wide">
          <span>Pick a race</span>
          <select
            value={options.findIndex((r) => r.start === date && `${r.brand} ${r.city}` === name)}
            onChange={(e) => {
              const r = options[+e.target.value];
              if (r) {
                setDate(r.start);
                setName(`${r.brand} ${r.city}`);
              }
            }}
          >
            <option value={-1}>Custom date</option>
            {options.map((r, i) => (
              <option key={r.brand + r.city + r.start} value={i}>
                {r.brand} {r.city} · {dt(r.start).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}
              </option>
            ))}
          </select>
        </label>
        <label className="tf">
          <span>Or a date</span>
          <input
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setName("My race");
            }}
          />
        </label>
      </div>

      {days < 0 ? (
        <p className="tool__warn">This date has passed. Pick an upcoming race.</p>
      ) : (
        <>
          <div className="tool__result">
            <div>
              <p className="tool__k">{name}</p>
              <p className="tool__big">
                {Math.floor(weeks)}
                <small>weeks</small> {days % 7}
                <small>days</small>
              </p>
            </div>
            <div className="tool__phase">
              <p className="tool__k">You are in</p>
              <p className="tool__mid">{phase?.label}</p>
              <p className="tool__txt">{phase?.text}</p>
            </div>
          </div>
          <div className="cd" aria-hidden="true">
            <div className="cd__bar">
              <span style={{ width: "25%" }}>Base</span>
              <span style={{ width: "62.5%" }}>Race prep</span>
              <span style={{ width: "6.25%" }}>Taper</span>
              <span style={{ width: "6.25%" }}>Race</span>
            </div>
            <i className="cd__you" style={{ left: `${progress * 100}%` }} />
          </div>
          <button type="button" className="btn tool__ics" onClick={ics}>
            <span className="roll">
              <span className="roll__a">Add race day to my calendar</span>
              <span className="roll__b" aria-hidden="true">Add race day to my calendar</span>
            </span>
          </button>
        </>
      )}
    </div>
  );
}
