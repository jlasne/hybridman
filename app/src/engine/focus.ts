// Starred metrics: turn a metric the member follows into extra training, and say what changes.
import { EXERCISES, SETUP_EQUIPMENT, available, byId } from '../data/exercises'
import { FOCUS_MAX, META, enduranceRun, focusHost, sessionsFor, plannedExercises } from './plan'
import { lc } from './dates'
import type { FocusTarget, Profile, TrackedMetric } from './types'

export { FOCUS_MAX }

const norm = (x: string) => x.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/s\b/g, '').replace(/\s+/g, ' ').trim()

/** Guess the exercise a custom metric measures from its name: "Weighted pull-ups" -> Pull-up. */
export function guessExercise(label: string): string | null {
  const l = ` ${norm(label)} `
  const hits = EXERCISES.filter((e) => l.includes(` ${norm(e.name)} `)).sort((a, b) => b.name.length - a.name.length)
  return hits[0]?.id ?? null
}

/** What the plan can train for this metric, or null when it cannot shape the sessions. */
export function focusOf(m: TrackedMetric, all: TrackedMetric[], p: Profile): FocusTarget | null {
  const lift = (exIds: string[]) => (exIds.length ? { metricId: m.id, label: m.label, kind: 'lift' as const, exIds } : null)
  if (m.kind === 'lift' && m.exId) return lift([m.exId])
  if (m.kind === 'total') return lift((m.parts ?? []).map((id) => all.find((x) => x.id === id)).flatMap((x) => (x?.kind === 'lift' && x.exId ? [x.exId] : x?.kind === 'custom' && x.linkEx ? [x.linkEx] : [])))
  if (m.kind === 'custom') return m.linkEx ? lift([m.linkEx]) : null
  if (p.mode !== 'hybrid') return null
  if (m.kind === 'race') return { metricId: m.id, label: m.label, kind: 'run', run: (m.distanceKm ?? 5) <= 5 ? 'speed' : 'endurance' }
  if (m.kind === 'z2pace') return { metricId: m.id, label: m.label, kind: 'run', run: 'endurance' }
  return null
}

/** Plain-language effect of starring a metric, shown before the member confirms. */
export function focusEffect(t: FocusTarget, p: Profile): string[] {
  if (t.kind === 'run') {
    if (t.run === 'speed') return ['Intervals get 1 extra rep.', 'In a busy week, intervals are the last session dropped.']
    const id = enduranceRun(p)
    return [`Your ${lc(META[id].title)} gets 10% longer.`, `In a busy week, the ${lc(META[id].title)} is the last session dropped.`]
  }
  const ids = sessionsFor(p).filter((id) => META[id].kind === 'strength')
  return t.exIds.map((exId) => {
    const ex = byId(exId)
    const hosts = ids.filter((id) => plannedExercises({ ...p, focus: [] }, id, 1).some((e) => e.exId === exId))
    if (hosts.length) return `${ex.name} goes first in ${hosts.map((id) => META[id].title).join(' and ')}, with 1 extra set.`
    const host = focusHost(p, ex)
    if (!host || !available(ex, SETUP_EQUIPMENT[p.setup])) return `${ex.name} needs equipment you don’t have: it can’t be added.`
    return `${ex.name}: 2 extra sets at the end of ${META[host].title}.`
  })
}

/** Rebuild the profile's focus list from the starred metric ids. */
export function resolveFocus(ids: string[], all: TrackedMetric[], p: Profile): FocusTarget[] {
  return ids.map((id) => all.find((m) => m.id === id)).flatMap((m) => (m ? [focusOf(m, all, p)].filter((x): x is FocusTarget => !!x) : [])).slice(0, FOCUS_MAX)
}
