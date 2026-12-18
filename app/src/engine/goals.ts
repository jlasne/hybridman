// Progress screen (prototype "Your goals", Dec 10): the member's goals, easy runs, recovery and running-strength
// interference, all from her logs. Pure: no React, no storage, no clock (today comes in as an argument).
// Goals: one row per tracked metric (lift, race, total, custom), in the member's order (Edit sheet). Each row reads
// today's value, the goal (set by the member, else an automatic one: +8% on a lift, -5% on a race time), what each
// block brought, the pace per week and the date the goal lands at that pace. A goal with no better value for 3 weeks
// while still trained reads "flat". Race times come from race results, else from runs of half the distance or more
// (Riegel, exponent 1.06). Fewer than 2 values: still learning.
import { addDays, iso, parseIso, weekIndexOf } from './dates'
import { blockNum, deloadWeek } from './plan'
import { better, series, type Point } from './metrics'
import { fatigue, fatigueDue, daysBetween, FATIGUE_THRESHOLD, tiredCheckIn } from './coach'
import { zones, zoneOf } from './hr'
import type { AppState, Log, Profile, RunLog, SessionId, StrengthLog, TrackedMetric } from './types'

const r = (x: number, step: number) => Math.round(x / step) * step
const RIEGEL = 1.06
const FLAT_WEEKS = 3

/** The goal a new metric gets: +8% on a lift (to 2.5 kg), -5% on a time (to 5 s), else 10% better. */
export function autoGoal(m: TrackedMetric, v: number): number {
  const up = better(m) === 'up'
  if (m.kind === 'lift' || m.kind === 'total') return Math.max(r(v * 1.08, 2.5), v + 2.5)
  if (m.kind === 'race') return r(v * 0.95, 5)
  return up ? Math.round(v * 1.1 * 10) / 10 : Math.round(v * 0.95 * 10) / 10
}

/** Race estimates from runs: each run of half the distance or more, scaled to the race distance (Riegel). */
export function raceFromRuns(logs: Log[], km: number): Point[] {
  return logs
    .filter((l): l is RunLog => l.type === 'run' && l.distanceKm >= Math.max(3, km / 2) && l.durationSec > 0)
    .map((l) => ({ date: l.date, value: Math.round(l.durationSec * Math.pow(km / l.distanceKm, RIEGEL)) }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

export function pointsOf(m: TrackedMetric, s: AppState, all: TrackedMetric[]): Point[] {
  const pts = series(m, s, all)
  if (m.kind === 'race' && m.distanceKm) {
    const runs = raceFromRuns(s.logs, m.distanceKm)
    return [...pts, ...runs].sort((a, b) => a.date.localeCompare(b.date))
  }
  return pts
}

export interface BlockDelta { name: string; d: number; now: boolean }
export interface GoalView {
  m: TrackedMetric
  learning: boolean
  need: number // values still needed before the first estimate
  v: number // today's value
  start: number // the value at the end of last block (or the first value)
  goal: number
  auto: boolean // the goal is the automatic one
  gainBlock: number // this block's change, in the metric's units (signed)
  blocks: BlockDelta[] // up to 3 past blocks and this one
  weekly: { date: string; value: number; b: number }[] // one value per week (b: its block), for the chart
  rate: number // units a week over the last 6 weeks, in the good direction when positive progress
  eta: string | null // ISO date the goal lands at this pace
  reached: boolean
  flatWeeks: number
  stuck: boolean
  progress: number // 0 to 1 from start to goal
}

const bestOf = (m: TrackedMetric, xs: number[]) => (better(m) === 'up' ? Math.max(...xs) : Math.min(...xs))
/** Positive when d is an improvement. */
export const goodOf = (m: TrackedMetric, d: number) => (better(m) === 'up' ? d : -d)

export function goalView(m: TrackedMetric, s: AppState, all: TrackedMetric[], p: Profile, today: string): GoalView {
  const pts = pointsOf(m, s, all).filter((x) => x.date <= today)
  const base: GoalView = { m, learning: true, need: Math.max(1, 2 - pts.length), v: 0, start: 0, goal: m.goal ?? 0, auto: m.goal == null, gainBlock: 0, blocks: [], weekly: [], rate: 0, eta: null, reached: false, flatWeeks: 0, stuck: false, progress: 0 }
  if (pts.length < 2) return base
  const t = parseIso(today)
  const wk = (d: string) => weekIndexOf(p.startDate, parseIso(d))
  const bl = (d: string) => blockNum(p, Math.max(0, wk(d)))
  // Today's value: the best of the last 3 weeks (6 for races, run efforts are sparse), else the last value
  const span = m.kind === 'race' ? 42 : 21
  const recent = pts.filter((x) => daysBetween(x.date, today) <= span)
  const v = recent.length ? bestOf(m, recent.map((x) => x.value)) : pts[pts.length - 1].value
  // Blocks: the best value of each block, and what it changed against the block before
  const nums = [...new Set(pts.map((x) => bl(x.date)))].sort((a, b) => a - b)
  const cur = bl(today)
  if (!nums.includes(cur)) nums.push(cur)
  const endOf = new Map<number, number>()
  for (const n of nums) { const xs = pts.filter((x) => bl(x.date) === n).map((x) => x.value); if (xs.length) endOf.set(n, bestOf(m, xs)) }
  endOf.set(cur, v)
  let prev = pts[0].value
  const deltas: BlockDelta[] = []
  for (const n of nums) {
    const e = endOf.get(n)
    if (e == null) continue
    deltas.push({ name: n === cur ? 'This block' : `Block ${n + 1}`, d: Math.round((e - prev) * 10) / 10, now: n === cur })
    prev = e
  }
  const blocks = deltas.slice(-4)
  const start = blocks.length > 1 ? endOf.get(nums[nums.indexOf(cur) - 1]) ?? pts[0].value : pts[0].value
  const goal = m.goal ?? autoGoal(m, v)
  // Pace: least squares over the last 6 weeks, in units a week
  const six = pts.filter((x) => daysBetween(x.date, today) <= 42)
  let rate = 0
  if (six.length >= 2) {
    const xs = six.map((x) => daysBetween(six[0].date, x.date) / 7), ys = six.map((x) => x.value)
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length
    const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0)
    rate = den ? xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / den : 0
  }
  // Flat: weeks since the best value so far last improved, while the metric is still trained
  let bestSoFar = pts[0].value, lastUp = pts[0].date
  for (const x of pts) if (goodOf(m, x.value - bestSoFar) > 0) { bestSoFar = x.value; lastUp = x.date }
  const flatWeeks = Math.floor(daysBetween(lastUp, today) / 7)
  const trained = pts.some((x) => daysBetween(x.date, today) <= 14)
  const stuck = trained && flatWeeks >= FLAT_WEEKS && pts.filter((x) => x.date > lastUp).length >= 2
  const reached = goodOf(m, v - goal) >= 0
  const eta = !reached && !stuck && goodOf(m, rate) > 0 ? iso(addDays(t, Math.round(((goal - v) / rate) * 7))) : null
  // Chart: the best value of each week, from the first shown block
  // Deload weeks lift lighter on purpose: they stay off the chart (their sets still count above)
  const firstWeek = Math.min(...pts.map((x) => wk(x.date)))
  const byWeek = new Map<number, number[]>()
  for (const x of pts) { const w = wk(x.date); if (m.kind === 'lift' && deloadWeek(p, w) && w !== wk(today)) continue; byWeek.set(w, [...(byWeek.get(w) ?? []), x.value]) }
  if (m.kind === 'lift' && deloadWeek(p, wk(today))) byWeek.delete(wk(today))
  const weekly = [...byWeek.entries()].filter(([w]) => w >= firstWeek).sort(([a], [b]) => a - b).map(([w, xs]) => ({ date: iso(addDays(parseIso(p.startDate), w * 7)), value: bestOf(m, xs), b: blockNum(p, Math.max(0, w)) })).slice(-16)
  const span2 = goal - start
  const progress = span2 ? Math.max(0, Math.min(1, (v - start) / span2)) : 1
  return { m, learning: false, need: 0, v, start, goal, auto: m.goal == null, gainBlock: blocks[blocks.length - 1]?.d ?? 0, blocks, weekly, rate, eta, reached, flatWeeks, stuck, progress }
}

/** The metrics that show as goals: everything but the easy pace (its own card on hybrid plans). */
export const goalMetrics = (ms: TrackedMetric[], p: Profile) => ms.filter((m) => m.kind !== 'z2pace' || p.mode !== 'hybrid')

// ---------- Easy runs ----------
export type RunMark = 'E' | 'H' | 'F' // easy, hard as planned, too fast for easy
const HARD: SessionId[] = ['intervals']
export function runMark(l: RunLog, p: Profile): RunMark {
  if (HARD.includes(l.sessionId) && !l.easy) return 'H'
  const z = l.avgHr ? zoneOf(p.hr, l.avgHr) : null
  return (z != null && z > 2) || l.rpe >= 6 ? 'F' : 'E'
}
export interface EasyView { learning: boolean; need: number; pace: number | null; hr: number | null; gainBlock: number; flat: boolean; runs: RunMark[]; easy: number; zone: { lo: number; hi: number } | null; weekly: { date: string; value: number; b: number }[] }
export function easyView(s: AppState, p: Profile, today: string): EasyView {
  const z2: TrackedMetric = { id: 'z2', kind: 'z2pace', label: 'Easy pace' }
  const pts = series(z2, s, []).filter((x) => x.date <= today)
  const runs = s.logs.filter((l): l is RunLog => l.type === 'run' && l.date <= today).sort((a, b) => a.date.localeCompare(b.date)).slice(-5)
  const marks = runs.map((l) => runMark(l, p))
  const zs = zones(p.hr)
  const zone = zs ? { lo: zs[1].lo, hi: zs[1].hi } : null
  if (pts.length < 3) return { learning: true, need: 3 - pts.length, pace: null, hr: null, gainBlock: 0, flat: false, runs: marks, easy: marks.filter((x) => x === 'E').length, zone, weekly: [] }
  const last3 = pts.slice(-3).map((x) => x.value).sort((a, b) => a - b)
  const pace = last3[1]
  const easyRuns = s.logs.filter((l): l is RunLog => l.type === 'run' && (l.sessionId === 'easy' || l.sessionId === 'long') && !!l.avgHr && l.date <= today).slice(-3)
  const hr = easyRuns.length ? Math.round(easyRuns.reduce((a, l) => a + (l.avgHr ?? 0), 0) / easyRuns.length) : null
  const cur = blockNum(p, Math.max(0, weekIndexOf(p.startDate, parseIso(today))))
  const before = pts.filter((x) => blockNum(p, Math.max(0, weekIndexOf(p.startDate, parseIso(x.date)))) < cur)
  const ref = before.length ? before.slice(-3).map((x) => x.value).sort((a, b) => a - b)[Math.min(1, before.slice(-3).length - 1)] : pts[0].value
  const gainBlock = pace - ref
  const four = pts.filter((x) => daysBetween(x.date, today) <= 28)
  const flat = four.length >= 3 && Math.abs(four[four.length - 1].value - four[0].value) <= 3
  const byWeek = new Map<number, number[]>()
  for (const x of pts) { const w = weekIndexOf(p.startDate, parseIso(x.date)); byWeek.set(w, [...(byWeek.get(w) ?? []), x.value]) }
  const weekly = [...byWeek.entries()].sort(([a], [b]) => a - b).map(([w, xs]) => ({ date: iso(addDays(parseIso(p.startDate), w * 7)), value: Math.min(...xs), b: blockNum(p, Math.max(0, w)) })).slice(-16)
  return { learning: false, need: 0, pace, hr, gainBlock, flat, runs: marks, easy: marks.filter((x) => x === 'E').length, zone, weekly }
}

// ---------- Recovery ----------
export type RecState = 'learning' | 'calm' | 'building' | 'easy'
/** due: the signals bring the deload forward (3 or more, from 2 different days). days: the days they came from. */
export interface RecView { state: RecState; reasons: string[]; score: number; days: number; due: boolean; line: number[]; load: { s: number; r: number }[]; tired: boolean[]; early: string | null }
/** 28 days: the fatigue signals of each day's 10-day window (coach.ts fatigue), the minutes trained each day, the tired
 *  or sore check-ins. 2 signals: building. 3: the engine brings the easy week forward on its own (plan.ts deloads). */
export function recoveryView(s: AppState, p: Profile, cw: number, today: string): RecView {
  const t = parseIso(today)
  const days = Array.from({ length: 28 }, (_, i) => iso(addDays(t, i - 27)))
  const line = days.map((d) => Math.min(FATIGUE_THRESHOLD + 1, fatigue(s.logs, d).score))
  const load = days.map((d) => {
    const ls = s.logs.filter((l) => l.date === d)
    return { s: ls.filter((l) => l.type === 'strength').reduce((a, l) => a + l.durationSec / 60, 0), r: ls.filter((l) => l.type === 'run').reduce((a, l) => a + l.durationSec / 60, 0) }
  })
  const tired = days.map((d) => s.logs.some((l) => l.date === d && tiredCheckIn(l)))
  const f = fatigue(s.logs, today)
  const early = (p.deloads ?? []).find((x) => x.w === cw)?.why ?? null
  const state: RecState = s.logs.length < 4 ? 'learning' : deloadWeek(p, cw) ? 'easy' : f.score >= 2 ? 'building' : 'calm'
  return { state, reasons: f.reasons, score: f.score, days: f.days, due: fatigueDue(f), line, load, tired, early }
}

// ---------- Running and strength ----------
const LEGS: SessionId[] = ['lower', 'lower_b', 'full_a', 'full_b']
/** Hard runs (intervals, or a run at RPE 7 or more) less than 48 h before a leg session, over the last 4 weeks. */
export function hardRunsNearLegs(logs: Log[], today: string): number {
  const from = iso(addDays(parseIso(today), -28))
  const legs = logs.filter((l): l is StrengthLog => l.type === 'strength' && LEGS.includes(l.sessionId) && l.date > from && l.date <= today)
  const hard = logs.filter((l): l is RunLog => l.type === 'run' && l.date > from && l.date <= today && ((l.sessionId === 'intervals' && !l.easy) || l.rpe >= 7))
  return hard.filter((h) => legs.some((g) => { const d = daysBetween(h.date, g.date); return d >= 0 && d < 2 })).length
}
/** Interference shows on hybrid plans only, when a lower-body lift is flat and 2 or more hard runs fell within 48 h of
 *  leg day in 4 weeks (Wilson 2012, Robineau 2016). */
export function interference(views: GoalView[], logs: Log[], p: Profile, today: string): { lift: GoalView; other: GoalView | null; hard: number } | null {
  if (p.mode !== 'hybrid') return null
  const lift = views.find((g) => g.stuck && g.m.kind === 'lift' && /squat|deadlift|lunge|leg/.test(g.m.exId ?? ''))
  if (!lift) return null
  const hard = hardRunsNearLegs(logs, today)
  if (hard < 2) return null
  const other = views.find((g) => g !== lift && !g.learning && !g.stuck && goodOf(g.m, g.gainBlock) > 0) ?? null
  return { lift, other, hard }
}
