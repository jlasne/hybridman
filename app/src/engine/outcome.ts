// The paywall's outcome (v1.8, docs/paywall.md): the member's own plan, read from the engine at render time and never
// stored. The outcome's numbers are plan facts (sessions, weeks, deloads, phases, dates). The dream (end of file) adds her
// goal and projections, each labeled "projected", "on plan" or "about".
// Three shapes: a race the plan trains for, a target (8, 12 or 16 weeks), or neither (the current 4-week block).
import { byId, isPerHand } from '../data/exercises'
import { RACE_LABEL, raceLabelOf, RACE_TRAINS, TARGET_LABEL, weeksToRace } from './coach'
import { addDays, dateOf, fmtClock, fmtShort, iso, mondayOf, parseIso, weekIndexOf } from './dates'
import { fuelTarget } from './fuel'
import { cutShareOf, goalPace, projectKg } from './nutrition'
import { HORIZON, projection, type Panel } from './onboarding'
import { blockKind, blockLen, blockNum, deloadWeek, isDeload, racePhase, weekPlan } from './plan'
import { knownMax, suggest } from './progress'
import { forgeMax } from './forge'
import { targetWeek } from './plan'
import { LB_PER_KG, distUnitOf, paceLabel, paceNum, fmtLoad, kgToLb, loadNum, loadUnitOf, unitsOf } from './units'
import type { AppState, PlannedSession, Profile, RaceKind, TargetKind } from './types'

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
      const title = ps.run.type === 'intervals' ? `${ps.title}, ${ps.run.summary}` : `${ps.title}, ${Math.round(ps.run.totalMin)} min`
      const sub = ps.run.type === 'intervals' ? (step ? `${step.effort}` : `Zone ${ps.run.zone}`) : (p.fiveK && step ? 'from your 5K time' : `Zone ${ps.run.zone}, by feel`)
      const paced = !!step?.pace && !!p.fiveK
      return {
        date, kind: 'run', title, sub, value: step?.pace ? paceNum(step.pace, distUnitOf(p), true) : null, unit: step?.pace ? paceLabel(distUnitOf(p)) : null,
        name: ps.title, best: paced ? `From your 5K: ${fmtClock(p.fiveK!)}` : null, reps: null, perHand: false, minutes, session: ps.title,
      }
    }
    const main = ps.exercises.find((e) => e.main) ?? ps.exercises[0]
    if (!main) return { date, kind: 'strength', title: ps.title, sub: `${ps.exercises.length} moves`, value: null, unit: null, name: ps.title, best: null, reps: null, perHand: false, minutes, session: ps.title }
    const ex = byId(main.exId)
    const km = knownMax(p, main.exId)
    const hasLog = s.logs.some((l) => l.type === 'strength' && l.exercises.some((e) => e.exId === main.exId))
    const sg = km || hasLog ? suggest(p, s.logs, main, ps.week) : null
    const load = sg?.weight && ex.loadType === 'weight' ? sg.weight : null
    const lu = loadUnitOf(p)
    const from = km?.direct ? ` · from your ${Math.round(lu === 'lb' ? km.orm * LB_PER_KG : km.orm)} ${lu} max` : ''
    const perHand = isPerHand(ex)
    const own = p.maxes?.[main.exId]
    const best = load == null ? null
      : own && own.w > 0 ? `Your best: ${fmtLoad(own.w, lu)}${perHand ? ' / hand' : ''} × ${own.r}`
      : km ? `From ${km.from}` : hasLog ? 'From your logged sets' : null
    return {
      date, kind: 'strength', title: ex.name, sub: `${main.sets} sets of ${reps(main.repMin, main.repMax)}${load ? from : ''}`,
      value: load != null ? `${loadNum(load, lu)}` : null, unit: load != null ? lu : null,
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
  // No anchor: the current block, to the Sunday of its last week (the deload when needed)
  let endWeek = a?.week ?? w0
  if (!a) { while (!isDeload(p, endWeek) && endWeek < w0 + blockLen(p, w0)) endWeek++ }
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
    name: p.name.trim(), shape, label: a?.label ?? `Block ${blockNum(p, w0) + 2}`, end, weeks: endWeek - w0 + 1, cells, sessions, pastThisWeek,
    thisWeekTotal: thisWeek.length, perWeek, deloads, blockFrom, taperFrom, hasTaper: !!taperFrom && taperFrom >= iso(mondayOf(parseIso(today))),
    next: nextUp ? sessionLine(nextUp) : null, later, daysLeft: daysBetween(today, end), block: blockNum(p, w0) + 1, nextBlockReps,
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

// ---------------------------------------------------------------- the dream (paywall v3, docs/paywall.md)
// The paywall sells the member's own finish line: her goal, her date, and where her numbers can stand by then. Every goal
// and date is her answer. Lift and 5 km projections come from the onboarding projection (onboarding.ts `projection`, the
// 12-week graph's rate) run on her plan from this week, read at the goal date and never past week 12 (held flat after).
// Lifts round down to 2.5 kg (lb: the gain rounds down to 5 lb), 5 km times round up to 5 s: the conservative side. A lift
// gain under 3% is left out (inside the noise of an estimated max), and so is every lift row while she cuts (the projection
// does not model a deficit). The weight date is the nutrition engine's own (fuelTarget goalWeeks), shown only when its
// safety gates allow; on a card that ends sooner, the row shows the engine's weight on that end date. Nothing is stored.

/** race: a race the plan trains for. meet: a dated strength meet or physique show (countdown only, no peaking).
 *  target: Lift heavier, Run faster, Run longer, Build muscle, Lose fat, Stay consistent. weight: a goal weight with a plan
 *  pace date. projection: no anchor, a lift max or a 5 km time to project. block: nothing to project yet. */
export type DreamShape = 'race' | 'meet' | 'target' | 'weight' | 'projection' | 'block'

/** One goal metric, now -> goal. tag: "projected", "on plan", "on plan by Mar 6" or "about May 2027". alt: the other unit. */
export interface DreamRow { key: 'lift' | 'fiveK' | 'nonstop' | 'weight' | 'sessions'; label: string; now: string; goal: string; unit: string; tag: string; alt: string | null; projected: boolean }

export interface Dream {
  shape: DreamShape
  eyebrow: string
  /** the headline: its lead in caps, its date in the serif */
  lead: string; em: string
  /** one line under the headline, numbers in bold */
  sub: { t: string; b?: boolean }[]
  /** ISO: the goal date the graph ends on ('weight': the plan pace date) */
  end: string
  /** what sits on the graph's flag: "HYROX", "82 kg", "127.5 kg" */
  goal: string
  icon: 'trophy' | 'flag' | 'target'
  /** the line's direction: down for a weight loss */
  dir: 'up' | 'down'
  /** the line's shape: eased for projections (gains slow down), straight for a steady pace (weight, sessions) */
  curve: 'ease' | 'straight'
  rows: DreamRow[]
  /** a row is a projection or an estimate: the footnote shows */
  projected: boolean
}

const MEETS: RaceKind[] = ['powerlifting', 'streetlifting']
const RACE_NAME: Partial<Record<RaceKind, string>> = { half: 'half marathon', marathon: 'marathon' }
/** Races that are mostly running: the 5 km row comes first. */
const RUN_FIRST: RaceKind[] = ['5k', '10k', 'half', 'marathon', 'hyrox', 'athx', 'deka-fit', 'deka-mile']
const TARGET_LEAD: Record<TargetKind, string> = {
  heavier: 'heavier lifts by', faster: 'a faster 5K by', longer: 'longer runs by', muscle: 'more muscle', fat: 'leaner', consistent: '',
}
const TRAINS: TargetKind[] = ['heavier', 'faster', 'longer']
/** A lift gain under this share of the start is left out: inside the noise of an estimated max. */
export const MIN_LIFT_GAIN = 0.03
const down2_5 = (x: number) => Math.floor(x / 2.5 + 1e-9) * 2.5
const up5 = (x: number) => Math.ceil(x / 5 - 1e-9) * 5
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
/** "Mar 6", or "Mar 6, 2028" when the date is more than 300 days away (the short form has no year). */
export const dateTxt = (d: string, today: string) => (daysBetween(today, d) > 300 ? `${fmtShort(d)}, ${parseIso(d).getFullYear()}` : fmtShort(d))
/** A panel's value at week t (0 to 12), linear between its quarter-week points. */
function at(pts: { t: number; v: number }[], t: number): number {
  const c = Math.min(HORIZON, Math.max(0, t))
  const i = pts.findIndex((x) => x.t >= c)
  if (i <= 0) return pts[Math.max(0, i)].v
  const a = pts[i - 1], b = pts[i]
  return a.v + ((b.v - a.v) * (c - a.t)) / (b.t - a.t)
}
/** The projection's own line at week t, before the graph rounds its end (its points are scaled to a rounded target, up
 *  to 1.25 kg high). Read back from the low band, which is unscaled: low(t) - v0 = (v0 (1 +- rate/2)^3 - v0) x curve(t). */
function rawAt(panel: Panel, t: number): number {
  const v0 = panel.start, m = panel.monthly ?? 0, sign = panel.better === 'up' ? 1 : -1
  const gain = (k: number) => v0 * Math.pow(1 + sign * k * m, 3) - v0
  if (!panel.lowPts || !gain(0.5)) return at(panel.points, t)
  return v0 + gain(1) * ((at(panel.lowPts, t) - v0) / gain(0.5))
}
const named = (name: string, rest: string) => (name ? `${name}, ${rest}` : rest.charAt(0).toUpperCase() + rest.slice(1))
const liftName = (r: DreamRow) => r.label.replace(/, est\. max$/, '').toLowerCase()

/** The projected rows at `end`: her main lift's estimated max, then her 5 km time or her run-walk. A row with no gain
 *  after rounding is left out, and so is a lift gain under 3%. lb: lifts in pounds (the kg value as alt), the gain rounded
 *  down to 5 lb so it never reads larger than the kg gain. */
export function projectedRows(p: Profile, logs: AppState['logs'], today: string, end: string): DreamRow[] {
  const monday = iso(mondayOf(parseIso(today)))
  const w0 = Math.max(0, weekIndexOf(p.startDate, parseIso(today)))
  // Week 0 of the projection is this week. Week-indexed fields count from the old start, so they go (as outcome()'s
  // later-start copy does)
  const q: Profile = w0 > 0 ? { ...p, startDate: monday, firstDay: null, retarget: undefined, deloads: undefined } : p
  const t = Math.min(HORIZON, Math.max(0, daysBetween(today, end) / 7))
  const lb = unitsOf(p).load === 'lb' // lift rows follow the load unit (the weight row has its own, weightRow)
  const out: DreamRow[] = []
  for (const panel of projection(q)) {
    if (panel.kind === 'lift' && panel.exId && !panel.held && panel.start > 0) {
      const logged = forgeMax(p, logs, panel.exId, today)?.v ?? 0
      const v0 = Math.max(panel.start, down2_5(logged))
      const v = down2_5(v0 * (rawAt(panel, t) / panel.start))
      if (v - v0 < Math.max(2.5, MIN_LIFT_GAIN * v0) - 1e-9) continue
      const name = panel.label.replace(/, estimated max$/, '')
      if (lb) {
        const nowLb = kgToLb(v0), goalLb = nowLb + Math.floor(((v - v0) * LB_PER_KG) / 5 + 1e-9) * 5
        if (goalLb <= nowLb) continue
        out.push({ key: 'lift', label: `${name}, est. max`, now: `${nowLb}`, goal: `${goalLb}`, unit: 'lb', tag: 'projected', alt: null, projected: true })
      } else out.push({ key: 'lift', label: `${name}, est. max`, now: `${+v0.toFixed(1)}`, goal: `${+v.toFixed(1)}`, unit: 'kg', tag: 'projected', alt: null, projected: true })
    } else if (panel.kind === 'fiveK' && panel.start > 0) {
      const v = up5(rawAt(panel, t))
      if (v >= panel.start) continue
      out.push({ key: 'fiveK', label: '5K', now: fmtClock(panel.start), goal: fmtClock(v), unit: '', tag: 'projected', alt: null, projected: true })
    } else if (panel.kind === 'nonstop') {
      // The slow side of the graph's range (one stage every 3 runs), on whole weeks: always a real stage
      const v = Math.floor(at(panel.lowPts ?? panel.points, Math.floor(t + 1e-9)))
      if (v <= panel.start) continue
      out.push({ key: 'nonstop', label: 'Run non-stop', now: `${+panel.start.toFixed(1)}`, goal: `${v}`, unit: 'min', tag: 'projected', alt: null, projected: true })
    }
  }
  return out
}

export interface WeightGoal {
  /** the row at her goal date */
  row: DreamRow
  date: string; month: string; lose: boolean; diff: string; pace: string
  /** the average weekly pace as a share of her weight, "0.4" (%) */
  pct: string
  /** false: a weight class paced to a meet the safe pace cannot make */
  meetOk: boolean
  /** the row on a card that ends on `end`: the goal row when the goal date is on or before it, else the engine's weight on
   *  `end` (rounded toward the start), null when that is under 1 kg (2 lb) of change */
  at: (end: string) => DreamRow | null
}

/** The goal weight, when the nutrition safety rules allow it: a goal, a plan pace date, not excluded, no helpline. Every
 *  number comes from the engine's own weight (the trend, or its prediction when weigh-ins are stale). */
export function weightGoal(s: AppState, today: string): WeightGoal | null {
  const p = s.profile
  const goal = p?.body?.goalKg
  if (!p || !goal || !p.body?.weightKg) return null
  const f = fuelTarget(s, today)
  if (!f || f.target.excluded || f.target.helpline || !f.target.goalMonth || f.target.goalWeeks == null) return null
  const kg = f.target.raw?.kg ?? p.body.weightKg
  if (Math.abs(goal - kg) < 0.05) return null
  const lb = unitsOf(p).weight === 'lb'
  const lose = goal < kg
  const unit = lb ? 'lb' : 'kg'
  const n = (x: number) => (lb ? `${kgToLb(x)}` : `${+x.toFixed(1)}`)
  const weeks = f.target.goalWeeks
  // The average pace to the goal date, so the line's numbers agree (this week's pace can be smaller: no feedback yet)
  const rate = weeks > 0 ? Math.abs(goal - kg) / weeks : goalPace(p, kg, lose ? 'lose' : 'gain')
  const date = iso(addDays(parseIso(today), weeks * 7))
  const row: DreamRow = { key: 'weight', label: 'Weight', now: n(kg), goal: n(goal), unit, tag: `about ${f.target.goalMonth}`, alt: null, projected: true }
  const atEnd = (end: string): DreamRow | null => {
    if (date <= end) return row
    const k = projectKg(p, lose ? 'lose' : 'gain', kg, f.week, Math.floor(daysBetween(today, end) / 7), goal, f.target.logOn ? Infinity : 0, f.target.meet, today, cutShareOf(f.target.training?.heavyDays))
    // Rounded toward the start weight: the smaller change
    const shown = lb ? (lose ? Math.ceil(k * LB_PER_KG) : Math.floor(k * LB_PER_KG)) : (lose ? Math.ceil(k * 2 - 1e-9) / 2 : Math.floor(k * 2 + 1e-9) / 2)
    const now = lb ? kgToLb(kg) : kg
    if (Math.abs(shown - now) < (lb ? 2 : 1)) return null
    return { ...row, goal: `${shown}`, tag: `on plan by ${dateTxt(end, today)}` }
  }
  return {
    row, date, month: f.target.goalMonth, lose, meetOk: f.target.meet?.ok !== false, at: atEnd,
    diff: lb ? `${Math.abs(kgToLb(goal) - kgToLb(kg))} lb` : `${+Math.abs(goal - kg).toFixed(1)} kg`,
    pace: lb ? `${+(rate * LB_PER_KG).toFixed(1)} lb` : `${+rate.toFixed(1)} kg`,
    pct: `${+((rate / kg) * 100).toFixed(1)}`,
  }
}

/** The member's dream on `today`, from her outcome. */
export function dream(s: AppState, o: Outcome, today: string): Dream {
  const p = s.profile!
  const nm = o.name
  const wg = weightGoal(s, today)
  const f = fuelTarget(s, today)
  const fuelOn = !!f && !f.target.excluded && !f.target.helpline
  // A cut: the lift projection does not model a deficit, so no lift row (her 5 km and run-walk stay)
  const cutting = !!p.body?.goalKg && !!p.body?.weightKg && p.body.goalKg < p.body.weightKg
  const race = p.race?.date && p.race.date >= today ? p.race : null
  const meet = race && !RACE_TRAINS[race.kind] ? race : null
  const target = o.shape === 'target' && p.target ? p.target : null
  const end12 = iso(addDays(mondayOf(parseIso(today)), HORIZON * 7 - 1))
  const when = (d: string) => dateTxt(d, today)
  const rowsAt = (end: string) => projectedRows(p, s.logs, today, end).filter((r) => !cutting || r.key !== 'lift')
  const order = (rs: DreamRow[], runFirst: boolean) => [...rs].sort((a, b) => (runFirst ? +(a.key === 'lift') - +(b.key === 'lift') : +(b.key === 'lift') - +(a.key === 'lift')))
  const withWeight = (rs: DreamRow[], end: string, ok = true) => { const w = ok && wg ? wg.at(end) : null; return w ? [...rs.slice(0, 2), w] : rs.slice(0, 3) }
  const build = (d: Omit<Dream, 'projected' | 'curve'> & { curve?: Dream['curve'] }): Dream => ({ curve: 'ease', ...d, projected: d.rows.some((r) => r.projected) })
  const runPriority = p.mode === 'hybrid' && p.priority === 'run'

  if (o.shape === 'race' && race) {
    const name = RACE_NAME[race.kind] ?? RACE_LABEL[race.kind]
    const taper = o.hasTaper && o.taperFrom ? Math.ceil((daysBetween(o.taperFrom, o.end) + 1) / 7) : 0
    return build({
      shape: 'race', eyebrow: 'Your finish line', lead: named(nm, `cross the ${name} finish line`), em: when(o.end), end: o.end,
      sub: taper > 1 ? [{ t: 'Every week builds to race day. The last ' }, { t: `${taper} weeks`, b: true }, { t: ' taper so you start rested.' }]
        : taper === 1 ? [{ t: 'Every week builds to race day. The last week tapers so you start rested.' }]
        : [{ t: 'Every week builds to race day.' }],
      goal: raceLabelOf(race), icon: 'trophy', dir: 'up', rows: withWeight(order(rowsAt(o.end), RUN_FIRST.includes(race.kind)), o.end),
    })
  }
  if (meet) {
    // Countdown only: the plan does no meet peaking or show prep yet (coach.ts RACE_TRAINS)
    if (!MEETS.includes(meet.kind)) {
      const rows = withWeight([], meet.date)
      return build({
        shape: 'meet', eyebrow: 'Your goal', lead: named(nm, 'your show day'), em: when(meet.date), end: meet.date,
        sub: [{ t: fuelOn ? 'Your training and daily fuel, counted down to show day.' : 'Your training, counted down to show day.' }],
        goal: 'Show day', icon: 'trophy', dir: wg && wg.lose && rows.length ? 'down' : 'up', curve: 'straight', rows,
      })
    }
    const rs = order(rowsAt(meet.date), false)
    const lift = rs.find((r) => r.key === 'lift')
    return build({
      shape: 'meet', eyebrow: lift ? 'Your meet day, projected' : 'Your goal', em: when(meet.date), end: meet.date,
      lead: named(nm, lift ? `a ${lift.goal} ${lift.unit} ${liftName(lift)} by meet day` : 'your meet day'),
      sub: [{ t: lift ? 'Your lifts build block by block, from your own maxes.' : 'Your training, counted down to meet day.' }],
      goal: lift ? `${lift.goal} ${lift.unit}` : RACE_LABEL[meet.kind].replace(/ meet$/, ''), icon: 'trophy', dir: 'up',
      rows: withWeight(rs, meet.date, !!wg?.meetOk),
    })
  }
  if (target && TRAINS.includes(target.kind)) {
    return build({
      shape: 'target', eyebrow: 'Your goal', em: when(target.date), end: target.date, lead: named(nm, TARGET_LEAD[target.kind]),
      sub: [{ t: 'Your goal, your date. Every week builds to it.' }],
      goal: TARGET_LABEL[target.kind], icon: 'flag', dir: 'up', rows: withWeight(order(rowsAt(target.date), target.kind !== 'heavier'), target.date),
    })
  }
  if (wg) {
    const rest = order(rowsAt(wg.date), runPriority).slice(0, 2)
    const goalTxt = `${wg.row.goal} ${wg.row.unit}`
    return build({
      shape: 'weight', eyebrow: 'Your goal weight, on plan pace', lead: named(nm, `${goalTxt} by about`), em: wg.month, end: wg.date,
      sub: [{ t: wg.diff, b: true }, { t: wg.lose ? ' down at about ' : ' up at about ' }, { t: wg.pace, b: true }, { t: ' a week. That is about ' }, { t: `${wg.pct}%`, b: true }, { t: ' of your weight a week.' }],
      goal: goalTxt, icon: 'target', dir: wg.lose ? 'down' : 'up', curve: 'straight', rows: [wg.row, ...rest],
    })
  }
  if (target && target.kind === 'consistent') {
    return build({
      shape: 'target', eyebrow: 'Your goal', em: when(target.date), end: target.date, lead: named(nm, `${o.sessions} sessions done by`),
      sub: [{ t: 'Stay consistent. Every session you log counts toward it.' }],
      goal: `${o.sessions} sessions`, icon: 'flag', dir: 'up', curve: 'straight',
      rows: [{ key: 'sessions', label: 'Sessions done', now: '0', goal: `${o.sessions}`, unit: '', tag: 'on plan', alt: null, projected: false }],
    })
  }
  if (target) {
    // Build muscle, Lose fat: her goal, framed as a goal. The engine projects neither muscle nor fat
    return build({
      shape: 'target', eyebrow: 'Your goal', em: when(target.date), end: target.date, lead: named(nm, `your goal: ${TARGET_LEAD[target.kind]} by`),
      sub: [{ t: plural(o.weeks, 'week'), b: true }, { t: ` of training${fuelOn ? ' and daily fuel' : ''} aimed at it.` }],
      goal: TARGET_LABEL[target.kind], icon: 'flag', dir: 'up', rows: order(rowsAt(target.date), runPriority).slice(0, 3),
    })
  }
  const pr = order(rowsAt(end12), runPriority)
  const lead = pr[0]
  if (lead && lead.key !== 'nonstop') {
    const what = lead.key === 'lift' ? `a ${lead.goal} ${lead.unit} ${liftName(lead)} on plan by` : `a ${lead.goal} 5K on plan by`
    return build({
      shape: 'projection', eyebrow: 'Your numbers, projected', lead: named(nm, what), em: when(end12), end: end12,
      sub: [{ t: 'Projected from your numbers, if you train the plan.' }],
      goal: `${lead.goal}${lead.unit ? ` ${lead.unit}` : ''}`, icon: 'flag', dir: 'up', rows: pr.slice(0, 3),
    })
  }
  // Nothing to project yet: the block, as plan data. Her first block counts her first sessions; a later one its end.
  const first = o.block === 1 && !s.logs.length
  const rows: DreamRow[] = first ? [{ key: 'sessions', label: 'Sessions done', now: '0', goal: `${o.sessions}`, unit: '', tag: 'on plan', alt: null, projected: false }] : []
  // The run-walk read at the block's own end, the date the card shows
  const atEnd = lead ? rowsAt(o.end).find((r) => r.key === lead.key) : undefined
  if (atEnd) rows.push(atEnd)
  const days = p.days.length
  return build({
    shape: 'block', eyebrow: first ? 'Your first block' : `Block ${o.block}`, em: when(o.end), end: o.end,
    lead: named(nm, first ? `your first ${o.sessions} session${o.sessions === 1 ? '' : 's'} done by` : `block ${o.block} done by`),
    sub: first ? [{ t: 'Your first block, built around your ' }, { t: plural(days, 'day'), b: true }, { t: '. Your numbers start here.' }]
      : [{ t: `Block ${o.block}, built around your ` }, { t: plural(days, 'day'), b: true }, { t: '.' }],
    goal: `${o.sessions} sessions`, icon: 'flag', dir: 'up', curve: 'straight', rows,
  })
}
