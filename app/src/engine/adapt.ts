// Readiness check-in: the member says how they feel, the session adapts with explicit rules.
import { fmtDur } from './dates'
import { runPlan } from './plan'
import type { Log, PlannedSession, Profile, Readiness } from './types'

export const READINESS: { k: Readiness; label: string; sub: string }[] = [
  { k: 'ready', label: 'Ready', sub: 'Slept well, legs feel normal' },
  { k: 'tired', label: 'Tired', sub: 'Short night, stress or heavy legs' },
  { k: 'sore', label: 'Sore or in pain', sub: 'Aching muscles or a joint that hurts' },
]

export function adapt(p: Profile, s: PlannedSession, r: Readiness, logs: Log[] = []): PlannedSession {
  if (r === 'ready') return { ...s, readiness: r, adjustNote: undefined }
  if (s.kind === 'strength') {
    const exercises = s.exercises.map((e) => ({ ...e, hold: true, sets: r === 'tired' ? Math.max(2, e.sets - 1) : e.sets }))
    const adjustNote = r === 'tired'
      ? 'Lighter day: 1 fewer set per exercise and no load increase. Training tired still counts; chasing records does not.'
      : 'Loads stay where they are today. Swap any move that hurts with the ⇄ button. Sharp or joint pain: skip that move and tell us next session.'
    return { ...s, exercises, readiness: r, adjustNote, durationMin: Math.round(s.durationMin * (r === 'tired' ? 0.8 : 1)) }
  }
  const run = s.run!
  if (run.walk != null) return { ...s, readiness: r, adjustNote: 'Run-walk stays as planned: it is easy by design. Walk longer between runs if you need to, and rate the session honestly at the end.' }
  if (run.type === 'intervals') {
    const easy = runPlan(p, 'easy', s.week, logs)
    const what = run.stations ? 'Run + stations' : 'Intervals'
    return {
      ...s, title: 'Easy run', run: { ...easy, summary: `${fmtDur(easy.totalMin)} easy` }, durationMin: easy.totalMin, readiness: r,
      adjustNote: r === 'tired'
        ? `${what} swapped for an easy run in zone 2. Hard efforts on a tired body add fatigue, not speed. ${run.stations ? 'The stations come back' : 'The intervals come back'} next week.`
        : `${what} swapped for an easy run in zone 2. If a pain changes how you run, stop and rest: one run missed costs nothing.`,
    }
  }
  const k = 0.75
  const mins = Math.round(run.totalMin * k)
  return {
    ...s, durationMin: mins, readiness: r,
    run: { ...run, totalMin: mins, distanceKm: Math.round(run.distanceKm * k * 10) / 10, summary: run.summary.startsWith(fmtDur(run.totalMin)) ? `${fmtDur(mins)}${run.summary.slice(fmtDur(run.totalMin).length)}` : run.summary, steps: run.steps.map((st) => ({ ...st, durationSec: st.durationSec ? Math.round(st.durationSec * k) : st.durationSec })) },
    adjustNote: r === 'tired'
      ? `Shortened to ${fmtDur(mins)}, same zone 2. On tired days your heart rate runs higher: let the pace drop to stay in zone.`
      : `Shortened to ${fmtDur(mins)}. If a pain changes how you run, stop and walk home: one run missed costs nothing.`,
  }
}
