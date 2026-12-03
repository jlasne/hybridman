// Load progression engine: double progression with RPE guard.
// Each suggestion carries a one-sentence explanation built from the member's own numbers.
import { byId } from '../data/exercises'
import { isDeload } from './plan'
import type { ExerciseLog, Log, PlannedExercise, Profile, StrengthLog } from './types'

export type Tag = 'up' | 'hold' | 'reps' | 'down' | 'calibrate' | 'start' | 'deload'

export interface Suggestion {
  weight: number | null
  reps: number
  sets: number
  why: string
  tag: Tag
}

export interface HistoryEntry { date: string; week: number; log: ExerciseLog }

export function history(logs: Log[], exId: string): HistoryEntry[] {
  return logs
    .filter((l): l is StrengthLog => l.type === 'strength')
    .flatMap((l) => l.exercises.filter((e) => e.exId === exId && e.sets.some((s) => s.done)).map((e) => ({ date: l.date, week: l.week, log: e })))
    .sort((a, b) => a.date.localeCompare(b.date))
}

export const e1rm = (w: number, r: number) => (r <= 1 ? w : w * (1 + r / 30))

export function bestE1rm(entries: HistoryEntry[]): number {
  let best = 0
  for (const h of entries) for (const s of h.log.sets) if (s.done && s.w > 0) best = Math.max(best, e1rm(s.w, s.r))
  return best
}

const roundTo = (x: number, inc: number) => Math.max(inc, Math.round(x / inc) * inc)
const kg = (x: number) => `${+x.toFixed(1)} kg`
const repsList = (l: ExerciseLog) => l.sets.filter((s) => s.done).map((s) => s.r).join(', ')

// Starting point from onboarding numbers (estimated 1RM), ratios are defaults to validate
const BASE_MAP: Record<string, ['squat' | 'bench' | 'deadlift', number]> = {
  'back-squat': ['squat', 1], 'leg-press': ['squat', 1.8], 'goblet-squat': ['squat', 0.3],
  deadlift: ['deadlift', 1], rdl: ['deadlift', 0.7], 'db-rdl': ['deadlift', 0.25],
  bench: ['bench', 1], 'db-bench': ['bench', 0.36], ohp: ['bench', 0.62], 'db-press': ['bench', 0.25], 'barbell-row': ['bench', 0.85],
}

export function suggest(p: Profile, logs: Log[], pe: PlannedExercise, week: number): Suggestion {
  const ex = byId(pe.exId)
  const hist = history(logs, pe.exId)
  const last = hist[hist.length - 1]?.log
  const deload = isDeload(week)
  const unit = ex.loadType === 'time' ? 's' : ' reps'

  if (ex.loadType !== 'weight') {
    if (!last) return { weight: null, reps: pe.repMin, sets: pe.sets, tag: 'start', why: `First time: aim for ${pe.repMin}${unit} per set, with 2 to 3 more left in the tank.` }
    const minDone = Math.min(...last.sets.filter((s) => s.done).map((s) => s.r))
    if (deload) return { weight: null, reps: Math.max(pe.repMin, Math.round(minDone * 0.8)), sets: pe.sets, tag: 'deload', why: `Deload: about 80% of last time’s ${minDone}${unit}, one set less. You absorb 4 weeks of work.` }
    const t = minDone + ex.increment
    return { weight: null, reps: t, sets: pe.sets, tag: 'reps', why: `Beat last time: your lowest set was ${minDone}${unit}. Aim for ${t}${unit} on every set.` }
  }

  if (!last) {
    const base = BASE_MAP[ex.id]
    const orm = base ? p.baselines[base[0]] : undefined
    if (orm) {
      const pct = (1 / (1 + pe.repMax / 30)) * 0.92
      const w = roundTo(orm * base![1] * pct, ex.increment)
      return { weight: deload ? roundTo(w * 0.9, ex.increment) : w, reps: pe.repMax, sets: pe.sets, tag: 'start', why: `Starting at ${kg(w)}: about ${Math.round(pct * base![1] * 100)}% of your ${base![0]} max (${kg(orm)}), so ${pe.repMax} reps should feel like RPE 7.` }
    }
    return { weight: null, reps: pe.repMin, sets: pe.sets, tag: 'calibrate', why: `First time: pick a weight you could lift for 2 to 3 more reps (RPE 7). The app sets every next load from there.` }
  }

  const done = last.sets.filter((s) => s.done)
  const lastW = Math.max(...done.map((s) => s.w))
  const atW = done.filter((s) => s.w === lastW)
  const allAtMax = atW.length >= Math.min(pe.sets, done.length) && atW.every((s) => s.r >= pe.repMax)
  const belowMin = atW.filter((s) => s.r < pe.repMin).length
  const rpe = last.rpe
  const minReps = Math.min(...atW.map((s) => s.r))

  if (deload) {
    const w = roundTo(lastW * 0.9, ex.increment)
    return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'deload', why: `Deload: ${kg(w)} is 90% of your ${kg(lastW)}, with one set less. Week 5 lets your body absorb 4 weeks of work.` }
  }
  if (allAtMax && rpe <= 8.5 && pe.hold) {
    return { weight: lastW, reps: pe.repMax, sets: pe.sets, tag: 'hold', why: `Lighter day: you earned +${ex.increment} kg, but you said you feel off today. Same ${kg(lastW)}, the increase waits for your next session.` }
  }
  if (allAtMax && rpe <= 8.5) {
    const w = lastW + ex.increment
    return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'up', why: `+${ex.increment} kg: you hit ${atW.length} × ${pe.repMax} at ${kg(lastW)} last time, at RPE ${rpe}. Time to go heavier.` }
  }
  if (allAtMax) {
    return { weight: lastW, reps: pe.repMax, sets: pe.sets, tag: 'hold', why: `Same weight: all reps done at ${kg(lastW)}, but RPE ${rpe} was close to max. Own it once more before adding load.` }
  }
  if (belowMin >= 2 || (belowMin >= 1 && rpe >= 9.5)) {
    const w = roundTo(lastW * 0.95, ex.increment)
    return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'down', why: `−5% to ${kg(w)}: ${belowMin} set${belowMin > 1 ? 's' : ''} fell under ${pe.repMin} reps at RPE ${rpe}. A small step back to rebuild clean reps.` }
  }
  const t = Math.min(pe.repMax, minReps + 1)
  return { weight: lastW, reps: t, sets: pe.sets, tag: 'reps', why: `Same weight, chase reps: last time ${repsList(last)} at ${kg(lastW)}. Reach ${pe.repMax} on every set and the load goes up.` }
}

export const TAG_LABEL: Record<Tag, string> = {
  up: 'Load up', hold: 'Hold', reps: 'Add reps', down: 'Step back', calibrate: 'Calibrate', start: 'Start', deload: 'Deload',
}

/** Fatigue guard: two strength sessions in a row at RPE 9.5+ suggests an early deload. */
export function fatigueFlag(logs: Log[]): string | null {
  const s = logs.filter((l): l is StrengthLog => l.type === 'strength').sort((a, b) => a.date.localeCompare(b.date)).slice(-2)
  if (s.length < 2) return null
  const avg = (l: StrengthLog) => l.exercises.reduce((x, e) => x + e.rpe, 0) / Math.max(1, l.exercises.length)
  const a = avg(s[0]), b = avg(s[1])
  if (a >= 9.5 && b >= 9.5) return `Fatigue is building: your last 2 sessions averaged RPE ${a.toFixed(1)} and ${b.toFixed(1)}. Keep this week easy, or take the deload early.`
  return null
}
