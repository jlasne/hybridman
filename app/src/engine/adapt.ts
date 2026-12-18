// Readiness check-in: the member says how they feel, the session adapts with explicit rules.
import { fmtDur } from './dates'
import { runPlan, strengthMinutes } from './plan'
import type { Log, PlannedSession, Profile, Readiness, RunPlan } from './types'

export const READINESS: { k: Readiness; label: string; sub: string }[] = [
  { k: 'ready', label: 'Ready', sub: 'Slept well, legs feel normal' },
  { k: 'tired', label: 'Tired', sub: 'Short night, stress or heavy legs' },
  { k: 'sore', label: 'Sore or in pain', sub: 'Aching muscles or a joint that hurts' },
  { k: 'sick', label: 'Sick', sub: 'A cold, the flu or a fever' },
]

/** "Sick" asks one question (founder, Dec 18, 2026, SEC-16). Yes: today is rest and the plan pauses (Profile.sick).
 *  No, above the neck only: today runs easy (adapt 'sick'). */
export const SICK_ASK = { q: 'Fever or chest symptoms?', yes: 'Yes', yesSub: 'Fever, a cough, a tight chest or aching all over', no: 'No, above the neck only', noSub: 'A runny nose, sneezing or a sore throat' }
/** Sick, above the neck only: one easy session of 30 min at most, effort RPE 6 or below. */
export const SICK_MAX_MIN = 30

/** A run plan cut to k of its time: minutes, distance, the time steps and the summary's leading duration. */
function scaleRun(run: RunPlan, k: number): RunPlan {
  const mins = Math.round(run.totalMin * k)
  return { ...run, totalMin: mins, distanceKm: Math.round(run.distanceKm * k * 10) / 10, summary: run.summary.startsWith(fmtDur(run.totalMin)) ? `${fmtDur(mins)}${run.summary.slice(fmtDur(run.totalMin).length)}` : run.summary, steps: run.steps.map((st) => ({ ...st, durationSec: st.durationSec ? Math.round(st.durationSec * k) : st.durationSec })) }
}

/** Founder, Dec 18, 2026 (SEC-16): sick above the neck only. An easy run or lift at RPE 6 or below, 30 min at most, no
 *  intervals. Lifting: 2 sets per move at most, no load increase, the last moves leave until it fits 30 min. */
function sick(p: Profile, s: PlannedSession, logs: Log[]): PlannedSession {
  const tail = 'Feel worse once you start? Stop and rest: one session missed costs nothing.'
  if (s.kind === 'strength') {
    let exercises = s.exercises.map((e) => ({ ...e, hold: true, sets: Math.min(e.sets, 2) }))
    const mins = (xs: typeof exercises) => strengthMinutes(xs, p.experience === 'beginner', { p, logs, w: s.week })
    while (exercises.length > 1 && mins(exercises) > SICK_MAX_MIN) exercises = exercises.slice(0, -1)
    return { ...s, exercises, readiness: 'sick', durationMin: Math.min(SICK_MAX_MIN, mins(exercises)),
      adjustNote: `Sick, above the neck only: an easy session of ${SICK_MAX_MIN} min at most. Every set at RPE 6 or below, 4 or more reps left. ${tail}` }
  }
  const run0 = s.run!
  const easy = run0.type === 'intervals' && run0.walk == null ? runPlan(p, 'easy', s.week, logs) : run0
  const run = easy.totalMin > SICK_MAX_MIN ? scaleRun(easy, SICK_MAX_MIN / easy.totalMin) : easy
  const swapped = easy !== run0
  return {
    ...s, ...(swapped ? { title: 'Easy run' } : {}), run: swapped ? { ...run, summary: `${fmtDur(run.totalMin)} easy` } : run, durationMin: run.totalMin, readiness: 'sick',
    adjustNote: `Sick, above the neck only: ${run0.walk != null ? 'your run-walk' : `an easy run of ${fmtDur(run.totalMin)}`} at RPE 6 or below${swapped ? ', no intervals today' : ''}. ${tail}`,
  }
}

export function adapt(p: Profile, s: PlannedSession, r: Readiness, logs: Log[] = []): PlannedSession {
  if (r === 'ready') return { ...s, readiness: r, adjustNote: undefined }
  if (r === 'sick') return sick(p, s, logs)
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
    run: scaleRun(run, k),
    adjustNote: r === 'tired'
      ? `Shortened to ${fmtDur(mins)}, same zone 2. On tired days your heart rate runs higher: let the pace drop to stay in zone.`
      : `Shortened to ${fmtDur(mins)}. If a pain changes how you run, stop and walk home: one run missed costs nothing.`,
  }
}
