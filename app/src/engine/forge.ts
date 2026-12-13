// Estimated max, Forge method (Plan & Pull, plannpull.app/#method; founder, Dec 13, 2026: the estimate counts the reps in
// reserve, and its constant k learns from her own sets).
//   1RM total = (body weight + added) × (1 + Reff / k)
//   Reff = min(reps + RIR, 12) × (1 + (0.03 + reps / 100) × (min(sets, 6) − 1))
// Hybridman asks the reps left (RIR) once per move, on its last set: the set that counts is the last one, with the sets
// done at its load before it (4 × 5 at a load is a harder claim than 1 × 5). RIR = 10 − the stored rpe ("5+" reads 5).
// Eligible: RIR 3 or less, 12 reps or less. A move logged without a RIR gives no estimate.
// Body weight counts for the moves that log added kg (pull-ups, dips: progress.ts addsLoad), never for barbell lifts.
// The current max is a weighted average of every eligible set: w = exp(−Reff / 8) × 0.5^(age in days / 21).
// k: generic 30 (Epley's) until her own sets fit one. Fit: least squares on 1 / load = 1 / 1RM + Reff / (1RM × k), each
// set weighted by its age (half every 21 days). Stages from the number of rep formats (sets × reps) she logged:
// under 3 Allumage, 3 Chauffe (generic k still used), 5+ with a fit confidence of 60% or more Forge (her k is used),
// 8+ with 75% Trempe. Confidence: the weighted R² of the fit (the method gives no formula; founder to confirm).
// A tested single (1 rep, 0 left) is a measured max: it counts as is, stays out of the fit, and sets k from the best
// set of the 21 days before it: k = Reff / (tested / load − 1). The latest test wins over the fit.
import { byId } from '../data/exercises'
import { addsLoad, bodyKg, history, type HistoryEntry } from './progress'
import type { Log, Profile } from './types'

export const K0 = 30
export const RIR_MAX = 3
export const REFF_CAP = 12
const HALF_LIFE = 21
const DAY = 86_400_000

export type KStage = 'allumage' | 'chauffe' | 'forge' | 'trempe'
export interface ForgeSet { date: string; load: number; reps: number; rir: number; sets: number; reff: number; single: boolean }
export interface KFit { k: number; stage: KStage; formats: number; confidence: number | null; from: 'generic' | 'fit' | 'test' }

/** Reps left from the stored effort: 10 − rpe ("5+" is stored as 5). null when none was logged. */
export const rirOf = (rpe: number | null | undefined): number | null => (rpe == null || !(rpe > 0) ? null : Math.max(0, 10 - rpe))
export const reffOf = (reps: number, rir: number, sets = 1) => Math.min(reps + rir, REFF_CAP) * (1 + (0.03 + reps / 100) * (Math.min(sets, 6) - 1))
/** One set's estimated max (total load). A tested single is the max itself. */
export const setMax = (s: Pick<ForgeSet, 'load' | 'reff' | 'single'>, k = K0) => (s.single ? s.load : s.load * (1 + s.reff / k))
const ageW = (date: string, asOf: string) => 0.5 ** (Math.max(0, Date.parse(asOf) - Date.parse(date)) / DAY / HALF_LIFE)

/** Body weight counted in the load: the moves that log added kg only. */
export const bwFor = (p: Profile | null | undefined, exId: string) => (addsLoad(exId) && p ? bodyKg(p) : 0)
/** Moves the estimate covers: weighted moves and the added-kg moves. */
export const estimable = (exId: string) => byId(exId).loadType === 'weight' || addsLoad(exId)

/** The set one logged move contributes, or null when it is not eligible. */
export function forgeSet(h: HistoryEntry, bw = 0): ForgeSet | null {
  const done = h.log.sets.filter((s) => s.done && s.r >= 1)
  const last = done[done.length - 1]
  const rir = rirOf(h.log.rpe)
  if (!last || rir == null || rir > RIR_MAX || last.r > REFF_CAP) return null
  const load = bw + last.w
  if (!(load > 0) || (bw === 0 && !(last.w > 0))) return null
  let n = 0
  for (let i = done.length - 1; i >= 0 && done[i].w === last.w; i--) n++
  return { date: h.date, load, reps: last.r, rir, sets: n, reff: reffOf(last.r, rir, n), single: last.r === 1 && rir === 0 }
}

export const forgeSets = (p: Profile | null | undefined, logs: Log[], exId: string): ForgeSet[] =>
  estimable(exId) ? history(logs, exId).map((h) => forgeSet(h, bwFor(p, exId))).filter((x): x is ForgeSet => !!x) : []

/** k for this move, from her sets up to `asOf`. */
export function kOf(sets: ForgeSet[], asOf: string): KFit {
  const upTo = sets.filter((s) => s.date <= asOf)
  // A tested single: k from the best set of the 21 days before it
  const test = [...upTo].reverse().find((s) => s.single)
  if (test) {
    const before = upTo.filter((s) => !s.single && s.date < test.date && Date.parse(test.date) - Date.parse(s.date) <= HALF_LIFE * DAY)
    const best = before.reduce<ForgeSet | null>((b, s) => (!b || setMax(s) > setMax(b) ? s : b), null)
    if (best && test.load > best.load) {
      const k = best.reff / (test.load / best.load - 1)
      if (k > 0 && Number.isFinite(k)) return { k, stage: stageOf(formatsOf(upTo), null), formats: formatsOf(upTo), confidence: null, from: 'test' }
    }
  }
  const pts = upTo.filter((s) => !s.single)
  const formats = formatsOf(pts)
  const fit = formats >= 3 ? fitK(pts, asOf) : null
  const stage = stageOf(formats, fit?.r2 ?? null)
  const use = fit && (stage === 'forge' || stage === 'trempe')
  return { k: use ? fit.k : K0, stage, formats, confidence: fit ? fit.r2 : null, from: use ? 'fit' : 'generic' }
}
const formatsOf = (sets: ForgeSet[]) => new Set(sets.filter((s) => !s.single).map((s) => `${s.sets}x${s.reps}`)).size
function stageOf(formats: number, r2: number | null): KStage {
  if (formats >= 8 && r2 != null && r2 >= 0.75) return 'trempe'
  if (formats >= 5 && r2 != null && r2 >= 0.6) return 'forge'
  return formats >= 3 ? 'chauffe' : 'allumage'
}
/** Weighted least squares on y = 1 / load against x = Reff: k = intercept / slope. null when the slope is not positive. */
function fitK(pts: ForgeSet[], asOf: string): { k: number; r2: number } | null {
  const xs = pts.map((s) => s.reff), ys = pts.map((s) => 1 / s.load), ws = pts.map((s) => ageW(s.date, asOf))
  const W = ws.reduce((a, b) => a + b, 0)
  if (!(W > 0)) return null
  const mx = xs.reduce((a, x, i) => a + ws[i] * x, 0) / W, my = ys.reduce((a, y, i) => a + ws[i] * y, 0) / W
  const sxx = xs.reduce((a, x, i) => a + ws[i] * (x - mx) ** 2, 0), sxy = xs.reduce((a, x, i) => a + ws[i] * (x - mx) * (ys[i] - my), 0)
  const syy = ys.reduce((a, y, i) => a + ws[i] * (y - my) ** 2, 0)
  if (!(sxx > 0) || !(syy > 0)) return null
  const b = sxy / sxx, a = my - b * mx
  if (!(b > 0) || !(a > 0)) return null
  return { k: a / b, r2: (sxy * sxy) / (sxx * syy) }
}

/** Her current max (total load) on `asOf`: the weighted average of every eligible set up to that day. */
export function currentMax(sets: ForgeSet[], asOf: string, k = kOf(sets, asOf).k): number | null {
  let sw = 0, sv = 0
  for (const s of sets) {
    if (s.date > asOf) continue
    const w = Math.exp(-s.reff / 8) * ageW(s.date, asOf)
    sw += w; sv += w * setMax(s, k)
  }
  return sw > 0 ? sv / sw : null
}

/** Her current estimated max for a move, as she lifts it (added kg for pull-ups and dips), with the k behind it. */
export function forgeMax(p: Profile | null | undefined, logs: Log[], exId: string, asOf: string): { v: number; k: KFit } | null {
  const sets = forgeSets(p, logs, exId)
  const k = kOf(sets, asOf)
  const v = currentMax(sets, asOf, k.k)
  return v == null ? null : { v: v - bwFor(p, exId), k }
}

/** The current max after each session that gave an eligible set: the line Progress draws (as she lifts it). */
export function forgeLine(p: Profile | null | undefined, logs: Log[], exId: string): { date: string; v: number }[] {
  const sets = forgeSets(p, logs, exId), bw = bwFor(p, exId)
  return [...new Set(sets.map((s) => s.date))].map((date) => ({ date, v: (currentMax(sets, date) ?? 0) - bw }))
}
