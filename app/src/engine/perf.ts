// Performance explorer: every exercise, heart-rate zone and distance the member has logged, over time.
import { byId } from '../data/exercises'
import { e1rm, history } from './progress'
import { zoneOf } from './hr'
import type { AppState, HrSetup, Log, RunLog, StrengthLog } from './types'

export type LiftMeasure = 'e1rm' | 'top' | 'volume' | 'reps'
export interface LiftPoint { date: string; e1rm: number; top: number; volume: number; reps: number; best: string }

/** Every exercise with at least one logged set, most trained first. */
export function loggedExercises(logs: Log[]): { exId: string; sessions: number; last: string }[] {
  const m = new Map<string, { sessions: number; last: string }>()
  for (const l of logs) if (l.type === 'strength') for (const e of l.exercises) if (e.sets.some((x) => x.done)) {
    const cur = m.get(e.exId) ?? { sessions: 0, last: '' }
    m.set(e.exId, { sessions: cur.sessions + 1, last: l.date > cur.last ? l.date : cur.last })
  }
  return [...m.entries()].map(([exId, v]) => ({ exId, ...v })).sort((a, b) => b.sessions - a.sessions || b.last.localeCompare(a.last))
}

export function liftSeries(logs: Log[], exId: string): LiftPoint[] {
  const weighted = byId(exId).loadType === 'weight'
  return history(logs, exId).map((h) => {
    const done = h.log.sets.filter((x) => x.done)
    const bestSet = weighted ? done.reduce((a, x) => (e1rm(x.w, x.r) > e1rm(a.w, a.r) ? x : a), done[0]) : done.reduce((a, x) => (x.r > a.r ? x : a), done[0])
    return {
      date: h.date,
      e1rm: weighted ? Math.round(Math.max(...done.map((x) => e1rm(x.w, x.r))) * 10) / 10 : 0,
      top: weighted ? Math.max(...done.map((x) => x.w)) : 0,
      volume: Math.round(done.reduce((a, x) => a + x.w * x.r, 0)),
      reps: done.reduce((a, x) => a + x.r, 0),
      best: weighted ? `${bestSet.w} kg × ${bestSet.r}` : `${bestSet.r}`,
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

export const DISTANCES: { km: number; label: string }[] = [
  { km: 3, label: '3 km' }, { km: 5, label: '5 km' }, { km: 8, label: '8 km' }, { km: 10, label: '10 km' }, { km: 15, label: '15 km' },
  { km: 21.1, label: 'Half marathon' }, { km: 30, label: '30 km' }, { km: 42.2, label: 'Marathon' },
]

/** Runs grouped by distance (within 10%), with the time scaled to the exact distance. Race results count too. */
export function distanceBests(s: AppState): { km: number; label: string; points: { date: string; time: number; pace: number; source: 'run' | 'race' }[] }[] {
  const out = DISTANCES.map((d) => ({ ...d, points: [] as { date: string; time: number; pace: number; source: 'run' | 'race' }[] }))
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
