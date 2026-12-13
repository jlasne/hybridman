// Performance explorer: every exercise, heart-rate zone and distance the member has logged, over time.
import { byId } from '../data/exercises'
import { history, knownMax } from './progress'
import { bwFor, forgeLine, forgeSet, forgeSets, kOf, setMax } from './forge'
import { DIST_BUCKETS, distUnitOf, fmtLoad, type DistUnit, type LoadUnit } from './units'
import { zoneOf } from './hr'
import { addDays, iso, mondayOf, parseIso } from './dates'
import { blockLen, blockNum, blockWeek, deloadWeek } from './plan'
import type { AppState, HrSetup, Log, Profile, RunLog, StrengthLog } from './types'

export type LiftMeasure = 'e1rm' | 'top' | 'volume' | 'reps'
/** most: the most reps (or seconds) in one set that session. */
export interface LiftPoint { date: string; e1rm: number; top: number; volume: number; reps: number; most: number; best: string; set: { w: number; r: number } }

/** Estimated max (Epley) from sets of 1 to 10 reps only: a 15-rep accessory set would inflate it by half. null outside. */
export const e1rmSet = (w: number, r: number): number | null => (w > 0 && r >= 1 && r <= 10 ? (r === 1 ? w : w * (1 + r / 30)) : null)
const r1 = (x: number) => Math.round(x * 10) / 10

/** Every exercise with at least one logged set, most trained first. */
export function loggedExercises(logs: Log[]): { exId: string; sessions: number; last: string }[] {
  const m = new Map<string, { sessions: number; last: string }>()
  for (const l of logs) if (l.type === 'strength') for (const e of l.exercises) if (e.sets.some((x) => x.done)) {
    const cur = m.get(e.exId) ?? { sessions: 0, last: '' }
    m.set(e.exId, { sessions: cur.sessions + 1, last: l.date > cur.last ? l.date : cur.last })
  }
  return [...m.entries()].map(([exId, v]) => ({ exId, ...v })).sort((a, b) => b.sessions - a.sessions || b.last.localeCompare(a.last))
}

export function liftSeries(logs: Log[], exId: string, lu: LoadUnit = 'kg', p: Profile | null = null): LiftPoint[] {
  const weighted = byId(exId).loadType === 'weight'
  const fs = forgeSets(p, logs, exId), bw = bwFor(p, exId)
  return history(logs, exId).map((h) => {
    const done = h.log.sets.filter((x) => x.done)
    // This session's own estimate (Forge, forge.ts): 0 when the session gave no eligible set
    const own = forgeSet(h, bw)
    const est = (x: { w: number; r: number }) => e1rmSet(x.w, x.r) ?? 0
    const bestSet = weighted ? done.reduce((a, x) => (est(x) > est(a) || (est(a) === 0 && x.w > a.w) ? x : a), done[0]) : done.reduce((a, x) => (x.r > a.r ? x : a), done[0])
    return {
      date: h.date,
      e1rm: weighted && own ? r1(setMax(own, kOf(fs, h.date).k) - bw) : 0,
      top: weighted ? Math.max(...done.map((x) => x.w)) : 0,
      volume: Math.round(done.reduce((a, x) => a + x.w * x.r, 0)),
      reps: done.reduce((a, x) => a + x.r, 0),
      most: Math.max(...done.map((x) => x.r)),
      best: weighted ? `${fmtLoad(bestSet.w, lu)} × ${bestSet.r}` : `${bestSet.r}`,
      set: { w: bestSet.w, r: bestSet.r },
    }
  }).sort((a, b) => a.date.localeCompare(b.date))
}

const isRun = (l: Log): l is RunLog => l.type === 'run' && l.distanceKm > 0.3 && l.durationSec > 0

/** Average pace of runs whose average heart rate falls in each zone. */
export function zonePaces(hr: HrSetup | undefined, logs: Log[]): { zone: number; points: { date: string; pace: number; km: number; bpm: number }[] }[] {
  const by = new Map<number, { date: string; pace: number; km: number; bpm: number }[]>()
  for (const l of logs.filter(isRun)) {
    if (!l.avgHr) continue
    const z = zoneOf(hr, l.avgHr)
    if (z == null) continue
    by.set(z, [...(by.get(z) ?? []), { date: l.date, pace: Math.round(l.durationSec / l.distanceKm), km: l.distanceKm, bpm: l.avgHr }])
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([zone, pts]) => ({ zone, points: pts.sort((a, b) => a.date.localeCompare(b.date)) }))
}
export const runsWithoutHr = (logs: Log[]) => logs.filter(isRun).filter((l) => !l.avgHr).length

/** The metric buckets (units.ts DIST_BUCKETS has both systems). */
export const DISTANCES = DIST_BUCKETS.km

/** Runs grouped by distance (within 10%), with the time scaled to the exact distance. Race results count too.
 *  The buckets follow her distance unit: imperial adds 1 mi, 2 mi, 5 mi and 10 mi (the 5K, 10K, half and marathon stay). */
export function distanceBests(s: AppState, du: DistUnit = distUnitOf(s.profile)): { km: number; label: string; points: { date: string; time: number; pace: number; source: 'run' | 'race' }[] }[] {
  const out = DIST_BUCKETS[du].map((d) => ({ ...d, points: [] as { date: string; time: number; pace: number; source: 'run' | 'race' }[] }))
  for (const l of s.logs.filter(isRun)) {
    const d = out.find((x) => Math.abs(l.distanceKm - x.km) / x.km <= 0.1)
    if (!d) continue
    const pace = l.durationSec / l.distanceKm
    d.points.push({ date: l.date, time: Math.round(pace * d.km), pace: Math.round(pace), source: 'run' })
  }
  for (const m of s.metrics ?? []) {
    if (m.kind !== 'race' || !m.distanceKm) continue
    const d = out.find((x) => Math.abs(m.distanceKm! - x.km) / x.km <= 0.02)
    if (!d) continue
    for (const e of (s.entries ?? []).filter((x) => x.metricId === m.id)) d.points.push({ date: e.date, time: e.value, pace: Math.round(e.value / m.distanceKm), source: 'race' })
  }
  return out.filter((d) => d.points.length).map((d) => ({ ...d, points: d.points.sort((a, b) => a.date.localeCompare(b.date)) }))
}

export const strengthLogs = (logs: Log[]) => logs.filter((l): l is StrengthLog => l.type === 'strength')

// ---------- v1.8 lift graphs: best weight by reps, estimated max trend, bodyweight reps (samples 07 and 07b) ----------
// Logged data only. Blocks follow the plan (BLOCK_LEN weeks, the last one a deload), read from each log's own week,
// so a later goal change cannot move old sessions into another block.

export interface BlockSpan { block: number; from: string; to: string } // Monday of the block's first week, Sunday of its last
interface Sess { date: string; week: number; block: number; deload: boolean; sets: { w: number; r: number }[] }

function sessionsOf(p: Profile, logs: Log[], exId: string): Sess[] {
  return history(logs, exId).map((h) => ({
    date: h.date, week: h.week, block: blockNum(p, h.week), deload: deloadWeek(p, h.week),
    sets: h.log.sets.filter((x) => x.done).map((x) => ({ w: x.w, r: x.r })),
  }))
}
function spanOf(p: Profile, ss: Sess[], block: number): BlockSpan {
  const s = ss.find((x) => x.block === block)!
  const from = addDays(mondayOf(parseIso(s.date)), -7 * blockWeek(p, s.week))
  return { block, from: iso(from), to: iso(addDays(from, 7 * blockLen(p, s.week) - 1)) }
}
/** The latest block with this move, and the block before it that had the move (not always the one just before). */
function twoBlocks(p: Profile, ss: Sess[]): { cur: BlockSpan; last: BlockSpan | null } | null {
  if (!ss.length) return null
  const blocks = [...new Set(ss.map((x) => x.block))].sort((a, b) => b - a)
  return { cur: spanOf(p, ss, blocks[0]), last: blocks[1] != null ? spanOf(p, ss, blocks[1]) : null }
}

export interface RepBest { kg: number; date: string }
export interface RepBar { reps: number; cur: RepBest | null; last: RepBest | null }
/** Heaviest set at each exact rep count (1 to 10), latest block vs the one before. 6 bars at most: the rep counts with
 *  the most sets logged, latest block first. lead: the bar the header names (both blocks when possible).
 *  A move only ever logged over 10 reps (a 12 to 15 rep accessory) shows its own rep counts: high = true. */
export function repBests(p: Profile, logs: Log[], exId: string): { cur: BlockSpan; last: BlockSpan | null; bars: RepBar[]; lead: RepBar; high: boolean } | null {
  return repBestsIn(p, logs, exId, 10) ?? repBestsIn(p, logs, exId, Infinity)
}
function repBestsIn(p: Profile, logs: Log[], exId: string, cap: number): { cur: BlockSpan; last: BlockSpan | null; bars: RepBar[]; lead: RepBar; high: boolean } | null {
  const ss = sessionsOf(p, logs, exId)
  const two = twoBlocks(p, ss)
  if (!two) return null
  const best = (block: number | undefined, reps: number): RepBest | null => {
    let b: RepBest | null = null
    for (const x of ss) if (x.block === block) for (const st of x.sets) if (st.r === reps && st.w > 0 && (!b || st.w > b.kg)) b = { kg: st.w, date: x.date }
    return b
  }
  const count = new Map<number, [number, number]>() // reps -> [sets in the latest block, sets in both]
  for (const x of ss) if (x.block === two.cur.block || x.block === two.last?.block) for (const st of x.sets) if (st.w > 0 && st.r >= 1 && st.r <= cap) {
    const c = count.get(st.r) ?? [0, 0]
    count.set(st.r, [c[0] + (x.block === two.cur.block ? 1 : 0), c[1] + 1])
  }
  if (!count.size) return null
  const reps = [...count.entries()].sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1] || a[0] - b[0]).slice(0, 6).map(([r]) => r).sort((a, b) => a - b)
  const bars = reps.map((r) => ({ reps: r, cur: best(two.cur.block, r), last: two.last ? best(two.last.block, r) : null }))
  const sets = (r: number) => count.get(r)![0]
  const rank = (b: RepBar) => (b.cur && b.last ? 2 : b.cur ? 1 : 0) * 1000 + sets(b.reps)
  const lead = bars.reduce((a, b) => (rank(b) > rank(a) ? b : a), bars[0])
  return { ...two, bars, lead, high: cap > 10 }
}

export interface TrendPoint { date: string; v: number; start?: boolean }
/** Estimated max per session from its best set of 1 to 10 reps. Deload weeks are left out (light by design) and come
 *  back as dates for the axis. The start number (the member's own set, or her onboarding max on that lift) leads,
 *  hollow, when it is not later than the first session. */
export function maxTrend(p: Profile, logs: Log[], exId: string): { pts: TrendPoint[]; deloads: string[]; over10: number } {
  const pts: TrendPoint[] = [], deloads: string[] = []
  let over10 = 0
  // The Forge current max after each session with an eligible set (forge.ts). Deloads and sessions with no estimate
  // (no reps left logged, more than 3 left, over 12 reps) add no point.
  const line = new Map(forgeLine(p, logs, exId).map((x) => [x.date, x.v]))
  for (const x of sessionsOf(p, logs, exId)) {
    if (x.deload) { deloads.push(x.date); continue }
    const v = line.get(x.date)
    if (v == null) { if (x.sets.some((st) => st.w > 0)) over10++; continue }
    if (pts[pts.length - 1]?.date !== x.date) pts.push({ date: x.date, v: r1(v) })
  }
  const st = startMax(p, exId)
  if (st && (!pts.length || st.date <= pts[0].date)) pts.unshift({ date: st.date, v: st.v, start: true })
  return { pts, deloads, over10 }
}
function startMax(p: Profile, exId: string): { v: number; date: string } | null {
  const m = p.maxes?.[exId]
  if (m) { const v = e1rmSet(m.w, m.r); return v ? { v: r1(v), date: m.date } : null }
  const k = knownMax(p, exId)
  return k?.direct ? { v: r1(k.orm), date: p.startDate } : null
}

/** The heaviest set each session, deloads left out: the line for a move only ever logged over 10 reps (no estimate). */
export function topTrend(p: Profile, logs: Log[], exId: string): { pts: TrendPoint[]; deloads: string[] } {
  const pts: TrendPoint[] = [], deloads: string[] = []
  for (const x of sessionsOf(p, logs, exId)) {
    if (x.deload) { deloads.push(x.date); continue }
    const v = Math.max(0, ...x.sets.map((st) => st.w))
    if (!v) continue
    const prev = pts[pts.length - 1]
    if (prev?.date === x.date) prev.v = Math.max(prev.v, v)
    else pts.push({ date: x.date, v })
  }
  return { pts, deloads }
}

/** Pull-ups, dips and other bodyweight moves: the most reps (or seconds) in one set each session, deloads left out,
 *  the start number from the numbers guide first. */
export function repTrend(p: Profile, logs: Log[], exId: string): { pts: TrendPoint[]; deloads: string[] } {
  const pts: TrendPoint[] = [], deloads: string[] = []
  for (const x of sessionsOf(p, logs, exId)) {
    if (x.deload) { deloads.push(x.date); continue }
    const v = Math.max(0, ...x.sets.map((st) => st.r))
    const prev = pts[pts.length - 1]
    if (prev?.date === x.date) prev.v = Math.max(prev.v, v)
    else pts.push({ date: x.date, v })
  }
  const m = p.maxes?.[exId]
  if (m && m.r > 0 && (!pts.length || m.date <= pts[0].date)) pts.unshift({ date: m.date, v: m.r, start: true })
  return { pts, deloads }
}

export interface RepBlock extends BlockSpan { set: number; session: number; sets: number } // sets: the usual number of sets a session
/** Bodyweight block vs block: most reps in one set, most reps in one session, and the usual set count of each block. */
export function repBlocks(p: Profile, logs: Log[], exId: string): { cur: RepBlock; last: RepBlock | null } | null {
  const ss = sessionsOf(p, logs, exId)
  const two = twoBlocks(p, ss)
  if (!two) return null
  const of = (b: BlockSpan): RepBlock => {
    const xs = ss.filter((x) => x.block === b.block)
    const n = new Map<number, number>()
    for (const x of xs) n.set(x.sets.length, (n.get(x.sets.length) ?? 0) + 1)
    const sets = [...n.entries()].sort((a, c) => c[1] - a[1] || c[0] - a[0])[0][0]
    return { ...b, set: Math.max(0, ...xs.flatMap((x) => x.sets.map((st) => st.r))), session: Math.max(0, ...xs.map((x) => x.sets.reduce((a, st) => a + st.r, 0))), sets }
  }
  return { cur: of(two.cur), last: two.last ? of(two.last) : null }
}
