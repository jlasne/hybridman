// Member-chosen progress metrics. Lifts and zone 2 pace fill themselves from logged sessions;
// race times, Hyrox and custom metrics come from results the member logs.
import { byId } from '../data/exercises'
import { addsLoad, bodyKg, e1rm, history } from './progress'
import { fmtClock } from './dates'
import { plannedExercises, sessionsFor } from './plan'
import { zoneOf, zones } from './hr'
import type { AppState, MetricEntry, Profile, RunLog, TrackedMetric } from './types'
import { distIn, fmtLoad, fmtMax, fmtPaceU, loadNum, maxNum, paceNum, type DistUnit, type LoadUnit } from './units'

export interface Point { date: string; value: number }

export const RACES: { km: number; label: string }[] = [
  { km: 5, label: '5K' }, { km: 10, label: '10K' }, { km: 21.1, label: 'Half marathon' }, { km: 42.2, label: 'Marathon' },
]

/** The name of a race distance typed in km: 5 -> "5K", 10 -> "10K", 21.1 -> "Half marathon", 42.2 -> "Marathon", else
 *  null (15 km, 8 km keep "15 km"). Miles have no race name here: "3 mi" stays "3 mi". */
export function raceName(v: number, du: DistUnit = 'km'): string | null {
  if (du !== 'km') return null
  const near = (x: number, d = 0.05) => Math.abs(v - x) <= d
  return near(5) ? '5K' : near(10) ? '10K' : near(21.1, 0.1) ? 'Half marathon' : near(42.2, 0.1) ? 'Marathon' : null
}
/** The label of a race metric for a distance she typed: "5K time", "15 km time", "3 mi time". */
export const raceLabel = (v: number, du: DistUnit = 'km') => `${raceName(v, du) ?? `${v} ${du}`} time`

/** v1.8 beta 10: a race metric saved before the race names ("5 km time", "10 km time", the default and the custom ones)
 *  reads "5K time", "10K time" (also "21.1 km time" -> "Half marathon time", "42.2 km time" -> "Marathon time"). Only
 *  race metrics whose label is exactly the old "N km time" (and the copy of it a starred metric keeps in profile.focus);
 *  any other label is hers and stays. Idempotent: nothing to rename returns the same state. */
export function migrateMetricLabels<S extends { metrics?: TrackedMetric[]; profile?: Profile | null }>(s: S): S {
  const renamed = (label: unknown): string | null => {
    const hit = typeof label === 'string' ? /^(\d+(?:\.\d+)?) km time$/.exec(label.trim()) : null
    const name = hit ? raceName(Number(hit[1])) : null
    return name ? `${name} time` : null
  }
  let out = s
  if (Array.isArray(s.metrics) && s.metrics.some((m) => m?.kind === 'race' && renamed(m.label))) {
    out = { ...out, metrics: s.metrics.map((m) => (m?.kind === 'race' && renamed(m.label) ? { ...m, label: renamed(m.label)! } : m)) }
  }
  const focus = s.profile?.focus
  if (Array.isArray(focus) && focus.some((f) => f?.kind === 'run' && renamed(f.label))) {
    out = { ...out, profile: { ...s.profile!, focus: focus.map((f) => (f?.kind === 'run' && renamed(f.label) ? { ...f, label: renamed(f.label)! } : f)) } }
  }
  return out
}

const uid = () => Math.random().toString(36).slice(2, 9)

export function defaultMetrics(p: Profile): TrackedMetric[] {
  const out: TrackedMetric[] = []
  const ids = sessionsFor(p).filter((x) => !['easy', 'intervals', 'long'].includes(x))
  const mains = ids.flatMap((id) => plannedExercises(p, id, 1).filter((e) => e.main && byId(e.exId).loadType === 'weight').map((e) => e.exId))
  for (const exId of [...new Set(mains)].slice(0, 2)) out.push({ id: `lift-${exId}`, kind: 'lift', label: byId(exId).name, exId, measure: 'e1rm' })
  if (p.mode === 'hybrid') {
    out.push({ id: 'race-5', kind: 'race', label: '5K time', distanceKm: 5 })
    out.push({ id: 'z2', kind: 'z2pace', label: 'Zone 2 pace' })
  }
  return out
}

export function newMetric(m: Omit<TrackedMetric, 'id'>): TrackedMetric { return { ...m, id: `${m.kind}-${uid()}` } }

export const better = (m: TrackedMetric): 'up' | 'down' =>
  m.kind === 'race' || m.kind === 'z2pace' ? 'down' : m.kind === 'custom' ? m.better ?? 'up' : 'up'

export const unitOf = (m: TrackedMetric) =>
  m.kind === 'lift' || m.kind === 'total' ? 'kg' : m.kind === 'race' ? 'time' : m.kind === 'z2pace' ? 'pace' : m.unit ?? 'other'

export const isAuto = (m: TrackedMetric) => m.kind === 'lift' || m.kind === 'z2pace' || m.kind === 'total'

/** lu: her load unit. A 'kg' metric (lifts, totals, a custom weight) stores kg and shows in her unit. du: her distance
 *  unit. A 'km' metric (a custom distance) stores km, a pace stores seconds per km; both show in her unit. */
export function fmtValue(m: TrackedMetric, v: number, lu: LoadUnit = 'kg', du: DistUnit = 'km'): string {
  const u = unitOf(m)
  if (u === 'kg') return m.kind === 'lift' || m.kind === 'total' ? fmtMax(v, lu) : fmtLoad(v, lu) // a max: whole lb
  if (u === 'time') return fmtClock(v)
  if (u === 'pace') return fmtPaceU(v, du)
  if (u === 'reps') return `${Math.round(v)} reps`
  if (u === 'km') return `${+distIn(v, du).toFixed(1)} ${du}`
  return `${+v.toFixed(1)}`
}

export function fmtDelta(m: TrackedMetric, d: number, lu: LoadUnit = 'kg', du: DistUnit = 'km'): string {
  const u = unitOf(m)
  const sign = d > 0 ? '+' : d < 0 ? '−' : ''
  const a = Math.abs(d)
  if (u === 'pace') return `${sign}${paceNum(a, du)} /${du}`
  if (u === 'time') return `${sign}${fmtClock(a)}`
  if (u === 'kg') return `${sign}${m.kind === 'lift' || m.kind === 'total' ? maxNum(a, lu) : loadNum(a, lu)} ${lu}`
  if (u === 'km') return `${sign}${+distIn(a, du).toFixed(1)} ${du}`
  return `${sign}${+a.toFixed(1)}${u === 'reps' ? ' reps' : ''}`
}

export function series(m: TrackedMetric, s: AppState, all: TrackedMetric[], depth = 0): Point[] {
  const entries = (s.entries ?? []).filter((e) => e.metricId === m.id).map((e) => ({ date: e.date, value: e.value }))
  if (m.kind === 'lift' && m.exId) {
    const auto = history(s.logs, m.exId).map((h) => {
      const done = h.log.sets.filter((x) => x.done && x.w > 0)
      // Pull-ups and dips log the ADDED kg (beta 5): the estimated max runs on the total (body weight + added) and shows as
      // added kg, the way streetlifting counts it. A plain e1rm on the added kg alone would read far too low.
      const bw = addsLoad(m.exId!) && s.profile ? bodyKg(s.profile) : 0
      const v = m.measure === 'top' ? Math.max(0, ...done.map((x) => x.w)) : Math.max(0, ...done.map((x) => e1rm(bw + x.w, x.r) - bw))
      return { date: h.date, value: Math.round(v * 10) / 10 }
    }).filter((x) => x.value > 0)
    return [...auto, ...entries].sort((a, b) => a.date.localeCompare(b.date))
  }
  if (m.kind === 'z2pace') {
    const zs = zones(s.profile?.hr)
    return s.logs
      .filter((l): l is RunLog => l.type === 'run' && (l.sessionId === 'easy' || l.sessionId === 'long') && l.distanceKm > 0)
      .filter((l) => !zs || !l.avgHr || (zoneOf(s.profile?.hr, l.avgHr) ?? 9) <= 2)
      .map((l) => ({ date: l.date, value: Math.round(l.durationSec / l.distanceKm) }))
      .sort((a, b) => a.date.localeCompare(b.date))
  }
  if (m.kind === 'total' && depth < 2) {
    const parts = (m.parts ?? []).map((id) => all.find((x) => x.id === id)).filter(Boolean) as TrackedMetric[]
    if (!parts.length) return []
    const ser = parts.map((pm) => series(pm, s, all, depth + 1))
    const dates = [...new Set(ser.flat().map((x) => x.date))].sort()
    const out: Point[] = []
    for (const d of dates) {
      // best value to date for each part; the total exists once every part has one
      const vals = ser.map((sr) => Math.max(-Infinity, ...sr.filter((x) => x.date <= d).map((x) => x.value)))
      if (vals.every((v) => Number.isFinite(v))) out.push({ date: d, value: Math.round(vals.reduce((a, b) => a + b, 0) * 10) / 10 })
    }
    return out
  }
  return entries.sort((a, b) => a.date.localeCompare(b.date))
}

/** Best value so far, in the metric's own direction. */
export function best(m: TrackedMetric, pts: Point[]): number | null {
  if (!pts.length) return null
  return better(m) === 'up' ? Math.max(...pts.map((x) => x.value)) : Math.min(...pts.map((x) => x.value))
}

/** Riegel: equivalent 5K time from any race result, to keep run paces current. */
export const fiveKFrom = (sec: number, km: number) => Math.round(sec * Math.pow(5 / km, 1.06))

export function newEntry(metricId: string, date: string, value: number): MetricEntry { return { id: uid(), metricId, date, value } }

/** Parses "25:30", "1:45:00" or "95" (minutes) into seconds. */
export function parseTime(txt: string): number | null {
  const parts = txt.trim().split(':').map((x) => x.trim())
  if (!parts[0] || parts.some((x) => !/^\d+$/.test(x))) return null
  const n = parts.map(Number)
  if (n.length === 1) return n[0] * 60
  if (n.length === 2) return n[0] * 60 + n[1]
  if (n.length === 3) return n[0] * 3600 + n[1] * 60 + n[2]
  return null
}
