// "Edit" on a session (v1.8 beta 6, founder R2). From Today or Program, any session to come: swap, add or remove a move,
// change its sets, reps or load, move it to another day. Each change asks "Just this session" (WeekOverride.edits, and
// WeekOverride.assign for a day) or "All next ones" (Profile.edits, from that week on). The coach keeps everything else on
// what she chose: plan.ts weekPlan reads the edits, then deloads halve her sets, the taper takes 1 off, a comeback or a
// deload lightens her load, the next loads progress from what she logs. A main lift can be swapped, never removed.
// A change that makes the week heavy (legs 2 days in a row, 2 sessions in a day, more sessions than her days, 25% more
// sets) shows one line before she confirms (editWarning). She decides; nothing is blocked.
import { available, byId, EXERCISES, PATTERN_LABEL, PATTERN_PREF, SETUP_EQUIPMENT, type EquipmentSetup, type Exercise, type Pattern } from '../data/exercises'
import { DAY_LONG, DAY_SHORT } from './dates'
import { deloadWeek, dropAllowed, maintenance, META, weekClashes, weekPlan } from './plan'
import { fmtLoad, type LoadUnit } from './units'
import type { AddedMove, Log, MoveEdit, PlannedExercise, PlannedSession, Profile, SessionEdit, SessionId, WeekOverride } from './types'

/** A merged move edit, with the date its load was picked (a load holds until she logs that move on or after it). */
type Merged = MoveEdit & { at?: string }
/** The edit that shapes session id in week w: "All next ones" from its week on, then "Just this session" on top. */
export interface ActiveEdit { moves: Record<string, Merged>; adds: { slot: string; m: AddedMove }[]; day?: number; stack?: boolean }

export const SETS_MAX = 8
const isEmpty = (e: SessionEdit | null | undefined) => !e || (!Object.keys(e.moves ?? {}).length && !(e.add ?? []).length && e.day == null)

/** The profile-level edit of id that applies in week w ("All next ones"), or null. */
export const allEdit = (p: Profile, w: number, id: SessionId) => { const a = p.edits?.[id]; return a && w >= a.from ? a : null }

export function editOf(p: Profile, w: number, ov: WeekOverride | undefined, id: SessionId): ActiveEdit | null {
  const all = allEdit(p, w, id)
  const one = ov?.edits?.[id] ?? null
  if (isEmpty(all) && isEmpty(one)) return null
  const moves: Record<string, Merged> = {}
  for (const [k, m] of Object.entries(all?.moves ?? {})) moves[k] = { ...m, ...(m.load != null ? { at: all!.set } : {}) }
  for (const [k, m] of Object.entries(one?.moves ?? {})) moves[k] = { ...moves[k], ...m, ...(m.load != null ? { at: one!.set } : {}) }
  const adds = [...(all?.add ?? []).map((m, k) => ({ slot: `${id}.a${k}`, m })), ...(one?.add ?? []).map((m, k) => ({ slot: `${id}.w${k}`, m }))]
  return { moves, adds, ...(all?.day != null ? { day: all.day } : {}), ...(all?.stack ? { stack: true } : {}) }
}

/** Swaps of the template slots, for plannedExercises (Profile.swaps on top): the move she picked takes the slot. */
export function editSwaps(e: ActiveEdit | null): Record<string, string> {
  const out: Record<string, string> = {}
  if (e) for (const [k, m] of Object.entries(e.moves)) if (m.exId && !/\.(a|w)\d+$/.test(k)) out[k] = m.exId
  return out
}

/** The sets the coach plans on a move in a normal week (no deload, taper or comeback): her sets are read against it. */
export function nominalSets(p: Profile, w: number, main: boolean): number {
  if (maintenance(p, w)) return main ? 3 : 2
  return main ? (p.experience === 'beginner' ? 3 : 4) : 3
}
/** Her sets this week: the same share the coach's rules give (a deload halves them, the taper takes 1 off). Never under
 *  2 (the deload floor), or her own number when she picked 1. */
export const editSets = (now: number, mine: number, nominal: number) => (mine === nominal ? now : Math.max(Math.min(mine, 2), Math.round((now * mine) / nominal)))

/** A load she picked still leads while she has not logged that move since, in a build week (deload-week sets are light by
 *  design: progression ignores them, so they never end her pick). */
const fresh = (p: Profile, logs: Log[], exId: string, at?: string) => !at || !logs.some((l) => l.type === 'strength' && l.date >= at && !deloadWeek(p, l.week) && l.exercises.some((e) => e.exId === exId && e.sets.some((s) => s.done)))

/** Her edits on a session's exercises (after the coach planned them, before an away period filters them). */
export function applyEdit(p: Profile, w: number, e: ActiveEdit, xs: PlannedExercise[], logs: Log[], setup: EquipmentSetup, deload: boolean): PlannedExercise[] {
  const eq = SETUP_EQUIPMENT[setup]
  const gone = new Set((p.notInGym ?? []).map((n) => n.exId))
  const shape = (x: PlannedExercise, m: Merged | undefined, nominal: number): PlannedExercise | null => {
    if (!m) return x
    if (m.off && dropAllowed(x)) return null
    const y: PlannedExercise = { ...x, edited: true }
    if (m.sets != null) y.sets = editSets(x.sets, m.sets, nominal)
    if (m.reps) { y.repMin = m.reps[0]; y.repMax = Math.max(m.reps[0], m.reps[1]) }
    if (m.load != null && byId(y.exId).loadType === 'weight' && (!m.exId || m.exId === y.exId) && fresh(p, logs, y.exId, m.at)) y.load = m.load
    return y
  }
  const out = xs.map((x) => shape(x, e.moves[x.slot], nominalSets(p, w, x.main) + (x.focus === 'first' ? 1 : 0))).filter((x): x is PlannedExercise => !!x)
  const lead = xs.find((x) => x.ret)
  // A deload drops the accessories; the moves she added go the same way and come back next week
  for (const { slot, m } of deload ? [] : e.adds) {
    const me = e.moves[slot]
    const exId = me?.exId ?? m.exId
    const ex = byId(exId)
    if (!ex || !available(ex, eq) || gone.has(exId) || out.some((x) => x.exId === exId)) continue
    const mine = me?.sets ?? m.sets
    const base: PlannedExercise = {
      slot, exId, sets: mine, repMin: m.repMin, repMax: Math.max(m.repMin, m.repMax), rest: ex.compound ? 120 : 60, main: false, edited: true,
      ...(lead?.ret ? { ret: lead.ret } : {}), ...(xs.some((x) => x.hold) ? { hold: xs.find((x) => x.hold)!.hold } : {}),
    }
    const y = shape(base, me ? { ...me, exId: undefined, sets: undefined } : undefined, mine)
    if (y) out.push(y)
  }
  return out
}

/** Profile-level day moves of week w, applied on the coach's placement: the session takes its day; the one already there
 *  takes its old day, unless she chose to keep both. */
export function applyDays(p: Profile, w: number, ids: SessionId[], a: Partial<Record<SessionId, number | null>>): void {
  const moved = ids.filter((id) => allEdit(p, w, id)?.day != null)
  for (const id of moved) {
    const e = allEdit(p, w, id)!
    const d = e.day!
    const old = a[id] ?? null
    if (old === d) continue
    const there = ids.find((x) => x !== id && a[x] === d && !moved.includes(x))
    a[id] = d
    if (there && !e.stack && old != null) a[there] = old
  }
}

// ---------- Changes, as the screen asks them ----------
export type EditScope = 'once' | 'all'
export type EditChange =
  | { k: 'swap'; slot: string; to: string }
  | { k: 'off'; slot: string }
  | { k: 'dose'; slot: string; sets?: number; reps?: [number, number]; load?: number | null } // only the fields she touched; load null: back to the coach's load
  | { k: 'add'; move: AddedMove }
  | { k: 'day'; to: number; stack: boolean } // stack: keep both sessions on that day
  | { k: 'reset' }

/** A slot added "Just this session": its changes stay with this session. */
export const onceSlot = (slot: string) => /\.w\d+$/.test(slot)

export interface EditPatch { profile?: Partial<Profile>; week?: WeekOverride }

const putMove = (e: SessionEdit, slot: string, m: MoveEdit): SessionEdit => {
  const cur = { ...(e.moves?.[slot] ?? {}), ...m }
  for (const k of Object.keys(cur) as (keyof MoveEdit)[]) if (cur[k] === undefined) delete cur[k]
  return { ...e, moves: { ...(e.moves ?? {}), [slot]: cur } }
}
const clearFields = (e: SessionEdit | undefined, slot: string, fields: (keyof MoveEdit)[]): SessionEdit | undefined => {
  const m = e?.moves?.[slot]
  if (!e || !m) return e
  const cur = { ...m }
  for (const f of fields) delete cur[f]
  const moves = { ...e.moves }
  if (Object.keys(cur).length) moves[slot] = cur; else delete moves[slot]
  return { ...e, moves }
}
const blankWeek = (ov: WeekOverride | undefined): WeekOverride => ov ? { ...ov, assign: { ...ov.assign } } : { assign: {}, note: '', seen: true }

/** The store patch for one change. Only what the change touches: the other sessions and the coach's notes stay. */
export function editPatch(p: Profile, weeks: Record<number, WeekOverride>, logs: Log[], sess: PlannedSession, ch: EditChange, scope: EditScope, today: string): EditPatch {
  const w = sess.week, id = sess.id
  const ov = blankWeek(weeks[w])
  const oneOf = (): SessionEdit => ({ ...(ov.edits?.[id] ?? {}) })
  const setOne = (e: SessionEdit | undefined) => {
    const edits = { ...(ov.edits ?? {}) }
    if (!e || isEmpty(e)) delete edits[id]; else edits[id] = { ...e, set: today }
    ov.edits = Object.keys(edits).length ? edits : undefined
  }
  const allOf = (): SessionEdit & { from: number } => { const a = p.edits?.[id]; return a ? { ...a, from: Math.min(a.from, w) } : { from: w } }
  const profileWith = (x: SessionId, e: (SessionEdit & { from: number }) | null): Partial<Profile> => {
    const edits = { ...(p.edits ?? {}) }
    if (!e || isEmpty(e)) delete edits[x]; else edits[x] = { ...e, set: today }
    return { edits: Object.keys(edits).length ? edits : undefined }
  }

  if (ch.k === 'reset') {
    setOne(undefined)
    if (weeks[w]?.edits?.[id]?.day != null) delete ov.assign[id]
    if (scope === 'once') return { week: ov }
    delete ov.assign[id]
    return { week: ov, profile: profileWith(id, null) }
  }
  if (ch.k === 'day') {
    const old = sess.day
    const done = new Set(logs.filter((l) => l.week === w).map((l) => l.sessionId))
    const there = weekPlan(p, w, weeks[w], logs).find((x) => x.id !== id && x.day === ch.to && !done.has(x.id))
    if (scope === 'once') {
      ov.assign[id] = ch.to
      if (there && !ch.stack && old != null) ov.assign[there.id] = old
      setOne({ ...oneOf(), day: ch.to })
      return { week: ov }
    }
    // All next ones: this week moves now, the next weeks through Profile.edits
    ov.assign[id] = ch.to
    if (there && !ch.stack && old != null) ov.assign[there.id] = old
    const e: SessionEdit & { from: number } = { ...allOf(), day: ch.to }
    if (ch.stack) e.stack = true; else delete e.stack
    return { week: ov, profile: profileWith(id, e) }
  }

  const slot = ch.k === 'add' ? '' : ch.slot
  const m: MoveEdit = ch.k === 'swap' ? { exId: ch.to, load: undefined }
    : ch.k === 'off' ? { off: true }
      : ch.k === 'dose' ? { ...(ch.sets != null ? { sets: ch.sets } : {}), ...(ch.reps ? { reps: ch.reps } : {}), ...(ch.load !== undefined ? { load: ch.load ?? undefined } : {}) } : {}
  if (scope === 'once' || (ch.k !== 'add' && onceSlot(slot))) {
    let e = oneOf()
    if (ch.k === 'add') e = { ...e, add: [...(e.add ?? []), ch.move] }
    else e = putMove(e, slot, m)
    setOne(e)
    return { week: ov }
  }
  let e: SessionEdit & { from: number } = allOf()
  if (ch.k === 'add') e = { ...e, add: [...(e.add ?? []), ch.move] }
  else {
    e = putMove(e, slot, m) as SessionEdit & { from: number }
    // the same fields in this week's "Just this session" edit would hide the new rule this week
    const fields = Object.keys(m) as (keyof MoveEdit)[]
    const one = clearFields(ov.edits?.[id], slot, fields)
    setOne(one)
  }
  return { week: ov, profile: profileWith(id, e) }
}

/** The state after a patch, for the warning and the screens. */
export function patched(p: Profile, weeks: Record<number, WeekOverride>, w: number, x: EditPatch): { p: Profile; weeks: Record<number, WeekOverride> } {
  return { p: x.profile ? { ...p, ...x.profile } : p, weeks: x.week ? { ...weeks, [w]: x.week } : weeks }
}

/** Is there anything of hers on this session (to offer "Back to the coach's plan")? */
export const hasEdit = (p: Profile, ov: WeekOverride | undefined, w: number, id: SessionId) => !isEmpty(ov?.edits?.[id]) || !isEmpty(allEdit(p, w, id))

// ---------- The heavy-week line ----------
const sets = (xs: PlannedSession[]) => xs.reduce((a, x) => a + x.exercises.reduce((b, e) => b + e.sets, 0), 0)
const clashKey = (c: { day: number; rule: string }) => `${c.day}:${c.rule}`

/** One line when her change makes week w heavier than the coach would build it: legs 2 days in a row (or a hard run the
 *  day after legs), 2 sessions on one day, more sessions than her training days, or 25% more lifting sets. Only what the
 *  change adds: a week the coach itself built never warns. null: nothing to say. */
export function editWarning(before: { p: Profile; weeks: Record<number, WeekOverride> }, after: { p: Profile; weeks: Record<number, WeekOverride> }, w: number, logs: Log[]): string | null {
  const b = weekPlan(before.p, w, before.weeks[w], logs), a = weekPlan(after.p, w, after.weeks[w], logs)
  const placed = (xs: PlannedSession[]) => xs.filter((x) => x.day != null)
  const grid = (xs: PlannedSession[]) => { const g: (SessionId | null)[] = Array(7).fill(null); for (const x of placed(xs)) if (!g[x.day!]) g[x.day!] = x.id; return g }
  const was = new Set(weekClashes(grid(b)).map(clashKey))
  const c = weekClashes(grid(a)).find((x) => !was.has(clashKey(x)))
  if (c) {
    const t = META[c.id].title, d = DAY_SHORT[c.day]
    if (c.rule === 'legs') return `${t} on ${d} comes the day after ${META[c.prev].title}: legs 2 days in a row. Expect heavier legs.`
    if (c.rule === 'upper') return `${t} on ${d} comes the day after ${META[c.prev].title}: upper body 2 days in a row.`
    if (c.rule === 'intervals') return `Intervals on ${d} come the day after legs: they become an easy run. A hard run needs 48 h from heavy legs.`
    if (c.rule === 'hardLegs') return `${t} on ${d} comes the day after intervals: they become an easy run. A hard run needs 48 h from heavy legs.`
    return `${t} on ${d} is the day after your long run. Keep the first sets light.`
  }
  const dbl = (xs: PlannedSession[]) => [0, 1, 2, 3, 4, 5, 6].filter((d) => placed(xs).filter((x) => x.day === d).length > 1)
  const nd = dbl(a).find((d) => !dbl(b).includes(d))
  if (nd != null) return `2 sessions on ${DAY_LONG[nd]}. Recovery takes longer when sessions stack.`
  const n = placed(a).length
  if (n > after.p.days.length && n > placed(b).length) return `${n} sessions this week, ${n - after.p.days.length} more than your ${after.p.days.length} training days.`
  const sb = sets(placed(b)), sa = sets(placed(a))
  if (sb > 0 && sa > sb * 1.25) return `${sa} lifting sets this week, ${Math.round((sa / sb - 1) * 100)}% more than the coach’s plan. Recovery may lag.`
  return null
}

// ---------- Moves to add ----------
const REGION: Record<'lower' | 'upper' | 'full', Pattern[]> = {
  lower: ['squat', 'hinge', 'lunge', 'quad', 'glute', 'calf', 'core'],
  upper: ['hpush', 'hpull', 'vpush', 'vpull', 'fly', 'raise', 'biceps', 'triceps', 'core'],
  full: ['squat', 'hinge', 'lunge', 'hpush', 'hpull', 'vpush', 'vpull', 'glute', 'calf', 'raise', 'biceps', 'triceps', 'core', 'conditioning'],
}
/** Moves she can add to session id: her kit, not already in it, not marked "Not in my gym", grouped by pattern in the
 *  session's body region, the coach's preference first. */
export function addOptions(p: Profile, s: PlannedSession): { pattern: Pattern; label: string; moves: Exercise[] }[] {
  const focus = META[s.id].focus
  if (focus === 'run') return []
  const eq = SETUP_EQUIPMENT[s.setup ?? p.setup]
  const skip = new Set([...s.exercises.map((e) => e.exId), ...(p.notInGym ?? []).map((n) => n.exId)])
  return REGION[focus].map((pt) => {
    const pref = PATTERN_PREF[pt]
    const moves = EXERCISES.filter((e) => e.pattern === pt && available(e, eq) && !skip.has(e.id))
      .sort((x, y) => (pref.indexOf(x.id) < 0 ? 99 : pref.indexOf(x.id)) - (pref.indexOf(y.id) < 0 ? 99 : pref.indexOf(y.id)))
    return { pattern: pt, label: PATTERN_LABEL[pt], moves }
  }).filter((g) => g.moves.length)
}

/** An added move's first dose: 3 sets, the coach's usual range for its kind. */
export function addedDose(ex: Exercise): AddedMove {
  const r: [number, number] = ex.loadType === 'time' ? (ex.pattern === 'conditioning' ? [240, 480] : [30, 60]) : ex.loadType === 'bodyweight' ? [8, 15] : ex.compound ? [8, 10] : [10, 15]
  return { exId: ex.id, sets: 3, repMin: r[0], repMax: r[1] }
}

/** One line that says what a change does, for the "Just this session or all next ones" step. */
export function changeLine(s: PlannedSession, ch: EditChange, lu: LoadUnit = 'kg'): string {
  const name = (slot: string) => { const e = s.exercises.find((x) => x.slot === slot); return e ? byId(e.exId).name : 'This move' }
  if (ch.k === 'swap') return `${name(ch.slot)} becomes ${byId(ch.to).name}. The coach sets its load.`
  if (ch.k === 'off') return `${name(ch.slot)} leaves ${s.title.toLowerCase()}.`
  if (ch.k === 'add') return `${byId(ch.move.exId).name} joins ${s.title.toLowerCase()}, ${ch.move.sets} sets at the end.`
  if (ch.k === 'dose') {
    const ex = s.exercises.find((x) => x.slot === ch.slot)
    const time = ex && byId(ex.exId).loadType === 'time'
    const parts = [
      ch.sets != null ? `${ch.sets} sets` : '',
      ch.reps ? `${ch.reps[0] === ch.reps[1] ? ch.reps[0] : `${ch.reps[0]} to ${ch.reps[1]}`}${time ? ' s' : ' reps'}` : '',
      ch.load != null ? fmtLoad(ch.load, lu) : ch.load === null ? 'the coach’s load' : '',
    ].filter(Boolean)
    return `${name(ch.slot)}: ${parts.join(', ')}. The coach progresses from there.`
  }
  if (ch.k === 'day') return `${s.title} moves to ${DAY_LONG[ch.to]}.`
  return `${s.title} goes back to the coach’s plan.`
}
