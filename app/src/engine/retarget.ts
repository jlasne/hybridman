// Goal changes (v1.8). When the member changes her goal in Profile (priority, mode, days, competition, target), the plan
// changes smoothly:
// 1. When: from next Monday when she already trained this week or no training day is left, else from today. This week
//    keeps its plan and her moves.
// 2. How much: weekly run minutes and weekly hard sets rise at most 20% a week. A bigger jump ramps over 1 to 3 weeks,
//    from the last week she trained (else the old plan), starting at half the new plan at least, as a comeback restarts
//    running (coach.ts RAMPS). Decreases apply at once. A ramp still running when she changes again carries on from
//    where it stands. Ramp steps count build weeks only (plan.ts rampCap).
// 3. What changes: retargetPreview() sums it up in short lines, for Profile to show before she confirms.
// The engine side lives in plan.ts: planFor() keeps the old settings before `from`, rampCap() caps the ramp weeks.
// Rates are our defaults, to validate with Diogo.
import { weeksToRace } from './coach'
import { DAY_SHORT, dateOf, fmtDay, fmtDur, fmtShort, iso, todayLocal, weekIndexOf, weekday } from './dates'
import { META, deloadWeek, planFor, program, rampCap, sessionsFor, weekPlan } from './plan'
import { SAME } from './target'
import type { Log, PlanShape, Profile, Ramp, Retarget } from './types'

export const RAMP_RATE = 1.2 // at most 20% more a week
export const RAMP_FLOOR = 0.5 // a ramp starts at half the new plan at least
export const RAMP_MAX_WEEKS = 3

/** The settings that shape the plan. JSON keeps null, so a missing priority, race or target stays missing. */
export const shapeOf = (p: Profile): PlanShape => ({ mode: p.mode, days: [...p.days].sort((a, b) => a - b), priority: p.priority ?? null, race: p.race ?? null, target: p.target ?? null,
  ...(p.custom ? { custom: p.custom } : {}) }) // v1.8 Programs: only when set, so older records compare the same
const sameShape = (a: PlanShape, b: PlanShape) => JSON.stringify(a) === JSON.stringify(b)

/** The ramp from ref (last trained week) to target (the new plan's week). null when the target is at most 20% above ref.
 *  Week k of the ramp allows ref x rate^(k+1): the full plan arrives the week after the ramp. */
export function rampOf(ref: number, target: number): Ramp | null {
  if (target <= 0 || target <= ref * RAMP_RATE) return null
  const r0 = Math.max(ref, target * RAMP_FLOOR)
  const ratio = target / r0
  if (ratio <= RAMP_RATE) return null
  const weeks = Math.min(RAMP_MAX_WEEKS, Math.max(1, Math.ceil(Math.log(ratio) / Math.log(RAMP_RATE)) - 1))
  return { ref: Math.round(r0), rate: Math.round(ratio ** (1 / (weeks + 1)) * 1000) / 1000, weeks }
}

/** The caps of a ramp, one per ramp week, then the target: [95, 115, 135] for 30 to 157 run minutes. */
export const rampSteps = (r: Ramp): number[] => Array.from({ length: r.weeks }, (_, k) => Math.round(r.ref * r.rate ** (k + 1)))

/** A full week of a plan, uncapped, as the member reads it. dayOf: the weekday of each session. */
export interface WeekNumbers { sessions: number; ids: string[]; titles: string[]; dayOf: Record<string, number>; lifts: number; runMin: number; sets: number; minutes: number; program: string }

export function weekNumbers(p: Profile, w: number): WeekNumbers {
  const q: Profile = { ...p, firstDay: null, retarget: undefined }
  const ss = weekPlan(q, w, undefined, []).filter((s) => s.day != null)
  return {
    sessions: ss.length, ids: ss.map((s) => s.id), titles: ss.map((s) => META[s.id].title),
    dayOf: Object.fromEntries(ss.map((s) => [s.id, s.day as number])),
    lifts: ss.filter((s) => s.kind === 'strength').length,
    runMin: ss.filter((s) => s.kind === 'run').reduce((a, s) => a + s.durationMin, 0),
    sets: ss.reduce((a, s) => a + s.exercises.reduce((b, e) => b + e.sets, 0), 0),
    minutes: ss.reduce((a, s) => a + s.durationMin, 0),
    program: program(q, w).name,
  }
}

/** The week compared in the preview: the first build week from `from` (no deload, no race week), so numbers are typical. */
function compareWeek(a: Profile, b: Profile, from: number): number {
  const odd = (p: Profile, w: number) => deloadWeek(p, w) || [0, 1, -1].includes(weeksToRace(p, w) ?? 9)
  for (let w = Math.max(1, from); w < from + 8; w++) if (!odd(a, w) && !odd(b, w)) return w
  return Math.max(1, from)
}

/** Weekly run minutes and hard sets she did in week w, null when she logged nothing that week. */
function weekLoad(logs: Log[], w: number): { runMin: number; sets: number } | null {
  const ls = logs.filter((l) => l.week === w)
  if (!ls.length) return null
  return {
    runMin: Math.round(ls.reduce((a, l) => a + (l.type === 'run' ? l.durationSec / 60 : 0), 0)),
    sets: ls.reduce((a, l) => a + (l.type === 'strength' ? l.exercises.reduce((b, e) => b + e.sets.filter((x) => x.done).length, 0) : 0), 0),
  }
}

/** Weekly run minutes and hard sets of her last trained week before `from` (up to 3 weeks back). When the change waits
 *  for Monday, this week is still under way: the larger of this week and last week counts. */
function lastTrained(logs: Log[], from: number, cur: number): { runMin: number; sets: number } | null {
  if (from > cur) {
    const a = weekLoad(logs, cur), b = weekLoad(logs, cur - 1)
    if (a || b) return { runMin: Math.max(a?.runMin ?? 0, b?.runMin ?? 0), sets: Math.max(a?.sets ?? 0, b?.sets ?? 0) }
  }
  for (let w = from - 1; w >= Math.max(0, from - 3); w--) {
    const x = weekLoad(logs, w)
    if (x) return x
  }
  return null
}

/** Where an earlier ramp still running at week `from` stands: the cap of the week before (its ref at step 0). */
function rampLevel(p: Profile, from: number, kind: 'run' | 'sets'): number | null {
  const c = rampCap(p, from, kind)
  return c ? Math.round(c.ref * c.rate ** c.k) : null
}

export interface RetargetPreview {
  same: boolean // the new settings change no session, day, run time or set of a typical week
  from: number // 0-based plan week the change starts
  startsToday: boolean
  startDate: string // ISO: today, or the Monday of `from`
  canStartToday: boolean // nothing trained this week and a training day left: the change can start today
  before: WeekNumbers // a typical week before and after, uncapped
  after: WeekNumbers
  added: string[] // session titles added to the week
  removed: string[]
  ramp: { weeks: number; run: number[] | null; sets: number[] | null; fullDate: string | null } // weekly caps, one per ramp step; fullDate: the Monday the full plan starts
  lines: string[] // short member-facing lines, in order
}

export interface RetargetResult { patch: Partial<Profile>; from: number; resetWeek: boolean; preview: RetargetPreview }

const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0])

/** A goal change from Profile. change: the new values (mode, priority, days, race, target, plannedRace, body...).
 *  when: 'auto' starts today when nothing was trained this week and a training day is left, else next Monday; 'next'
 *  always waits for Monday.
 *  patch: dispatch it as {t:'patch'}. A change that leaves the typical week the same keeps the record in force (a ramp
 *  still running stays). resetWeek: true only when the change starts today and this week's sessions or days change;
 *  otherwise keep this week's override (her moved and skipped days). */
export function retarget(s: { profile: Profile; logs: Log[] }, change: Partial<Profile>, today = todayLocal(), when: 'auto' | 'next' = 'auto'): RetargetResult {
  const p = s.profile
  const cur = Math.max(0, weekIndexOf(p.startDate, today))
  const pending = p.retarget && cur < p.retarget.from ? p.retarget : null // a change already waiting for Monday
  const beforeShape = pending ? pending.before : shapeOf(planFor(p, cur))
  const next: Profile = { ...p, ...change }
  const nextShape = shapeOf(next)
  const trained = s.logs.some((l) => l.week === cur)
  // A training day left this week, in the old or the new days: on a Saturday with no session left, Monday starts it
  const tw = weekday(today)
  const left = [...beforeShape.days, ...nextShape.days].some((x) => x >= tw)
  const canStartToday = !trained && left
  const from = when === 'next' || !canStartToday ? cur + 1 : cur
  const nowP: Profile = { ...p, mode: beforeShape.mode, days: beforeShape.days, priority: beforeShape.priority ?? undefined, race: beforeShape.race, target: beforeShape.target ?? undefined, custom: beforeShape.custom, retarget: undefined }
  const w = compareWeek(nowP, next, from)
  const before = weekNumbers(nowP, w)
  const after = weekNumbers(next, w)
  const same = before.ids.join(',') === after.ids.join(',') && before.runMin === after.runMin && before.sets === after.sets
    && beforeShape.days.join(',') === nextShape.days.join(',')

  const lt = lastTrained(s.logs, from, cur)
  let patch: Partial<Profile> = { ...change }
  let rec: Retarget | null = null
  if (sameShape(beforeShape, nextShape)) {
    if (pending) patch = { ...change, retarget: undefined } // back to the plan in force: the waiting change is dropped
  } else if (!same) {
    const ref = lt ?? { runMin: before.runMin, sets: before.sets }
    // An earlier ramp still running carries on from where it stands, never from the full old plan
    const oldRun = rampLevel(p, from, 'run'), oldSets = rampLevel(p, from, 'sets')
    const refRun = oldRun != null ? Math.min(ref.runMin, oldRun) : ref.runMin
    const refSets = oldSets != null ? Math.min(ref.sets, oldSets) : ref.sets
    // a ramp when the change raises the week by more than 20%, or an earlier ramp is not done; then from what she really did
    // Intervals run every other week (plan.ts hardWeek) and runs grow inside a block, so build weeks differ: the ramp
    // aims at the longest build week it can reach (the ramp, then the full plan), so the full plan never jumps more than a step
    const ws = [w]
    while (ws.length < RAMP_MAX_WEEKS + 1) ws.push(compareWeek(nowP, next, ws[ws.length - 1] + 1))
    const afterRun = Math.max(...ws.map((x) => (x === w ? after : weekNumbers(next, x)).runMin))
    const run = afterRun > before.runMin * RAMP_RATE || oldRun != null ? rampOf(refRun, afterRun) : null
    // 2 sets a move is the least a session keeps (plan.ts setCuts): the ramp never asks for less
    const minSets = 2 * weekPlan({ ...next, firstDay: null, retarget: undefined }, w, undefined, []).filter((x) => x.day != null).reduce((a, x) => a + x.exercises.length, 0)
    const sets = after.sets > before.sets * RAMP_RATE || oldSets != null ? rampOf(Math.max(refSets, minSets), after.sets) : null
    rec = { date: iso(today), from, before: beforeShape, ...(run ? { run } : {}), ...(sets ? { sets } : {}) }
    patch = { ...change, retarget: rec }
  }
  // same typical week, other settings (a competition for strength only, a target that trains nothing): the record in
  // force stays as it is, so a ramp still running is kept

  const curIds = sessionsFor(planFor(p, cur)).join(','), nextIds = sessionsFor(next).join(',')
  const resetWeek = rec != null && from === cur && (curIds !== nextIds || beforeShape.days.join(',') !== nextShape.days.join(','))
  const added = after.ids.filter((id) => !before.ids.includes(id)).map((id) => META[id as keyof typeof META].title)
  const removed = before.ids.filter((id) => !after.ids.includes(id)).map((id) => META[id as keyof typeof META].title)
  const startsToday = from === cur
  const startDate = startsToday ? iso(today) : iso(dateOf(p.startDate, from, 0))
  // The Monday the full plan arrives: the first week from `from` that no ramp caps
  const capped = rec ? { ...next, retarget: rec } : null
  let full: number | null = null
  if (capped && (rec?.run || rec?.sets)) for (let x = from; x < from + 12; x++) if (!rampCap(capped, x, 'run') && !rampCap(capped, x, 'sets')) { full = x; break }
  const fullDate = full != null ? iso(dateOf(p.startDate, full, 0)) : null
  const ramp = { weeks: Math.max(rec?.run?.weeks ?? 0, rec?.sets?.weeks ?? 0), run: rec?.run ? rampSteps(rec.run) : null, sets: rec?.sets ? rampSteps(rec.sets) : null, fullDate }

  const lines: string[] = []
  if (same) lines.push(SAME)
  else {
    if (!startsToday) lines.push(`Starts ${fmtDay(startDate)}. This week stays as planned.`)
    if (before.program !== after.program) lines.push(`${before.program} becomes ${after.program}.`)
    if (added.length) lines.push(`Adds ${list(added)}.`)
    if (removed.length) lines.push(`Removes ${list(removed)}.`)
    // Sessions kept on another day: "Upper body moves from Wed to Tue." (3 moves or more: the new days in one line)
    const moved = after.ids.filter((id) => before.dayOf[id] != null && before.dayOf[id] !== after.dayOf[id])
    if (moved.length && moved.length <= 2) for (const id of moved) lines.push(`${META[id as keyof typeof META].title} moves from ${DAY_SHORT[before.dayOf[id]]} to ${DAY_SHORT[after.dayOf[id]]}.`)
    else if (moved.length) lines.push(`Your days: ${nextShape.days.map((x) => DAY_SHORT[x]).join(', ')}.`)
    const first = startsToday ? 'this week' : 'the first week'
    const by = fullDate ? `from ${fmtShort(fullDate)}` : 'after'
    // What she did last week (else the plan now), the first week, then the full plan: the path in minutes and dates, so
    // the first jump is never hidden
    const runNow = lt ? (lt.runMin > 0 ? `${fmtDur(lt.runMin, 5)} last week` : null) : before.runMin ? `${fmtDur(before.runMin, 5)} a week now` : null
    const setsNow = lt ? (lt.sets > 0 ? `${lt.sets} sets last week` : null) : `${before.sets} sets a week now`
    if (rec?.run && ramp.run) lines.push(runNow ? `Running: ${runNow}, ${fmtDur(ramp.run[0], 5)} ${first}, ${fmtDur(after.runMin, 5)} ${by}.` : `Running: ${fmtDur(ramp.run[0], 5)} ${first}, ${fmtDur(after.runMin, 5)} a week ${by}.`)
    else if (before.runMin && after.runMin && Math.abs(after.runMin - before.runMin) >= 5) lines.push(`Running: ${fmtDur(before.runMin, 5)} a week now, ${fmtDur(after.runMin, 5)} after.`)
    else if (!before.runMin && after.runMin) lines.push(`Running: ${fmtDur(after.runMin, 5)} a week.`)
    // no running before or after: "Adds Easy run" or "Removes Easy run" already says it
    if (rec?.sets && ramp.sets) lines.push(setsNow ? `Lifting: ${setsNow}, ${ramp.sets[0]} ${first}, ${after.sets} ${by}.` : `Lifting: ${ramp.sets[0]} sets ${first}, ${after.sets} a week ${by}.`)
    else if (before.lifts !== after.lifts) lines.push(`Lifting: ${before.lifts} session${before.lifts === 1 ? '' : 's'} a week now, ${after.lifts} after${after.lifts ? ` (${after.sets} sets)` : ''}.`)
    else if (Math.abs(after.sets - before.sets) >= 2) lines.push(`Lifting: ${before.sets} sets a week now, ${after.sets} after.`)
    if (fmtDur(before.minutes, 15) !== fmtDur(after.minutes, 15)) lines.push(`Weekly time: ${fmtDur(before.minutes, 15)} now, ${fmtDur(after.minutes, 15)} after.`)
    if (after.runMin < before.runMin * 0.8 || after.sets < before.sets * 0.8) lines.push('Less work starts at once. Only increases build up.')
  }
  return { patch, from, resetWeek, preview: { same, from, startsToday, startDate, canStartToday, before, after, added, removed, ramp, lines } }
}

/** The preview alone, for the confirm sheet. Same arguments as retarget(). */
export const retargetPreview = (s: { profile: Profile; logs: Log[] }, change: Partial<Profile>, today = todayLocal(), when: 'auto' | 'next' = 'auto'): RetargetPreview =>
  retarget(s, change, today, when).preview
