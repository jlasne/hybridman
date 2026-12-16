// Training load: one unit for running and lifting, a weekly cap that follows what the member really trained.
// Founder, Dec 16, 2026: invisible to the member, anchored in her logs, adaptive, so she progresses as fast as is safe.
//
// Unit: session effort (0 to 10) x minutes (Foster 2001; Day 2004 and Sweet 2004 for lifting; Haddad 2017). 150 units
// make 1 point, the scale of the recovery budget (an easy run of 40 min at 3/10 is about 1 point).
// History: an exponentially weighted average of weekly load (Williams 2017), 4 weeks span. A planned light week (deload,
// taper, race week, week after the race) leaves it as it is; a week with no training lowers it (a real break).
// Cap: history x 1.10, never above 24 points (a 100 km week with 3 lifts is about 21). The growth factor and the
// ceiling are reasoned choices, no study sets them; the single-run guard (Frandsen 2025) stays in plan.ts.
import type { Log, RunLog, StrengthLog } from './types'

export const LOAD = {
  point: 150, // units in 1 point
  span: 4, // weeks in the weighted average
  growth: 1.1, // the cap: 10% above her history
  ceiling: 24, // points a week, at most
  minWeeks: 2, // logged weeks before the history leads (before: the tables and her declared volume)
  strengthMin: 45, // minutes of a lifting log with no duration
}
/** Planned effort per session type (0 to 10), the same scale as the logs. A lifting session averages about 7. */
export const EFFORT = { easy: 3, long: 4, intervals: 7, strength: 7 }

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

/** Session effort of a lifting log: the mean of its exercises' RPE, 1 lower (a session feels easier than its hardest sets). */
export function strengthEffort(l: StrengthLog): number {
  const r = l.exercises.filter((e) => e.rpe > 0).map((e) => e.rpe)
  return r.length ? clamp(r.reduce((a, x) => a + x, 0) / r.length - 1, 1, 10) : EFFORT.strength
}

/** Load of one logged session, in units. */
export function sessionLoad(l: Log): number {
  if (l.type === 'run') {
    const r = l as RunLog
    const eff = r.rpe > 0 ? clamp(r.rpe, 1, 10) : r.sessionId === 'intervals' ? EFFORT.intervals : r.sessionId === 'long' ? EFFORT.long : EFFORT.easy
    return eff * Math.max(0, r.durationSec) / 60
  }
  const s = l as StrengthLog
  const min = s.durationSec > 0 ? s.durationSec / 60 : LOAD.strengthMin
  return strengthEffort(s) * min
}

export const weekLoad = (logs: Log[], wk: number) => logs.filter((l) => l.week === wk).reduce((a, l) => a + sessionLoad(l), 0)

/** Her load history before week w, in units: null until she has logged LOAD.minWeeks weeks. light(k): week k was
 *  planned light (deload, taper, race), so it leaves the history as it is. */
export function loadHistory(logs: Log[], w: number, light: (k: number) => boolean): number | null {
  const past = logs.filter((l) => l.week < w)
  if (!past.length) return null
  const weeks = new Set(past.map((l) => l.week))
  if (weeks.size < LOAD.minWeeks) return null
  const first = Math.min(...weeks)
  const lam = 2 / (LOAD.span + 1)
  let h: number | null = null
  for (let k = first; k < w; k++) {
    const x = weekLoad(past, k)
    if (light(k) && x < (h ?? Infinity)) continue // a light week as planned keeps the history
    h = h == null ? x : lam * x + (1 - lam) * h
  }
  return h
}

/** The week's load cap, in units, or null with too little history. */
export function loadCap(logs: Log[], w: number, light: (k: number) => boolean): { cap: number; ref: number } | null {
  const h = loadHistory(logs, w, light)
  if (h == null || h <= 0) return null
  return { cap: Math.min(LOAD.ceiling * LOAD.point, h * LOAD.growth), ref: h }
}

export const toPoints = (units: number) => Math.round((units / LOAD.point) * 10) / 10
