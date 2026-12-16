// Warm-up choices for a lifting session (founder Dec 16, 2026): the joint warm-up note and which lifts get ramp sets.
import { byId, type Exercise } from '../data/exercises'
import type { PlannedExercise } from './types'

/** The body area a move loads: legs, push (chest, shoulders, triceps) or pull (back, biceps). Core and conditioning
 *  load none. */
export type BodyArea = 'legs' | 'push' | 'pull'
const AREA: Partial<Record<Exercise['pattern'], BodyArea>> = {
  squat: 'legs', hinge: 'legs', lunge: 'legs', quad: 'legs', glute: 'legs', calf: 'legs',
  hpush: 'push', vpush: 'push', fly: 'push', raise: 'push', triceps: 'push',
  hpull: 'pull', vpull: 'pull', biceps: 'pull',
}
export const areaOf = (exId: string): BodyArea | null => AREA[byId(exId).pattern] ?? null

/** Ramp sets go to the first big lift of each body area in the session, never again for that area (founder Dec 16,
 *  2026): squat first on leg day ramps, the hip thrust and leg extension after it do not; the bench after the legs
 *  ramps, the chest is still cold. A big lift: a main lift of the plan or a barbell compound, on a weight. */
export function rampAt(list: PlannedExercise[], i: number): boolean {
  const pe = list[i], ex = byId(pe.exId), area = areaOf(pe.exId)
  if (ex.loadType !== 'weight' || !(pe.main || (ex.compound && ex.equipment.includes('barbell')))) return false
  return !area || !list.slice(0, i).some((x) => areaOf(x.exId) === area)
}

/** What comes before a move's first set: 'full' ramp sets (the first big lift of its area), 'one' lighter set (every
 *  other move on a weight or body weight), or nothing (holds). */
export function rampKind(list: PlannedExercise[], i: number): 'full' | 'one' | null {
  if (byId(list[i].exId).loadType === 'time') return null
  return rampAt(list, i) ? 'full' : 'one'
}

/** The joints to warm up for each area, checked off on the joint screen. */
export const JOINTS = { legs: ['Hips', 'Knees', 'Ankles'], upper: ['Shoulders', 'Elbows', 'Wrists'], full: ['Shoulders', 'Elbows', 'Wrists', 'Hips', 'Knees', 'Ankles'] } as const

/** The joint warm-up before a lifting session: which areas today's moves load. legs only: legs; push or pull only:
 *  upper; both: full body. */
export function jointArea(list: PlannedExercise[]): 'legs' | 'upper' | 'full' {
  const a = new Set(list.map((x) => areaOf(x.exId)).filter(Boolean))
  const legs = a.has('legs'), upper = a.has('push') || a.has('pull')
  return legs && upper ? 'full' : legs ? 'legs' : upper ? 'upper' : 'full'
}
