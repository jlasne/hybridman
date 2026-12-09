// Onboarding v2 helpers: level inference, weekly time, and the 12-week gap graph.
// Every number comes from the plan engine or from a stated rate. Rates and thresholds are
// our defaults, to validate with Diogo (spec: onboarding v2, sections 3 to 5).
import { WALK_STAGES, weeksToRace, raceDay } from './coach'
import { META, deloadWeek, maintenance, sessionsFor, weekPlan } from './plan'
import { knownMax } from './progress'
import { anchorOf, type Anchor } from './target'
import { addDays, fmtDur, iso, parseIso, todayLocal, weekIndexOf } from './dates'
import type { CoachHistory, Experience, LiftKey, Log, Profile, Projection, Source } from './types'

export const LIFTS: LiftKey[] = ['squat', 'bench', 'deadlift']
/** The exercise the plan uses for each onboarding lift, at ratio 1 (barbell versions). */
export const LIFT_EX: Record<LiftKey, string> = { squat: 'back-squat', bench: 'bench', deadlift: 'deadlift' }
export const LIFT_NAME: Record<LiftKey, string> = { squat: 'Squat', bench: 'Bench press', deadlift: 'Deadlift' }
/** Moves whose first load comes from that lift (progress.ts BASE_MAP), the exact one first. */
export const LIFT_FAMILY: Record<LiftKey, string[]> = {
  squat: ['back-squat', 'leg-press', 'goblet-squat'],
  bench: ['bench', 'db-bench', 'ohp', 'db-press', 'barbell-row'],
  deadlift: ['deadlift', 'rdl', 'db-rdl'],
}

// ---------- 0. Where she found Hybridman (v1.7 labels) ----------
/** The Source answers before the shuffle, "Other" last. The icon of each is the IconName of the same key, except store:
 *  'googleplay'. The app shows "Google Play"; support keeps the value it always sent (support.ts HEARD). */
export const SOURCE_ORDER: Source[] = ['instagram', 'tiktok', 'youtube', 'store', 'newsletter', 'site', 'diogo', 'friend', 'gym', 'other']
export const SOURCE_LABEL: Record<Source, string> = {
  instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', store: 'Google Play', newsletter: 'Newsletter', site: 'hybridman.app',
  diogo: 'I train with Diogo', friend: 'A friend or training partner', gym: 'My gym, box or a race', other: 'Other',
}
/** v1.8: the onboarding answers. "My gym" leaves the screen (old saves keep 'gym' and its label); "App Store" joins it.
 *  App Store has no Source key: support.ts HEARD maps every Source and stays untouched, so the answer is saved as
 *  source 'other' with sourceText 'App Store' (support reads "Other: App Store"). See sourceSave(). */
export type SourcePick = Exclude<Source, 'gym'> | 'appstore'
export const SOURCE_ASK: SourcePick[] = ['instagram', 'tiktok', 'youtube', 'appstore', 'store', 'newsletter', 'site', 'diogo', 'friend', 'other']
export const APP_STORE = 'App Store'
/** The chips on this platform (Capacitor.getPlatform()). iOS: no Google Play chip, an iPhone user finds the app on the App
 *  Store. Android and the web: the full v1.8 list, App Store included (founder choice, v1.8). */
export const sourceAsk = (platform: string): SourcePick[] => (platform === 'ios' ? SOURCE_ASK.filter((x) => x !== 'store') : SOURCE_ASK)
/** What a pick saves into Signup. */
export const sourceSave = (x: SourcePick | null, text = ''): { source: Source | null; sourceText?: string } =>
  x === 'appstore' ? { source: 'other', sourceText: APP_STORE }
    : x === 'other' && text.trim() ? { source: 'other', sourceText: text.trim().slice(0, 24) }
      : { source: x }

// ---------- 1. Experience, inferred (replaces "How long have you been lifting?") ----------
// The engine only tells 'beginner' apart from the rest, so a wrong guess costs little.
const FLOOR: Record<LiftKey, number> = { squat: 60, bench: 40, deadlift: 70 } // estimated max, kg
const HIGH: Record<LiftKey, number> = { squat: 140, bench: 110, deadlift: 180 }

/** v1.7 sign-ups give no lifts in onboarding (the numbers guide asks them after the reveal): b is empty, so the level
 *  comes from the coaching answer alone, 'new' = beginner, else intermediate. Lifts given later only refine the graph's
 *  rate (rateLevel), never the plan. */
export function inferExperience(coach: CoachHistory, b: Profile['baselines'] = {}): { experience: Experience; from: 'coach' | 'lifts' | 'default' } {
  if (coach === 'new') return { experience: 'beginner', from: 'coach' }
  const given = LIFTS.filter((k) => b[k])
  if (given.length && given.every((k) => b[k]! < FLOOR[k])) return { experience: 'beginner', from: 'lifts' }
  if (given.filter((k) => b[k]! >= HIGH[k]).length >= 2) return { experience: 'advanced', from: 'lifts' }
  return { experience: 'intermediate', from: given.length ? 'lifts' : 'default' }
}

// ---------- 2. Time to set aside ----------
/** weeklyMin: the exact average. roundedMin: to the nearest 15 min, the number label shows. label: "3h30" (fmtDur).
 *  min, max: the shortest and longest session from the start week on (the weeks the reveal shows). liftMin, runMin:
 *  the average weekly time of lifting and of running, for the split line on the days screen. */
export interface WeeklyTime { weeklyMin: number; roundedMin: number; label: string; n: number; min: number; max: number; liftMin: number; runMin: number }

/** "About 3h30 a week": the average of 3 full build weeks, from the engine's own session durations (plan.ts
 *  strengthMinutes: warm-up, warm-up sets, sets, rest, changeovers and cool-down; runs at their planned time). */
export function weeklyTime(p: Profile): WeeklyTime {
  const q = { ...p, firstDay: null } // full weeks, no partial sign-up week
  const weeks = [0, 1, 2].map((w) => weekPlan(q, w, undefined, []).filter((s) => s.day != null))
  const sum = (ss: (typeof weeks)[number], k?: 'run' | 'strength') => ss.filter((s) => !k || s.kind === k).reduce((a, s) => a + s.durationMin, 0)
  const avg = weeks.reduce((a, ss) => a + sum(ss), 0) / 3 // the 3 build weeks of block 1 (week 4 is the deload)
  const all = weeks.flat().map((s) => s.durationMin)
  return {
    weeklyMin: Math.round(avg), roundedMin: Math.round(avg / 15) * 15, label: hoursLabel(avg), n: weeks[0].length, min: Math.min(...all), max: Math.max(...all),
    liftMin: Math.round(weeks.reduce((a, ss) => a + sum(ss, 'strength'), 0) / 3), runMin: Math.round(weeks.reduce((a, ss) => a + sum(ss, 'run'), 0) / 3),
  }
}

/** A weekly total to the nearest 15 min, in the app's duration format: 222 min -> "3h45", 157 min -> "2h30", 50 -> "45 min". */
export const hoursLabel = (min: number): string => fmtDur(min, 15)

export const runsPerWeek = (p: Profile) => sessionsFor(p).filter((id) => META[id].kind === 'run').length

/** Weeks of run-walk to 30 min non-stop: 8 stages, 2 comfortable runs each. */
export const weeksToNonStop = (p: Profile) => Math.ceil((WALK_STAGES.length * 2) / Math.max(1, runsPerWeek(p)))
/** The slower path the graph shades: 3 runs a stage. */
export const weeksToNonStopSlow = (p: Profile) => Math.ceil((WALK_STAGES.length * 3) / Math.max(1, runsPerWeek(p)))

/** Whole weeks from today to the race day (0 = this week). */
export function weeksAway(date: string, today = todayLocal()): number {
  // whole weeks, as the plan counts them: 12 weeks and 5 days is "12 weeks away" (plan.ts weekFocus says the same)
  return Math.max(0, Math.floor(Math.round((parseIso(date).getTime() - today.getTime()) / 86400000) / 7))
}

// ---------- 3. The 12-week gap graph ----------
export const HORIZON = 12

/** One panel: the stored projection plus what the graph draws. t is in weeks, 0 = today, 12 = end of week 12. */
export interface Panel extends Projection {
  points: { t: number; v: number }[]
  lowPts?: { t: number; v: number }[]
  highPts?: { t: number; v: number }[]
  better: 'up' | 'down' // a 5 km time improves downward
  held?: boolean // running first: lifting holds, the line stays flat
  endLabel?: string // plan-data panels: what the end of the line means
}

const LIFT_RATE: Record<Experience, number> = { beginner: 0.08, intermediate: 0.025, advanced: 0.01 } // per month
const LIFT_F = { strength: 0.9, balanced: 0.75, run: 0 } as const // priority factor, hybrid
const RUN_F = { strength: 0, balanced: 0.8, run: 1 } as const

/** Monthly 5 km gain by level, read from the 5 km time only. */
export const fiveKRate = (sec: number) => (sec >= 1800 ? 0.03 : sec >= 1320 ? 0.015 : 0.005)

/** Diminishing gains: fast early, slower later, 1 at week 12. */
const curve = (t: number) => (1 - Math.exp(-t / 8)) / (1 - Math.exp(-HORIZON / 8))
const r2_5 = (x: number) => Math.round(x / 2.5) * 2.5
const r5 = (x: number) => Math.round(x / 5) * 5
const STEPS = Array.from({ length: HORIZON * 4 + 1 }, (_, i) => i / 4)

/** The race week (0-based plan week) when it falls inside the 12 weeks, else null. */
export function raceWeek(p: Profile): number | null {
  const r = weeksToRace(p, 0)
  return r != null && r >= 0 && r < HORIZON ? r : null
}

/** Progress stops over the 2 taper weeks and after race week. */
function frozen(p: Profile): (t: number) => number {
  const R = raceWeek(p)
  return R == null ? (t) => t : (t) => Math.min(t, Math.max(0, R - 1))
}

/** Lifting weeks that build: race-block maintenance weeks and the 2 taper weeks add nothing (the plan says "Lifting holds" there). */
function liftClock(p: Profile): (t: number) => number {
  const g = Array.from({ length: HORIZON }, (_, w) => { const r = weeksToRace(p, w); return maintenance(p, w) || r === 0 || r === 1 ? 0 : 1 })
  return (t) => g.reduce((a: number, x, w) => a + x * Math.min(1, Math.max(0, t - w)), 0)
}

function estimatePanel(p: Profile, o: { side: Projection['side']; kind: 'lift' | 'fiveK'; label: string; exId?: string; v0: number; rate: number; better: 'up' | 'down'; round: (x: number) => number }): Panel {
  const te = o.kind === 'lift' ? liftClock(p) : frozen(p)
  const sign = o.better === 'up' ? 1 : -1
  // v12 = v0 x (1 + rate)^3 over 3 months; the band uses half and 1.5 times the rate
  const at = (k: number) => (t: number) => o.v0 + (o.v0 * Math.pow(1 + sign * k * o.rate, 3) - o.v0) * curve(te(t))
  const line = at(1), lo = at(0.5), hi = at(1.5)
  const pts = (f: (t: number) => number) => STEPS.map((t) => ({ t, v: f(t) }))
  const raw = line(HORIZON), r = o.round(raw)
  const target = (r - o.v0) * (raw - o.v0) > 0 ? r : o.v0 // rounding never turns a gain into a loss
  const k = Math.abs(raw - o.v0) < 1e-9 ? 0 : (target - o.v0) / (raw - o.v0) // the line ends on the rounded target
  const band = [lo(HORIZON), hi(HORIZON)].sort((a, b) => a - b)
  return {
    side: o.side, kind: o.kind, label: o.label, ...(o.exId ? { exId: o.exId } : {}),
    start: o.v0, target, low: o.round(band[0]), high: o.round(band[1]), monthly: o.rate, estimate: true, made: iso(todayLocal()),
    points: pts((t) => o.v0 + (line(t) - o.v0) * k), lowPts: pts(lo), highPts: pts(hi), better: o.better,
  }
}

function heldPanel(lift: LiftKey, v0: number): Panel {
  return {
    side: 'muscles', kind: 'lift', label: `${LIFT_NAME[lift]}, estimated max`, exId: LIFT_EX[lift],
    start: v0, target: v0, low: r2_5(v0 * 0.97), high: r2_5(v0 * 1.02), monthly: 0, estimate: true, made: iso(todayLocal()),
    points: STEPS.map((t) => ({ t, v: v0 })), lowPts: STEPS.map((t) => ({ t, v: v0 * 0.97 })), highPts: STEPS.map((t) => ({ t, v: v0 * 1.02 })),
    better: 'up', held: true,
  }
}

/** Plan data: what the plan schedules, week by week (w = 0 to 11). */
function plan12(p: Profile, full = false) {
  const q = full ? { ...p, firstDay: null } : p
  return Array.from({ length: HORIZON }, (_, w) => weekPlan(q, w, undefined, []).filter((s) => s.day != null))
}

function sessionsPanel(p: Profile): Panel {
  let n = 0
  const pts = [{ t: 0, v: 0 }]
  plan12(p).forEach((ss, w) => { n += ss.filter((s) => s.kind === 'strength').length; pts.push({ t: w + 1, v: n }) })
  return { side: 'muscles', kind: 'sessions', label: 'Lifting sessions', start: 0, target: n, estimate: false, made: iso(todayLocal()), points: pts, better: 'up', endLabel: `${n} lifting sessions in 12 weeks` }
}

function runMinPanel(p: Profile): Panel {
  const mins = plan12(p, true).map((ss) => ss.filter((s) => s.kind === 'run').reduce((a, s) => a + s.durationMin, 0))
  const pts = mins.map((v, w) => ({ t: w + 0.5, v }))
  return { side: 'miles', kind: 'runMin', label: 'Running minutes a week', start: mins[0], target: mins[HORIZON - 1], estimate: false, made: iso(todayLocal()), points: pts, better: 'up', endLabel: `${mins[0]} to ${Math.max(...mins)} min of running a week` }
}

/** Run-walk: the longest run without stopping grows one stage every 2 comfortable runs. */
function nonStopPanel(p: Profile): Panel {
  const rpw = Math.max(1, runsPerWeek(p))
  const val = (stage: number) => (stage >= WALK_STAGES.length ? 30 : WALK_STAGES[stage][0] / 60)
  const pts = Array.from({ length: HORIZON + 1 }, (_, t) => ({ t, v: val(Math.min(WALK_STAGES.length, Math.floor((t * rpw) / 2))) }))
  const lowPts = Array.from({ length: HORIZON + 1 }, (_, t) => ({ t, v: val(Math.min(WALK_STAGES.length, Math.floor((t * rpw) / 3))) }))
  const W = weeksToNonStop(p), W2 = weeksToNonStopSlow(p)
  const end = pts[HORIZON].v
  return {
    side: 'miles', kind: 'nonstop', label: 'Longest run without stopping', start: pts[0].v, target: end, low: lowPts[HORIZON].v, high: end,
    estimate: false, made: iso(todayLocal()), points: pts, lowPts, better: 'up',
    endLabel: W <= HORIZON ? `30 min non-stop in ${W} to ${W2} weeks` : `${+end.toFixed(1)} min by week 12, 30 min non-stop in ${W} to ${W2} weeks`,
  }
}

/** Her estimated max for a lift: the v1.6 onboarding number, else her own barbell set from the numbers guide. null for
 *  dumbbell answers (a goblet squat set is not a squat max). */
export const liftMax = (p: Profile, key: LiftKey): number | null => p.baselines[key] ?? knownMax(p, LIFT_EX[key])?.orm ?? null

/** The member's lift for the graph: squat, then deadlift, then bench. */
export const graphLift = (p: Profile): LiftKey | null => (['squat', 'deadlift', 'bench'] as LiftKey[]).find((k) => liftMax(p, k)) ?? null

/** The level the graph's rate uses. The plan reads p.experience only. For an inferred intermediate, the guide's lifts
 *  refine the rate with the same thresholds as v1.6 onboarding: all under the floor, beginner rate; 2 high, advanced rate. */
export function rateLevel(p: Profile): Experience {
  if (p.experience !== 'intermediate' || p.signup?.experienceFrom === 'profile') return p.experience
  const b: Profile['baselines'] = {}
  for (const k of LIFTS) { const v = liftMax(p, k); if (v) b[k] = v }
  return inferExperience('self', b).experience
}

/** 1 panel for strength only, 2 for hybrid: Muscles (white) and Miles (cyan). */
export function projection(p: Profile): Panel[] {
  const out: Panel[] = []
  const pr = p.mode === 'hybrid' ? p.priority ?? 'balanced' : 'strength'
  const lift = graphLift(p)
  if (lift) {
    const v0 = p.baselines[lift] ?? r2_5(liftMax(p, lift)!)
    const f = p.mode === 'strength' ? 1 : LIFT_F[pr]
    out.push(f === 0 ? heldPanel(lift, v0)
      : estimatePanel(p, { side: 'muscles', kind: 'lift', label: `${LIFT_NAME[lift]}, estimated max`, exId: LIFT_EX[lift], v0, rate: LIFT_RATE[rateLevel(p)] * f, better: 'up', round: r2_5 }))
  } else out.push(sessionsPanel(p))
  if (p.mode === 'hybrid') {
    if (p.runBase === false) out.push(nonStopPanel(p))
    else if (p.fiveK && RUN_F[pr] > 0) out.push(estimatePanel(p, { side: 'miles', kind: 'fiveK', label: '5K time', v0: p.fiveK, rate: fiveKRate(p.fiveK) * RUN_F[pr], better: 'down', round: r5 }))
    else out.push(runMinPanel(p))
  }
  return out
}

/** What the profile keeps: the numbers, not the drawing. */
export const toStored = (ps: Panel[]): Projection[] => ps.map(({ points: _p, lowPts: _l, highPts: _h, better: _b, held: _x, endLabel: _e, ...rest }) => rest)

/** The race marker: day offset from today's Monday, as weeks (t). */
export function raceT(p: Profile): number | null {
  const R = raceWeek(p)
  return R == null ? null : R + ((raceDay(p) ?? 0) + 0.5) / 7
}

/** The first sign-up date of week 0, for the reveal strip. */
export const dayDate = (startIso: string, d: number) => addDays(parseIso(startIso), d)

// ---------- 4. The load graph (v1.7) ----------
// What the plan schedules, week by week, up to the competition or target date: lifting and running minutes, deload and
// taper weeks, and the anchor week. Plan data only, no estimate.
export const LOAD_MIN = 8
export const LOAD_MAX = 24

/** One bar. week: the plan week, 1-based ("Week 9"). liftMin and runMin: minutes scheduled. deload: a lighter week
 *  (blue). taper: the 2 weeks before and of a race. anchor: the week of the competition or target date. */
export interface LoadWeek { week: number; liftMin: number; runMin: number; deload: boolean; taper: boolean; anchor: boolean }
/** horizon: weeks drawn, the weeks to the anchor clamped to 8..24, else 12. totals: over those weeks, hours rounded. */
/** totals.minutes: the exact sum, for fmtDur ("43h30"). totals.hours stays the rounded hours. */
export interface LoadProjection { horizon: number; from: number; weeks: LoadWeek[]; totals: { sessions: number; hours: number; minutes: number; deloads: number }; anchor: Anchor | null }

/** The weeks to draw: from the current plan week through the anchor's week, 8 to 24 of them; 12 with no anchor ahead. */
export function loadHorizon(p: Profile, today = todayLocal()): number {
  const a = anchorOf(p)
  const from = Math.max(0, weekIndexOf(p.startDate, today))
  return a && a.week >= from ? Math.min(LOAD_MAX, Math.max(LOAD_MIN, a.week - from + 1)) : HORIZON
}

export function loadProjection(p: Profile, logs: Log[] = [], today = todayLocal()): LoadProjection {
  const anchor = anchorOf(p)
  const from = Math.max(0, weekIndexOf(p.startDate, today))
  const horizon = loadHorizon(p, today)
  let sessions = 0, minutes = 0
  const weeks = Array.from({ length: horizon }, (_, i): LoadWeek => {
    const w = from + i
    const ss = weekPlan(p, w, undefined, logs).filter((s) => s.day != null)
    const sum = (k: 'strength' | 'run') => ss.filter((s) => s.kind === k).reduce((a, s) => a + s.durationMin, 0)
    const wtr = weeksToRace(p, w)
    sessions += ss.length
    minutes += ss.reduce((a, s) => a + s.durationMin, 0)
    return { week: w + 1, liftMin: sum('strength'), runMin: sum('run'), deload: deloadWeek(p, w), taper: wtr === 0 || wtr === 1, anchor: anchor?.week === w }
  })
  return { horizon, from, weeks, totals: { sessions, hours: Math.round(minutes / 60), minutes, deloads: weeks.filter((x) => x.deload).length }, anchor }
}
