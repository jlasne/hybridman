// Weekly review: the few points that matter about a finished week, and whether the member is on track.
// Computed from the logs, so the history of past reviews always exists without being stored.
import { BLOCK_LEN, blockKind, isDeload, program, weekPlan, weekFocus } from './plan'
import { better, defaultMetrics, fmtDelta, series } from './metrics'
import { distUnitOf, loadUnitOf } from './units'
import { dateOf, iso } from './dates'
import type { AppState, TrackedMetric } from './types'

export type Verdict = 'on' | 'close' | 'off'
export interface Win { label: string; text: string; focus: boolean }
export interface WeekReview {
  week: number
  done: number
  planned: number
  km: number // run distance of the week, in km (storage): screens show it with fmtDist
  verdict: Verdict
  headline: string
  wins: Win[]
  next: string | null
}

export const VERDICT_LABEL: Record<Verdict, string> = { on: 'On track', close: 'Almost there', off: 'Restart gently' }
/** Last value of a series up to a date (inclusive). */

export function weekReview(s: AppState, w: number): WeekReview | null {
  const p = s.profile
  if (!p || w < 0) return null
  const logs = s.logs.filter((l) => l.week === w)
  const plan = weekPlan(p, w, s.weeks[w], s.logs)
  const doneIds = new Set(logs.map((l) => l.sessionId))
  const planned = Math.max(plan.filter((x) => x.day != null || doneIds.has(x.id)).length, 1)
  const done = doneIds.size
  const km = logs.reduce((a, l) => a + (l.type === 'run' ? l.distanceKm : 0), 0)
  const ratio = done / planned
  const verdict: Verdict = ratio >= 0.75 ? 'on' : ratio >= 0.5 ? 'close' : 'off'
  const headline = verdict === 'on'
    ? `${done} of ${planned} sessions done. This is the rhythm that builds results.`
    : verdict === 'close'
      ? `${done} of ${planned} sessions done. One more next week keeps your progress going.`
      : done === 0
        ? 'No session logged. This week restarts at your level, no catch-up needed.'
        : `${done} of ${planned} sessions done. This week restarts at your level, no catch-up needed.`

  // Wins (founder rule, Dec 12): a week is compared with the SAME week of her last block of the SAME kind (volume with
  // volume, week 1 with week 1), on the estimated max, so loads and reps compare fairly. With no such block yet, the week
  // before in the same block. Deload weeks are never compared, either side. Starred first, 2 at most.
  const ref = compareWeek(p, w)
  const all: TrackedMetric[] = s.metrics ?? defaultMetrics(p)
  const focusIds = (p.focus ?? []).map((f) => f.metricId)
  const wins = ref == null ? [] : all.flatMap((m) => {
    const pts = series(m, s, all)
    const bestIn = (x: number) => {
      const a = iso(dateOf(p.startDate, x, 0)), b = iso(dateOf(p.startDate, x, 6))
      const v = pts.filter((pt) => pt.date >= a && pt.date <= b).map((pt) => pt.value)
      return v.length ? (better(m) === 'up' ? Math.max(...v) : Math.min(...v)) : null
    }
    const bestNow = bestIn(w), prev = bestIn(ref)
    if (bestNow == null || prev == null) return []
    const delta = bestNow - prev
    const good = better(m) === 'up' ? delta > 0 : delta < 0
    if (!good) return []
    return [{ label: m.label, text: `${fmtDelta(m, delta, loadUnitOf(p), distUnitOf(p))}`, focus: focusIds.includes(m.id), gain: Math.abs(delta) / Math.max(Math.abs(prev), 1) }]
  }).sort((a, b) => Number(b.focus) - Number(a.focus) || b.gain - a.gain).slice(0, 2).map(({ label, text, focus }) => ({ label, text, focus }))

  // What changes next week: a week event first, else the program line when it differs from this week's
  const nextLine = program(p, w + 1, s.logs).line
  const next = weekFocus(p, w + 1, s.logs)[0] ?? (nextLine !== program(p, w, s.logs).line ? nextLine : null)
  return { week: w, done, planned, km: Math.round(km * 10) / 10, verdict, headline, wins, next }
}

/** Every finished week, newest first. */
/** The week a review compares with: the same week of the last block of the same kind, else the week before in the same
 *  block; null for a deload week or the first week with nothing like it before. */
export function compareWeek(p: NonNullable<AppState['profile']>, w: number): number | null {
  if (isDeload(p, w)) return null
  const from = p.planFrom ?? 0
  for (let c = w - BLOCK_LEN; c >= from; c -= BLOCK_LEN) if (blockKind(p, c) === blockKind(p, w) && !isDeload(p, c)) return c
  const prev = w - 1
  return prev >= from && !isDeload(p, prev) && blockKind(p, prev) === blockKind(p, w) ? prev : null
}

export function pastReviews(s: AppState, current: number): WeekReview[] {
  const out: WeekReview[] = []
  for (let w = current - 1; w >= 0; w--) {
    const r = weekReview(s, w)
    if (r) out.push(r)
  }
  return out
}
