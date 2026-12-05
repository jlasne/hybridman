// The paywall's outcome (v1.8, docs/paywall.md): the member's own plan, read from the engine at render time and never
// stored. Every number is a plan fact (sessions, weeks, deloads, phases, dates), never a promise. Estimates say "about".
// Three shapes: a race the plan trains for, a target (10, 15 or 20 weeks), or neither (the current 5-week block).
import { byId, isPerHand } from '../data/exercises'
import { RACE_LABEL, TARGET_LABEL, weeksToRace } from './coach'
import { addDays, dateOf, fmtClock, fmtPace, iso, mondayOf, parseIso, weekIndexOf } from './dates'
import { BLOCK_LEN, blockKind, blockNum, deloadWeek, racePhase, weekPlan } from './plan'
import { knownMax, suggest } from './progress'
import { targetWeek } from './plan'
import type { AppState, PlannedSession, Profile } from './types'

/** One cell of the timeline. build: white, block: cyan, deload: blue, taper: faded cyan, end: the race or target week. */
export type CellKind = 'build' | 'block' | 'deload' | 'taper' | 'end'
export interface Cell { w: number; monday: string; kind: CellKind }

export interface SessionLine { date: string; title: string; kind: 'strength' | 'run'; moves: number; minutes: number; summary: string }

/** A later start, run through the same engine: "Start after the holidays, on Jan 4: 9 weeks, 35 sessions". */
export interface LaterStart { date: string; holidays: boolean; weeks: number; sessions: number; deloads: number; noBuild: boolean }

/** A row of "Your first week, planned": a main lift with its planned load, or a run with its pace. Filled for every shape
 *  (v1.8 paywall v2: the proof card "Built from your numbers").
 *  name: the short label ("Back Squat", "Easy run"). best: the member's own number the value came from ("Your best:
 *  100 kg × 6", "From your 5 km: 25:00"), null when the value does not come from one. reps: "× 6 to 8" under a load.
 *  perHand: a dumbbell load, per hand. */
export interface FirstRow {
  date: string; kind: 'strength' | 'run'; title: string; sub: string; value: string | null; unit: string | null
  name: string; best: string | null; reps: string | null; perHand: boolean; minutes: number
  /** the session's own title ("Lower body") */
  session: string
}

export interface Outcome {
  name: string
  shape: 'race' | 'target' | 'block'
  /** HYROX, Lift heavier... ('block': "Block 2") */
  label: string
  /** ISO: the race day, the target date, or the Sunday that ends the current block */
  end: string
  /** plan weeks from this week to the end week, both included */
  weeks: number
  cells: Cell[]
  /** sessions still to do: dated today or later, not logged, up to the end date */
  sessions: number
  /** sessions of this week already past (dated before today) or logged */
  pastThisWeek: number
  thisWeekTotal: number
  /** sessions in a full week (next week's plan): what each week of waiting costs */
  perWeek: number
  deloads: { w: number; date: string }[]
  /** Monday the race block starts (race only, when it is still ahead or this week) */
  blockFrom: string | null
  /** Monday of the taper week (race only) */
  taperFrom: string | null
  hasTaper: boolean
  next: SessionLine | null
  later: LaterStart | null
  daysLeft: number
  /** 1-based number of the current block (shape 'block') */
  block: number
  /** the next block's main-lift reps, when it changes ("sets of 4 to 6") */
  nextBlockReps: string | null
  first: FirstRow[]
}

const DAY_MS = 86400000
const daysBetween = (a: string, b: string) => Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / DAY_MS)

/** The later start for the loss line: the first Monday of January for a December sign-up ("after the holidays"),
 *  else next Monday. */
export function laterMonday(today: string): { date: string; holidays: boolean } {
  const t = parseIso(today)
  if (t.getMonth() === 11) {
    const jan1 = new Date(t.getFullYear() + 1, 0, 1)
    const wd = (jan1.getDay() + 6) % 7
    return { date: iso(addDays(jan1, wd === 0 ? 0 : 7 - wd)), holidays: true }
  }
  return { date: iso(addDays(mondayOf(t), 7)), holidays: false }
}

/** Planned sessions of week w with their dates (dropped sessions left out). */
function dated(p: Profile, s: Pick<AppState, 'weeks' | 'logs'> | null, w: number): { s: PlannedSession; date: string }[] {
  return weekPlan(p, w, s?.weeks[w], s?.logs ?? [])
    .filter((x) => x.day != null)
    .map((x) => ({ s: x, date: iso(dateOf(p.startDate, w, x.day!)) }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** The end week and date of the plan's anchor. null: no race the plan trains for and no target still ahead. */
function anchor(p: Profile, today: string): { shape: 'race' | 'target'; week: number; end: string; label: string } | null {
  if (p.race?.date && weeksToRace(p, 0) != null && p.race.date >= today) {
    return { shape: 'race', week: weekIndexOf(p.startDate, parseIso(p.race.date)), end: p.race.date, label: RACE_LABEL[p.race.kind] }
  }
  if (p.target && p.target.date >= today) return { shape: 'target', week: targetWeek(p)!, end: p.target.date, label: TARGET_LABEL[p.target.kind] }
  return null
}

const cellKind = (p: Profile, w: number, endWeek: number, shape: Outcome['shape']): CellKind => {
  if (shape !== 'block' && w === endWeek) return 'end'
  if (deloadWeek(p, w)) return 'deload'
  if (shape !== 'race') return 'build'
  const ph = racePhase(p, w)
  return ph === 'block' ? 'block' : ph === 'taper' ? 'taper' : 'build'
}

/** Sessions, weeks and deloads of a plan that starts on its own startDate (a later-start copy), up to `end`. */
function countFrom(p: Profile, end: string): { weeks: number; sessions: number; deloads: number; build: boolean } {
  const endWeek = weekIndexOf(p.startDate, parseIso(end))
  let sessions = 0, deloads = 0, build = false
  for (let w = 0; w <= endWeek; w++) {
    sessions += dated(p, null, w).filter((x) => x.date <= end).length
    if (w < endWeek && deloadWeek(p, w)) deloads++
    if (racePhase(p, w) === 'build' && !deloadWeek(p, w)) build = true
  }
  return { weeks: endWeek + 1, sessions, deloads, build }
}

function sessionLine(x: { s: PlannedSession; date: string }): SessionLine {
  const s = x.s
  return {
    date: x.date, title: s.title, kind: s.kind, moves: s.exercises.length, minutes: s.durationMin,
    summary: s.kind === 'run' && s.run ? (s.run.type === 'intervals' ? s.run.summary : `Zone ${s.run.zone}`) : `${s.exercises.length} move${s.exercises.length === 1 ? '' : 's'}`,
  }
}

const reps = (a: number, b: number) => (a === b ? `${a}` : `${a} to ${b}`)

/** "Your first week, planned": up to 3 rows from the next 7 days. A load shows only when the coach computed it from a
 *  number the member gave (a max or a logged set), never the light default a new member gets before the guide. */
export function firstRows(p: Profile, s: Pick<AppState, 'weeks' | 'logs'>, today: string, w0 = Math.max(0, weekIndexOf(p.startDate, parseIso(today)))): FirstRow[] {
  const until = iso(addDays(parseIso(today), 6))
  const xs = [...dated(p, s, w0), ...dated(p, s, w0 + 1)].filter((x) => x.date >= today && x.date <= until && !s.logs.some((l) => l.key === x.s.key))
  return xs.slice(0, 3).map(({ s: ps, date }): FirstRow => {
    const minutes = ps.kind === 'run' && ps.run ? Math.round(ps.run.totalMin) : ps.durationMin
    if (ps.kind === 'run' && ps.run) {
      const step = ps.run.steps.find((st) => st.kind === 'run' && st.pace)
      const title = ps.run.type === 'intervals' ? `Intervals, ${ps.run.summary}` : `${ps.title}, ${Math.round(ps.run.totalMin)} min`
      const sub = ps.run.type === 'intervals' ? (step ? `${step.effort}` : `Zone ${ps.run.zone}`) : (p.fiveK && step ? 'from your 5 km time' : `Zone ${ps.run.zone}, by feel`)
      const paced = !!step?.pace && !!p.fiveK
      return {
        date, kind: 'run', title, sub, value: step?.pace ? fmtPace(step.pace) : null, unit: step?.pace ? '/km' : null,
        name: ps.run.type === 'intervals' ? 'Intervals' : ps.title, best: paced ? `From your 5 km: ${fmtClock(p.fiveK!)}` : null, reps: null, perHand: false, minutes, session: ps.title,
      }
    }
    const main = ps.exercises.find((e) => e.main) ?? ps.exercises[0]
    if (!main) return { date, kind: 'strength', title: ps.title, sub: `${ps.exercises.length} moves`, value: null, unit: null, name: ps.title, best: null, reps: null, perHand: false, minutes, session: ps.title }
    const ex = byId(main.exId)
    const km = knownMax(p, main.exId)
    const hasLog = s.logs.some((l) => l.type === 'strength' && l.exercises.some((e) => e.exId === main.exId))
    const sg = km || hasLog ? suggest(p, s.logs, main, ps.week) : null
    const load = sg?.weight && ex.loadType === 'weight' ? sg.weight : null
    const from = km?.direct ? ` · from your ${Math.round(km.orm)} kg max` : ''
    const perHand = isPerHand(ex)
    const own = p.maxes?.[main.exId]
    const best = load == null ? null
      : own && own.w > 0 ? `Your best: ${+own.w.toFixed(1)} kg${perHand ? ' / hand' : ''} × ${own.r}`
      : km ? `From ${km.from}` : hasLog ? 'From your logged sets' : null
    return {
      date, kind: 'strength', title: ex.name, sub: `${main.sets} sets of ${reps(main.repMin, main.repMax)}${load ? from : ''}`,
      value: load != null ? `${+load.toFixed(1)}` : null, unit: load != null ? 'kg' : null,
      name: ex.name, best, reps: load != null ? `× ${reps(main.repMin, main.repMax)}` : null, perHand, minutes: ps.durationMin, session: ps.title,
    }
  })
}

/** The member's outcome on `today` (ISO). null without a profile. */
export function outcome(s: AppState, today: string): Outcome | null {
  const p = s.profile
  if (!p) return null
  const w0 = Math.max(0, weekIndexOf(p.startDate, parseIso(today)))
  const a = anchor(p, today)
  const shape: Outcome['shape'] = a?.shape ?? 'block'
  // No anchor: the current block, to the Sunday of its deload week
  let endWeek = a?.week ?? w0
  if (!a) { while (!deloadWeek(p, endWeek) && endWeek < w0 + BLOCK_LEN) endWeek++ }
  const end = a?.end ?? iso(addDays(parseIso(p.startDate), endWeek * 7 + 6))
  const logged = new Set(s.logs.map((l) => l.key))

  const cells: Cell[] = []
  const deloads: Outcome['deloads'] = []
  let sessions = 0, blockFrom: string | null = null, taperFrom: string | null = null
  for (let w = w0; w <= endWeek; w++) {
    const monday = iso(dateOf(p.startDate, w, 0))
    const kind = cellKind(p, w, endWeek, shape)
    cells.push({ w, monday, kind })
    if (deloadWeek(p, w) && (shape === 'block' || w < endWeek)) deloads.push({ w, date: monday })
    if (shape === 'race') {
      const ph = racePhase(p, w)
      if (ph === 'block' && !blockFrom) blockFrom = monday
      if (ph === 'taper') taperFrom = monday
    }
    sessions += dated(p, s, w).filter((x) => x.date >= today && x.date <= end && !logged.has(x.s.key)).length
  }
  const thisWeek = dated(p, s, w0)
  const pastThisWeek = thisWeek.filter((x) => x.date < today || logged.has(x.s.key)).length
  const nextWeek = dated(p, s, w0 + 1).length
  const perWeek = nextWeek || p.days.length
  const nextUp = [...thisWeek, ...dated(p, s, w0 + 1)].find((x) => x.date >= today && !logged.has(x.s.key))

  // The later start: the same engine on the same race or target, from a later Monday. Shown only when it costs at least
  // 1 week and 3 sessions (spec rule 7); a block has no fixed end, so it has no later start.
  let later: LaterStart | null = null
  if (a) {
    const lm = laterMonday(today)
    if (lm.date < a.end) {
      const q: Profile = { ...p, startDate: lm.date, firstDay: null, retarget: undefined, deloads: undefined }
      const now = { weeks: endWeek - w0 + 1, sessions }
      const c = countFrom(q, a.end)
      const hadBuild = cells.some((x) => x.kind === 'build')
      if (now.weeks - c.weeks >= 1 && now.sessions - c.sessions >= 3) {
        later = { date: lm.date, holidays: lm.holidays, weeks: c.weeks, sessions: c.sessions, deloads: c.deloads, noBuild: shape === 'race' && hadBuild && !c.build }
      }
    }
  }

  const nb = endWeek + 1
  const nextBlockReps = shape === 'block' && p.experience !== 'beginner' && blockKind(p, nb) !== blockKind(p, w0) ? (blockKind(p, nb) === 'strength' ? 'sets of 4 to 6' : 'sets of 6 to 8') : null

  return {
    name: p.name.trim(), shape, label: a?.label ?? `Block ${blockNum(w0) + 2}`, end, weeks: endWeek - w0 + 1, cells, sessions, pastThisWeek,
    thisWeekTotal: thisWeek.length, perWeek, deloads, blockFrom, taperFrom, hasTaper: !!taperFrom && taperFrom >= iso(mondayOf(parseIso(today))),
    next: nextUp ? sessionLine(nextUp) : null, later, daysLeft: daysBetween(today, end), block: blockNum(w0) + 1, nextBlockReps,
    first: firstRows(p, s, today, w0),
  }
}

/** "12 weeks and 3 days", "6 days", "1 week". */
export function weeksDays(days: number): string {
  const w = Math.floor(days / 7), d = days % 7
  const pl = (n: number, u: string) => `${n} ${u}${n === 1 ? '' : 's'}`
  if (!w) return pl(d, 'day')
  return d ? `${pl(w, 'week')} and ${pl(d, 'day')}` : pl(w, 'week')
}
