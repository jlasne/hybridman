// Load progression engine: double progression with RPE guard.
// Each suggestion carries a one-sentence explanation built from the member's own numbers.
import { byId } from '../data/exercises'
import { zoneLabel } from './coach'
import { blockNum } from './plan'
import type { ExerciseLog, Log, PlannedExercise, Profile, StrengthLog } from './types'

export type Tag = 'up' | 'hold' | 'reps' | 'down' | 'calibrate' | 'start' | 'deload' | 'return' | 'protect'

export interface Suggestion {
  weight: number | null
  reps: number
  sets: number
  why: string
  tag: Tag
  warmup?: { w: number; r: number }[] // ramp-up sets before the work sets, not logged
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

/** Ramp-up sets for main lifts: the joints and the nervous system get ready, fatigue stays low. */
export function warmupFor(w: number, inc: number, barbell: boolean): { w: number; r: number }[] {
  if (w < 30) return []
  const steps: [number, number][] = w >= 60 ? [[0.4, 5], [0.6, 3], [0.8, 1]] : [[0.5, 8], [0.75, 3]]
  const out: { w: number; r: number }[] = []
  for (const [k, r] of steps) {
    const x = Math.max(barbell ? 20 : inc, Math.round((w * k) / inc) * inc)
    if (x < w && !out.some((o) => o.w === x)) out.push({ w: x, r })
  }
  return out
}

export function suggest(p: Profile, logs: Log[], pe: PlannedExercise, week: number): Suggestion {
  const sg = core(p, logs, pe, week)
  const ex = byId(pe.exId)
  if (pe.main && ex.loadType === 'weight' && sg.weight) sg.warmup = warmupFor(sg.weight, ex.increment, ex.equipment.includes('barbell'))
  return sg
}

/** A light, safe first weight for beginners: the empty bar, light dumbbells, a light machine setting. */
function startWeight(ex: ReturnType<typeof byId>): number {
  const has = (e: string) => ex.equipment.includes(e as never)
  if (has('barbell')) return /deadlift/.test(ex.id) ? 40 : 20
  if (ex.id === 'leg-press') return 40
  if (has('machine') || has('cable')) return ex.compound ? 20 : 10
  if (has('sandbag')) return 20
  if (has('dumbbell')) return ex.id === 'goblet-squat' ? 10 : ex.compound ? 8 : 4
  return 10
}

function core(p: Profile, logs: Log[], pe: PlannedExercise, week: number): Suggestion {
  const ex = byId(pe.exId)
  const hist = history(logs, pe.exId)
  const last = hist[hist.length - 1]?.log
  const deload = !!pe.deload
  const unit = ex.loadType === 'time' ? 's' : ' reps'

  if (ex.loadType !== 'weight') {
    if (!last) return { weight: null, reps: pe.repMin, sets: pe.sets, tag: 'start', why: `First time: aim for ${pe.repMin}${unit} per set, with 2 to 3 more left in the tank.` }
    const minDone = Math.min(...last.sets.filter((s) => s.done).map((s) => s.r))
    if (pe.ret) return { weight: null, reps: Math.max(1, Math.round(minDone * pe.ret.factor)), sets: pe.sets, tag: 'return', why: `Comeback: ${Math.round(pe.ret.factor * 100)}% of your last ${minDone}${unit}. Easy reps today, you build back fast.` }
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
    if (p.experience === 'beginner') {
      const w = startWeight(ex)
      return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'calibrate', why: `First time: start at ${kg(w)}. If ${pe.repMin} reps feel easy, add weight on the next set. Stop adding when you could still do 2 or 3 more reps. The app sets every next load from there.` }
    }
    return { weight: null, reps: pe.repMin, sets: pe.sets, tag: 'calibrate', why: `First time: pick a weight you could lift 2 or 3 more times at the end of each set. The app sets every next load from there.` }
  }

  // Comeback after a break: restart from a share of the pre-break load, climb back about 10% a week
  if (pe.ret) {
    const pre = hist.filter((h) => h.date <= pe.ret!.since)
    const preLog = pre[pre.length - 1]?.log
    if (preLog) {
      const preW = Math.max(...preLog.sets.filter((s) => s.done).map((s) => s.w))
      const target = roundTo(preW * pe.ret.factor, ex.increment)
      const after = hist.filter((h) => h.date > pe.ret!.since)
      const normal = after.length ? core(p, logs, { ...pe, ret: undefined }, week).weight ?? 0 : 0
      const w = Math.min(preW, Math.max(target, normal))
      return { weight: w, reps: pe.repMax, sets: pe.sets, tag: 'return', why: `Comeback: ${kg(w)}, ${Math.round((w / preW) * 100)}% of the ${kg(preW)} you lifted before your ${pe.ret.gap}-day break. Easy reps today, the load climbs back fast.` }
    }
  }

  const done = last.sets.filter((s) => s.done)
  const lastW = Math.max(...done.map((s) => s.w))
  if (pe.pain) {
    const w = roundTo(lastW * 0.8, ex.increment)
    return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'protect', why: `Your ${zoneLabel(pe.pain)} hurt recently: ${kg(w)}, 20% under your last ${kg(lastW)}. Pain-free range only, stop the set if pain goes above 3 out of 10.` }
  }
  // New rep range (block change): convert the load through the estimated max
  const lastAvg = done.reduce((a, s) => a + s.r, 0) / Math.max(1, done.length)
  if (blockNum(hist[hist.length - 1].week) !== blockNum(week) && (lastAvg > pe.repMax || lastAvg < pe.repMin)) {
    const est = Math.max(...done.map((s) => e1rm(s.w, s.r)))
    const w = roundTo((est / (1 + pe.repMax / 30)) * 0.97, ex.increment)
    return { weight: deload ? roundTo(w * 0.9, ex.increment) : w, reps: pe.repMax, sets: pe.sets, tag: 'start', why: `New rep range, ${pe.repMin} to ${pe.repMax}: ${kg(w)} comes from your estimated max of ${kg(est)}. ${pe.repMax} reps should leave 2 in the tank.` }
  }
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
    // One bad day is noise: the load only drops after 2 missed sessions in a row at the same weight
    const prev = hist[hist.length - 2]?.log
    const prevMissed = prev && Math.max(...prev.sets.filter((s) => s.done).map((s) => s.w)) === lastW && prev.sets.filter((s) => s.done && s.w === lastW && s.r < pe.repMin).length >= 1
    if (!prevMissed) return { weight: lastW, reps: pe.repMin, sets: pe.sets, tag: 'hold', why: `Tough day last time: ${repsList(last)} at ${kg(lastW)}. Same weight, aim for ${pe.repMin} reps on every set. If it happens twice in a row, the load drops 5%.` }
    const w = roundTo(lastW * 0.95, ex.increment)
    return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'down', why: `−5% to ${kg(w)}: ${belowMin} set${belowMin > 1 ? 's' : ''} fell under ${pe.repMin} reps at RPE ${rpe}. A small step back to rebuild clean reps.` }
  }
  const t = Math.min(pe.repMax, minReps + 1)
  return { weight: lastW, reps: t, sets: pe.sets, tag: 'reps', why: `Same weight, chase reps: last time ${repsList(last)} at ${kg(lastW)}. Reach ${pe.repMax} on every set and the load goes up.` }
}

export const TAG_LABEL: Record<Tag, string> = {
  up: 'Load up', hold: 'Hold', reps: 'Add reps', down: 'Step back', calibrate: 'First time', start: 'Start', deload: 'Deload', return: 'Comeback', protect: 'Protect',
}
