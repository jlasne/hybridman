// Load progression engine: double progression with RPE guard.
// Each suggestion carries a one-sentence explanation built from the member's own numbers.
import { byId, type Exercise } from '../data/exercises'
import { easeUntil, PAIN_EASE_LOAD, painSince, pregnantOf, zoneLabel } from './coach'
import { lc } from './dates'
import { blockNum, DELOAD, deloadWeek, raceLighter } from './plan'
import type { BodyZone, ExerciseLog, HoldKind, Log, PlannedExercise, PlannedSession, Profile, StrengthLog } from './types'
import { ADDED_STEP_OF, BAR, fmtLoad, fmtMax, gridOf, isDumbbellMove, LB_PER_KG, loadFrom, loadNum, loadUnitOf, offKg, START_LOADS, type LoadGrid, type LoadUnit } from './units'

export type Tag = 'up' | 'hold' | 'reps' | 'down' | 'calibrate' | 'start' | 'deload' | 'return' | 'protect' | 'primer'

export interface Suggestion {
  weight: number | null
  reps: number
  sets: number
  why: string
  tag: Tag
}

export interface HistoryEntry { date: string; week: number; log: ExerciseLog }

export function history(logs: Log[], exId: string): HistoryEntry[] {
  return logs
    .filter((l): l is StrengthLog => l.type === 'strength')
    .flatMap((l) => l.exercises.filter((e) => e.exId === exId && e.sets.some((s) => s.done)).map((e) => ({ date: l.date, week: l.week, log: e })))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** Founder, Dec 19, 2026: the weeks a beginner's main lifts go up each week (linear start), then double progression. */
export const BEGINNER_WEEKS = 12
/** Dec 19, 2026: the biggest jump after an easy session (RPE 6.5 or less): 10% over the last load. */
export const JUMP_MAX = 1.1
/** Dec 19, 2026: a 5 kg barbell step over 7.5% of the load becomes 2.5 kg (under 67.5 kg). */
export const SMALL_STEP = 0.075

export const e1rm = (w: number, r: number) => (r <= 1 ? w : w * (1 + r / 30))

export function bestE1rm(entries: HistoryEntry[]): number {
  let best = 0
  for (const h of entries) for (const s of h.log.sets) if (s.done && s.w > 0) best = Math.max(best, e1rm(s.w, s.r))
  return best
}

const roundTo = (x: number, inc: number) => Math.max(inc, Math.round(x / inc) * inc)
// Loads are kg in and out; the copy and the rounding follow her load unit (engine/units.ts gridOf).
const kg = (x: number, u: LoadUnit = 'kg') => fmtLoad(x, u)
const repsList = (l: ExerciseLog) => l.sets.filter((s) => s.done).map((s) => s.r).join(', ')

// Starting point from onboarding numbers (estimated 1RM), ratios are defaults to validate
export const BASE_MAP: Record<string, ['squat' | 'bench' | 'deadlift', number]> = {
  'back-squat': ['squat', 1], 'leg-press': ['squat', 1.8], 'goblet-squat': ['squat', 0.3],
  deadlift: ['deadlift', 1], rdl: ['deadlift', 0.7], 'db-rdl': ['deadlift', 0.25],
  bench: ['bench', 1], 'db-bench': ['bench', 0.36], ohp: ['bench', 0.62], 'db-press': ['bench', 0.25], 'barbell-row': ['bench', 0.85],
}
const BASE_EX = { squat: 'back-squat', bench: 'bench', deadlift: 'deadlift' } as const
/** Dumbbell lifts (not barbell): a dumbbell set only feeds other dumbbell lifts, never a barbell load. */
const isDb = (ex: Exercise) => ex.equipment.includes('dumbbell') && !ex.equipment.includes('barbell')

const setText = (m: { w: number; r: number }, u: LoadUnit) => (m.r <= 1 ? `your ${kg(m.w, u)} max` : `your ${kg(m.w, u)} × ${m.r}`)

/** The estimated max a first session starts from, and where it comes from (for the why line).
 *  1. The member's own set on this exact lift (Profile.maxes). 2. A barbell max, from onboarding or a set on
 *  that lift, through its ratio. 3. A set on another dumbbell lift of the same family, through both ratios
 *  (the guide asks one lift per family: a dumbbell bench set starts the dumbbell shoulder press).
 *  null: no number, the session finds the weight. */
export function knownMax(p: Profile, exId: string): { orm: number; from: string; direct: boolean } | null {
  const u = loadUnitOf(p)
  const m = p.maxes?.[exId]
  if (m && m.w > 0) return { orm: e1rm(m.w, m.r), from: setText(m, u), direct: true }
  const b = BASE_MAP[exId]
  if (!b) return null
  const [key, ratio] = b
  const own = p.maxes?.[BASE_EX[key]]
  const orm = p.baselines[key] ?? (own && own.w > 0 ? e1rm(own.w, own.r) : undefined)
  if (!orm) {
    if (!isDb(byId(exId))) return null
    for (const [id, [k2, r2]] of Object.entries(BASE_MAP)) {
      const m2 = p.maxes?.[id]
      if (k2 !== key || id === exId || !m2 || m2.w <= 0 || !isDb(byId(id))) continue
      const k = ratio / r2
      return { orm: e1rm(m2.w, m2.r) * k, from: `${Math.round(k * 100)}% of your ${byId(id).name} set (${kg(m2.w, u)} × ${m2.r})`, direct: false }
    }
    return null
  }
  const est = p.baselines[key] ? '' : 'estimated '
  return { orm: orm * ratio, from: ratio === 1 ? `your ${key} max of ${fmtMax(orm, u)}` : `${Math.round(ratio * 100)}% of your ${est}${key} max (${fmtMax(orm, u)})`, direct: ratio === 1 }
}

/** First-session load from an estimated max: the top of the range with about 3 reps left. inc: a kg step, or her grid. */
export const startFrom = (orm: number, pe: Pick<PlannedExercise, 'repMax'>, inc: number | LoadGrid) => {
  const x = (orm / (1 + pe.repMax / 30)) * 0.92
  return typeof inc === 'number' ? roundTo(x, inc) : inc.round(x)
}

/** Main lifts of a strength session that would start with no number: no logged set, no max, no barbell max
 *  that maps to them, not skipped before. Asked in the check-in, 2 at most. Beginners keep the light start.
 *  v1.7 sign-ups (signup.v 3) are never asked here: the numbers guide asked once before session 1, and a main lift
 *  that appears later starts light (core). v1.6 members keep this check-in question. */
export function maxesToAsk(p: Profile, logs: Log[], s: PlannedSession): string[] {
  if (s.kind !== 'strength' || p.experience === 'beginner' || p.signup?.v === 3) return []
  return [...new Set(s.exercises.filter((e) => e.main).map((e) => e.exId))]
    .filter((id) => byId(id).loadType === 'weight' && !p.maxSkip?.[id] && !knownMax(p, id) && !history(logs, id).length)
    .slice(0, 2)
}

/** Ramp-up sets before a big lift (founder Dec 16, 2026, calibrated on working-set percentages): the joints and the
 *  nervous system get ready, fatigue stays low. A barbell lift opens with the empty bar for 10, then climbs in
 *  percentages of the work weight, the last step heavy (80 to 85%) for a single: research favours one heavy ramp set
 *  (Barbieri 2020, bench and squat), heavier lifters need 3 to 4 steps.
 *  under 30 kg: none · 30 to 59: 50% x 8, 75% x 3 · 60 to 99: 40% x 5, 60% x 3, 80% x 1 · 100+: 40% x 5, 55% x 3,
 *  70% x 2, 85% x 1. g: her lb grid (the empty bar is then 45 lb and every ramp set lands on a lb step); kg keeps the
 *  kg step math. */
export function warmupFor(w: number, inc: number, barbell: boolean, g?: LoadGrid): { w: number; r: number }[] {
  if (w < 30) return []
  const steps: [number, number][] = w >= 100 ? [[0.4, 5], [0.55, 3], [0.7, 2], [0.85, 1]] : w >= 60 ? [[0.4, 5], [0.6, 3], [0.8, 1]] : [[0.5, 8], [0.75, 3]]
  const out: { w: number; r: number }[] = []
  const lb = g?.u === 'lb'
  const bar = lb ? loadFrom(BAR.lb, 'lb') : 20
  if (barbell && w >= 60) out.push({ w: bar, r: 10 }) // the empty bar first: the joints move before any load
  for (const [k, r] of steps) {
    const x = lb ? Math.max(barbell ? bar : g!.inc, g!.round(w * k)) : Math.max(barbell ? 20 : inc, Math.round((w * k) / inc) * inc)
    if (x < w && !out.some((o) => o.w === x)) out.push({ w: x, r })
  }
  return out
}

/** One lighter set before a move that does not ramp (founder Dec 16, 2026; Dec 17: lighter in weight, not in reps):
 *  back into the movement before the work weight, no shock to the joints. 60% of the work weight for the work reps; a
 *  load too small to go lighter stays as it is. No work weight yet (her first time on the move): the empty bar on a
 *  barbell, else light, both for the work reps. Body weight moves: body weight, half the reps (3 at least). */
export function feelerFor(w: number | null, reps: number, inc: number, barbell: boolean, g?: LoadGrid, weighted = true): { w: number; r: number; light?: true } {
  if (!weighted) return { w: 0, r: Math.max(3, Math.ceil(reps / 2)) }
  const lb = g?.u === 'lb'
  const min = lb ? (barbell ? loadFrom(BAR.lb, 'lb') : g!.inc) : barbell ? 20 : inc
  if (!w || w <= 0) return barbell ? { w: min, r: reps } : { w: 0, r: reps, light: true }
  const x = Math.max(min, lb ? g!.round(w * 0.6) : Math.round((w * 0.6) / inc) * inc)
  return { w: x < w ? x : w, r: reps }
}

export function suggest(p: Profile, logs: Log[], pe: PlannedExercise, week: number): Suggestion {
  const s = core(p, logs, pe, week)
  // Founder, Dec 18, 2026: the week after a marathon, leg moves lift 90% of the load the plan would give. A deload, a
  // comeback or a painful zone already lighten the load
  if (!pe.lighter || s.weight == null || s.weight <= 0 || s.tag === 'deload' || s.tag === 'return' || s.tag === 'protect') return s
  const ex = byId(pe.exId)
  if (ex.loadType !== 'weight') return s
  const g = gridOf(ex, loadUnitOf(p))
  const w = Math.min(s.weight, g.round(s.weight * pe.lighter))
  if (w >= s.weight) return s
  return { ...s, weight: w, tag: 'hold', why: `Week after your race: ${g.fmt(w)}, ${Math.round(pe.lighter * 100)}% of your usual ${g.fmt(s.weight)}. Your legs are still recovering.` }
}

/** Pull-ups and dips (v1.8): the numbers guide stores the reps she can do in one set as Profile.maxes[exId] with w 0
 *  (body weight). null: not asked or "I don't know". 0: "I can't yet" (the guide swaps her pull-ups to an easier move). */
export function bwMax(p: Profile, exId: string): number | null {
  const m = p.maxes?.[exId]
  return m && m.w === 0 ? m.r : null
}
/** First reps per set from a bodyweight max: about 70% of it, 1 at least, the top of the range at most. */
export const bwStart = (max: number, repMax: number) => Math.max(1, Math.min(repMax, Math.round(max * 0.7)))

// ---- Added load on pull-ups and dips (v1.8 beta 5) ----
// Programs calibrate these moves on the load on the belt, not on reps. The numbers guide stores her best set with added
// weight in Profile.addedMax. The percentage math runs on the TOTAL load she moves (body weight + added): a set of
// +20 kg × 5 at 80 kg body weight is a 117 kg estimated max, and the working load is that share minus her body weight.
// A Suggestion's weight on these moves is the ADDED kg (null: body weight only). Logged sets keep w = added kg.
/** The bodyweight moves that can carry a load on a belt, and the single-leg calf raise with a dumbbell in hand.
 *  Founder, Dec 18, 2026: the calf raise starts at body weight, then holds a dumbbell once every set reaches 15. */
export const ADDS_LOAD = ['pull-up', 'dip', 'single-leg-calf-raise']
export const addsLoad = (exId: string) => ADDS_LOAD.includes(exId)
/** Moves loaded by a dumbbell held in the hand, not a belt: the coach's words say dumbbell and step. */
const HELD = ['single-leg-calf-raise']
/** The smallest load step on a belt: a 2.5 kg plate (kg). In lb: a 5 lb plate (addedStepKg). */
export const ADDED_STEP = 2.5
/** The belt step in kg for her unit: 2.5 kg, or 5 lb as exact kg. */
export const addedStepKg = (u: LoadUnit) => loadFrom(ADDED_STEP_OF[u], u)
/** An added load on her unit's belt steps (kg keeps the value as is). */
const snapAdded = (x: number, u: LoadUnit) => (u === 'lb' ? loadFrom(Math.round((x * LB_PER_KG) / ADDED_STEP_OF.lb) * ADDED_STEP_OF.lb, 'lb') : offKg(x) ? Math.round(x / ADDED_STEP_OF.kg) * ADDED_STEP_OF.kg : x)
/** Body weight for the total-load math when the profile has none (a save from before the body step). */
const DEFAULT_BODY_KG = 75
export const bodyKg = (p: Profile) => (p.body?.weightKg && p.body.weightKg > 0 ? p.body.weightKg : DEFAULT_BODY_KG)
/** Her best set with added weight from the guide, when there is one (w > 0). */
export const addedMax = (p: Profile, exId: string) => { const m = p.addedMax?.[exId]; return m && m.w > 0 ? m : null }
/** Added kg from a total load: rounded to the smallest plate (2.5 kg or 5 lb), null when it would be under one plate. */
const toAdded = (total: number, bw: number, u: LoadUnit = 'kg') => {
  if (u === 'lb') { const st = ADDED_STEP_OF.lb, a = Math.round(((total - bw) * LB_PER_KG) / st) * st; return a >= st ? loadFrom(a, 'lb') : null }
  const a = Math.round((total - bw) / ADDED_STEP) * ADDED_STEP; return a >= ADDED_STEP ? a : null
}
/** "+7.5 kg", "+15 lb". */
export const addedText = (w: number, u: LoadUnit = 'kg') => `+${loadNum(w, u)} ${u}`

/** The first session on a pull-up or dip from an added-load max. k: 0.8 for pain, 0.8 for a deload, on the total load.
 *  The load comes first: the most reps in the slot's range (top down to bottom) that still carry at least one plate.
 *  added null: even the bottom of the range falls under one plate, so body weight, with reps from the estimated max
 *  (about 70% of it), never fewer than the reps she did WITH the load (capped at the top of the range). */
export function addedStart(p: Profile, exId: string, pe: Pick<PlannedExercise, 'repMax'> & Partial<Pick<PlannedExercise, 'repMin'>>, k = 1): { added: number | null; reps: number; orm: number; from: string } | null {
  const m = addedMax(p, exId)
  if (!m) return null
  const u = loadUnitOf(p)
  const bw = bodyKg(p)
  const orm = e1rm(bw + m.w, m.r)
  const from = `your ${addedText(m.w, u)}${m.r > 1 ? ` × ${m.r}` : ' max'}`
  for (let r = pe.repMax; r >= Math.min(pe.repMax, pe.repMin ?? pe.repMax); r--) {
    const added = toAdded((orm / (1 + r / 30)) * 0.92 * k, bw, u)
    if (added != null) return { added, reps: r, orm, from }
  }
  const maxReps = Math.max(1, Math.round(30 * ((orm * k) / bw - 1)))
  const proved = k < 1 ? 1 : Math.min(pe.repMax, m.r)
  return { added: null, reps: Math.max(proved, bwStart(maxReps, pe.repMax)), orm, from }
}
/** The easier pull-up for a member with a bar and no cable: slow negatives, 3 per set at first. */
export const NEGATIVE = 'negative-pull-up'
const NEG_REPS = 3
const NEG_GRADUATE = 5 // negatives on every set before the "try 1 strict pull-up" line

/** A light, safe first weight: the empty bar, light dumbbells, a light machine setting. Beginners, every "I don't know"
 *  (maxSkip) at any level, and a v1.7 main lift with no number. kg out; u picks the table (45 lb bar, 95 lb deadlift...). */
export function startWeight(ex: Exercise, u: LoadUnit = 'kg'): number {
  const has = (e: string) => ex.equipment.includes(e as never)
  const t = START_LOADS[u]
  const v = has('barbell') ? (/deadlift/.test(ex.id) ? t.deadlift : t.bar)
    : ex.id === 'leg-press' ? t.legPress
      : has('machine') || has('cable') ? (ex.compound ? t.machine : t.machineSmall)
        : has('sandbag') ? t.sandbag
          : has('dumbbell') ? (ex.id === 'goblet-squat' ? t.goblet : ex.compound ? t.db : t.dbSmall)
            : t.other
  return loadFrom(v, u)
}

/** Early-deload reps on a bodyweight move: about 60% of the lowest set, 1 at least, and 2 under it from 3 reps up,
 *  so a weak set never becomes a set to failure. */
export const bwDeloadReps = (n: number) => { const r = Math.max(1, Math.round(n * DELOAD.bwReps)); return n >= 3 ? Math.min(r, n - 2) : r }
/** An early-deload load: 80% of the last build-week load, never under the light start (startWeight: the empty bar on a
 *  barbell), and never above the last load when that is already at or under the floor. */
export const deloadLoad = (ex: Exercise, lastW: number, u: LoadUnit = 'kg') => Math.min(lastW, Math.max(startWeight(ex, u), gridOf(ex, u).round(lastW * DELOAD.loadEarly)))
// Founder, Dec 18, 2026: the planned deload keeps the same weights and the same work reps, 3 or more reps left (letter
// lifting-and-running-same-week, "cut your volume in half. Keep the same weights."). The early deload, brought forward by
// fatigue, keeps 80% loads and 4 or more reps left.
// Read at call time: plan.ts and this file import each other, so DELOAD is not defined yet when this module loads
const deloadEffort = (early: boolean) => `Stop every set with ${early ? DELOAD.rirEarly : DELOAD.rir} or more reps left.`
/** The work reps of a planned deload: the lowest set at that weight in the last build week, the top of the range at most. */
const workReps = (sets: { r: number }[], pe: Pick<PlannedExercise, 'repMax'>) => Math.max(1, Math.min(pe.repMax, ...sets.map((s) => s.r)))
/** Easy-only days (founder, Dec 18, 2026): still tired, or back from sick. The increase waits until they end. */
const EASY_WAIT = 'the increase comes back after your easy days.'
/** A held move's reason in the member's words (Dec 18, 2026): readiness (true) is what she said; a kind is the plan's. */
const HOLD_LEAD: Record<HoldKind, string> = { easy: 'Easy days', race: 'Race soon', legs: 'Legs yesterday too' }
const HOLD_WAIT: Record<HoldKind, string> = { easy: EASY_WAIT, race: 'the increase comes back after your race.', legs: 'the increase waits for your next session.' }
const holdKind = (h: PlannedExercise['hold']): HoldKind | null => (typeof h === 'string' ? h : null)
/** Set 1's tip on a held move (Workout). */
export const holdTip = (h: PlannedExercise['hold']): string | null => { const k = holdKind(h); return k ? `${HOLD_LEAD[k]}: no load increase.` : h ? 'Lighter day: no load increase today.' : null }

// ---- Pain loads (founder, Dec 18, 2026: SEC-04, MUS-13) ----
// Founder, Dec 18, 2026: the pain cut never stacks. A protected move takes 80% of its last pain-free load (never 80% of
// an earlier protected one: 100, 80, 64, 51 kg), never under its light start. Once the zone clears: 90%, then 100% of the
// pre-pain load over the next 2 sessions, each step only after an RPE of 8 or less.
const PROTECT = 0.8
const maxW = (h: HistoryEntry) => Math.max(0, ...h.log.sets.filter((s) => s.done).map((s) => s.w ?? 0))
const minR = (h: HistoryEntry) => Math.min(...h.log.sets.filter((s) => s.done).map((s) => s.r))
/** What a step compares on a move: kg on a loaded move, the belt kg on a pull-up or dip that carried one, else reps. */
const measureOf = (ex: Exercise, ref: HistoryEntry) => (ex.loadType === 'weight' || (addsLoad(ex.id) && maxW(ref) > 0) ? maxW : minR)

/** The move's last session logged with no active pain on the zone: on or before the zone's first report (that session
 *  was done before the pain was known). undefined: every session on the move was protected. With no report in the logs
 *  (a protected move read alone), the last session. */
function painFreeEntry(logs: Log[], hist: HistoryEntry[], zone: BodyZone): { e: HistoryEntry | undefined; known: boolean } {
  const since = painSince(logs, zone)
  if (!since) return { e: hist[hist.length - 1], known: false }
  const pre = hist.filter((h) => h.date <= since)
  return { e: pre[pre.length - 1], known: true }
}

/** The protect load: 80% of the pain-free load, never under the move's light start, never above that load. */
const protectLoad = (ex: Exercise, free: number, u: LoadUnit) => Math.min(free, Math.max(startWeight(ex, u), gridOf(ex, u).round(free * PROTECT)))

/** The step a move takes back to its pre-pain load after its zone cleared: k 0.9 (the 7-day step and the 1st session
 *  after it), then k 1 (the next session). null: no pre-pain session, both steps done, or the pre-pain load reached. */
export function backStep(p: Profile, logs: Log[], exId: string, back: NonNullable<PlannedExercise['back']>): { free: HistoryEntry; P: number; k: number } | null {
  const hist = history(logs, exId).filter((h) => !deloadWeek(p, h.week))
  const pre = hist.filter((h) => h.date <= back.since)
  const free = pre[pre.length - 1]
  if (!free) return null
  const m = measureOf(byId(exId), free), P = m(free)
  if (P <= 0) return null
  const post = hist.filter((h) => h.date > back.end)
  if (post.some((h) => m(h) >= P)) return null
  if (back.ease) return { free, P, k: PAIN_EASE_LOAD }
  const winEnd = easeUntil(back)
  const inWin = post.filter((h) => h.date <= winEnd).length
  const taken = Math.min(1, inWin) + (post.length - inWin)
  return taken === 0 ? { free, P, k: PAIN_EASE_LOAD } : taken === 1 ? { free, P, k: 1 } : null
}
const stepWhy = (zone: BodyZone, k: number, what: string, usual: string) => k < 1
  ? `Your ${zoneLabel(zone)} is pain-free again: ${what}, 90% of your pain-free ${usual}.`
  : `Your ${zoneLabel(zone)} is pain-free again: back to your ${usual}.`
const PREG_HOLD = 'Pregnancy: the load goes up only after sets under 8 out of 10.'

function core(p: Profile, logs: Log[], pe: PlannedExercise, week: number): Suggestion {
  const ex = byId(pe.exId)
  const all = history(logs, pe.exId)
  // Progression ignores deload-week sets (light by design): "last time" is the last build-week session. So does a leg
  // move lifted lighter the week after a marathon (founder, Dec 18, 2026)
  const hist = all.filter((h) => !deloadWeek(p, h.week) && !raceLighter(p, h.week, pe.exId))
  const last = hist[hist.length - 1]?.log
  const dlOnly = last ? undefined : all.filter((h) => deloadWeek(p, h.week)).pop()?.log // only met in a deload week (swapped in then)
  const deload = !!pe.deload
  const early = deload && !!pe.deloadEarly // brought forward by fatigue: 80% loads; planned: same loads
  const effort = deloadEffort(early)
  const time = ex.loadType === 'time'
  const unit = time ? ' s' : ' reps'

  // Founder, Dec 18, 2026: the jump primer (plan.ts primerOn) stays 2 short sets, fast and light, every session. It
  // never climbs: its job is to wake the legs up before the squat, not to tire them.
  if (ex.pattern === 'plyo') return { weight: null, reps: pe.repMax, sets: pe.sets, tag: 'primer', why: `Primer: ${pe.sets} × ${time ? `${pe.repMax} s` : pe.repMax}, fast and light, full rest between sets.` }
  const preg = pregnantOf(p)
  // Founder, Dec 18, 2026: a released zone's 2-step return (90%, then 100% of the pre-pain load)
  const step = pe.back && !pe.pain ? backStep(p, logs, pe.exId, pe.back) : null
  const pf = pe.pain ? painFreeEntry(logs, hist, pe.pain) : null

  if (ex.loadType !== 'weight') {
    const bl = last ?? dlOnly
    const loaded = addsLoad(ex.id) ? addedNext(p, pe, bl, last ? hist[hist.length - 2]?.log : undefined, { pf, step }) : null
    if (loaded) return loaded
    if (!bl) {
      // v1.8: pull-ups and dips from the numbers guide. A max: about 70% of it per set. "I can't yet": slow negatives.
      const max = bwMax(p, ex.id)
      if (max && early) {
        const r = Math.min(pe.repMax, bwDeloadReps(max))
        return { weight: null, reps: r, sets: pe.sets, tag: 'deload', why: `Deload: ${r} reps per set, about 60% of your ${max}, half the sets. ${effort}` }
      }
      if (max && deload) {
        const r = Math.max(1, Math.round(bwStart(max, pe.repMax)))
        return { weight: null, reps: r, sets: pe.sets, tag: 'deload', why: `Deload: ${r} reps per set, about 70% of your ${max}, half the sets. ${effort}` }
      }
      if (max) {
        const r = Math.max(1, Math.round(bwStart(max, pe.repMax)))
        return { weight: null, reps: r, sets: pe.sets, tag: 'start', why: `First time: ${r} reps per set, about 70% of your ${max}. End each set with 2 or 3 reps left.` }
      }
      if (max === 0 || ex.id === NEGATIVE) {
        const move = ex.id === NEGATIVE ? 'pull-up' : lc(ex.name)
        return { weight: null, reps: NEG_REPS, sets: pe.sets, tag: 'start', why: `Slow negatives: start at the top, lower in 5 seconds, ${NEG_REPS} per set. They build your first ${move}.` }
      }
      return { weight: null, reps: pe.repMin, sets: pe.sets, tag: 'start', why: time ? `First time: hold ${pe.repMin} s per set. Stop when your form starts to slip.` : `First time: aim for ${pe.repMin} reps per set, with 2 to 3 more left in the tank.` }
    }
    const minDone = Math.min(...bl.sets.filter((s) => s.done).map((s) => s.r))
    const rf = pe.ret ? (early ? Math.min(pe.ret.factor, DELOAD.bwReps) : pe.ret.factor) : 1
    if (pe.ret) return { weight: null, reps: Math.max(1, Math.round(minDone * rf)), sets: pe.sets, tag: 'return', why: `Comeback: ${Math.round(rf * 100)}% of your last ${minDone}${unit}. ${time ? 'Easy holds' : 'Easy reps'} today, you build back fast.` }
    if (deload) {
      // Timed moves keep their seconds (row-erg at an easy effort); slow negatives stay at 3; reps moves take about 60%
      if (ex.loadType === 'time') return { weight: null, reps: minDone, sets: pe.sets, tag: 'deload', why: `Deload: same ${minDone}${unit}, half the sets.${ex.pattern === 'conditioning' ? ' Easy effort: you can talk the whole time.' : ''}` }
      if (ex.id === NEGATIVE) return { weight: null, reps: NEG_REPS, sets: pe.sets, tag: 'deload', why: `Deload: ${NEG_REPS} slow negatives per set, half the sets. Smooth and controlled, nothing hard.` }
      // Planned deload: body weight is the load, so the reps stay; the 3 reps left cap a set that was near failure
      if (!early) return { weight: null, reps: minDone, sets: pe.sets, tag: 'deload', why: `Deload: same ${minDone}${unit}, half the sets. ${effort}` }
      const r = bwDeloadReps(minDone)
      return { weight: null, reps: r, sets: pe.sets, tag: 'deload', why: `Deload: ${r} reps, about 60% of last time’s ${minDone}${unit}, half the sets. ${effort}` }
    }
    // Founder, Dec 17, 2026: body-weight moves and holds follow the same safety and effort rules as loaded moves.
    // A painful zone: 20% fewer reps (or seconds), no increase. Tired or sore check-in: same reps. RPE 9.5 or more: same
    // reps. The reps climb to the top of the slot's range, then hold there (pull-ups and dips: the belt comes next).
    // Founder, Dec 18, 2026: 20% under the last pain-free session, never under an earlier protected one
    if (pe.pain) {
      const free = pf?.e ? minR(pf.e) : null
      if (free == null) return { weight: null, reps: minDone, sets: pe.sets, tag: 'protect', why: `Your ${zoneLabel(pe.pain)} hurt recently: same ${minDone}${unit}, no increase. Pain-free range only, stop the set if pain goes above 3 out of 10.` }
      const r = Math.max(1, Math.round(free * PROTECT))
      return { weight: null, reps: r, sets: pe.sets, tag: 'protect', why: `Your ${zoneLabel(pe.pain)} hurt recently: ${r}${unit}, 20% under your last${pf!.known ? ' pain-free' : ''} ${free}. Pain-free range only, stop the set if pain goes above 3 out of 10.` }
    }
    if (step && last && measureOf(ex, step.free) === minR) {
      const target = Math.max(1, Math.round(step.P * step.k))
      const ok8 = last.rpe <= 8 && !(pe.hold && target > minDone)
      if (ok8) return { weight: null, reps: target, sets: pe.sets, tag: step.k < 1 ? 'protect' : 'reps', why: stepWhy(pe.back!.zone, step.k, `${target}${unit}`, `${step.P}${unit}`) }
      if (pe.back!.ease) {
        // RPE 9 or more: the usual rules, never above the 90% step while the zone settles
        const n = core(p, logs, { ...pe, back: undefined }, week)
        if (n.reps > target) return { ...n, reps: target, tag: 'protect', why: stepWhy(pe.back!.zone, step.k, `${target}${unit}`, `${step.P}${unit}`) }
        return n
      }
    }
    if (pe.hold) return { weight: null, reps: minDone, sets: pe.sets, tag: 'hold', why: holdKind(pe.hold) ? `${HOLD_LEAD[holdKind(pe.hold)!]}: same ${minDone}${unit}, ${HOLD_WAIT[holdKind(pe.hold)!]}` : `Lighter day: same ${minDone}${unit}, the increase waits for your next session.` }
    // Founder, Dec 18, 2026 (SEC-09): pregnancy caps effort at 7 out of 10, so a set at 8 or more holds the reps
    if (preg && bl.rpe >= 8 && ex.id !== NEGATIVE) return { weight: null, reps: Math.min(minDone, pe.repMax), sets: pe.sets, tag: 'hold', why: `Same ${Math.min(minDone, pe.repMax)}${unit}: RPE ${bl.rpe} last time. ${PREG_HOLD}` }
    if (ex.id === NEGATIVE && minDone >= NEG_GRADUATE) return { weight: null, reps: minDone + ex.increment, sets: pe.sets, tag: 'reps', why: `${minDone} slow negatives on every set: try 1 strict pull-up first today. Got it? Swap back to Pull-up in Program.` }
    if (bl.rpe >= 9.5) return { weight: null, reps: minDone, sets: pe.sets, tag: 'hold', why: `Same ${minDone}${unit}: RPE ${bl.rpe} was close to max. Own it once more before adding ${time ? 'time' : 'reps'}.` }
    if (ex.id !== NEGATIVE && minDone >= pe.repMax) return { weight: null, reps: pe.repMax, sets: pe.sets, tag: 'hold', why: `Top of the range: ${pe.repMax}${unit} on every set. ${time ? 'Keep the hold strict, no sagging.' : 'Lower each rep in 3 s to keep it hard.'}` }
    const t = ex.id === NEGATIVE ? minDone + ex.increment : Math.min(pe.repMax, minDone + ex.increment)
    return { weight: null, reps: t, sets: pe.sets, tag: 'reps', why: time ? `Hold longer: your shortest set was ${minDone} s. Aim for ${t} s on every set.` : `Beat last time: your lowest set was ${minDone} reps. Aim for ${t} reps on every set.` }
  }

  const u = loadUnitOf(p), g = gridOf(ex, u)
  // v1.8 beta 6: a load she picked in "Edit" (engine/edits.ts) leads until she logs the move. A deload, a comeback or a
  // painful zone take their share of it, as they would of a logged load
  if (pe.load != null && pe.load > 0) {
    const mine = pe.load
    if (early) {
      const w = deloadLoad(ex, mine, u)
      return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'deload', why: `Deload: ${g.fmt(w)}${w < mine ? `, 80% of the ${g.fmt(mine)} you picked` : ', already light'}, half the sets. ${effort}` }
    }
    if (deload) return { weight: mine, reps: pe.repMin, sets: pe.sets, tag: 'deload', why: `Deload: the ${g.fmt(mine)} you picked, half the sets. ${effort}` }
    if (pe.ret) {
      const w = Math.min(mine, g.round(mine * pe.ret.factor))
      return { weight: w, reps: pe.repMax, sets: pe.sets, tag: 'return', why: `Comeback: ${g.fmt(w)}, ${Math.round((w / mine) * 100)}% of the ${g.fmt(mine)} you picked. Easy reps today, the load climbs back fast.` }
    }
    if (pe.pain) {
      const w = protectLoad(ex, mine, u)
      return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'protect', why: `Your ${zoneLabel(pe.pain)} hurt recently: ${g.fmt(w)}, 20% under the ${g.fmt(mine)} you picked. Pain-free range only.` }
    }
    return { weight: mine, reps: pe.repMin, sets: pe.sets, tag: 'start', why: `Your pick: ${g.fmt(mine)}. Log your sets and the coach sets every next load from there.` }
  }

  if (!last && dlOnly) {
    // Only deload-week sets on this move: in a deload, keep that weight; after it, add back the 20% an early deload took
    // off (a planned deload kept the full weight, Dec 18, 2026)
    const dw = Math.max(...dlOnly.sets.filter((s) => s.done).map((s) => s.w))
    if (deload) return { weight: dw, reps: pe.repMin, sets: pe.sets, tag: 'deload', why: `Deload: same ${g.fmt(dw)} as your last deload session, half the sets. ${effort}` }
    const wasEarly = (p.deloads ?? []).some((d) => d.w === all[all.length - 1].week)
    const w = wasEarly ? g.floor(dw / DELOAD.loadEarly) : dw
    // A painful zone or a comeback still take their share of it
    if (pe.pain) {
      const pw = protectLoad(ex, w, u)
      return { weight: pw, reps: pe.repMin, sets: pe.sets, tag: 'protect', why: `Your ${zoneLabel(pe.pain)} hurt recently: ${g.fmt(pw)}, 20% under your usual ${g.fmt(w)}. Pain-free range only, stop the set if pain goes above 3 out of 10.` }
    }
    if (pe.ret) {
      const rw = Math.min(w, g.round(w * pe.ret.factor))
      return { weight: rw, reps: pe.repMax, sets: pe.sets, tag: 'return', why: `Comeback: ${g.fmt(rw)}, ${Math.round((rw / w) * 100)}% of your usual ${g.fmt(w)}. Easy reps today, the load climbs back fast.` }
    }
    return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'start', why: `Back from the deload: ${g.fmt(w)}, ${wasEarly ? `your ${g.fmt(dw)} deload weight plus the 20% it took off` : 'the weight you used in the deload'}. ${pe.repMin} reps should leave about 2 in the tank.` }
  }

  if (!last) {
    // A known max first: the member's own set, else a barbell max through its ratio. Plain words, no RPE.
    const km = knownMax(p, ex.id)
    if (km) {
      const full = startFrom(km.orm, pe, g)
      const k = (pe.pain ? PROTECT : 1) * (early ? DELOAD.loadEarly : 1)
      const cut = k < 1 ? g.round(full * k) : full
      const w = k < 1 ? Math.max(cut, Math.min(full, startWeight(ex, u))) : cut // a deload or a pain cut never goes under the empty bar
      const cuts = [pe.pain ? `20% lighter for your ${zoneLabel(pe.pain)}` : '', early ? '20% lighter for the deload' : ''].filter(Boolean).join(' and ')
      return { weight: w, reps: pe.repMax, sets: pe.sets, tag: 'start', why: `Starting at ${g.fmt(w)}, from ${km.from}${cuts ? `, ${cuts}` : ''}. ${pe.repMax} reps should leave ${k < 1 ? '4 or more' : deload ? '3 or more' : 'about 3'} in the tank.` }
    }
    // The light start: beginners, "I don't know" at any level (the guide or the check-in), and for v1.7 sign-ups a main
    // lift that appeared after the guide (a setup change, a swap): the guide asks once, never again.
    if (lightStart(p, pe)) {
      const w = startWeight(ex, u)
      return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'calibrate', why: `First time: start at ${g.fmt(w)}. If ${pe.repMin} reps feel easy, add weight on the next set. Stop adding when you could still do 3 or 4 more reps. The app sets every next load from there.` }
    }
    return { weight: null, reps: pe.repMin, sets: pe.sets, tag: 'calibrate', why: `First time: pick a weight you could lift 3 or 4 more times at the end of each set. The app sets every next load from there.` }
  }

  // Comeback after a break: restart from a share of the pre-break load, climb back about 10% a week
  if (pe.ret) {
    const pre = hist.filter((h) => h.date <= pe.ret!.since)
    const preLog = pre[pre.length - 1]?.log
    if (preLog) {
      const preW = Math.max(...preLog.sets.filter((s) => s.done).map((s) => s.w))
      const target = g.round(preW * (early ? Math.min(pe.ret.factor, DELOAD.loadEarly) : pe.ret.factor)) // comeback or early deload: the lower wins
      const after = hist.filter((h) => h.date > pe.ret!.since)
      const normal = after.length ? core(p, logs, { ...pe, ret: undefined }, week).weight ?? 0 : 0
      const w0 = Math.min(preW, Math.max(target, normal))
      // A painful zone too: 20% under her last load when that is lighter than the comeback load (founder, Dec 17, 2026)
      // Founder, Dec 18, 2026: from her last pain-free load, never from an earlier protected one
      if (pe.pain) {
        const fe = pf?.e ?? hist[hist.length - 1], lw = maxW(fe), pw = protectLoad(ex, lw, u)
        if (pw < w0) return { weight: pw, reps: pe.repMin, sets: pe.sets, tag: 'protect', why: `Your ${zoneLabel(pe.pain)} hurt recently: ${g.fmt(pw)}, 20% under your last${pf?.known && pf.e ? ' pain-free' : ''} ${g.fmt(lw)}, lighter than your comeback load. Pain-free range only, stop the set if pain goes above 3 out of 10.` }
      }
      const w = w0
      return { weight: w, reps: pe.repMax, sets: pe.sets, tag: 'return', why: `Comeback: ${g.fmt(w)}, ${Math.round((w / preW) * 100)}% of the ${g.fmt(preW)} you lifted before your ${pe.ret.gap}-day break. Easy reps today, the load climbs back fast.` }
    }
  }

  const done = last.sets.filter((s) => s.done)
  const lastW = Math.max(...done.map((s) => s.w))
  // The same load shown again, on her unit's plates: a load logged in the other unit (kg history read in lb, or a lb
  // load read in kg) rounds to the nearest real plate. Comparisons below stay on the raw lastW.
  const lastShow = g.snap(lastW)
  // The load named in the copy. A lb dumbbell logged off the rack (kg history) names what she lifted ("33 lb"), and the
  // hold says which dumbbell to take instead of "Same weight".
  const lastSaid = g.say ? g.say(lastW) : g.fmt(lastShow)
  const sameW = lastSaid === g.fmt(lastShow) ? 'Same weight' : `${g.fmt(lastShow)}, the closest dumbbell`
  // Founder, Dec 18, 2026 (SEC-04): 80% of the last pain-free load, never 80% of an earlier protected one, never under
  // the light start. Every session on the move protected: the same load, no increase.
  if (pe.pain) {
    const limit = 'Pain-free range only, stop the set if pain goes above 3 out of 10.'
    if (!pf?.e) return { weight: lastShow, reps: pe.repMin, sets: pe.sets, tag: 'protect', why: `Your ${zoneLabel(pe.pain)} hurt recently: ${sameW === 'Same weight' ? `same ${lastSaid}` : sameW}, no increase. ${limit}` }
    const free = maxW(pf.e), w = protectLoad(ex, free, u)
    const what = w > g.round(free * PROTECT) ? `${g.fmt(w)}, ${ex.equipment.includes('barbell') ? 'the empty bar' : 'the lightest start'}` : `${g.fmt(w)}, 20% under your last${pf.known ? ' pain-free' : ''} ${g.fmt(free)}`
    return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'protect', why: `Your ${zoneLabel(pe.pain)} hurt recently: ${what}. ${limit}` }
  }
  // Founder, Dec 18, 2026 (SEC-02, MUS-13): the zone cleared. 90% of the pre-pain load for the 7 days after and the 1st
  // session after them, then 100%, each step only after an RPE of 8 or less; else the usual rules, under 90% while the
  // zone settles. An early deload takes 80% of the pre-pain load: no cut on top of a cut. A planned deload keeps the
  // step's load (same weights, half the sets).
  if (step && measureOf(ex, step.free) === maxW) {
    const usual = g.fmt(step.P)
    if (early) {
      const w = deloadLoad(ex, step.P, u)
      return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'deload', why: `Deload: ${g.fmt(w)}, 80% of your pain-free ${usual}, half the sets. ${deloadEffort(true)}` }
    }
    const target = step.k < 1 ? g.round(step.P * step.k) : step.P
    if (last.rpe <= 8 && !(pe.hold && target > lastW)) return { weight: target, reps: pe.repMin, sets: pe.sets, tag: step.k < 1 ? 'protect' : 'up', why: stepWhy(pe.back!.zone, step.k, g.fmt(target), usual) }
    if (pe.back!.ease) {
      const n = core(p, logs, { ...pe, back: undefined }, week)
      if ((n.weight ?? 0) > target) return { ...n, weight: target, tag: 'protect', why: stepWhy(pe.back!.zone, step.k, g.fmt(target), usual) }
      return n
    }
  }
  // New rep range (block change): convert the load through the estimated max. Founder, Dec 19, 2026: the max counts the
  // reps left in the tank (RPE 8 = 2 left, 4 at most), the new load leaves 2, and it never starts under the load she
  // last lifted in this rep range when the max allows it with 1 left: the gain of a block carries into the next.
  const avgOf = (ss: { r: number }[]) => ss.reduce((a, s) => a + s.r, 0) / Math.max(1, ss.length)
  const lastAvg = avgOf(done)
  if (blockNum(p, hist[hist.length - 1].week) !== blockNum(p, week) && (lastAvg > pe.repMax || lastAvg < pe.repMin)) {
    const rir = Math.max(0, Math.min(4, 10 - last.rpe))
    const est = Math.max(...done.map((s) => s.w * (1 + (s.r + rir) / 30)))
    const at = (left: number) => est / (1 + (pe.repMax + left) / 30)
    const same = [...hist].reverse().map((h) => h.log.sets.filter((s) => s.done)).find((ss) => { const a = avgOf(ss); return a >= pe.repMin && a <= pe.repMax })
    const before = same ? Math.max(...same.map((s) => s.w)) : 0
    const full = g.round(Math.max(at(2), Math.min(before, at(1))))
    const w = early ? deloadLoad(ex, full, u) : full // the why line names the weight on screen
    return { weight: w, reps: pe.repMax, sets: pe.sets, tag: 'start', why: `New rep range, ${pe.repMin} to ${pe.repMax}: ${g.fmt(w)} comes from your estimated max of ${g.fmt(est)}${early ? ', 20% lighter for the deload' : ''}. ${pe.repMax} reps should leave ${early ? '4 or more' : deload ? '3 or more' : '2'} in the tank.` }
  }
  const atW = done.filter((s) => s.w === lastW)
  const allAtMax = atW.length >= Math.min(pe.sets, done.length) && atW.every((s) => s.r >= pe.repMax)
  const belowMin = atW.filter((s) => s.r < pe.repMin).length
  const rpe = last.rpe
  const minReps = Math.min(...atW.map((s) => s.r))

  if (early) {
    const w = deloadLoad(ex, lastW, u)
    const what = w >= lastW ? `same ${g.fmt(lastShow)}, already light` : w > g.round(lastW * DELOAD.loadEarly) ? `${g.fmt(w)}, ${ex.equipment.includes('barbell') ? 'the empty bar' : 'the lightest start'}` : `${g.fmt(w)}, 80% of your ${g.fmt(lastW)}`
    return { weight: w >= lastW ? lastShow : w, reps: pe.repMin, sets: pe.sets, tag: 'deload', why: `Deload: ${what}, half the sets. ${effort}` }
  }
  if (deload) {
    const r = workReps(atW, pe)
    return { weight: lastShow, reps: r, sets: pe.sets, tag: 'deload', why: `Deload: ${sameW === 'Same weight' ? `same ${g.fmt(lastShow)}` : sameW}, ${r} reps, half the sets. ${effort}` }
  }
  // Founder, Dec 18, 2026 (SEC-09): pregnancy caps effort at 7 out of 10: no load increase after a set at RPE 8 or more
  if (allAtMax && preg && rpe >= 8) {
    return { weight: lastShow, reps: pe.repMax, sets: pe.sets, tag: 'hold', why: `${sameW}: all reps done at ${lastSaid}, at RPE ${rpe}. ${PREG_HOLD}` }
  }
  if (allAtMax && rpe <= 8.5 && pe.hold) {
    const same = sameW === 'Same weight' ? `Same ${g.fmt(lastShow)}` : sameW
    return { weight: lastShow, reps: pe.repMax, sets: pe.sets, tag: 'hold', why: holdKind(pe.hold) ? `${HOLD_LEAD[holdKind(pe.hold)!]}: you earned ${g.upText(lastW)}. ${same}, ${HOLD_WAIT[holdKind(pe.hold)!]}` : `Lighter day: you earned ${g.upText(lastW)}, but you said you feel off today. ${same}, the increase waits for your next session.` }
  }
  // Dec 19, 2026 (responder audit): a light barbell goes up 2.5 kg when the 5 kg step is more than 7.5% of the load
  // (under 67.5 kg) and the last session was at RPE 7.5 or more: 40 to 45 kg was a 12.5% jump that a slow progresser
  // failed, then went back to, for months. At RPE 7 or less she has the reserve for the full step.
  const small = g.u === 'kg' && g.inc > 2.5 && ex.equipment.includes('barbell') && g.inc / lastW > SMALL_STEP && rpe >= 7.5
  const up1 = (x: number) => (small ? x + 2.5 : g.add(x))
  const upTxt = small ? '+2.5 kg' : g.upText(lastW)
  // Dec 19, 2026 (responder audit): every set done with 4 reps or more left (RPE 6.5 or less), or the top of the range at
  // RPE 7 or less: the load jumps to what leaves 2 reps at the bottom of the range, from her estimated max (reps left
  // counted, 4 at most). One step at least, 10% at most: a member who finds lifting easy reaches her level in weeks.
  if (!preg && !pe.hold && atW.length >= Math.min(pe.sets, done.length) && minReps >= pe.repMin && (rpe <= 6.5 || (allAtMax && rpe <= 7))) {
    const est = Math.max(...atW.map((s) => s.w * (1 + (s.r + Math.min(4, 10 - rpe)) / 30)))
    const w = Math.max(up1(lastW), g.floor(Math.min(est / (1 + (pe.repMin + 2) / 30), lastW * JUMP_MAX)))
    const lead = w === up1(lastW) ? upTxt : `Up to ${g.fmt(w)}`
    return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'up', why: `${lead}: ${atW.length} × ${minReps} at ${lastSaid} felt easy, RPE ${rpe}. ${pe.repMin} reps should leave 2 in the tank.` }
  }
  // Founder, Dec 19, 2026: a beginner's main lift goes up each week in the first 12 weeks, once every set reached the
  // bottom of the range at RPE 8 or less (1 increase a week at most: the last session was in an earlier week)
  if (p.experience === 'beginner' && pe.main && week < BEGINNER_WEEKS && !preg && !pe.hold && rpe <= 8 && !allAtMax
    && hist[hist.length - 1].week < week && atW.length >= Math.min(pe.sets, done.length) && minReps >= pe.repMin) {
    const w = up1(lastW)
    return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'up', why: `${upTxt}: every set done at ${lastSaid} last week, at RPE ${rpe}. Your first 12 weeks: the load goes up each week while it moves well.` }
  }
  if (allAtMax && rpe <= 8.5) {
    const w = up1(lastW)
    return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'up', why: `${upTxt}: you hit ${atW.length} × ${pe.repMax} at ${lastSaid} last time, at RPE ${rpe}. Time to go heavier.` }
  }
  if (allAtMax) {
    return { weight: lastShow, reps: pe.repMax, sets: pe.sets, tag: 'hold', why: `${sameW}: all reps done at ${lastSaid}, but RPE ${rpe} was close to max. Own it once more before adding load.` }
  }
  if (belowMin >= 2 || (belowMin >= 1 && rpe >= 9.5)) {
    // One bad day is noise: the load only drops after 2 missed sessions in a row at the same weight
    const prev = hist[hist.length - 2]?.log
    const prevMissed = prev && Math.max(...prev.sets.filter((s) => s.done).map((s) => s.w)) === lastW && prev.sets.filter((s) => s.done && s.w === lastW && s.r < pe.repMin).length >= 1
    if (!prevMissed) return { weight: lastShow, reps: pe.repMin, sets: pe.sets, tag: 'hold', why: `Tough day last time: ${repsList(last)} at ${lastSaid}. ${sameW}, aim for ${pe.repMin} reps on every set. If it happens twice in a row, ${u === 'lb' && isDumbbellMove(ex) ? 'you go one dumbbell down' : 'the load drops 5%, one step at least'}.` }
    // −5%, one load step at least (founder, Dec 17, 2026): on a small load the 5% rounds back onto the same weight (40 kg
    // squat: 38 rounds to 40), so the step back is the next step down. Dumbbells in lb: the next dumbbell down. Never under
    // the empty bar on a barbell move.
    const rack = u === 'lb' && isDumbbellMove(ex)
    const floorW = ex.equipment.includes('barbell') ? loadFrom(BAR[u], u) : 0
    const w = Math.max(floorW, Math.min(g.round(lastW * 0.95), g.down(lastW)))
    if (w >= lastW) return { weight: lastShow, reps: pe.repMin, sets: pe.sets, tag: 'hold', why: `${sameW}: ${repsList(last)} at ${lastSaid}, and this is already the lightest load. Aim for ${pe.repMin} clean reps on every set.` }
    const five = g.round(lastW * 0.95) < lastW && w === g.round(lastW * 0.95)
    return { weight: w, reps: pe.repMin, sets: pe.sets, tag: 'down', why: `${five ? '−5%' : rack ? 'One dumbbell down' : 'One step down'} to ${g.fmt(w)}: ${belowMin} set${belowMin > 1 ? 's' : ''} fell under ${pe.repMin} reps at RPE ${rpe}. A small step back to rebuild clean reps.` }
  }
  const t = Math.min(pe.repMax, minReps + 1)
  return { weight: lastShow, reps: t, sets: pe.sets, tag: 'reps', why: `${sameW}, chase reps: last time ${repsList(last)} at ${lastSaid}. Reach ${pe.repMax} on every set and the load goes up.` }
}

/** A pull-up or dip with a load on the belt. First time: from her added-load max (addedStart). After a session with added
 *  weight: double progression on the added kg (+2.5 kg once every set hits the top of the range at RPE 8.5 or less);
 *  deload, pain and comeback take their share of the TOTAL load. null: no added load in play, the reps rules apply. */
function addedNext(p: Profile, pe: PlannedExercise, last: ExerciseLog | undefined, prev?: ExerciseLog,
  ctx: { pf?: { e: HistoryEntry | undefined; known: boolean } | null; step?: { free: HistoryEntry; P: number; k: number } | null } = {}): Suggestion | null {
  const deload = !!pe.deload
  const preg = pregnantOf(p)
  const early = deload && !!pe.deloadEarly // planned deload: same load (Dec 18, 2026)
  const u = loadUnitOf(p), step = addedStepKg(u)
  const held = HELD.includes(pe.exId), plate = held ? 'step' : 'plate'
  if (!last) {
    const k = (pe.pain ? 0.8 : 1) * (early ? DELOAD.loadEarly : 1)
    const st = addedStart(p, pe.exId, pe, k)
    if (!st) return null
    const cuts = [pe.pain ? `20% lighter for your ${zoneLabel(pe.pain)}` : '', early ? '20% lighter for the deload' : ''].filter(Boolean).join(' and ')
    if (st.added != null) return { weight: st.added, reps: st.reps, sets: pe.sets, tag: 'start', why: `Starting at ${addedText(st.added, u)} on the belt, from ${st.from}${cuts ? `, ${cuts}` : ''}. ${st.reps} reps should leave ${k < 1 ? '4 or more' : deload ? '3 or more' : 'about 3'} in the tank.` }
    return { weight: null, reps: st.reps, sets: pe.sets, tag: 'start', why: `Body weight first: ${st.reps} reps per set, from ${st.from}${cuts ? `, ${cuts}` : ''}. Hit ${pe.repMax} on every set and the belt comes next.` }
  }
  const done = last.sets.filter((s) => s.done)
  const lastW = Math.max(0, ...done.map((s) => s.w ?? 0))
  if (lastW <= 0) {
    // Body-weight sets after an added-load answer: the belt comes in once every set reaches the top of the range at
    // RPE 8.5 or less (the promise of the first session's line). Otherwise the reps rules apply.
    // Founder, Dec 17, 2026: the belt comes for every member at the top of the range, not only after an added-load answer.
    // A body-weight setup has no belt: the reps hold at the top (core body-weight branch).
    if (p.setup === 'bodyweight' || pe.ret || pe.pain || deload || pe.hold || !done.length) return null
    if (done.length < pe.sets || !done.every((s) => s.r >= pe.repMax) || last.rpe > 8.5 || (preg && last.rpe >= 8)) return null
    return { weight: step, reps: pe.repMin, sets: pe.sets, tag: 'up', why: `${held ? 'Dumbbell in hand' : 'Belt on'}: you hit ${done.length} × ${pe.repMax} at body weight last time, at RPE ${last.rpe}. Start at ${addedText(step, u)} and build the reps back up.` }
  }
  const bw = bodyKg(p)
  const share = (k: number) => toAdded((bw + lastW) * k, bw, u)
  const out = (w: number | null, reps: number, tag: Tag, why: string): Suggestion => ({ weight: w, reps, sets: pe.sets, tag, why })
  const load = (w: number | null) => (w != null ? addedText(w, u) : 'body weight')
  if (pe.ret) { const w = share(pe.ret.factor); return out(w, pe.repMin, 'return', `Comeback: ${load(w)}, about ${Math.round(pe.ret.factor * 100)}% of the total you moved before your ${pe.ret.gap}-day break. Easy reps today, the load climbs back fast.`) }
  // Founder, Dec 18, 2026: 80% of the last pain-free total, never of an earlier protected one (body weight at least)
  if (pe.pain) {
    const free = ctx.pf ? (ctx.pf.e ? maxW(ctx.pf.e) : null) : lastW
    if (free == null) return out(lastW, pe.repMin, 'protect', `Your ${zoneLabel(pe.pain)} hurt recently: same ${load(lastW)}, no increase. Pain-free range only, stop the set if pain goes above 3 out of 10.`)
    const w = toAdded((bw + free) * PROTECT, bw, u)
    return out(w != null && w > free ? free : w, pe.repMin, 'protect', `Your ${zoneLabel(pe.pain)} hurt recently: ${load(w != null && w > free ? free : w)}, 20% under your last${ctx.pf?.known ? ' pain-free' : ''} total. Pain-free range only, stop the set if pain goes above 3 out of 10.`)
  }
  // Founder, Dec 18, 2026: the zone cleared, 90% then 100% of the pre-pain total (deload: 80% of it)
  const st = ctx.step && maxW(ctx.step.free) > 0 ? ctx.step : null
  if (st && early) { const w = toAdded((bw + st.P) * DELOAD.loadEarly, bw, u); return out(w, pe.repMin, 'deload', `Deload: ${load(w)}, 80% of your pain-free total, half the sets. ${deloadEffort(true)}`) }
  if (st) {
    const w = st.k < 1 ? toAdded((bw + st.P) * st.k, bw, u) : st.P
    if (last.rpe <= 8 && !(pe.hold && (w ?? 0) > lastW)) return out(w, pe.repMin, st.k < 1 ? 'protect' : 'up', st.k < 1 ? `Your ${zoneLabel(pe.back!.zone)} is pain-free again: ${load(w)}, 90% of your pain-free total.` : stepWhy(pe.back!.zone, 1, '', addedText(st.P, u)))
  }
  if (early) { const w = share(DELOAD.loadEarly); return out(w, pe.repMin, 'deload', `Deload: ${load(w)}, 80% of your last total load, half the sets. ${deloadEffort(true)}`) }
  const atW = done.filter((s) => s.w === lastW)
  if (deload) { const r = workReps(atW, pe); return out(lastW, r, 'deload', `Deload: same ${addedText(lastW, u)}, ${r} reps, half the sets. ${deloadEffort(false)}`) }
  const allAtMax = atW.length >= Math.min(pe.sets, done.length) && atW.every((s) => s.r >= pe.repMax)
  const minReps = Math.min(...atW.map((s) => s.r))
  if (allAtMax && last.rpe <= 8.5 && !pe.hold && !(preg && last.rpe >= 8)) { const w = snapAdded(lastW + step, u); return out(w, pe.repMin, 'up', `${addedText(step, u)}: you hit ${atW.length} × ${pe.repMax} at ${addedText(lastW, u)} last time, at RPE ${last.rpe}. Time to go heavier.`) }
  if (allAtMax && preg && last.rpe >= 8 && last.rpe <= 8.5 && !pe.hold) return out(lastW, pe.repMax, 'hold', `Same load: all reps done at ${addedText(lastW, u)}, at RPE ${last.rpe}. ${PREG_HOLD}`)
  if (allAtMax) return out(lastW, pe.repMax, 'hold', holdKind(pe.hold) ? `${HOLD_LEAD[holdKind(pe.hold)!]}: same ${addedText(lastW, u)}, ${HOLD_WAIT[holdKind(pe.hold)!]}` : pe.hold ? `Lighter day: same ${addedText(lastW, u)}, the increase waits for your next session.` : `Same load: all reps done at ${addedText(lastW, u)}, but RPE ${last.rpe} was close to max. Own it once more before adding weight.`)
  // 2 missed sessions in a row at the same belt load: one plate off (founder, Dec 17, 2026), as on loaded moves
  const belowMin = atW.filter((s) => s.r < pe.repMin).length
  if (belowMin >= 2 || (belowMin >= 1 && last.rpe >= 9.5)) {
    const pd = prev?.sets.filter((s) => s.done) ?? []
    const prevMissed = pd.length > 0 && Math.max(0, ...pd.map((s) => s.w ?? 0)) === lastW && pd.some((s) => s.w === lastW && s.r < pe.repMin)
    if (!prevMissed) return out(lastW, pe.repMin, 'hold', `Tough day last time: ${repsList(last)} at ${addedText(lastW, u)}. Same load, aim for ${pe.repMin} reps on every set. If it happens twice in a row, one ${plate} comes off.`)
    const w = lastW - step >= step ? snapAdded(lastW - step, u) : null
    return out(w, pe.repMin, 'down', `One ${plate} off, ${load(w)}: ${belowMin} set${belowMin > 1 ? 's' : ''} fell under ${pe.repMin} reps at RPE ${last.rpe}. A small step back to rebuild clean reps.`)
  }
  const t = Math.min(pe.repMax, minReps + 1)
  return out(lastW, t, 'reps', `Same load, chase reps: last time ${repsList(last)} at ${addedText(lastW, u)}. Reach ${pe.repMax} on every set and the load goes up.`)
}

/** True when a first session on this move starts from startWeight() rather than "pick a weight". */
export const lightStart = (p: Profile, pe: Pick<PlannedExercise, 'exId' | 'main'>): boolean =>
  p.experience === 'beginner' || !!p.maxSkip?.[pe.exId] || (pe.main && p.signup?.v === 3)

export const TAG_LABEL: Record<Tag, string> = {
  up: 'Load up', hold: 'Hold', reps: 'Add reps', down: 'Step back', calibrate: 'First time', start: 'Start', deload: 'Deload', return: 'Comeback', protect: 'Protect', primer: 'Primer',
}
/** The chip a move shows: a hold (plank, side plank, a timed carry) adds seconds, never reps (founder 2026-12-12). */
export const tagLabel = (tag: Tag, ex: { loadType: string }) => (tag === 'reps' && ex.loadType === 'time' ? 'Add time' : TAG_LABEL[tag])
