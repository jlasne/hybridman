// In-workout alternatives (v1.8 beta 5). The planned move is not there, the machine is taken, or she cannot do it
// today: the set screen offers 2 to 4 moves of the same pattern that fit her equipment, best first, so she is never
// blocked. "Not in my gym" is remembered (Profile.notInGym) and future plans leave that move out (plan.ts baseExercises).
import { alternatives, available, byId, isPerHand, PATTERN_PREF, SETUP_EQUIPMENT, type EquipmentSetup, type Exercise } from '../data/exercises'
import { history, knownMax, startWeight, suggest, type Suggestion } from './progress'
import { gridOf, loadUnitOf } from './units'
import { plannedExercises } from './plan'
import type { Log, NotInGym, PlannedExercise, PlannedSession, Profile } from './types'

export type SwapReason = 'taken' | 'missing' | 'cant'
export const SWAP_REASON_LABEL: Record<SwapReason, string> = { taken: 'Taken right now', missing: 'Not in my gym', cant: 'Can’t do it today' }

/** The moves she marked "Not in my gym". */
export const notInGymIds = (p: Profile): Set<string> => new Set((p.notInGym ?? []).map((n) => n.exId))

/** 2 to 4 moves to do instead of ex, best first. Only moves her equipment allows, never one she marked "Not in my gym",
 *  never one already in the session (exclude). Order: same pattern before a related one, compound for compound (a
 *  pull-up before a pullover for a pulldown), same kind of load (weighted for weighted), then the coach's preference order. */
export function rankAlternatives(ex: Exercise, setup: EquipmentSetup, o: { avoid?: Iterable<string>; exclude?: Iterable<string>; max?: number } = {}): Exercise[] {
  const eq = SETUP_EQUIPMENT[setup]
  const skip = new Set([ex.id, ...(o.avoid ?? []), ...(o.exclude ?? [])])
  const pref = PATTERN_PREF[ex.pattern]
  const rank = (e: Exercise) => {
    const i = pref.indexOf(e.id)
    return (e.pattern === ex.pattern ? 0 : 1000) + (e.compound === ex.compound ? 0 : 100) + (e.loadType === ex.loadType ? 0 : 10) + (i < 0 ? 9 : i)
  }
  return alternatives(ex, eq).map((a) => a.ex).filter((e) => available(e, eq) && !skip.has(e.id))
    .sort((a, b) => rank(a) - rank(b)).slice(0, o.max ?? 4)
}

/** The planned exercise for exId in pe's slot: the plan's own sets, reps and rest for that move (as a swap would give),
 *  so suggest() then finds its load from her history, her maxes, or a light start (never a barbell load on a dumbbell). */
export function swapPlanned(p: Profile, session: Pick<PlannedSession, 'id' | 'week' | 'setup'>, pe: PlannedExercise, exId: string, logs: Log[] = []): PlannedExercise {
  const q: Profile = { ...p, swaps: { ...p.swaps, [pe.slot]: exId } }
  const hit = plannedExercises(q, session.id, session.week, logs, session.setup).find((x) => x.slot === pe.slot)
  if (hit && hit.exId === exId) return { ...hit, slot: pe.slot }
  // A focus finisher or a pain swap moved the slot: keep pe's shape, with a range that suits the new kind of load
  const from = byId(pe.exId), to = byId(exId)
  const range: [number, number] = to.loadType === from.loadType ? [pe.repMin, pe.repMax] : to.loadType === 'weight' ? [6, 10] : to.loadType === 'time' ? [30, 60] : [8, 15]
  const { painSwap: _ps, pain: _p, ...rest } = pe
  return { ...rest, exId, repMin: range[0], repMax: range[1] }
}

/** "Not in my gym": remember the move, and give the slot her pick so the next plans keep it. */
export function notInGymPatch(p: Profile, exId: string, slot: string, to: string, date: string): Pick<Profile, 'notInGym' | 'swaps'> {
  const list: NotInGym[] = [...(p.notInGym ?? []).filter((n) => n.exId !== exId), { exId, slot, to, date }]
  return { notInGym: list, swaps: { ...p.swaps, [slot]: to } }
}

/** Undo "Not in my gym": the move can come back, and the swap it wrote goes (only if the slot still holds that pick). */
export function undoNotInGymPatch(p: Profile, exId: string): Pick<Profile, 'notInGym' | 'swaps'> {
  const n = (p.notInGym ?? []).find((x) => x.exId === exId)
  const swaps = { ...p.swaps }
  if (n?.slot && n.to && swaps[n.slot] === n.to) delete swaps[n.slot]
  const list = (p.notInGym ?? []).filter((x) => x.exId !== exId)
  return { notInGym: list.length ? list : undefined, swaps }
}

/** The load she moves on the planned move today, as a total (both dumbbells): her last logged set, else the plan's. */
function loadNow(ex: Exercise, sg: Suggestion, done: { w: number | null; r: number }[]): { total: number; reps: number } | null {
  const last = done[done.length - 1]
  const w = last && (last.w ?? 0) > 0 ? last.w! : sg.weight
  const r = last && (last.w ?? 0) > 0 ? last.r : sg.reps
  if (ex.loadType !== 'weight' || !w || w <= 0) return null
  return { total: w * (isPerHand(ex) ? 2 : 1), reps: r }
}

/** How much of the planned move's load carries to the alternative: a related move of the same kind about 85%, a
 *  barbell to dumbbells about 75% (two loads to balance), dumbbells to a barbell or a machine about the same
 *  (10% less from a flat press to an incline one on those 2). Rough transfer numbers, to validate with Diogo. */
function carry(from: Exercise, to: Exercise): number {
  const bar = (e: Exercise) => e.equipment.includes('barbell')
  const incline = (e: Exercise) => /incline/.test(e.id)
  const k = incline(to) && !incline(from) ? 0.9 : 1 // an incline press moves less than the flat one
  if (bar(from) && isPerHand(to)) return 0.75 * k
  if (isPerHand(from) && !isPerHand(to)) return k
  return 0.85
}

/** The alternative's first numbers. Her own history or a known max on that move wins (suggest). Without either, the
 *  light start would read like an error mid-workout (8 kg × 4 after a 72.5 kg bench), so the load comes from the move
 *  it replaces, at that move's rep target, never under the light start (review finding, beta 5). */
export function altSuggest(p: Profile, logs: Log[], fromPe: PlannedExercise, fromSg: Suggestion, done: { w: number | null; r: number }[], toPe: PlannedExercise, week: number): Suggestion {
  const sg = suggest(p, logs, toPe, week)
  const to = byId(toPe.exId), from = byId(fromPe.exId)
  if (to.loadType !== 'weight' || history(logs, to.id).length || knownMax(p, to.id)) return sg
  const now = loadNow(from, fromSg, done)
  if (!now) return sg
  const per = isPerHand(to) ? 2 : 1
  const u = loadUnitOf(p)
  const w = Math.max(startWeight(to, u), gridOf(to, u).round((now.total * carry(from, to)) / per))
  const reps = Math.min(toPe.repMax, Math.max(toPe.repMin, now.reps))
  return { ...sg, weight: w, reps, warmup: undefined, tag: 'start', why: `From your ${from.name.toLowerCase()} today: about ${Math.round(carry(from, to) * 100)}% of that load. Adjust after the first set if it feels off.` }
}
