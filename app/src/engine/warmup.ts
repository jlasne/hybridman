// Warm-up choices for a lifting session (founder Dec 16, 2026): the joint warm-up note and which lifts get ramp sets.
import { byId, type Exercise } from '../data/exercises'
import type { BodyZone, Log, PlannedExercise } from './types'
import { feelerFor, warmupFor } from './progress'
import { BAR, loadFrom, type LoadGrid } from './units'

/** The jump primer of hybrid sessions (plan.ts primerOn, founder Dec 18, 2026): itself a warm-up, so no set before it. */
export const isPrimer = (pe: Pick<PlannedExercise, 'exId'>) => byId(pe.exId).pattern === 'plyo'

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
  if (byId(list[i].exId).loadType === 'time' || isPrimer(list[i])) return null
  return rampAt(list, i) ? 'full' : 'one'
}

// ---------- The joint warm-up (founder Dec 18, 2026) ----------
// Founder, Dec 18, 2026: a real drill with a dose on each joint row, about 5 min in all, after 3 min of easy cardio. The
// cardio row goes when a run ended in the last 2 hours. A painful zone gets 1 extra drill. Minimal: the rules, no quote.
/** Seconds of each part, for the session time (plan.ts strengthTime): 3 min of cardio, 1 min per drill row. */
export const WARMUP_SEC = { cardio: 180, drill: 60 } as const
/** A run that ended this recently skips the cardio row: the body is already warm. */
export const RUN_WARM_MS = 2 * 3600e3
type Joint = 'hips' | 'knees' | 'ankles' | 'shoulders' | 'arms' | 'back'
const JOINT_LABEL: Record<Joint, string> = { hips: 'Hips', knees: 'Knees', ankles: 'Ankles', shoulders: 'Shoulders', arms: 'Elbows and wrists', back: 'Lower back' }
/** The joints of each area, in the order the rows show. */
export const JOINTS = { legs: ['hips', 'knees', 'ankles'], upper: ['shoulders', 'arms'], full: ['hips', 'knees', 'ankles', 'shoulders', 'arms'] } as const satisfies Record<string, readonly Joint[]>
const drillOf = (j: Exclude<Joint, 'back'>, beginner: boolean): string => ({
  hips: '10 leg swings a side',
  knees: '10 bodyweight squats',
  ankles: '10 knee-to-wall rocks a side',
  shoulders: '15 arm circles, then 15 band pull-aparts or 10 scapular push-ups',
  arms: `10 wrist circles and 10 ${beginner ? 'incline ' : ''}push-ups`,
})[j]
/** The extra drill of a painful zone (pain-free range only). The lower back has no row of its own: it gets this one. */
const EXTRA: Record<Joint, string> = {
  hips: '10 glute bridges', knees: '30 s wall sit', ankles: '15 slow calf raises', shoulders: '10 wall slides',
  arms: '10 wrist rocks on all fours', back: '10 cat-cows',
}
const ZONE_JOINT: Record<BodyZone, Joint> = { hip: 'hips', knee: 'knees', ankle: 'ankles', shoulder: 'shoulders', elbow: 'arms', back: 'back' }
/** The painful zones a session works around: a move kept with a painful zone, or swapped away from one (plan.ts). */
const zonesOf = (pe: PlannedExercise): BodyZone[] => [pe.pain, pe.painSwap?.zone].filter((z): z is BodyZone => !!z)
export const painZones = (list: PlannedExercise[]): BodyZone[] => [...new Set(list.flatMap(zonesOf))]

/** One row of the joint warm-up, checked off: "Hips · 10 leg swings a side". */
export interface WarmRow { k: string; joint: string; drill: string; sec: number }
/** The joint warm-up before a lifting session: 3 min of easy cardio (none after a run in the last 2 hours), then 1
 *  drill per joint today's moves load, then 1 extra drill for each painful zone, right under its joint. */
export function jointWarmup(list: PlannedExercise[], beginner = false, ranRecently = false): WarmRow[] {
  const pain = painZones(list).map((z) => ZONE_JOINT[z])
  const rows: WarmRow[] = ranRecently ? [] : [{ k: 'cardio', joint: 'Easy cardio', drill: '3 min', sec: WARMUP_SEC.cardio }]
  const joints: Joint[] = [...JOINTS[jointArea(list)]]
  for (const j of pain) if (!joints.includes(j)) joints.push(j)
  for (const j of joints) {
    if (j !== 'back') rows.push({ k: j, joint: JOINT_LABEL[j], drill: drillOf(j, beginner), sec: WARMUP_SEC.drill })
    if (pain.includes(j)) rows.push({ k: `${j}+`, joint: JOINT_LABEL[j], drill: EXTRA[j], sec: WARMUP_SEC.drill })
  }
  return rows
}
/** Seconds of the joint warm-up, as the screen shows it (the cardio row counted). */
export const jointWarmupSec = (list: PlannedExercise[]) => jointWarmup(list).reduce((a, r) => a + r.sec, 0)

/** A run that ended in the last 2 hours (its start tap plus its time), at `now`. A log without a start time never counts. */
export function ranRecently(logs: Log[], now: Date): boolean {
  return logs.some((l) => {
    if (l.type !== 'run' || !l.start) return false
    const st = new Date(`${l.date}T${l.start}:00`).getTime()
    return Number.isFinite(st) && now.getTime() >= st && now.getTime() - (st + l.durationSec * 1000) <= RUN_WARM_MS
  })
}

/** Founder, Dec 18, 2026: a painful zone gets 1 extra ramp set at 40% of the work weight, on the first move of the
 *  session that stands for it (kept with the pain, or swapped away from it). */
export function painExtraAt(list: PlannedExercise[], i: number): boolean {
  const mine = zonesOf(list[i])
  return mine.some((z) => !list.slice(0, i).some((x) => zonesOf(x).includes(z)))
}

/** The joint warm-up before a lifting session: which areas today's moves load. legs only: legs; push or pull only:
 *  upper; both: full body. */
export function jointArea(list: PlannedExercise[]): 'legs' | 'upper' | 'full' {
  const a = new Set(list.map((x) => areaOf(x.exId)).filter(Boolean))
  const legs = a.has('legs'), upper = a.has('push') || a.has('pull')
  return legs && upper ? 'full' : legs ? 'legs' : upper ? 'upper' : 'full'
}

/** The warm-up sets before move i of a session (founder Dec 16 and 17, 2026), what the session screen shows: the full
 *  ramp for the first big lift of its area once its work weight is 30 kg or more, else one lighter set, always. w: the
 *  work weight of its first set (null: not known yet, her first time), reps: its work reps, g: her load grid. Holds:
 *  none. light: a light weight with no number yet. */
export function warmupOf(list: PlannedExercise[], i: number, w: number | null, reps: number, g: LoadGrid): { w: number; r: number; light?: true }[] {
  const ex = byId(list[i].exId), kind = rampKind(list, i)
  if (!kind) return []
  const weighted = ex.loadType === 'weight', bar = ex.equipment.includes('barbell')
  const work = weighted ? w : 0
  const full = kind === 'full' && work ? warmupFor(work, ex.increment, bar, g) : []
  const out: { w: number; r: number; light?: true }[] = full.length ? full : [feelerFor(work ?? null, reps, ex.increment, bar, weighted ? g : undefined, weighted)]
  if (!work || !painExtraAt(list, i)) return out
  // The painful zone's extra set: 40% of the work weight, on the same steps as the other warm-up sets (never under the
  // empty bar), 5 reps in a full ramp (its 40% step), the work reps before a lighter set. In weight order.
  const lb = g.u === 'lb', min = lb ? (bar ? loadFrom(BAR.lb, 'lb') : g.inc) : bar ? 20 : ex.increment
  const x = Math.max(min, lb ? g.round(work * 0.4) : Math.round((work * 0.4) / ex.increment) * ex.increment)
  if (x >= work || (!full.length && out.some((o) => o.w <= x))) return out // a lighter set already at the smallest step
  const k = out.findIndex((o) => o.w > x)
  const set = { w: x, r: full.length ? 5 : reps }
  return k < 0 ? [...out, set] : [...out.slice(0, k), set, ...out.slice(k)]
}
