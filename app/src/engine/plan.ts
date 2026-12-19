// Plan engine. Every rule here is a default suggestion that Diogo validates.
import { alternatives, available, byId, candidatesFor, pickFor, SETUP_EQUIPMENT, type EquipmentSetup, type Exercise, type Pattern } from '../data/exercises'
import { addDays, DAY_LONG, dateOf, fmtDur, fmtShort, iso, lc, parseIso, weekday, weekIndexOf } from './dates'
import { activePain, BRIDGE, comeback, daysBetween, easeUntil, intervalTune, newBaby, olderOf, PAIN_EASE, PAIN_EASE_RUN, painTrack, pregnantOf, type ZonePain, learnedEasyPace, raceLabelOf, RACE_LONG_BONUS, RACE_LONG_CAP, RACE_TRAINS, raceDay, refDate, RUN_STRESS, stressOf, TARGET_LABEL, TARGET_TRAINS, WALK_STAGES, walkBridge, walkRunSec, walkStage, weeksToRace, zoneLabel, type Comeback, easyOnly, fatigue, fatigueDue, firstQualityBack, sickPaused, STILL_TIRED, tiredCheckIn } from './coach'
import { zones } from './hr'
import { hardRoom, qGoal, qSpec, RACE_K, RACE_Q, repWorkSec, ROTATION, type QKind, type QSpec } from './quality'
import { AWAY_BACK, KIT_TEXT, awayDays, awayOn, awayProfile, awayRange, awaySetup, awayWeekLine, backFrom } from './away'
import { applyDays, applyEdit, editOf, editSwaps, hasEdit } from './edits'
import { distUnitOf, gridOf, loadUnitOf, pacePer, unitsOf } from './units'
import { EFFORT, loadCap, weekLoad } from './load'
import { isPrimer, jointWarmupSec, painExtraAt, painZones, rampKind, warmupOf } from './warmup'
import { backStep, suggest } from './progress'
import type { BodyZone, CoachNote, FocusTarget, Log, PlannedExercise, PlannedSession, Priority, Profile, RaceKind, RunLog, RunPlan, RunStep, SessionId, WeekOverride } from './types'

// ---------- Goal change (v1.8): which settings shape week w ----------
/** The profile that shapes week w. A goal change made in Profile (engine/retarget.ts) starts at Profile.retarget.from:
 *  earlier weeks keep the settings they were planned with, so this week does not change under the member's feet.
 *  Screens that read p.days or sessionsFor(p) for a given week pass planFor(p, w). */
export function planFor(p: Profile, w: number): Profile {
  const r = p.retarget
  if (!r || w >= r.from) return p
  const b = r.before
  // custom (v1.8 Programs): a record saved before it has none, and neither did the plan then
  return { ...p, mode: b.mode, days: b.days, priority: b.priority ?? undefined, race: b.race, target: b.target ?? undefined, custom: b.custom }
}

/** A week that does not count as a ramp step: a deload, the race week, the taper week or the week after the race. */
export const rampOdd = (p: Profile, w: number) => deloadWeek(p, w) || [0, 1, -1].includes(weeksToRace(p, w) ?? 9)

/** The ramp after a goal change: week w's cap on weekly run minutes or hard sets, null outside the ramp.
 *  k: 0-based ramp step, counted over build weeks only: a deload, taper, race or after-race week keeps the cap of the
 *  step it falls on and uses no step. cap = ref x rate^(k+1), so the full plan is reached the week after the last step. */
export function rampCap(p: Profile, w: number, kind: 'run' | 'sets'): { cap: number; k: number; weeks: number; ref: number; rate: number } | null {
  const r = p.retarget
  const x = r?.[kind]
  if (!x || !r || w < r.from) return null
  let k = 0
  for (let v = r.from; v < w && k < x.weeks; v++) if (!rampOdd(p, v)) k++
  if (k >= x.weeks) return null
  return { cap: Math.round(x.ref * x.rate ** (k + 1)), k, weeks: x.weeks, ref: x.ref, rate: x.rate }
}
const pct = (rate: number) => Math.round((rate - 1) * 100)

/** Blocks: 3 build weeks + 1 easy (deload) week, the letters' "every 4th week" (hybridman.app/letters/lifting-and-running-same-week).
 *  Members from before v1.8 beta 12 ran 5-week blocks (4 + 1): they keep them until their next block starts
 *  (Profile.block4, set once by store.tsx migrateBlocks), so no block is cut short. */
export const BLOCK_LEN = 4
const OLD_LEN = 5
type BlockP = Pick<Profile, 'block4' | 'planFrom'>

/** Where week w sits: n the 0-based block, k the 0-based week in it, len the block's length, start its first week. */
export function blockPos(p: BlockP, w: number): { n: number; k: number; len: number; start: number } {
  // A first session moved to a later week (founder 2026-12-12, "Start another day"): block 1 starts that week, so a
  // 3-week delay keeps every block whole, its deload in week 4. The empty weeks before it read as week 1, never a deload.
  const f = p.planFrom ?? 0
  if (f > 0) { const r = w - f; if (r < 0) return { n: 0, k: 0, len: BLOCK_LEN, start: f }; const k = r % BLOCK_LEN; return { n: Math.floor(r / BLOCK_LEN), k, len: BLOCK_LEN, start: w - k } }
  const a = p.block4 ?? 0 // a new member (or a draft profile): 4-week blocks from week 0
  if (w < a) { const k = ((w % OLD_LEN) + OLD_LEN) % OLD_LEN; return { n: Math.floor(w / OLD_LEN), k, len: OLD_LEN, start: w - k } }
  const k = (((w - a) % BLOCK_LEN) + BLOCK_LEN) % BLOCK_LEN
  return { n: Math.round(a / OLD_LEN) + Math.floor((w - a) / BLOCK_LEN), k, len: BLOCK_LEN, start: w - k }
}
export const blockWeek = (p: BlockP, w: number) => blockPos(p, w).k
export const blockLen = (p: BlockP, w: number) => blockPos(p, w).len
export const blockNum = (p: BlockP, w: number) => blockPos(p, w).n
export const isDeload = (p: BlockP, w: number) => { if (w < (p.planFrom ?? 0)) return false; const b = blockPos(p, w); return b.k === b.len - 1 }
/** The 0-based week the 4-week blocks start for a member whose profile predates them: the first week of her next
 *  5-week block (this week, when it is one). */
export const block4From = (cur: number) => Math.ceil(Math.max(0, cur) / OLD_LEN) * OLD_LEN
/** Build step of week w, 0 to 3, for the per-week tables (run minutes, interval shapes). A 4-week block's 3 build
 *  weeks use steps 0, 1, 2. A deload week reads its block's last build step. */
const buildStep = (p: BlockP, w: number) => { const b = blockPos(p, w); return Math.min(b.k, b.len - 2) }

/** Deload weeks: week 4 of a 4-week block when needed (deloadNeedDue) or after 8 weeks of loading, every 5th week in an
 *  older 5-week block, every 4th from 60 and in pregnancy, or brought forward by the fatigue check.
 *  A calendar deload that falls 1 or 2 weeks after an early one is skipped. So is one on the taper week, the race
 *  week or the week after (weeksToRace 1, 0, -1): the taper wins, cuts never stack. A deload 2 weeks out is kept:
 *  it keeps speed work, so it works as week 1 of a 2-week taper (Bosquet 2007, Wang 2023). */
export function deloadWeek(p: Profile, w: number): boolean {
  const ds = p.deloads ?? []
  if (ds.some((d) => d.w === w)) return true
  // Founder, Dec 18, 2026: an early deload that fired with 2 planned sessions or fewer left in its week was too short to
  // count. Next week's calendar deload stays, so the block still gets a full easy week.
  if (!isDeload(p, w) || ds.some((d) => d.w === w - 2 || (d.w === w - 1 && !lateDeload(d)))) return false
  const wtr = weeksToRace(p, w)
  if (wtr != null && wtr >= -1 && wtr <= 1) return false
  if (!adaptiveDeload(p, w) || targetWeek(p) === w) return true
  // Founder, Dec 19, 2026: a deload every 4 to 8 weeks, when needed. The taper, race week and recovery weeks count as
  // one, so the count starts again after them; a need signal runs it at 4 weeks; 8 weeks of loading run it anyway.
  if ([1, 2, 3].some((i) => w - i >= 0 && raceLight(p, w - i))) return false
  if ((p.deloadNeed ?? []).some((d) => d.w === w)) return true
  return loadingWeeks(p, w) >= DELOAD_MAX - 1
}

/** Founder, Dec 19, 2026: 8 weeks at most between 2 deloads (taper, race and recovery weeks count as deloads). */
export const DELOAD_MAX = 8
/** The calendar deload adapts in 4-week blocks, except from 60 and in pregnancy: there it stays every 4 weeks. */
const adaptiveDeload = (p: Profile, w: number) => blockLen(p, w) === BLOCK_LEN && !olderOf(p) && !pregnantOf(p)
/** A taper, race or recovery week: it counts as a deload. */
const raceLight = (p: Profile, k: number) => { const t = weeksToRace(p, k); return (t != null && t >= -1 && t <= 1) || afterRace(p, k) != null }
/** Loading weeks right before week w, back to the last deload, taper, race or recovery week (or the plan's start). */
function loadingWeeks(p: Profile, w: number): number {
  const from = p.planFrom ?? 0
  let n = 0
  for (let k = w - 1; k >= from; k--) { if (deloadWeek(p, k) || raceLight(p, k)) break; n++ }
  return n
}

/** Founder, Dec 19, 2026 (the calendar deload when needed): run at the start of a calendar deload week, before its first
 *  session. A need signal in the 2 weeks before saves the deload for week w; without one the week stays a normal week
 *  (until 8 weeks of loading, deloadWeek). Signals: a main move whose estimated max went down 2 sessions in a row, a move
 *  that felt 1 point harder at the same weight, or 2 tired or sore check-ins in the last 7 days. */
export function deloadNeedDue(p: Profile, w: number, logs: Log[]): { w: number; why: string } | null {
  if (!isDeload(p, w) || !adaptiveDeload(p, w) || deloadWeek(p, w) || logs.some((l) => l.week === w)) return null
  if (!deloadWeek({ ...p, deloadNeed: [...(p.deloadNeed ?? []), { w, why: '' }] }, w)) return null // a race window: no deload
  const why = deloadSignals(p, logs, iso(dateOf(p.startDate, w, 0)))
  return why ? { w, why } : null
}

/** The need signals before `monday` (ISO), as one line, or null. Deload and race-lighter weeks are left out. */
export function deloadSignals(p: Profile, logs: Log[], monday: string): string | null {
  const back = (n: number) => iso(addDays(parseIso(monday), -n))
  const tired = new Set(logs.filter((l) => tiredCheckIn(l) && l.date < monday && l.date >= back(7)).map((l) => l.date)).size
  if (tired >= 2) return `${tired} tired or sore check-ins last week`
  const by = new Map<string, { date: string; e: number; top: number; reps: number; rpe: number }[]>()
  for (const l of logs) {
    if (l.type !== 'strength' || l.date >= monday || l.date < back(28) || deloadWeek(p, l.week)) continue
    for (const x of l.exercises) {
      const sets = x.sets.filter((s) => s.done !== false && s.w > 0 && s.r > 0)
      if (!sets.length || raceLighter(p, l.week, x.exId)) continue
      const e = Math.max(...sets.map((s) => s.w * (1 + (s.r + Math.max(0, 10 - x.rpe)) / 30)))
      by.set(x.exId, [...(by.get(x.exId) ?? []), { date: l.date, e, top: Math.max(...sets.map((s) => s.w)), reps: Math.min(...sets.map((s) => s.r)), rpe: x.rpe }])
    }
  }
  for (const [exId, hs0] of by) {
    const hs = hs0.sort((a, b) => a.date.localeCompare(b.date))
    const [a, b, c] = hs.slice(-3)
    if (!c && !b) continue
    const last = c ?? b, prev = c ? b : a
    if (last.date < back(14)) continue
    const name = byId(exId).name
    // Dec 19, 2026 (responder audit): 1 bad day is noise. Down 2 sessions in a row means 1% each and 3% in all; harder at
    // the same weight means no more reps than last time (1 rep more at the same weight is 1 RPE more by itself)
    if (c && c.e < b.e * 0.99 && b.e < a.e * 0.99 && c.e < a.e * 0.97) return `${name} went down 2 sessions in a row`
    if (last.top === prev.top && last.reps <= prev.reps && last.rpe >= prev.rpe + 1) return `${name} felt harder at the same weight`
  }
  return null
}
/** Planned sessions left in the week at most, when the fatigue check fires, for the early deload to leave next week's
 *  calendar deload in place (founder, Dec 18, 2026). */
export const LATE_DELOAD_LEFT = 2
const lateDeload = (d: { left?: number }) => d.left != null && d.left <= LATE_DELOAD_LEFT
export const earlyDeload = (p: Profile, w: number) => (p.deloads ?? []).find((d) => d.w === w) ?? null

/** The fatigue check (CHG-06), run when Today opens and after each new log: the early deload to save, or null.
 *  Not in week 1, not when this week or one of the 2 before is a deload, not in a comeback, not around a race.
 *  left: planned sessions still to do this week; 2 or fewer keeps next week's calendar deload (deloadWeek). */
export function fatigueDeload(p: Profile, w: number, logs: Log[], today: string, left: number): { w: number; why: string; at: string; left: number } | null {
  if (w < 1 || deloadWeek(p, w) || deloadWeek(p, w - 1) || deloadWeek(p, w - 2) || comeback(p, logs, w, parseIso(today))) return null
  const wtr = weeksToRace(p, w)
  if (wtr != null && wtr >= -1 && wtr <= 1) return null
  const f = fatigue(logs, today)
  return fatigueDue(f) ? { w, why: f.reasons.join(', '), at: today, left } : null
}

/** "Still tired" (CHG-16), run when Today opens and after each new log. Founder, Dec 18, 2026: one tired day only
 *  lightens that session; tiredness that lasts gets a 7-day easy stretch and a word on sleep.
 *  Fires on 4 tired or sore check-ins on different days within 14 days, or 2 in the week right after a deload week.
 *  Only check-ins after the last time it fired count, so the same streak never fires twice. */
export function stillTiredDue(p: Profile, logs: Log[], today: string): { n: number; why: 'streak' | 'deload' } | null {
  const after = p.stillTired?.on ?? ''
  const days = [...new Set(logs.filter((l) => tiredCheckIn(l) && l.date > after && l.date <= today).map((l) => l.date))]
  const from = iso(addDays(parseIso(today), -STILL_TIRED.days))
  const n = days.filter((d) => d > from).length
  if (n >= STILL_TIRED.n) return { n, why: 'streak' }
  const cw = weekIndexOf(p.startDate, parseIso(today))
  if (cw >= 1 && deloadWeek(p, cw - 1) && !deloadWeek(p, cw)) {
    const mon = iso(dateOf(p.startDate, cw, 0))
    const k = days.filter((d) => d >= mon).length
    if (k >= STILL_TIRED.afterDeload) return { n: k, why: 'deload' }
  }
  return null
}

/** Deload v2 (v1.8 beta 6): every number of the deload week in one place, for Diogo to tune.
 *  Lifting: half the sets (2 at least), accessories out. Planned deload: same loads as the last build week, same work
 *  reps, 3 or more reps left. Early deload (fatigue): 80% loads never under the empty bar, 4 or more reps left.
 *  Running: same runs, 35% shorter (25% when the build week runs under lowRunMin), 40% shorter and easy only when the
 *  fatigue check brings the deload forward. Floors: easy 20 min, long 30 min. Sources: docs/coaching-engine.md.
 *  Founder, Dec 18, 2026: the planned deload follows the letter lifting-and-running-same-week, "cut your volume in half.
 *  Keep the same weights." The early deload keeps its 80% loads: fatigue already decided it. */
export const DELOAD = {
  sets: 0.5, load: 1, rir: 3, loadEarly: 0.8, bwReps: 0.6, rirEarly: 4,
  run: 0.65, runLow: 0.75, lowRunMin: 150, runEarly: 0.6, after: 0.9,
  walk: 0.75, easyMin: 20, longMin: 30, repM: 400, repsMin: 4, repsMax: 8,
} as const
/** 'planned': the last week of a block. 'early': brought forward by the fatigue check. null: a build week. */
export const deloadKind = (p: Profile, w: number): 'planned' | 'early' | null => (earlyDeload(p, w) ? 'early' : deloadWeek(p, w) ? 'planned' : null)

/** Blocks alternate for lifters past year 1: volume (6 to 8 reps) then strength (4 to 6 reps) on main lifts. */
export const blockKind = (p: Profile, w: number): 'volume' | 'strength' => (p.experience !== 'beginner' && blockNum(p, w) % 2 === 1 ? 'strength' : 'volume')

const priorityOf = (p: Profile): Priority => (p.mode === 'hybrid' ? p.priority ?? 'balanced' : 'strength')

/** Strength first with a race it trains for (founder, Dec 16, 2026): strength stays first, the endurance run grows for the
 *  race like in the balanced plan, and the 3 weeks before the taper (4 to 2 weeks out) leg moves drop 1 set (2 at least),
 *  so the legs arrive fresher for the race. Upper body is unchanged. A deload week keeps its own cut. */
export const LEG_PREP = { from: 4, to: 2 }
export function legPrep(p: Profile, w: number): boolean {
  if (p.mode !== 'hybrid' || priorityOf(p) !== 'strength' || deloadWeek(p, w)) return false
  const wtr = weeksToRace(p, w)
  return wtr != null && wtr >= LEG_PREP.to && wtr <= LEG_PREP.from
}

// ---------- After the race ----------
// Founder, Dec 18, 2026: recovery follows the distance, so a 5K and a marathon no longer get the same week after.
// 5K: the week after, runs 20% shorter, strides from day 3, quality from day 5, lifting normal.
// 10K: runs 40% shorter, no quality, lifting normal. Half marathon, HYROX, ATHX, DEKA: no leg session for 2 days,
// leg moves 1 set lighter the week after, then runs 20% shorter with threshold or sub-threshold work only. Marathon: no
// legs for 3 days, then runs 60%, 40% and 20% shorter over 3 weeks (easy only, strides only, sub-threshold only), leg
// moves 1 set lighter at 90% loads the week after.
/** q: the quality run of the week. none: an easy run. strides: an easy run with 4 strides. day5 (5K): an easy run, with
 *  4 strides from day 3, the planned quality from day 5. thr: threshold or sub-threshold only. sub: sub-threshold only. */
export type AfterQ = 'none' | 'strides' | 'day5' | 'thr' | 'sub'
export interface AfterRule { noLegs: number; legSet: boolean; load?: number; weeks: { run: number; q: AfterQ | null }[] }
export const AFTER_RACE: Record<'5k' | '10k' | 'half' | 'marathon', AfterRule> = {
  '5k': { noLegs: 0, legSet: false, weeks: [{ run: 0.8, q: 'day5' }] },
  '10k': { noLegs: 0, legSet: false, weeks: [{ run: 0.6, q: 'none' }] },
  half: { noLegs: 2, legSet: true, weeks: [{ run: 0.6, q: 'none' }, { run: 0.8, q: 'thr' }] },
  marathon: { noLegs: 3, legSet: true, load: 0.9, weeks: [{ run: 0.4, q: 'none' }, { run: 0.6, q: 'strides' }, { run: 0.8, q: 'sub' }] },
}
/** HYROX, ATHX and DEKA recover like a half marathon. A race off the 4 distances trains (and recovers) as its kind. */
const afterGroup = (k: RaceKind): keyof typeof AFTER_RACE => (k === '5k' || k === '10k' || k === 'marathon' ? k : 'half')
/** Week w's place after the race: k weeks after (1 = the week after), its rule and that week's run factor and quality.
 *  null outside the recovery weeks. */
export function afterRace(p: Profile, w: number): { k: number; n: number; rule: AfterRule; run: number; q: AfterQ | null } | null {
  const wtr = weeksToRace(p, w)
  if (wtr == null || wtr > -1 || !p.race) return null
  const rule = AFTER_RACE[afterGroup(p.race.kind)]
  const k = -wtr
  if (k > rule.weeks.length) return null
  return { k, n: rule.weeks.length, rule, ...rule.weeks[k - 1] }
}
/** A leg move lifted lighter in week w: the week after a marathon (its sets read as light, like a deload's). */
export const raceLighter = (p: Profile, w: number, exId: string) => { const ar = afterRace(p, w); return !!ar && ar.k === 1 && !!ar.rule.load && LOWER.includes(byId(exId).pattern) }
/** Days from the race to weekday d of week w (race day = 0). */
const daysAfterRace = (p: Profile, w: number, d: number) => { const wtr = weeksToRace(p, w) ?? 0; return -wtr * 7 + d - (raceDay(p) ?? 6) }

/** Lifting in maintenance: running leads (priority or race block). About a third less volume keeps strength. */
export function maintenance(p: Profile, w: number): boolean {
  if (p.mode !== 'hybrid') return false
  const pr = priorityOf(p)
  if (pr === 'run') return true
  const wtr = weeksToRace(p, w)
  return pr === 'balanced' && wtr != null && wtr >= 0 && wtr <= 8
}

type Focus = 'lower' | 'upper' | 'full' | 'run'
interface Meta { title: string; short: string; kind: 'strength' | 'run'; focus: Focus }

export const META: Record<SessionId, Meta> = {
  lower: { title: 'Lower body', short: 'Legs', kind: 'strength', focus: 'lower' },
  lower_b: { title: 'Lower body B', short: 'Legs B', kind: 'strength', focus: 'lower' },
  upper: { title: 'Upper body', short: 'Upper', kind: 'strength', focus: 'upper' },
  upper_b: { title: 'Upper body B', short: 'Upper B', kind: 'strength', focus: 'upper' },
  full_a: { title: 'Full body A', short: 'Full A', kind: 'strength', focus: 'full' },
  full_b: { title: 'Full body B', short: 'Full B', kind: 'strength', focus: 'full' },
  easy: { title: 'Easy run', short: 'Easy', kind: 'run', focus: 'run' },
  intervals: { title: 'Intervals', short: 'Intervals', kind: 'run', focus: 'run' },
  long: { title: 'Long run', short: 'Long', kind: 'run', focus: 'run' },
  easy_b: { title: 'Easy run', short: 'Easy', kind: 'run', focus: 'run' },
  easy_c: { title: 'Easy run', short: 'Easy', kind: 'run', focus: 'run' },
}
/** The 4th and 5th runs (founder, Dec 16, 2026): easy, added once she says yes (extraRunOffer). */
export const EXTRA_RUNS: SessionId[] = ['easy_b', 'easy_c']
export const isExtra = (id: SessionId) => id === 'easy_b' || id === 'easy_c'
export const EXTRA_MIN = 30 // an added run starts at 30 min easy, then grows with her load

// Founder, Dec 18, 2026 (reverses "2 days: no run" of Dec 13): a hybrid member on 2 days with a race (dated or planned)
// ends each full body with an easy run right after the lift. It starts at 20 min and grows under the run cap and guards.
/** A race is set: a dated race or a planned one ("No date yet") of a kind the plan trains for. */
const raceSet = (p: Profile) => { const k: RaceKind | undefined = p.race?.date ? p.race.kind : p.plannedRace; return !!k && RACE_TRAINS[k] }
/** 2 training days with a race, on the coach's split. */
export const liftRunsOn = (p: Profile) => p.mode === 'hybrid' && Math.min(6, Math.max(1, p.days.length)) === 2 && raceSet(p) && !customSessions(p)
const LIFT_RUN: Partial<Record<SessionId, SessionId>> = { easy: 'full_a', easy_b: 'full_b' }
export const LIFT_RUN_MIN = 20
/** The full body a run follows on 2 days with a race (easy after full A, easy_b after full B), else null. */
export const liftOf = (p: Profile, id: SessionId): SessionId | null => (liftRunsOn(p) ? LIFT_RUN[id] ?? null : null)
/** An added run (she said yes), not a run that follows a lift on 2 days. */
const added = (p: Profile, id: SessionId) => isExtra(id) && !liftOf(p, id)

/** primer: the jump primer, in hybrid running-first and balanced plans only (primerOn), shown first. hybrid: in hybrid
 *  mode only. keep: never rotates between blocks (MUS-08). Conditional slots stay last, so the other slot keys hold. */
interface Slot { pattern: Pattern; repMin: number; repMax: number; main?: boolean; prefer?: string[]; acc?: boolean; primer?: true; hybrid?: true; keep?: true }
// Founder, Dec 18, 2026: hybrid athletes get calves (single-leg calf raise in Full B and Lower B, any priority) and, in
// balanced and running-first plans, a 2-set jump primer that opens Full A and Lower (Støren 2008, Paavolainen 1999).
const CALF: Slot = { pattern: 'calf', repMin: 10, repMax: 15, prefer: ['single-leg-calf-raise'], hybrid: true, keep: true }
const PRIMER_SLOT: Slot = { pattern: 'plyo', repMin: 5, repMax: 5, primer: true }

const TEMPLATES: Partial<Record<SessionId, Slot[]>> = {
  lower: [
    { pattern: 'squat', repMin: 6, repMax: 8, main: true },
    { pattern: 'hinge', repMin: 8, repMax: 10 },
    { pattern: 'lunge', repMin: 10, repMax: 12 },
    { pattern: 'core', repMin: 30, repMax: 45 },
    PRIMER_SLOT,
  ],
  lower_b: [
    { pattern: 'hinge', repMin: 5, repMax: 7, main: true, prefer: ['deadlift', 'db-rdl'] },
    { pattern: 'squat', repMin: 8, repMax: 10, prefer: ['leg-press', 'hack-squat', 'goblet-squat', 'back-squat'] },
    { pattern: 'lunge', repMin: 8, repMax: 10, prefer: ['bulgarian', 'db-lunge', 'reverse-lunge'] },
    { pattern: 'core', repMin: 8, repMax: 12, prefer: ['hanging-knee', 'plank'] },
    CALF,
  ],
  upper: [
    { pattern: 'hpush', repMin: 6, repMax: 8, main: true },
    { pattern: 'hpull', repMin: 8, repMax: 10 },
    { pattern: 'vpush', repMin: 8, repMax: 10 },
    { pattern: 'vpull', repMin: 8, repMax: 10 },
    { pattern: 'raise', repMin: 12, repMax: 15, acc: true },
  ],
  upper_b: [
    { pattern: 'vpush', repMin: 6, repMax: 8, main: true },
    { pattern: 'vpull', repMin: 8, repMax: 10, prefer: ['lat-pulldown', 'pull-up', 'db-pullover'] },
    { pattern: 'hpush', repMin: 8, repMax: 12, prefer: ['db-bench', 'incline-db-press', 'push-up', 'bench'] },
    { pattern: 'hpull', repMin: 10, repMax: 12, prefer: ['cable-row', 'machine-row', 'db-row', 'barbell-row'] },
    { pattern: 'biceps', repMin: 10, repMax: 12, acc: true },
    { pattern: 'triceps', repMin: 10, repMax: 12, acc: true },
  ],
  full_a: [
    { pattern: 'squat', repMin: 6, repMax: 8, main: true },
    { pattern: 'hpush', repMin: 6, repMax: 8 },
    { pattern: 'hpull', repMin: 8, repMax: 10 },
    { pattern: 'core', repMin: 30, repMax: 45 },
    PRIMER_SLOT,
  ],
  full_b: [
    { pattern: 'hinge', repMin: 6, repMax: 8, main: true },
    { pattern: 'vpush', repMin: 8, repMax: 10 },
    { pattern: 'vpull', repMin: 8, repMax: 10 },
    { pattern: 'lunge', repMin: 10, repMax: 12 },
    CALF,
  ],
}

// Rep ranges for bodyweight and timed moves
const OWN_RANGE: Record<string, [number, number]> = {
  'pull-up': [5, 10], 'push-up': [10, 20], 'reverse-lunge': [10, 14], 'hanging-knee': [8, 15], plank: [30, 60], 'row-erg': [240, 480],
  // bodyweight weeks (engine/away.ts): the single-leg RDL counts each leg
  'air-squat': [15, 25], 'single-leg-rdl': [8, 12], 'pike-push-up': [6, 12], 'door-row': [10, 15], 'prone-pull': [10, 15],
  // Founder, Dec 18, 2026: the calf raise counts each leg; the primer is 5 squat jumps or 20 s of pogo hops a set
  'single-leg-calf-raise': [10, 15], 'squat-jump': [5, 5], 'pogo-hop': [20, 20],
}

// Hybrid split per priority. Running and lifting share one recovery budget: when one grows, the other holds.
export function sessionsFor(p: Profile): SessionId[] {
  const own = customSessions(p)
  if (own) return own
  const n = Math.min(6, Math.max(1, p.days.length))
  if (p.mode === 'strength') {
    const m: Record<number, SessionId[]> = {
      1: ['full_a'], 2: ['full_a', 'full_b'], 3: ['full_a', 'upper', 'full_b'],
      4: ['lower', 'upper', 'lower_b', 'upper_b'], 5: ['lower', 'upper', 'lower_b', 'upper_b', 'full_a'],
      6: ['lower', 'upper', 'lower_b', 'upper_b', 'full_a', 'full_b'],
    }
    return m[n]
  }
  // Founder, Dec 18, 2026: 2 days with a race, each full body ends with an easy run (liftOf). No added runs: no free day
  if (n === 2 && raceSet(p)) return ['full_a', 'full_b', 'easy', 'easy_b']
  const q: SessionId = p.experience === 'beginner' ? 'easy' : 'intervals'
  const m: Record<Priority, Record<number, SessionId[]>> = {
    // Founder rule (Dec 13, 2026): every muscle group at least twice a week, all year. 2 days: 2 full bodies, no run
    // (a 3rd day adds running), unless a race is set (above, Dec 18, 2026). The one exception is the maintenance phase
    // below (maintPhase).
    strength: {
      1: ['full_a'], 2: ['full_a', 'full_b'], 3: ['full_a', 'easy', 'full_b'],
      4: ['lower', 'upper', 'easy', 'full_b'], 5: ['lower', 'upper', 'lower_b', 'upper_b', 'easy'],
      6: ['lower', 'upper', 'lower_b', 'upper_b', 'easy', 'intervals'],
    },
    balanced: {
      1: ['full_a'], 2: ['full_a', 'full_b'], 3: ['full_a', q, 'full_b'],
      4: ['full_a', 'full_b', 'easy', 'intervals'], 5: ['full_a', 'full_b', 'easy', 'intervals', 'long'],
      6: ['full_a', 'full_b', 'upper', 'easy', 'intervals', 'long'],
    },
    run: {
      1: ['full_a'], 2: ['full_a', 'full_b'], 3: ['full_a', 'full_b', 'long'],
      // 4 days: a quality run and the long run (founder, Dec 16, 2026: 80/20 needs a quality run); beginners run easy
      4: ['full_a', 'full_b', q, 'long'], 5: ['full_a', 'easy', 'intervals', 'long', 'full_b'],
      6: ['full_a', 'easy', 'intervals', 'long', 'full_b', 'upper'],
    },
  }
  const ids = m[priorityOf(p)][n]
  // Her added runs (she said yes): running first and balanced only, never a beginner (her first runs stay as built)
  const ex = p.extraRuns && priorityOf(p) !== 'strength' && p.experience !== 'beginner' ? EXTRA_RUNS.slice(0, p.extraRuns.n) : []
  return ex.length ? [...ids, ...ex] : ids
}

/** Maintenance phase (founder, Dec 13, 2026): running first with a dated race, the 4 weeks up to it (race week included).
 *  Lifting drops to 1 full body a week to put the focus on the race. Never longer: 1 full body a week all year loses
 *  muscle. After the race, every muscle group is back to twice a week. */
export function maintPhase(p: Profile, w: number): boolean {
  if (p.mode !== 'hybrid' || priorityOf(p) !== 'run' || customSessions(p)) return false
  const wtr = weeksToRace(p, w)
  return wtr != null && wtr >= 0 && wtr <= 3
}
/** Week w's sessions: her split, with 1 full body only in the maintenance phase (the other lifting sessions leave). */
export function phaseSessions(p: Profile, w: number): SessionId[] {
  // Her added runs join from the week after her yes
  const ids = sessionsFor(p).filter((id) => !added(p, id) || (p.extraRuns != null && w >= (id === 'easy_c' ? p.extraRuns.from2 ?? p.extraRuns.from : p.extraRuns.from)))
  if (!maintPhase(p, w)) return ids
  const keep = ids.find((id) => META[id].focus === 'full')
  const runs = ids.filter((id) => META[id].kind === 'run')
  if (!keep) return ids
  return [keep, ...(runs.length ? runs : ['easy' as SessionId])]
}

// ---------- Build your own (v1.8 Programs, engine/programs.ts) ----------
// The member picks the session types, pins a session to a day and removes optional moves. The coach keeps everything
// else: loads, sets, rep ranges, deloads, run minutes and paces, the taper, pain swaps.

/** The session types she chose (Profile.custom.sessions), when valid: known ids, each once, runs only in hybrid mode.
 *  More sessions than training days: the most important ones stay (the missed-session order). null = the engine's split. */
export function customSessions(p: Profile): SessionId[] | null {
  const xs = p.custom?.sessions
  if (!Array.isArray(xs) || !xs.length) return null
  const ok = xs.filter((id, i) => Object.hasOwn(META, id) && xs.indexOf(id) === i && (p.mode === 'hybrid' || META[id].kind === 'strength'))
  if (!ok.length) return null
  const n = Math.min(6, Math.max(1, p.days.length))
  let out = ok.length <= n ? ok : keepFor(ok, n)
  // A saved list is never trusted past the recovery budget (review L6): the least important sessions go first
  const budget = recoveryBudget(p)
  while (out.length > 1 && weekCost(out) > budget) { const drop = [...out].sort((a, b) => PRIORITY.indexOf(b) - PRIORITY.indexOf(a))[0]; out = out.filter((x) => x !== drop) }
  return out
}

/** Pinned sessions of week ids (Profile.custom.pins), on days she trains, one session a day. */
export function pinsOf(p: Profile, ids: SessionId[] = sessionsFor(p)): Partial<Record<SessionId, number>> {
  const out: Partial<Record<SessionId, number>> = {}
  const used = new Set<number>()
  for (const id of ids) {
    const d = p.custom?.pins?.[id]
    if (typeof d === 'number' && p.days.includes(d) && !used.has(d)) { out[id] = d; used.add(d) }
  }
  return out
}

/** A move can be removed only when it is not a main lift: main lifts can be swapped, never removed. */
export const dropAllowed = (e: Pick<PlannedExercise, 'main' | 'focus'>) => !e.main && e.focus !== 'finisher'

/** Recovery cost of one session, our default to validate with Diogo: heavy legs and intervals 3, upper body and the long
 *  run 2, an easy run 1. */
export const SESSION_COST: Record<SessionId, number> = { lower: 3, lower_b: 3, full_a: 3, full_b: 3, intervals: 3, upper: 2, upper_b: 2, long: 2, easy: 1, easy_b: 1, easy_c: 1 }
export const weekCost = (ids: SessionId[]) => ids.reduce((a, id) => a + SESSION_COST[id], 0)

/** The recovery budget on n training days: the heaviest week the coach itself builds on n days at her level, across
 *  strength only and, for a hybrid member, her own priority (founder, Dec 16, 2026: running first on 4 days costs 11 with
 *  its quality run; the other priorities keep 10). A week she builds may add or change sessions up to it, never past it. */
export function recoveryBudget(p: Profile, n = p.days.length): number {
  const days = [0, 1, 2, 3, 4, 5, 6].slice(0, Math.min(6, Math.max(1, n)))
  const q = (x: Partial<Profile>): Profile => ({ ...p, ...x, days, custom: undefined })
  const opts = [q({ mode: 'strength' }), ...(p.mode === 'hybrid' ? [q({ mode: 'hybrid', priority: priorityOf(p) })] : [])]
  return Math.max(...opts.map((x) => weekCost(sessionsFor(x))))
}

/** A recovery rule a week breaks: legs 2 days in a row, upper body 2 days in a row, intervals the day after legs or the day before them (48 h
 *  between heavy legs and a hard run, both ways), legs the day after a long run. The week repeats, so Sunday is followed
 *  by Monday. Pins may break them: the screen warns in blue, never blocks, and the intervals become an easy run. */
export interface Clash { day: number; prev: SessionId; id: SessionId; rule: 'legs' | 'upper' | 'intervals' | 'hardLegs' | 'long' }
export function weekClashes(week: (SessionId | null)[]): Clash[] {
  const out: Clash[] = []
  for (let d = 0; d < 7; d++) {
    const prev = week[(d + 6) % 7], id = week[d]
    if (!prev || !id) continue
    if (legLoad(prev) && legLoad(id)) out.push({ day: d, prev, id, rule: 'legs' })
    else if (upperLoad(prev) && upperLoad(id)) out.push({ day: d, prev, id, rule: 'upper' })
    else if (legLoad(prev) && id === 'intervals') out.push({ day: d, prev, id, rule: 'intervals' })
    else if (prev === 'intervals' && legLoad(id)) out.push({ day: d, prev, id, rule: 'hardLegs' })
    else if (prev === 'long' && legLoad(id)) out.push({ day: d, prev, id, rule: 'long' })
  }
  return out
}

// ---------- Scheduling ----------
const legLoad = (id: SessionId | null) => !!id && (META[id].focus === 'lower' || META[id].focus === 'full')
/** Upper body work: Upper and Full body sessions. Founder rule (Dec 13, 2026): never the same muscle group 2 days in a row. */
const upperLoad = (id: SessionId | null) => !!id && (META[id].focus === 'upper' || META[id].focus === 'full')

function pairPenalty(a: SessionId | null, b: SessionId | null): number {
  if (!a || !b) return 0
  let p = 0
  // 48 h between heavy legs and a hard run, both ways (letters: lifting-and-running-same-week)
  if (legLoad(a) && b === 'intervals') p += 10 // no hard running the day after legs
  if (a === 'long' && legLoad(b)) p += 6 // no legs the day after a long run
  if (legLoad(a) && legLoad(b)) p += 8 // never legs two days in a row
  if (a === 'intervals' && legLoad(b)) p += 10 // no heavy legs the day after a hard run
  if ((a === 'intervals' && b === 'long') || (a === 'long' && b === 'intervals')) p += 5
  if (legLoad(a) && b === 'long') p += 3
  if (upperLoad(a) && upperLoad(b)) p += 8 // never the same muscle group two days in a row (founder, Dec 13, 2026)
  if (legLoad(a) && b === 'easy') p -= 1 // easy run after legs helps recovery
  return p
}

/** `after`: the session that follows Sunday when it is not this week's Monday (a short first week meets next week). */
function weekScore(week: (SessionId | null)[], after?: SessionId | null): number {
  let s = 0
  for (let d = 0; d < 7; d++) s += pairPenalty(week[d], d === 6 && after !== undefined ? after : week[(d + 1) % 7])
  week.forEach((id, d) => {
    if (id === 'long' && d >= 5) s -= 2 // long runs fit the weekend
    // 72 h over 48 h between 2 sessions of the same muscle group when the week allows it (founder, Dec 16, 2026):
    // Upper, Lower, Run, Upper, Lower, Run beats Lower, Upper, Lower on 6 days
    const two = week[(d + 2) % 7]
    if (legLoad(id) && legLoad(two)) s += 1
    if (upperLoad(id) && upperLoad(two)) s += 1
  })
  return s
}

function permutations<T>(arr: T[]): T[][] {
  if (arr.length <= 1) return [arr]
  const out: T[][] = []
  arr.forEach((x, i) => {
    for (const rest of permutations([...arr.slice(0, i), ...arr.slice(i + 1)])) out.push([x, ...rest])
  })
  return out
}

/** Place sessions on free days. `fixed` holds days already taken (done sessions). */
export function assign(ids: SessionId[], days: number[], fixed: (SessionId | null)[] = Array(7).fill(null), after?: SessionId | null): Partial<Record<SessionId, number>> {
  const free = [...days].sort((a, b) => a - b)
  const padded: (SessionId | null)[] = [...ids, ...Array(Math.max(0, free.length - ids.length)).fill(null)]
  let best: (SessionId | null)[] | null = null
  let bestScore = Infinity
  const seen = new Set<string>()
  for (const perm of permutations(padded)) {
    const sig = perm.join(',')
    if (seen.has(sig)) continue
    seen.add(sig)
    const week = [...fixed]
    perm.forEach((id, i) => { if (id) week[free[i]] = id })
    const sc = weekScore(week, after)
    if (sc < bestScore) { bestScore = sc; best = perm }
  }
  const out: Partial<Record<SessionId, number>> = {}
  best?.forEach((id, i) => { if (id) out[id] = free[i] })
  return out
}

// ---------- Explanations ----------
function why(id: SessionId, week: (SessionId | null)[], day: number): string {
  const prev = week[(day + 6) % 7]
  const next = week[(day + 1) % 7]
  const t = (x: SessionId) => lc(META[x].title)
  if (id === 'easy') {
    if (legLoad(prev)) return `Easy run the day after ${t(prev!)}: low effort keeps blood moving and helps your legs recover.`
    return 'Easy run: builds your aerobic base at a pace you can talk at, without taxing tomorrow.'
  }
  if (id === 'intervals') {
    if (!legLoad(prev)) return `Intervals on ${DAY_LONG[day]}: no leg session the day before, so your legs are fresh for hard running.`
    // Only a done session gets here: an intervals day to come next to heavy legs becomes an easy run (weekPlan, 48 h)
    return `Intervals on ${DAY_LONG[day]}, the day after ${t(prev!)}: the coach keeps 48 h between heavy legs and a hard run.`
  }
  if (id === 'long') {
    if (!legLoad(next)) return `Long run on ${DAY_LONG[day]}: no leg session the next day, so you recover fully.`
    return 'Long run before a leg day: keep it fully easy so the lift is not compromised.'
  }
  if (legLoad(id)) {
    if (next === 'easy') return `${META[id].title} on ${DAY_LONG[day]}, easy run the next day by design: light running speeds up leg recovery.`
    if (prev === 'intervals' || prev === 'long') return `${META[id].title} today: your hard run was yesterday, keep the first sets light until you feel warm.`
    if (!week.some((x) => x && META[x].kind === 'run')) {
      // Strength-only week: talk about leg recovery, never about runs
      let gap = 1
      while (gap < 7 && !legLoad(week[(day + 7 - gap) % 7])) gap++
      return gap < 7 && gap >= 2
        ? `${META[id].title} on ${DAY_LONG[day]}: ${gap} days after your last leg session, so your legs are recovered for heavy work.`
        : `${META[id].title} on ${DAY_LONG[day]}: your legs are rested and ready for heavy work.`
    }
    return `${META[id].title} on ${DAY_LONG[day]}: no hard run the day before, so your legs are fresh for heavy work.`
  }
  if (legLoad(prev)) return 'Upper body today: your legs rest from yesterday while you train push and pull.'
  return 'Upper body today: push and pull, with legs fully at rest.'
}

// ---------- Exercises ----------
// Body regions for pain swaps: if no move of the same pattern spares the zone, look in the same region.
const REGION: Pattern[][] = [['squat', 'hinge', 'lunge', 'quad', 'glute', 'calf'], ['hpush', 'vpush', 'fly', 'raise', 'triceps'], ['hpull', 'vpull', 'biceps'], ['core', 'conditioning']]

function painFree(ex: Exercise, eq: ReturnType<typeof eqOf>, pain: BodyZone[], used: Set<string>): Exercise | null {
  const ok = (e: Exercise) => available(e, eq) && !used.has(e.id) && !stressOf(e).some((z) => pain.includes(z))
  const same = alternatives(ex, eq).map((a) => a.ex).find(ok)
  if (same) return same
  const region = REGION.find((r) => r.includes(ex.pattern)) ?? []
  for (const pt of region) { const c = candidatesFor(pt, eq).find(ok); if (c) return c }
  return null
}
const eqOf = (setup: EquipmentSetup) => SETUP_EQUIPMENT[setup]

/** Accessory moves rotate between the 2 best options every block, main lifts stay so progress stays comparable. */
function choose(s: Slot, eq: ReturnType<typeof eqOf>, blk: number, gone?: Set<string>): Exercise {
  const all = candidatesFor(s.pattern, eq, s.prefer)
  // "Not in my gym" (Profile.notInGym) leaves those moves out, unless nothing else fits: a slot is never empty
  const kept = gone?.size ? all.filter((e) => !gone.has(e.id)) : all
  const c = kept.length ? kept : all
  if (!c.length) return pickFor(s.pattern, eq, s.prefer)
  if (s.main || s.keep || c.length < 2) return c[0]
  return c[blk % 2]
}

/** Sets per move: 4 on main lifts (3 for beginners), 3 on the rest. Maintenance: 3 and 2.
 *  A deload week halves the sets, rounded up, 2 at least, and replaces every other cut (no stacking).
 *  Comeback week 1 and the 2 race weeks each take 1 set off, 2 at least. */
function setsFor(p: Profile, w: number, main: boolean, comebackWeek1 = false): number {
  let sets = main ? (p.experience === 'beginner' ? 3 : 4) : 3
  if (maintenance(p, w)) sets = main ? 3 : 2
  if (deloadWeek(p, w)) return Math.max(2, Math.ceil(sets * DELOAD.sets))
  if (comebackWeek1) sets = Math.max(2, sets - 1)
  const wtr = weeksToRace(p, w)
  if (wtr === 0 || wtr === 1) sets = Math.max(2, sets - 1)
  return sets
}

/** Rep range of a weighted move: the slot's range. Main lifts drop 2 reps in a strength block (3 to 5 at least). */
function weightRange(p: Profile, w: number, s: Slot): [number, number] {
  return s.main && blockKind(p, w) === 'strength' ? [Math.max(3, s.repMin - 2), Math.max(5, s.repMax - 2)] : [s.repMin, s.repMax]
}

/** Founder, Dec 18, 2026: the jump primer (2 sets, 5 squat jumps or 20 s of pogo hops) opens Full A and Lower in
 *  balanced and running-first hybrid plans. Left out: run-walk, a beginner's first 4 weeks, deload weeks, a recent knee
 *  or ankle (Achilles, calf, shin) pain, the week after a half marathon, HYROX or marathon, and a pregnancy answered on the health screen (Profile.care, pregnantOf). */
export const PRIMER = { sets: 2, beginnerWeeks: 4, pain: ['knee', 'ankle'] as BodyZone[] }
export function primerOn(p: Profile, w: number, logs: Log[] = []): boolean {
  if (p.mode !== 'hybrid' || priorityOf(p) === 'strength' || pregnantOf(p)) return false
  if (walkStage(p, logs, refDate(p, w)) != null || deloadWeek(p, w)) return false
  // The week after a half marathon, HYROX or marathon: the legs recover, no jumps
  const ar = afterRace(p, w)
  if (ar?.k === 1 && ar.rule.legSet) return false
  if (p.experience === 'beginner' && w < (p.planFrom ?? 0) + PRIMER.beginnerWeeks) return false
  return !activePain(logs, refDate(p, w)).some((z) => PRIMER.pain.includes(z))
}

function baseExercises(p: Profile, id: SessionId, w: number, logs: Log[] = [], setup?: EquipmentSetup): PlannedExercise[] {
  const maint = maintenance(p, w)
  const deload = deloadWeek(p, w)
  const dEarly = deload && earlyDeload(p, w) != null
  // Founder, Dec 18, 2026: still tired, or back from sick: no load increase on easy-only days (CHG-16, SEC-16)
  const easy = easyOnly(p, refDate(p, w))
  // Accessories (acc slots, always last in a template, so the other slot keys hold) leave in maintenance and deload weeks.
  // The calf slot is hybrid only, the primer follows primerOn: both last too.
  const primer = (TEMPLATES[id] ?? []).some((s) => s.primer) && primerOn(p, w, logs)
  const slots = (TEMPLATES[id] ?? []).filter((s) => (!s.acc || (!maint && !deload && priorityOf(p) !== 'run')) && (!s.hybrid || p.mode === 'hybrid') && (!s.primer || primer))
  const eq = eqOf(setup ?? p.setup)
  const cb = comeback(p, logs, w)
  const ref = refDate(p, w)
  const track = painTrack(logs, ref)
  const pain = track.filter((t) => !t.end).map((t) => t.zone)
  // Founder, Dec 18, 2026: released zones, latest first. A move that loads one climbs back 90% then 100% (progress.ts)
  const freed = track.filter((t) => t.end).sort((a, b) => b.end!.localeCompare(a.end!))
  const wtr = weeksToRace(p, w)
  const ar = afterRace(p, w)
  const heavy = blockKind(p, w) === 'strength'
  const gone = new Set((p.notInGym ?? []).map((n) => n.exId)) // v1.8 beta 5: marked "Not in my gym" in a session
  const used = new Set<string>(gone) // pain swaps skip them too
  const drops = p.custom?.drops ?? []
  // Build your own: removed moves go, main lifts never (the slot index stays the template's, so keys hold)
  const out = slots.map((s, i) => ({ s, i })).filter(({ s, i }) => s.main || !drops.includes(`${id}.${i}`)).map(({ s, i }) => {
    const slot = `${id}.${i}`
    const swapped = p.swaps[slot] ? byId(p.swaps[slot]) : null
    let ex = swapped && available(swapped, eq) && !gone.has(swapped.id) ? swapped : choose(s, eq, blockNum(p, w), gone)
    let painSwap: PlannedExercise['painSwap']
    let painKeep: BodyZone | undefined
    const hit = stressOf(ex).find((z) => pain.includes(z))
    if (hit) {
      const alt = painFree(ex, eq, pain, used)
      if (alt) { painSwap = { from: ex.id, zone: hit }; ex = alt } else painKeep = hit
    }
    used.add(ex.id)
    const fz = !hit ? freed.find((t) => stressOf(ex).includes(t.zone)) : undefined
    const back = fz ? { zone: fz.zone, since: fz.since, end: fz.end!, ease: daysBetween(fz.end!, ref) <= PAIN_EASE } : undefined
    const range: [number, number] = ex.loadType === 'weight' ? weightRange(p, w, s) : OWN_RANGE[ex.id] ?? [8, 15]
    const leg = LOWER.includes(s.pattern) && !cb
    // Founder, Dec 18, 2026: the week after a half marathon, HYROX or marathon, leg moves drop 1 set (2 at least); after
    // a marathon they also lift 90% of the usual load
    const raceCut = leg && ar?.k === 1 && ar.rule.legSet
    const sets0 = setsFor(p, w, !!s.main, cb?.week === 0) - (legPrep(p, w) && leg ? 1 : 0)
    const sets = s.primer ? PRIMER.sets : raceCut ? Math.max(2, sets0 - 1) : sets0
    const rest = s.main ? (heavy ? 180 : 150) : ex.compound ? 120 : 60
    return {
      slot, exId: ex.id, sets, repMin: range[0], repMax: range[1], rest, main: !!s.main, deload, ...(dEarly ? { deloadEarly: true as const } : {}),
      ...(cb ? { ret: { factor: cb.strength, since: cb.since, week: cb.week, weeks: cb.weeks, gap: cb.gap } } : {}),
      ...(painSwap ? { painSwap } : {}), ...(painKeep ? { pain: painKeep } : {}),
      ...(back && backStep(p, logs, ex.id, back) ? { back } : {}),
      ...(easy ? { hold: 'easy' as const } : wtr === 0 || wtr === 1 ? { hold: 'race' as const } : {}),
      ...(raceCut && ar.rule.load && ex.loadType === 'weight' ? { lighter: ar.rule.load } : {}),
    }
  })
  // The primer opens the session, right after the joint warm-up (its slot key stays the template's last)
  const k = out.findIndex(isPrimer)
  return k > 0 ? [out[k], ...out.slice(0, k), ...out.slice(k + 1)] : out
}

// ---------- Focus: starred metrics ----------
// A member who follows a number wants to improve it. Starred metrics get a little more work,
// capped at 10% of the week's sets, so the plan keeps its balance.
const LOWER: Pattern[] = ['squat', 'hinge', 'lunge', 'quad', 'glute', 'calf']
export const FOCUS_MAX = 2
export const FOCUS_SHARE = 0.1

/** Focus bonuses pause when recovery comes first: deload, comeback, race weeks. */
export function focusActive(p: Profile, w: number, logs: Log[]): boolean {
  const wtr = weeksToRace(p, w)
  return focusList(p, w).length > 0 && !deloadWeek(p, w) && !comeback(p, logs, w) && wtr !== 0 && wtr !== 1 && wtr !== -1
}
const strengthIds = (p: Profile) => sessionsFor(p).filter((id) => META[id].kind === 'strength')

// ---------- Target: a goal with a date when there is no competition (v1.7) ----------
// A target reuses the focus rules above, so it adds no new rule: Lift heavier stars the main lift, Run faster the 5 km,
// Run longer the long run. Build muscle, Lose fat and Stay consistent change no training until Diogo sets their rules.
/** metricId of the focus a target adds (FocusTarget.metricId). */
export const TARGET_ID = 'target'

/** The lift a "Lift heavier" target trains: the main lift of the first strength session (the squat in every template). */
export function targetLift(p: Profile): string | null {
  const id = strengthIds(p)[0]
  return id ? baseExercises(p, id, 0).find((e) => e.main)?.exId ?? null : null
}

/** 0-based plan week of the target date (a deload week: makeTarget ends a target on one), or null. */
export const targetWeek = (p: Profile): number | null => (p.target ? weekIndexOf(p.startDate, parseIso(p.target.date)) : null)

/** The focus a target adds in week w, until its week. Lift heavier: its lift goes first with 1 extra set. Run faster
 *  (hybrid): intervals +1 rep. Run longer (hybrid): the long run, or the easy run without one, 10% longer. null otherwise. */
export function targetFocus(p: Profile, w: number): FocusTarget | null {
  const t = p.target
  if (!t || !TARGET_TRAINS[t.kind]) return null
  const tw = targetWeek(p)
  if (tw != null && w > tw) return null
  const label = TARGET_LABEL[t.kind]
  if (t.kind === 'heavier') { const ex = targetLift(p); return ex ? { metricId: TARGET_ID, label, kind: 'lift', exIds: [ex] } : null }
  if (p.mode !== 'hybrid') return null
  return { metricId: TARGET_ID, label, kind: 'run', run: t.kind === 'faster' ? 'speed' : 'endurance' }
}

/** Every focus that shapes week w: the target's first, then the metrics starred in Progress. One shared 10% budget. */
export function focusList(p: Profile, w: number): FocusTarget[] {
  const t = targetFocus(p, w)
  return t ? [t, ...(p.focus ?? [])] : p.focus ?? []
}

/** The note a focus leaves on a session: a target names its date, a starred metric says where it was starred. */
const focusNote = (p: Profile, f: FocusTarget, what: string): string => (f.metricId === TARGET_ID && p.target
  ? `Your target, ${lc(f.label)} by ${fmtShort(p.target.date)}: ${what}`
  : `Your focus, ${f.label}: ${what} You starred it in Progress.`)

/** The session that hosts a starred move missing from the plan: same body region, first in the week. */
export function focusHost(p: Profile, ex: Exercise): SessionId | null {
  const want = LOWER.includes(ex.pattern) ? 'lower' : ex.pattern === 'core' || ex.pattern === 'conditioning' ? null : 'upper'
  return strengthIds(p).find((id) => want == null || META[id].focus === want || META[id].focus === 'full') ?? null
}

export interface LiftBonus { first: string[]; finish: string[] }
export function liftBonuses(p: Profile, w: number, logs: Log[], setup?: EquipmentSetup): Partial<Record<SessionId, LiftBonus>> {
  const out: Partial<Record<SessionId, LiftBonus>> = {}
  const fl = focusList(p, w)
  if (!focusActive(p, w, logs) || !fl.some((f) => f.kind === 'lift')) return out
  const eq = eqOf(setup ?? p.setup)
  const pain = activePain(logs, refDate(p, w))
  const ids = strengthIds(p)
  const base = Object.fromEntries(ids.map((id) => [id, baseExercises(p, id, w, logs, setup)])) as Record<SessionId, PlannedExercise[]>
  let budget = Math.max(2, Math.round(ids.reduce((a, id) => a + base[id].reduce((b, e) => b + (isPrimer(e) ? 0 : e.sets), 0), 0) * FOCUS_SHARE)) // jumps are no hard sets
  const get = (id: SessionId) => (out[id] ??= { first: [], finish: [] })
  for (const f of fl) {
    if (f.kind !== 'lift') continue
    for (const exId of f.exIds) {
      const hosts = ids.filter((id) => base[id].some((e) => e.exId === exId))
      if (hosts.length) {
        for (const id of hosts) if (budget >= 1 && !get(id).first.includes(exId)) { get(id).first.push(exId); budget-- }
      } else {
        const ex = byId(exId), host = focusHost(p, ex)
        if (host && available(ex, eq) && !p.notInGym?.some((n) => n.exId === exId) && !stressOf(ex).some((z) => pain.includes(z)) && budget >= 2 && !get(host).finish.includes(exId)) { get(host).finish.push(exId); budget -= 2 }
      }
    }
  }
  return out
}

/** The exercises of session id in week w, with the ramp cut after a goal change (setCuts). */
export function plannedExercises(p0: Profile, id: SessionId, w: number, logs: Log[] = [], setup?: EquipmentSetup): PlannedExercise[] {
  const p = planFor(p0, w)
  const xs = rawExercises(p, id, w, logs, setup)
  const cut = META[id].kind === 'strength' ? setCuts(p, w, logs, setup) : null
  return cut ? xs.map((e) => (cut[e.slot] ? { ...e, sets: e.sets - cut[e.slot] } : e)) : xs
}

/** Ramp week after a goal change: the week's hard sets above the cap come off, 1 set at a time, accessories and the
 *  last moves first, main lifts last, never below 2 sets a move. Slot -> sets removed, null when nothing is cut. */
export function setCuts(p: Profile, w: number, logs: Log[] = [], setup?: EquipmentSetup): Record<string, number> | null {
  const c = rampCap(p, w, 'sets')
  if (!c) return null
  const all = strengthIds(p).map((id) => rawExercises(p, id, w, logs, setup).filter((e) => !isPrimer(e))) // the 2 primer sets are no hard sets
  let need = all.flat().reduce((a, e) => a + e.sets, 0) - c.cap
  if (need <= 0) return null
  const items = all.flatMap((xs, j) => xs.map((e, i) => ({ e, j, back: xs.length - 1 - i })))
  const out: Record<string, number> = {}
  for (const main of [false, true]) {
    const list = items.filter((it) => it.e.main === main).sort((a, b) => a.back - b.back || a.j - b.j)
    let moved = true
    while (need > 0 && moved) {
      moved = false
      for (const it of list) {
        if (need <= 0) break
        if (it.e.sets - (out[it.e.slot] ?? 0) > 2) { out[it.e.slot] = (out[it.e.slot] ?? 0) + 1; need--; moved = true }
      }
    }
  }
  return Object.keys(out).length ? out : null
}

function rawExercises(p: Profile, id: SessionId, w: number, logs: Log[] = [], setup?: EquipmentSetup): PlannedExercise[] {
  const base = baseExercises(p, id, w, logs, setup)
  const b = META[id].kind === 'strength' && focusList(p, w).length ? liftBonuses(p, w, logs, setup)[id] : undefined
  if (!b) return base
  let xs = [...base]
  for (const exId of [...b.first].reverse()) {
    const i = xs.findIndex((e) => e.exId === exId)
    if (i < 0) continue
    const rest = xs.filter((_, k) => k !== i), lead = rest[0] && isPrimer(rest[0]) ? 1 : 0 // the primer stays first
    xs = [...rest.slice(0, lead), { ...xs[i], sets: xs[i].sets + 1, focus: 'first' as const }, ...rest.slice(lead)]
  }
  b.finish.forEach((exId, k) => {
    const ex = byId(exId)
    const [repMin, repMax] = ex.loadType === 'weight' ? [6, 10] : OWN_RANGE[exId] ?? [8, 15]
    xs.push({ slot: `${id}.f${k}`, exId, sets: 2, repMin, repMax, rest: 90, main: false, focus: 'finisher' })
  })
  return xs
}

const runFocus = (p: Profile, w: number, logs: Log[]) => (focusActive(p, w, logs) ? focusList(p, w).find((f) => f.kind === 'run') : undefined) as Extract<FocusTarget, { kind: 'run' }> | undefined
/** The run that a starred endurance metric lengthens: the long run, or the easy run without one. */
export const enduranceRun = (p: Profile): SessionId => (sessionsFor(p).includes('long') ? 'long' : 'easy')

// ---------- Running ----------
const DEFAULT_PACE = 390 // 6:30 per km, used only to estimate distance when no 5 km time is known
const r5 = (x: number) => Math.max(10, Math.round(x / 5) * 5)
/** Down to 5 min: a deload cut never ends up smaller than its stated share (50 min x 0.75 is 35, not 40). */
const f5 = (x: number) => Math.max(10, Math.floor(x / 5) * 5)
const dur = (sec: number) => (sec < 60 ? `${sec} s` : sec % 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} min` : `${sec / 60} min`)

/** Single-run spike guard (Frandsen 2025, BJSM): 10% over the longest run of the last 30 days at most, 20 min floor. */
export const SPIKE = { k: 1.1, days: 30, floor: 20 } as const

// ---------- Her starting point (founder, Dec 16, 2026) ----------
/** Easy pace in s/km: her 5K pace + 27%, else 6:30. Turns km a week into minutes. */
const easyPaceOf = (p: Profile) => (p.fiveK ? (p.fiveK / 5) * 1.27 : DEFAULT_PACE)
/** The weekly run time she runs now, in minutes, from the guide's "How much do you run a week?". null: not answered. */
export const runStartMin = (p: Profile): number | null => (p.runWeek == null ? null : (p.runWeek * easyPaceOf(p)) / 60)
/** 10 km a week in her minutes: under it, the weekly cap allows +20% (Nielsen 2014: under 30% over 2 weeks), from it +10%. */
export const LOW_KM = 10
const lowMin = (p: Profile) => (LOW_KM * easyPaceOf(p)) / 60
// Founder, Dec 18, 2026 (SEC-09, SEC-10): pregnancy holds weekly running (+0%), 60 and over grows it +5% a week.
// Tendons and bones adapt slower with age; pregnancy is no time to build volume.
export const RUN_UP = { low: 1.2, high: 1.1, older: 1.05, pregnant: 1 } as const
export const runRate = (p: Profile, ref: number) => (pregnantOf(p) ? RUN_UP.pregnant : olderOf(p) ? RUN_UP.older : ref < lowMin(p) ? RUN_UP.low : RUN_UP.high)
/** A starting point under 10 km a week: the first block runs easy only, like a beginner's. */
export const lowStart = (p: Profile) => { const d = runStartMin(p); return d != null && d < lowMin(p) }
/** Experienced runners keep their volume: easy and long runs scale up to her starting point, 1.5 times the coach's
 *  table at most. The quality run counts 45 min. Priority and race caps still apply after. */
const VOL_MAX = 1.5
function volK(p: Profile): number {
  const d = runStartMin(p)
  if (d == null) return 1
  const beg = p.experience === 'beginner', pr = priorityOf(p)
  const t0 = sessionsFor(p).reduce((a, id) => {
    if (id === 'easy') return a + 30 - (beg ? 5 : 0) + (pr === 'run' ? 5 : 0)
    if (id === 'long') return a + 45 - (beg ? 10 : 0) + (pr === 'run' ? 10 : 0)
    return a + (id === 'intervals' ? 45 : 0)
  }, 0)
  return t0 ? Math.min(VOL_MAX, Math.max(1, d / t0)) : 1
}

/** Planned minutes of an easy or long run before any adjustment: block step, her starting point, priority, race build. */
export function baseMins(p: Profile, id: 'easy' | 'long', w: number): number {
  const bw = buildStep(p, w), blk = blockNum(p, Math.max(0, w)), beg = p.experience === 'beginner'
  const isLong = id === 'long'
  let m = isLong ? [45, 50, 55, 60][bw] + Math.min(blk * 5, 20) - (beg ? 10 : 0)
    : [30, 35, 35, 40][bw] + Math.min(blk * 5, 15) - (beg ? 5 : 0)
  const k = volK(p)
  if (k > 1) m = Math.min(isLong ? 120 : 60, r5(m * k))
  const pr = priorityOf(p)
  const wtr = weeksToRace(p, w)
  // The race build lands on the endurance run: the long run, or the easy run in a plan without one (balanced on 3 or 4
  // days, strength first), so a race always grows the running (founder check, Dec 16, 2026). Strength first: that run
  // leaves its 35-min cap during the build (founder, Dec 16, 2026: "on rajoute un peu de running").
  const build = (isLong || id === enduranceRun(p)) && !!p.race && wtr != null && wtr >= 2 && wtr <= 10
  if (pr === 'strength' && !build) m = isLong ? Math.min(60, r5(m * 0.85)) : Math.min(35, m - 5)
  if (pr === 'run') m += isLong ? 10 : 5
  if (build && p.race && wtr != null) {
    const ramp = Math.min(1, (11 - wtr) / 6) // the endurance run grows as the race gets closer
    // The race cap only bounds the bonus: it never cuts a run below its own plan (a 5K in block 4 keeps its 70 min)
    m = Math.max(m, Math.min(RACE_LONG_CAP[p.race.kind], m + Math.round((RACE_LONG_BONUS[p.race.kind] * ramp) / 5) * 5)) // 5 km: no bonus; r5's 10-min floor would add 10
  }
  return m
}

/** Planned minutes of a run after the lift on 2 days with a race (founder, Dec 18, 2026): the easy run of the table less
 *  10 min, 20 at least. It starts at 20 and grows with the blocks and the race build, under the run cap and guards. */
export const liftRunMins = (p: Profile, w: number) => Math.max(LIFT_RUN_MIN, baseMins(p, 'easy', w) - 10)

/** scale: easy and long run time (weekly caps). reps and repsWhy: interval reps, the goal-change ramp only.
 *  easy: intervals become an easy run of `max` minutes at most, for the reason `why` (48 h from heavy legs, weekPlan).
 *  easyMin: the week's other runs as really planned (grown, added, capped), the quality run's 80/20 room (weekPlan). */
export interface RunOpts { scale?: number; scaleWhy?: string; grow?: number; extra?: true; reps?: number; repsWhy?: string; easy?: { why: string; max: number }; easyMin?: number
  /** day: the run's weekday this week (weekPlan), read by the 5K's week after (quality from day 5). lift: a run right
   *  after a full body on 2 days with a race. max: an easy run before legs on a shared day, 30 min at most. */
  day?: number; lift?: true; max?: number }

/** A quality run every week (letters: zone-2-vs-intervals, "Keep 1 hard session"; founder, Dec 16, 2026: 80/20 counted
 *  in time, quality.ts). Beginners run easy only in their first block (letter: "New to running? Easy runs only for 4
 *  weeks"): an easy run with 4 strides. The taper and race weeks keep theirs: they sharpen for the race. */
export function hardWeek(p: Profile, w: number): boolean {
  const wtr = weeksToRace(p, w)
  if (wtr === 0 || wtr === 1) return true
  return !((p.experience === 'beginner' || lowStart(p)) && blockNum(p, Math.max(0, w)) === 0)
}

/** One run of week w. After a goal change, a ramp week scales every run so the week stays under its cap (runRamp). */
export function runPlan(p0: Profile, id: SessionId, w: number, logs: Log[] = [], o: RunOpts = {}): RunPlan {
  const p = planFor(p0, w)
  const r = runRamp(p, w, logs)
  if (!r) return rawRunPlan(p, id, w, logs, o)
  // Intervals cut reps; intervals that become an easy run (hardWeek, 48 h) are scaled like one
  if (id === 'intervals') return rawRunPlan(p, id, w, logs, { ...o, reps: r.scale, repsWhy: r.why, scale: Math.max(0.4, (o.scale ?? 1) * r.scale), scaleWhy: r.why })
  const scale = Math.max(0.4, (o.scale ?? 1) * r.scale)
  return rawRunPlan(p, id, w, logs, { ...o, scale, scaleWhy: o.scale && o.scale < 1 && o.scaleWhy ? `${r.why} ${o.scaleWhy}` : r.why })
}

/** Ramp week after a goal change: the factor that brings the week's runs under the cap. Warm-up and cool-down jogs of
 *  intervals (20 min) stay whole. 0.5 at least, as a comeback restarts running. null without a cap, or in run-walk. */
export function runRamp(p: Profile, w: number, logs: Log[] = []): { scale: number; cap: number; why: string } | null {
  const c = rampCap(p, w, 'run')
  if (!c || walkStage(p, logs, refDate(p, w)) != null) return null
  const runs = sessionsFor(p).filter((id) => META[id].kind === 'run').map((id) => rawRunPlan(p, id, w, logs))
  const total = runs.reduce((a, x) => a + x.totalMin, 0)
  const fixed = runs.filter((x) => x.type === 'intervals').length * 20
  if (total <= c.cap) return null
  const scale = Math.max(0.5, Math.min(1, (c.cap - fixed) / Math.max(1, total - fixed)))
  return { scale, cap: c.cap, why: `New plan, ramp week ${c.k + 1} of ${c.weeks}: about ${fmtDur(c.cap, 5)} of running this week, up ${pct(c.rate)}% a week until your full plan. Sudden jumps in running are the top cause of running injuries.` }
}

function rawRunPlan(p: Profile, id: SessionId, w: number, logs: Log[] = [], o: RunOpts = {}): RunPlan {
  const ref = refDate(p, w)
  const stage = walkStage(p, logs, ref)
  const deload = deloadWeek(p, w)
  const track = painTrack(logs, ref).filter((t) => RUN_STRESS.includes(t.zone))
  const pain = track.filter((t) => !t.end).map((t) => t.zone)
  // Founder, Dec 18, 2026 (SEC-05): a knee, ankle or hip that just cleared runs its 7-day step before the full plan
  const ease = pain.length ? undefined : track.find((t) => t.end && daysBetween(t.end, ref) <= PAIN_EASE)
  if (stage != null) return walkPlan(id, stage, deload, pain[0], ease, newBaby(p, ref))
  const notes: CoachNote[] = []
  const early = deload && earlyDeload(p, w) != null
  const cb = comeback(p, logs, w)
  const easy = easyOnly(p, refDate(p, w))
  const wtr = weeksToRace(p, w)
  const care = (r: RunPlan) => (pregnantOf(p) ? controlled(r) : r)
  const ar = afterRace(p, w)
  const bridge = walkBridge(p, logs, w)
  let type: 'easy' | 'long' | 'intervals' = id === 'long' ? 'long' : id === 'intervals' ? 'intervals' : 'easy'
  let strides = false
  if (type === 'intervals') {
    // Founder, Dec 18, 2026: the 5K's week after brings strides back on day 3 and the quality run on day 5
    const day5 = ar?.q === 'day5' ? daysAfterRace(p, w, o.day ?? baseAssign(p, w)[id] ?? 6) : null
    if (cb?.noIntervals) { type = 'easy'; notes.push({ k: 'return', text: `Comeback week ${cb.week + 1}: intervals become an easy run. Speed work returns once your legs are used to running again.` }) }
    else if (pain.length) { type = 'easy'; notes.push({ k: 'pain', text: `Your ${zoneLabel(pain[0])} hurt recently: intervals become an easy run. Fast running loads joints and tendons the most.` }) }
    else if (ar?.q === 'none') { type = 'easy'; notes.push({ k: 'race', text: 'Week after your race: no intervals. Easy running only while your body recovers.' }) }
    else if (ar?.q === 'strides') { type = 'easy'; strides = true; notes.push({ k: 'race', text: `${ar.k} weeks after your race: an easy run with 4 short strides. Quality returns next week.` }) }
    else if (day5 != null && day5 < 5) { type = 'easy'; strides = day5 >= 3; notes.push({ k: 'race', text: day5 >= 3 ? `Day ${day5} after your race: an easy run with 4 short strides. Quality returns from day 5.` : `Day ${day5} after your race: an easy run. Strides return on day 3, quality on day 5.` }) }
    // Founder, Dec 18, 2026: the 4 weeks after run-walk run easy with strides, whatever her lifting level
    else if (bridge != null) { type = 'easy'; strides = true; notes.push({ k: 'walk', text: `Week ${bridge} of ${BRIDGE.weeks} after run-walk: an easy run with 4 short strides. Your legs get used to running non-stop before the first quality run.` }) }
    // Founder, Dec 18, 2026: still tired, or back from sick: easy runs only, even in the 2 weeks after a deload
    else if (easy) { type = 'easy'; notes.push({ k: 'hold', text: easyWhy(easy, 'Intervals become an easy run') }) }
    // Deload brought forward by fatigue: easy only, 4 strides keep the feel of speed (Pfitzinger, Nuuttila 2022)
    else if (early) { type = 'easy'; strides = true; notes.push({ k: 'deload', text: 'Intervals become an easy run with 4 short strides at the end. Speed work returns next week.' }) }
    else if (o.easy) { type = 'easy'; notes.push({ k: 'mix', text: o.easy.why }) }
    else if (!hardWeek(p, w)) { type = 'easy'; strides = true; notes.push({ k: 'mix', text: 'Your first block: easy runs with 4 short strides. Your legs get used to running before the first quality run.' }) }
  }
  const rf = runFocus(p, w, logs)
  if (type === 'intervals' && stationsWeek(p, w)) return care(stationsPlan(p, w, o, ease))
  if (type === 'intervals') {
    const q = intervalsPlan(p, w, logs, deload, wtr, notes, rf?.run === 'speed' ? rf : undefined, o, ease)
    if (q) return care(q)
    // 80/20 leaves no room for a useful quality run this week
    type = 'easy'; strides = true
    notes.push({ k: 'mix', text: 'An easy run with 4 short strides this week: hard running stays at 20% of your run time at most, and this week is too short for a full quality run.' })
  }
  return easyPlan(p, type, w, logs, deload, cb, pain, wtr, notes, added(p, id) ? { ...o, extra: true } : liftOf(p, id) ? { ...o, lift: true } : o, rf?.run === 'endurance' && id === enduranceRun(p) ? rf : undefined, strides, ease)
}

// Founder, Dec 18, 2026 (SEC-05): the 7-day step after a zone clears. Intervals keep their pace with 25% fewer reps, 1
// fewer at least.
const EASE_REPS = 0.75
const easeReps = (n: number) => Math.max(1, Math.min(n - 1, Math.round(n * EASE_REPS)))
const easeNote = (t: ZonePain, what: string): CoachNote => ({ k: 'pain', text: `Your ${zoneLabel(t.zone)} is pain-free again: ${what} until ${fmtShort(easeUntil(t))}.` })

// Founder, Dec 18, 2026 (SEC-09): pregnancy caps effort at 7 out of 10. Intervals (and run + stations) become controlled
// efforts by the talk test, with no pace.
const TALK = '7 out of 10 at most: you can still say a short sentence'
function controlled(r: RunPlan): RunPlan {
  if (r.type !== 'intervals') return r
  return {
    ...r, ...(r.stations ? {} : { name: 'Controlled efforts' }), lead: 'hr', zone: 3,
    steps: r.steps.map((x) => (x.kind === 'run' ? { ...x, pace: undefined, zone: 3, effort: TALK } : x.kind === 'station' ? { ...x, zone: 3, effort: `${TALK}. ${x.effort}` } : x)),
    goal: 'Controlled efforts, 7 out of 10 at most. Talk test: you can still say a short sentence during each rep.',
    paceWhy: 'By effort, no pace: slow down as soon as a short sentence gets hard to say.',
    notes: [...(r.notes ?? []), { k: 'hold', text: 'Pregnancy: intervals become controlled efforts, 7 out of 10 at most.' }],
  }
}

/** Weekly run minutes of the build week a deload is cut from: easy and long runs at their build minutes (baseMins
 *  already returns the last build week's for a deload week), intervals at that week's shape. Picks the lighter cut under 150 min. */
export function buildRunMin(p: Profile, w: number): number {
  return sessionsFor(p).reduce((a, id) => {
    if (id === 'easy' || id === 'long') return a + baseMins(p, id, w)
    if (id !== 'intervals') return a
    const [reps, dist] = buildIntervals(p, w)
    return a + 20 + (reps * (dist / 1000) * (p.fiveK ? p.fiveK / 5 : DEFAULT_PACE * 0.85)) / 60 + ((reps - 1) * 150) / 60
  }, 0)
}
/** The last build week's interval reps and distance in week w's block, before any tuning (the deload's reference). */
function buildIntervals(p: Profile, w: number): [number, number] {
  const [reps, dist] = INTERVAL_TABLE[blockLen(p, w) - 2]
  return [reps - (p.experience === 'beginner' ? 1 : 0) + Math.min(blockNum(p, Math.max(0, w)), 2), dist]
}
const INTERVAL_TABLE: [number, number][] = [[5, 800], [6, 800], [4, 1000], [5, 1000]]

/** Run time factor of a deload week: 0.6 when brought forward, else 0.65, or 0.75 when the build week runs under 150 min. */
export function deloadRunFactor(p: Profile, w: number): number {
  if (earlyDeload(p, w)) return DELOAD.runEarly
  return buildRunMin(p, w) < DELOAD.lowRunMin ? DELOAD.runLow : DELOAD.run
}

// ---------- HYROX: run + stations (v1.8 beta 13) ----------
// Half of a HYROX race is running right after a station, on tired legs. Sources: The Sub-1:15 Blueprint and its 12-week
// plan, 100 HYROX Workouts. Base and build train speed with plain intervals; the race-specific weeks (the last 8 before
// the race) swap them for runs at race pace with a station after each. A race with no date yet changes nothing.
// Stations need no sled or SkiErg: 71 of the book's 100 workouts do the same.

/** A HYROX athlete: a hybrid plan with a dated HYROX race. */
export const hyroxOf = (p: Profile) => p.mode === 'hybrid' && p.race?.kind === 'hyrox' && !!p.race.date
export const STATIONS_FROM = 8 // race-specific phase: the last 8 weeks before the race
/** Week w's intervals become run + stations: a HYROX athlete's hard week in the race-specific phase, never a deload,
 *  the 2 taper weeks or the week after the race (those keep their own runs). */
export function stationsWeek(p: Profile, w: number): boolean {
  if (!hyroxOf(p) || deloadWeek(p, w) || !hardWeek(p, w)) return false
  const wtr = weeksToRace(p, w)
  // The rotation's 4 x 4 weeks stay: the engine keeps growing (Brandt 2025: VO2max predicts finish time)
  return wtr != null && wtr >= 2 && wtr <= STATIONS_FROM && qualityKind(p, w) !== 'vo2'
}

interface Station { label: string; reps?: number; m?: number; effort: string; sec: number; kit?: 'dumbbell' | 'rower'; jump?: true }
/** Stations by kit, in the order a session rotates them. Reps are the intermediate dose; beginners do about 60%.
 *  Cues are the book's transition rules. */
function stationsFor(setup: EquipmentSetup, pregnant = false): Station[] {
  const eq = SETUP_EQUIPMENT[setup]
  const lunge = eq.includes('sandbag') ? 'Sandbag lunges' : eq.includes('dumbbell') ? 'Dumbbell lunges' : 'Walking lunges'
  const all: Station[] = [
    { label: 'Burpee broad jumps', reps: 10, sec: 60, jump: true, effort: 'Steady rhythm you could hold for 80 m. Step back instead of jumping back if needed, never stop.' },
    { label: lunge, reps: 20, sec: 75, effort: 'Back knee touches the floor. After: short quick steps for the first 100 m of the run.' },
    { label: 'Dumbbell thrusters', reps: 15, sec: 60, kit: 'dumbbell', effort: 'Your wall-ball stand-in: deep squat, drive up, arms finish overhead. Walk 10 s after, then build to pace.' },
    { label: 'Row', m: 500, sec: 120, kit: 'rower', effort: 'Strong legs, long strokes, steady pace. Stand up slowly before you run.' },
    { label: 'Farmers carry', m: 50, sec: 45, kit: 'dumbbell', effort: 'Heavy dumbbells, tall chest, quick steps. Grip is what fails first in the race.' },
  ]
  // Founder, Dec 18, 2026 (SEC-09): no jumps or burpees in pregnancy. The burpee broad jumps leave the rotation
  return all.filter((x) => (!x.kit || eq.includes(x.kit)) && !(pregnant && x.jump))
}

/** HYROX race pace: about 15% slower than 5K pace, as each run starts on tired legs. */
export const HYROX_PACE = 1.15
const STATION_RUN_M = 1000 // the race distance between stations
const ROUND_REST = 90 // book: 60 to 90 s between rounds

function stationsPlan(p: Profile, w: number, o: RunOpts = {}, ease?: ZonePain): RunPlan {
  const beg = p.experience === 'beginner'
  const notes: CoachNote[] = []
  const p5 = p.fiveK ? p.fiveK / 5 : null
  const du = distUnitOf(p)
  const pace = p5 ? p5 * HYROX_PACE : undefined
  // 4 rounds, 5 from the second block; beginners 1 fewer at 800 m (book: beginners 50 to 80% of the volume)
  let rounds = 4 - (beg ? 1 : 0) + Math.min(blockNum(p, w), 1)
  if (o.reps && o.reps < 1) { const was = rounds; rounds = Math.max(2, Math.round(rounds * o.reps)); if (rounds < was && o.repsWhy) notes.push({ k: 'cap', text: o.repsWhy }) }
  if (ease) { const was = rounds; rounds = easeReps(rounds); notes.push(easeNote(ease, `${rounds} rounds instead of ${was}, same pace,`)) }
  const runM = beg ? 800 : STATION_RUN_M
  const list = stationsFor(p.setup, pregnantOf(p))
  const steps: RunStep[] = [{ label: 'Warm-up jog', kind: 'warmup', durationSec: 600, pace: p5 ? p5 * 1.3 : undefined, effort: 'Very easy, then 3 short pickups', zone: 2 }]
  let stationSec = 0
  for (let i = 0; i < rounds; i++) {
    const st = list[(i + w) % list.length]
    const reps = st.reps ? Math.max(5, Math.round((st.reps * (beg ? 0.6 : 1)) / 5) * 5) : undefined
    const m = st.m ? Math.round((st.m * (beg ? 0.6 : 1)) / 50) * 50 || 50 : undefined
    stationSec += st.sec * (beg ? 0.7 : 1)
    steps.push({ label: `Run ${i + 1} of ${rounds}`, kind: 'run', distanceM: runM, pace, effort: 'HYROX race pace: controlled, the same on every run', zone: 4 })
    steps.push({ label: st.label, kind: 'station', ...(reps ? { reps } : { distanceM: m }), effort: st.effort, zone: 4 })
    if (i < rounds - 1) steps.push({ label: 'Rest', kind: 'recover', durationSec: ROUND_REST, effort: 'Walk, breathe, drink', zone: 1 })
  }
  steps.push({ label: 'Cool-down jog', kind: 'cooldown', durationSec: 600, pace: p5 ? p5 * 1.3 : undefined, effort: 'Very easy', zone: 1 })
  const runSec = (runM / 1000) * (pace ?? DEFAULT_PACE * 0.95)
  const totalSec = 1200 + rounds * runSec + stationSec + (rounds - 1) * ROUND_REST
  const distanceKm = 2 * (600 / (p5 ? p5 * 1.3 : DEFAULT_PACE)) + (rounds * runM) / 1000
  return {
    type: 'intervals', stations: true, steps, totalMin: r5(totalSec / 60), distanceKm: round1(distanceKm),
    summary: `${rounds} × ${runM >= 1000 ? `${runM / 1000} km` : `${runM} m`} + station`, lead: 'pace', zone: 4, notes,
    goal: 'Run on tired legs. Half of HYROX is running straight out of a station: hold race pace from the first steps of each run, even when your legs feel heavy.',
    paceWhy: pace ? `Runs at ${pacePer(pace, du, true)}, about 15% slower than your 5K pace: your HYROX race pace. The first 100 m after a station feel heavy: short steps, then settle into pace.`
      : 'No 5K time yet: run at a pace you could hold for 8 km. Add a 5K time in Profile and every pace becomes exact.',
  }
}

/** Hard minutes of a run in the 80/20 count: a quality run's time minus its warm-up, cool-down and recoveries. Run +
 *  stations counts its runs and stations: its race format stays fixed (no 80/20 cut, no tuning, no focus rep), but its
 *  time is hard time. Easy and long runs: 0 (4 strides are 80 s). */
export function hardMin(r: RunPlan): number {
  if (r.type !== 'intervals') return 0
  const easySec = r.steps.filter((x) => x.kind !== 'run' && x.kind !== 'station').reduce((a, x) => a + (x.durationSec ?? 0), 0)
  return Math.max(0, r.totalMin - easySec / 60)
}

/** The quality run of week w (quality.ts): the taper week runs the race-specific one, else the goal's rotation over 2
 *  blocks of 3 build weeks. */
export function qualityKind(p: Profile, w: number): QKind {
  const g = qGoal(p)
  if (weeksToRace(p, w) === 1) return RACE_Q[g]
  const k = ROTATION[g][(blockNum(p, Math.max(0, w)) % 2) * 3 + Math.min(buildStep(p, w), 2)]
  // Founder, Dec 18, 2026: 2 weeks after a half marathon or HYROX, threshold or sub-threshold only; 3 weeks after a
  // marathon, sub-threshold only. Another kind becomes the goal's sub-threshold run.
  const q = afterRace(p, w)?.q
  if (q === 'thr') return AFTER_Q.thr.includes(k) ? k : 'sub'
  if (q === 'sub') return AFTER_Q.sub.includes(k) ? k : 'sub10'
  return k
}
/** The quality runs a recovery week allows (afterRace q), in the 80/20 fallback order. */
const AFTER_Q: Record<'thr' | 'sub', QKind[]> = { thr: ['thr', 'sub', 'sub10'], sub: ['sub', 'sub10'] }
/** Easy minutes of week w's other runs at their base minutes (easy, long, added runs): the 80/20 room of its quality run
 *  when the week's real minutes are not known (a run read alone). weekPlan passes the real ones (RunOpts.easyMin). */
const easyOfWeek = (p: Profile, w: number) => phaseSessions(p, w).reduce((a, id) => a + (liftOf(p, id) ? liftRunMins(p, w) : id === 'easy' || id === 'long' ? baseMins(p, id, w) : isExtra(id) ? EXTRA_MIN : 0), 0)
/** How each quality run's pace reads in the copy. */
const Q_PACE: Record<QKind, string> = {
  vo2: 'a touch faster than your 5K pace', k5: 'your 5K pace', thr: 'your threshold pace', sub: 'just under your threshold pace',
  sub10: 'just under your threshold pace', steady: 'your marathon pace', hills: '', fartlek: 'about your 5K pace',
  k10: 'your 10K pace', hm: 'your half marathon pace', hyrox: 'your HYROX race pace',
}
const repText = (s: { repSec?: number; repM?: number }) => (s.repM ? `${s.repM >= 1000 ? `${s.repM / 1000} km` : `${s.repM} m`}` : dur(s.repSec ?? 0))

/** The quality run of a build, taper or race week, or null when 80/20 leaves no room for one (an easy run with
 *  strides then, rawRunPlan). */
function intervalsPlan(p: Profile, w: number, logs: Log[], deload: boolean, wtr: number | null, notes: CoachNote[], focus?: FocusTarget, o: RunOpts = {}, ease?: ZonePain): RunPlan | null {
  const blk = blockNum(p, Math.max(0, w)), beg = p.experience === 'beginner'
  const p5 = p.fiveK ? p.fiveK / 5 : null
  const du = distUnitOf(p) // paces in the copy: per km or per mile (5 s steps in miles); reps stay in meters
  const noPace = 'No 5K time yet: run by effort. Add one in Profile and every pace becomes exact.'
  const jog = p5 ? p5 * 1.3 : DEFAULT_PACE
  const warm: RunStep = { label: 'Warm-up jog', kind: 'warmup', durationSec: 600, pace: p5 ? p5 * 1.3 : undefined, effort: 'Very easy', zone: 2 }
  const cool: RunStep = { label: 'Cool-down jog', kind: 'cooldown', durationSec: 600, pace: p5 ? p5 * 1.3 : undefined, effort: 'Very easy', zone: 1 }
  const build = (reps: number, rep: { repSec?: number; repM?: number }, rest: number, pace: number | undefined, effort: string, zone: number, label = 'Rep'): Pick<RunPlan, 'steps' | 'totalMin' | 'distanceKm' | 'summary'> => {
    const steps: RunStep[] = [warm]
    for (let i = 0; i < reps; i++) {
      steps.push({ label: `${label} ${i + 1} of ${reps}`, kind: 'run', ...(rep.repM ? { distanceM: rep.repM } : { durationSec: rep.repSec }), pace, effort, zone })
      if (i < reps - 1) steps.push({ label: label === 'Hill' ? 'Jog back down' : 'Recovery jog', kind: 'recover', durationSec: rest, effort: 'Walk or slow jog', zone: 1 })
    }
    steps.push(cool)
    const repSec = rep.repSec ?? ((rep.repM ?? 0) / 1000) * (pace ?? DEFAULT_PACE * 0.85)
    const repKm = rep.repM ? rep.repM / 1000 : rep.repSec! / (pace ?? DEFAULT_PACE * 0.9)
    const totalSec = 1200 + reps * repSec + (reps - 1) * rest
    return { steps, totalMin: Math.round(totalSec / 60), distanceKm: round1(1200 / jog + reps * repKm + ((reps - 1) * rest) / (jog * 1.15)), summary: `${reps} × ${repText(rep)}` }
  }
  if (deload) {
    // Planned deload: 400 m reps at 5 km pace, about half of week 4's interval distance, 4 to 8 reps (beginners 4)
    const [r4, d4] = buildIntervals(p, w)
    const pace = p5 ?? undefined
    // Dec 19, 2026: the deload session never runs longer than the build week's (4 reps at least)
    const prev = w > 0 && !deloadWeek(p, w - 1) ? intervalsPlan(p, w - 1, logs, false, weeksToRace(p, w - 1), [], focus, o) : null
    const repSec = (DELOAD.repM / 1000) * (pace ?? DEFAULT_PACE * 0.85)
    const fit = prev?.type === 'intervals' ? Math.floor((prev.totalMin * 60 - 1200 + 120) / (repSec + 120)) : Infinity
    const full = beg ? DELOAD.repsMin : Math.max(DELOAD.repsMin, Math.min(DELOAD.repsMax, fit, Math.round((r4 * d4) / 2 / DELOAD.repM)))
    const reps = ease ? easeReps(full) : full
    if (ease) notes.push(easeNote(ease, `${reps} reps instead of ${full}, same pace,`))
    return {
      type: 'intervals', name: 'Short reps', ...build(reps, { repM: DELOAD.repM }, 120, pace, 'Fast but relaxed, finish with more in the tank', 3),
      lead: 'pace', zone: 3, notes,
      goal: `${reps} short reps at your 5K pace keep your speed. Relaxed form, finish each rep with more in the tank.`,
      paceWhy: `Deload week: ${pace ? `reps at ${pacePer(pace, du, true)}, your 5K pace` : 'short reps by feel, fast but relaxed'}. About half your usual interval distance: you keep your speed while fatigue drops.`,
    }
  }
  const g = qGoal(p)
  if (wtr === 0) {
    // Race week: 4 short openers at race pace, nothing hard
    const pace = p5 ? p5 * RACE_K[g] : undefined
    notes.push({ k: 'taper', text: 'Race week: 4 short reps at race pace to stay sharp. Nothing here should feel hard.' })
    return {
      type: 'intervals', name: 'Race openers', ...build(4, { repSec: 60 }, 120, pace, 'Race pace, relaxed', 3), lead: 'pace', zone: 3, notes,
      goal: 'Wake your legs up for race day: 4 minutes at race pace, fully relaxed.',
      paceWhy: pace ? `Openers at ${pacePer(pace, du, true)}, your race pace. Short enough to arrive fresh.` : noPace,
    }
  }
  // Reps of a session: block 1 count, +1 a block up to its max (2 at most), beginners 1 fewer
  const repsOf = (s: QSpec) => Math.min(s.max, s.reps - (beg ? 1 : 0) + Math.min(blk, 2))
  // Founder, Dec 18, 2026: the first quality run after 7 to 10 full days off is a threshold run with 1 fewer rep (not in
  // the taper week: its race-pace session stays)
  const back = wtr !== 1 && firstQualityBack(logs, refDate(p, w))
  const kind = back ? 'thr' : qualityKind(p, w)
  const after = afterRace(p, w)
  if (after?.q === 'thr' || after?.q === 'sub') notes.push({ k: 'race', text: `${after.k} weeks after your race: ${after.q === 'thr' ? 'threshold or sub-threshold' : 'sub-threshold'} work only, nothing faster. Your legs are still recovering.` })
  let qk = kind
  let spec = qSpec(kind, p.fiveK)
  let reps = repsOf(spec)
  let paceK = 1
  // Deload-week intervals are relaxed by design: they never tune the next build week
  const tune = back ? null : intervalTune(logs.filter((l) => l.week < w && !deloadWeek(p, l.week)), p.fiveKAt)
  if (tune) { reps += tune.reps; paceK = tune.paceK; notes.push({ k: 'tune', text: tune.why }) }
  if (back) { reps -= 1; notes.push({ k: 'return', text: 'First quality run after your break: a threshold run, 1 fewer rep.' }) }
  if (wtr === 1) { reps -= 1; notes.push({ k: 'taper', text: 'Race next week: your race-pace session, 1 fewer rep. You stay sharp without adding fatigue.' }) }
  if (o.reps && o.reps < 1) { const was = reps; reps = Math.max(2, Math.round(reps * o.reps)); if (reps < was && o.repsWhy) notes.push({ k: 'cap', text: o.repsWhy }) }
  reps = Math.max(2, reps)
  // 80/20 in time: the quality work stays at 20% of the week's running at most (the taper week sharpens: no cap).
  // A session that cannot keep its useful minimum falls back to shorter threshold reps, then hill reps.
  if (wtr !== 1) {
    const easy = (o.easyMin ?? easyOfWeek(p, w)) + 20
    // recoveries count as easy time
    const fit = (s: QSpec, n: number) => { let k = n; while (k >= s.min && k * repWorkSec(s, p5, DEFAULT_PACE * 0.85) > hardRoom(easy + ((k - 1) * s.rest) / 60) * 60) k--; return k >= s.min ? k : null }
    let n = fit(spec, reps)
    // Founder, Dec 18, 2026: a recovery week after a race falls back on the quality runs it allows only
    const aq = afterRace(p, w)?.q
    for (const alt of (aq === 'thr' || aq === 'sub' ? AFTER_Q[aq] : ['thr', 'hills']) as QKind[]) {
      if (n != null || alt === kind) continue
      const s2 = qSpec(alt, p.fiveK)
      const n2 = fit(s2, repsOf(s2))
      if (n2 != null) { spec = s2; n = n2; qk = alt }
    }
    if (n == null) return null
    if (n < reps) notes.push({ k: 'mix', text: `${n} reps this week: hard running stays at 20% of your run time at most, 80% stays easy.` })
    reps = n
  }
  if (ease) { const was = reps; reps = easeReps(reps); notes.push(easeNote(ease, `${reps} reps instead of ${was}, same pace,`)) }
  // Her focus (a starred 5K time, the Run faster target) adds its rep on top: her own choice. It waits for a zone's 7-day step
  else if (focus) { reps += 1; notes.push({ k: 'focus', text: focusNote(p, focus, '1 extra rep.') }) }
  const pace = p5 && spec.k ? p5 * spec.k * paceK : undefined
  const hill = spec.k == null
  return {
    type: 'intervals', name: spec.name, ...build(reps, spec, spec.rest, pace, spec.effort, spec.zone, hill ? 'Hill' : 'Rep'),
    lead: hill ? 'hr' : 'pace', zone: spec.zone, notes,
    goal: `${spec.goal}${hill ? '' : ' Pace rules this run. Heart rate lags 30 to 60 s behind effort, so ignore it during reps.'}`,
    paceWhy: hill ? `By effort. ${spec.effort}. ${spec.why}`
      : pace ? `Reps at ${pacePer(pace, du, true)}, ${Q_PACE[qk]}. ${spec.why}` : `${noPace} ${spec.why}`,
  }
}

function easyPlan(p: Profile, id: 'easy' | 'long', w: number, logs: Log[], deload: boolean, cb: Comeback | null, pain: BodyZone[], wtr: number | null, notes: CoachNote[], o: RunOpts, focus?: FocusTarget, strides = false, ease?: ZonePain): RunPlan {
  const isLong = id === 'long'
  const p5 = p.fiveK ? p.fiveK / 5 : null
  const du = distUnitOf(p)
  // an added run starts at 30 min, then grows with her load
  const b0 = o.extra ? EXTRA_MIN : o.lift ? liftRunMins(p, w) : baseMins(p, id, w)
  // Founder, Dec 18, 2026: after run-walk, week 1 runs 30 min non-stop, then the single-run guard grows each run 10%
  const bridge = walkBridge(p, logs, w)
  const ar = afterRace(p, w)
  const base = bridge === 1 ? BRIDGE.min : bridge != null ? Math.max(BRIDGE.min, b0) : b0
  // Deload: the run's own build minutes, cut by deloadRunFactor, never under 20 min easy or 30 min long, never longer than build
  let mins = deload ? Math.min(base, Math.max(isLong ? DELOAD.longMin : DELOAD.easyMin, f5(base * deloadRunFactor(p, w)))) : base
  // Hold: last week's easy runs felt hard or ran above zone 2, so volume waits
  if (!deload && w > 0) {
    const z = zones(p.hr)
    const prev = logs.filter((l): l is RunLog => l.type === 'run' && l.week === w - 1 && l.sessionId !== 'intervals' && l.stage == null)
    const hot = prev.find((l) => z && l.avgHr && l.avgHr > z[1].hi + 5)
    const hard = hot ?? prev.find((l) => l.rpe >= 7)
    const prevMins = baseMins(p, id, w - 1)
    if (hard && prevMins < mins) {
      mins = prevMins
      notes.push({ k: 'hold', text: `Same ${fmtDur(mins)} as last week: ${hot ? 'your heart rate ran above zone 2' : 'an easy run felt hard'} last week. Volume goes up once easy feels easy again.` })
    }
  }
  // The week after a deload brought forward: runs 10% under plan once, as the weekly cap still reads the week before it
  if (!deload && w > 0 && earlyDeload(p, w - 1) && wtr !== 0 && wtr !== 1 && wtr !== -1) {
    mins = r5(mins * DELOAD.after)
    notes.push({ k: 'hold', text: 'First week after your early deload: runs 10% shorter. Your full volume returns next week.' })
  }
  // Load growth (load.ts, weekPlan): her history leaves room, so the easy and long runs grow, invisibly. A hold, a
  // race week or a comeback keep the minutes; the run-time cap and the single-run guard below still bound them.
  if (o.grow && o.grow > 1 && !deload && !cb && !pain.length && !ease && wtr !== 0 && wtr !== 1 && !ar && bridge !== 1 && !notes.some((n) => n.k === 'hold')) {
    mins = Math.max(mins, Math.min(growTop(p, isLong, bigRunner(logs, w)), f5(mins * o.grow)))
  }
  if (focus) { mins = r5(mins * 1.1); notes.push({ k: 'focus', text: focusNote(p, focus, 'this run is 10% longer.') }) }
  if (wtr === 1) { mins = r5(mins * 0.7); notes.push({ k: 'taper', text: 'Race next week: run time cut by 30%, effort unchanged. You keep your fitness and arrive fresh.' }) }
  else if (wtr === 0) { mins = isLong ? 20 : r5(mins * 0.5); notes.push({ k: 'taper', text: isLong ? 'Race week: the long run becomes a 20-min shakeout. Legs stay fresh for race day.' : 'Race week: half your usual time, all easy.' }) }
  else if (ar) {
    // Founder, Dec 18, 2026: the cut follows the race distance and the week (AFTER_RACE)
    const cut = Math.round((1 - ar.run) * 100)
    mins = r5(mins * ar.run)
    notes.push({ k: 'race', text: ar.k === 1 ? `Week after your race: ${cut}% less running${ar.q === 'none' ? ', all easy' : ''}. The race tired you more than it feels.`
      : `${ar.k} weeks after your race: ${cut}% less running. ${ar.k === ar.n ? 'Your full volume returns next week.' : 'Your volume builds back step by step.'}` })
  }
  if (cb) { mins = deload ? Math.min(mins, r5(base * cb.run)) : r5(mins * cb.run); notes.push({ k: 'return', text: `${cb.weeks > 1 ? `Comeback week ${cb.week + 1} of ${cb.weeks}` : 'Comeback week'} after ${cb.gap} days off: ${Math.round(cb.run * 100)}% of your usual run time. Tendons and bones adapt slower than heart and lungs.` }) }
  if (pain.length) { mins = r5(mins * 0.7); notes.push({ k: 'pain', text: `Your ${zoneLabel(pain[0])} hurt recently: run time cut by 30%. Stop and walk if the pain goes above 3 out of 10 or changes how you run.` }) }
  else if (ease) { mins = r5(mins * PAIN_EASE_RUN); notes.push(easeNote(ease, 'run time 15% shorter')) }
  if (o.scale && o.scale < 1) { mins = r5(mins * o.scale); if (o.scaleWhy) notes.push({ k: 'cap', text: o.scaleWhy }) }
  if (o.easy) mins = Math.min(mins, o.easy.max)
  if (o.max) mins = Math.min(mins, o.max)
  // One run never more than 10% longer than her longest run of the last 30 days (Frandsen 2025, 5,200 runners: a
  // single-run spike of 10 to 30% raised injury risk 64%). Read once she has logged runs; never under 20 min.
  // Founder, Dec 18, 2026: a run-walk counts its running time (30 min at stage 8), so the first non-stop runs grow from it
  const ref = refDate(p, w), since = iso(addDays(parseIso(ref), -SPIKE.days))
  const recent = logs.filter((l): l is RunLog => l.type === 'run' && l.date >= since && l.date < ref)
  // Founder, Dec 18, 2026: a run after the lift on 2 days with a race starts at 20 min when she ran nothing in 30 days
  if (o.lift && !recent.length) mins = Math.min(mins, LIFT_RUN_MIN)
  if (recent.length) {
    const top = Math.max(...recent.map((l) => (l.stage != null ? walkRunSec(l) : l.durationSec) / 60))
    const lim = Math.max(SPIKE.floor, Math.floor(top * SPIKE.k))
    if (mins > lim) { mins = lim; notes.push({ k: 'cap', text: `${fmtDur(mins)} this time: 10% longer than your longest run of the last 30 days (${fmtDur(Math.round(top))}) at most. A single run that jumps further raises injury risk.` }) }
  }
  const learned = learnedEasyPace(p, logs.filter((l) => l.week <= w))
  const pace = learned ? learned.pace * (isLong ? 1.02 : 1) : p5 ? p5 * (isLong ? 1.3 : 1.27) : undefined
  const distanceKm = round1((mins * 60) / (pace ?? DEFAULT_PACE))
  const prevBase = w > 0 ? baseMins(p, id, w - 1) : null
  const cutPct = Math.round((1 - mins / Math.max(1, base)) * 100)
  const volume = notes.length ? '' : deload ? `Deload week: ${cutPct > 0 ? `${cutPct}% shorter than your build week` : 'kept short'}, same easy pace.`
    : o.extra ? 'Your added run: it started at 30 min and grows with your training.'
    : o.lift ? 'Your run after the lift: it starts at 20 min and grows with your training.'
    : o.grow && mins > base ? '' // load growth stays invisible (founder, Dec 16, 2026): no line, the run is just longer
    : prevBase === null || blockWeek(p, w) === 0 ? 'First week of the block: base volume.'
    : mins > prevBase ? `+${mins - prevBase} min vs last week: run volume rises step by step, then drops on the deload week.`
    : 'Same duration as last week: you consolidate before the next step.'
  const paceText = learned ? `${pacePer(pace!, du, true)}: the average of your last ${learned.n} easy run${learned.n > 1 ? 's' : ''}, corrected by heart rate and effort. The guide follows your real fitness.`
    : p5 ? `${pacePer(pace!, du, true)}: your 5K pace is ${pacePer(p5, du, true)}. ${isLong ? 'Long runs sit about 30% slower: time on feet matters more than speed.' : 'Easy runs sit about 25% slower, so you build endurance without hurting tomorrow’s lift.'}`
    : 'No 5K time yet: run by feel. Add one in Profile and every pace becomes exact.'
  return {
    type: isLong ? 'long' : 'easy',
    steps: strides ? [
      { label: 'Easy run', kind: 'run', durationSec: (mins - 5) * 60, pace, effort: 'Conversational: you can speak full sentences', zone: 2 },
      ...Array.from({ length: 4 }, (_, i): RunStep[] => [
        { label: `Stride ${i + 1} of 4`, kind: 'run', durationSec: 20, effort: 'Smooth and fast, never a sprint', zone: 3 },
        { label: 'Walk back', kind: 'recover', durationSec: 60, effort: 'Easy walk', zone: 1 },
      ]).flat(),
    ] : [{ label: isLong ? 'Long run' : 'Easy run', kind: 'run', durationSec: mins * 60, pace, effort: 'Conversational: you can speak full sentences', zone: 2 }],
    lead: 'hr', zone: 2, notes,
    goal: isLong
      ? 'Time on feet. Heart rate rules this run: stay in zone 2 from start to finish. It drifts up in the last third, so slow down or walk a few steps when you pass the top of the zone. The pace is a guide.'
      : 'Build your aerobic base without tiring your legs for the next lift. Heart rate rules this run: stay in zone 2, even if it means slowing down or walking up hills. The pace is a guide. It changes with heat, sleep and fatigue.',
    totalMin: mins, distanceKm,
    summary: `${fmtDur(mins)} ${isLong ? 'long run' : 'easy'}${strides ? ' + 4 strides' : ''}`,
    paceWhy: `${paceText} ${volume}`.trim(),
  }
}

function walkPlan(id: SessionId, stage: number, deload = false, pain?: BodyZone, ease?: ZonePain, baby = false): RunPlan {
  const [run, walk, r0] = WALK_STAGES[stage]
  const full = id === 'long' ? Math.round(r0 * 1.3) : r0
  // Deload: same stage, 25% fewer repeats, 2 at least. Stage moves stay log-driven.
  // A painful knee, ankle or hip: 30% fewer repeats too, as runs are 30% shorter (founder decision, Dec 17, 2026)
  // Founder, Dec 18, 2026: the 7-day step after the zone clears, 15% fewer repeats, as runs are 15% shorter
  const k = (deload ? DELOAD.walk : 1) * (pain ? 0.7 : ease ? PAIN_EASE_RUN : 1)
  const reps = k < 1 ? Math.max(2, Math.round(full * k)) : full
  const steps: RunStep[] = [{ label: 'Brisk walk', kind: 'warmup', durationSec: 300, effort: 'Walk briskly to warm up', zone: 1 }]
  for (let i = 0; i < reps; i++) {
    steps.push({ label: `Run ${i + 1} of ${reps}`, kind: 'run', durationSec: run, effort: 'Slow jog: you can talk in full sentences', zone: 2 })
    if (i < reps - 1) steps.push({ label: 'Walk', kind: 'recover', durationSec: walk, effort: 'Brisk walk, breathe deep', zone: 1 })
  }
  steps.push({ label: 'Cool-down walk', kind: 'cooldown', durationSec: 300, effort: 'Easy walk', zone: 1 })
  const total = 600 + reps * run + (reps - 1) * walk
  const n = WALK_STAGES.length
  return {
    type: id === 'long' ? 'long' : 'easy', steps, totalMin: Math.round(total / 60),
    distanceKm: round1((reps * run) / 450 + ((reps - 1) * walk + 600) / 750),
    summary: `${reps} × ${dur(run)} run`, lead: 'hr', zone: 2, walk: stage,
    goal: 'Build up to 30 minutes of running without stopping. Jog slow enough to talk, walk briskly between runs. Speed does not matter yet: time on your feet does.',
    paceWhy: `Run-walk stage ${stage + 1} of ${n}. Rate the session honestly at the end: 2 sessions at 6/10 or easier unlock the next stage, 9/10 or more steps back one. After stage ${n}, you run 30 minutes non-stop.`,
    notes: [{ k: 'walk', text: `Run-walk stage ${stage + 1} of ${n}: ${reps} × ${dur(run)} running, ${dur(walk)} walking between.${deload ? ' Deload week: 25% fewer repeats, same stage.' : ''}` },
      ...(pain ? [{ k: 'pain' as const, text: `Your ${zoneLabel(pain)} hurt recently: 30% fewer runs, same stage. Walk if pain goes above 3 out of 10.` }] : []),
      ...(!pain && ease ? [easeNote(ease, '15% fewer runs, same stage,')] : []),
      // Founder, Dec 18, 2026 (SEC-09): after a birth, one pelvic-health line for 12 weeks
      ...(baby ? [{ k: 'hold' as const, text: 'After birth: stop if you feel leaking, heaviness or pelvic pain, and see a pelvic health physical therapist.' }] : [])],
  }
}

const round1 = (x: number) => Math.round(x * 10) / 10

// ---------- Session time (v1.8) ----------
// The time to set aside for a lifting session, start to finish: what a real gym session takes, not only the sets.
// Runs keep their planned time (runPlan totalMin): it already counts the warm-up and cool-down jogs.
// Founder, Dec 18, 2026: the warm-up counts what the joint screen shows (warmup.ts jointWarmup): 3 min of easy cardio
// and 1 min per drill row (5 rows on a full body: 8 min), no longer a flat 10 min.
export const SESSION_TIME = {
  rampSet: 75, // one warm-up set before a main lift: a few reps plus loading the bar
  work: 40, // one working set (timed moves: their own seconds)
  change: 90, // moving to the next exercise: set up, load, adjust
  cooldown: 300, // 5 min cool-down and stretching
} as const
/** Warm-up sets per main lift when the session's work weights are not known (a session read without its member):
 *  2 for beginners, 3 otherwise. */
export const rampSets = (beginner: boolean) => (beginner ? 2 : 3)
/** The member and week a session belongs to: the session time then counts the warm-up sets the session screen shows. */
export interface TimeCtx { p: Profile; logs: Log[]; w: number }

/** Warm-up sets before each move, as the session screen shows them (warmup.ts warmupOf, founder Dec 16 and 17, 2026):
 *  the full ramp (2 to 5 sets) for the first big lift of each body area at 30 kg or more, else 1 lighter set, holds
 *  none. The work weight and reps are the plan's suggestion for that week. */
const workMemo = new WeakMap<Profile, WeakMap<Log[], Map<string, { w: number | null; r: number }>>>()
/** The suggested work weight and reps of a move, read once per member, logs and week (weekPlan runs often). */
function workOf(c: TimeCtx, e: PlannedExercise): { w: number | null; r: number } {
  let byLogs = workMemo.get(c.p)
  if (!byLogs) { byLogs = new WeakMap(); workMemo.set(c.p, byLogs) }
  let m = byLogs.get(c.logs)
  if (!m) { m = new Map(); byLogs.set(c.logs, m) }
  const k = `${c.w}|${JSON.stringify(e)}`
  let x = m.get(k)
  if (!x) { const sg = suggest(withUnits(c.p), c.logs, e, c.w); x = { w: sg.weight, r: sg.reps }; m.set(k, x) }
  return x
}
/** The profile with its units filled once: a save without units reads them from the phone's region on every call. */
const unitMemo = new WeakMap<Profile, Profile>()
const withUnits = (p: Profile): Profile => { let x = unitMemo.get(p); if (!x) { x = p.units ? p : { ...p, units: unitsOf(p) }; unitMemo.set(p, x) } return x }
function rampCount(exercises: PlannedExercise[], c: TimeCtx): number {
  const unit = () => loadUnitOf(withUnits(c.p))
  return exercises.reduce((a, e, i) => {
    const kind = rampKind(exercises, i)
    // 1 lighter set, whatever the weight: no suggestion to read. A painful zone's extra set needs the work weight.
    if (kind !== 'full' && !(kind && painExtraAt(exercises, i))) return a + (kind ? 1 : 0)
    const wk = workOf(c, e)
    return a + warmupOf(exercises, i, wk.w, wk.r, gridOf(byId(e.exId), unit())).length
  }, 0)
}

/** Seconds of each part of a lifting session. Sets and rests come from the plan, so a deload, travel or ramp week
 *  is shorter on its own. ctx: the warm-up sets are the real ones (rampCount); without it, rampSets per main lift. */
export function strengthTime(exercises: PlannedExercise[], beginner = false, ctx?: TimeCtx): { warmup: number; ramp: number; sets: number; rest: number; change: number; cooldown: number; total: number } {
  const T = SESSION_TIME
  // Without the member: the main lifts' sets, plus 1 extra set for each painful zone (warmup.ts painExtraAt)
  const ramp = (ctx ? rampCount(exercises, ctx) : exercises.filter((e) => e.main && byId(e.exId).loadType === 'weight').length * rampSets(beginner) + painZones(exercises).length) * T.rampSet
  const warmup = jointWarmupSec(exercises)
  const workOf = (e: PlannedExercise) => (byId(e.exId).loadType === 'time' ? (e.repMin + e.repMax) / 2 : T.work)
  const sets = exercises.reduce((a, e) => a + e.sets * workOf(e), 0)
  const rest = exercises.reduce((a, e) => a + e.sets * e.rest, 0)
  const change = exercises.length * T.change
  const total = warmup + ramp + sets + rest + change + T.cooldown
  return { warmup, ramp, sets, rest, change, cooldown: T.cooldown, total }
}

/** PlannedSession.durationMin of a lifting session: strengthTime in minutes, rounded to 5. */
export const strengthMinutes = (exercises: PlannedExercise[], beginner = false, ctx?: TimeCtx) =>
  exercises.length ? Math.round(strengthTime(exercises, beginner, ctx).total / 60 / 5) * 5 : 0

// ---------- First session (v1.8 beta 5) ----------
// The sign-up day offers the first session, never forces it. "Not today" moves it to a day she picks (Profile.firstOn),
// and while nothing is logged it rolls to the day she opens the app, for FIRST_ROLL_DAYS after sign-up. The week starts
// on that day, so the sign-up day is never a missed session and no day gets 2 sessions.
export const FIRST_ROLL_DAYS = 7
/** The sign-up date (ISO), for a profile with a sign-up week (firstDay set). */
export const signupIso = (p: Profile): string | null => (p.firstDay == null ? null : iso(dateOf(p.startDate, 0, p.firstDay)))
/** The date of her first session (ISO): the day she picked with "Not today", else the sign-up day. */
export const firstIso = (p: Profile): string | null => (p.firstDay == null ? null : p.firstOn ?? signupIso(p))
const sinceSignup = (p: Profile, today: string) => Math.round((parseIso(today).getTime() - parseIso(signupIso(p)!).getTime()) / 864e5)
/** Her first session is still ahead: nothing logged, and today within FIRST_ROLL_DAYS of sign-up or not past the day
 *  she moved it to. */
export function firstPending(p: Profile, logs: Log[], today: string): boolean {
  if (p.firstDay == null || logs.length) return false
  const k = sinceSignup(p, today)
  return k >= 0 && (k <= FIRST_ROLL_DAYS || today <= firstIso(p)!)
}
/** The new first-session date when it should roll to today (its day passed with nothing logged, within FIRST_ROLL_DAYS
 *  of sign-up), else null. Later, a missed first session is a missed session like any other (reconcile). */
export const firstRoll = (p: Profile, logs: Log[], today: string): string | null =>
  firstPending(p, logs, today) && firstIso(p)! < today && sinceSignup(p, today) <= FIRST_ROLL_DAYS ? today : null
/** The profile patch that puts her first session on `to` (ISO). Back on the sign-up day clears the fields. The plan
 *  starts that week (planFrom): block 1, its build weeks and its deload all move with the first session, whatever
 *  the delay. A goal change waiting for its week keeps its distance from the start. */
export function firstMove(p: Profile, to: string): Partial<Profile> {
  const back = to === signupIso(p)
  const fw = back ? 0 : Math.max(0, weekIndexOf(p.startDate, parseIso(to)))
  const was = p.planFrom ?? 0
  return {
    firstOn: back ? undefined : to,
    planFrom: fw || undefined,
    ...(p.retarget && fw !== was ? { retarget: { ...p.retarget, from: Math.max(fw, p.retarget.from + fw - was) } } : {}),
  }
}
/** Same muscle group 2 days in a row in the first 2 weeks, from her first session on (the Monday after them included). */
function startClashes(p: Profile): number {
  const f = firstIso(p)
  if (!f) return 0
  const fw = Math.max(0, weekIndexOf(p.startDate, parseIso(f)))
  const cal: (SessionId | null)[] = []
  for (const w of [fw, fw + 1, fw + 2]) {
    const row: (SessionId | null)[] = Array(7).fill(null)
    for (const x of weekPlan(p, w, undefined, [])) if (x.day != null) row[x.day] = x.id
    cal.push(...row)
  }
  let n = 0
  for (let i = 1; i <= 14; i++) if ((legLoad(cal[i - 1]) && legLoad(cal[i])) || (upperLoad(cal[i - 1]) && upperLoad(cal[i]))) n++
  return n
}
/** Founder rule (Dec 13, 2026): the sign-up week never forces the same muscle group 2 days in a row. When the short first
 *  week would (a session on the sign-up day, the most important ones on the days left), her first session moves to the
 *  first of her training days that starts a clean plan: her week as it runs every week, from that day on. The sign-up day
 *  then has no session. Nothing moves when no later start is cleaner (her days themselves force it, every week). */
export function cleanStart(p: Profile): Partial<Profile> {
  const s0 = signupIso(p)
  if (!s0 || p.firstOn) return {}
  const now = startClashes(p)
  if (!now) return {}
  let best: { to: string; n: number } | null = null
  for (let i = 1; i <= 8; i++) {
    const d = addDays(parseIso(s0), i)
    if (!p.days.includes(weekday(d))) continue
    const n = startClashes({ ...p, ...firstMove(p, iso(d)) })
    if (n < (best?.n ?? now)) best = { to: iso(d), n }
    if (n === 0) break
  }
  return best ? firstMove(p, best.to) : {}
}
/** How far "Start another day" reaches: 8 weeks from today. */
export const FIRST_MAX_DAYS = 56
/** The days "Start another day" offers as chips: tomorrow and the n - 1 days after it (ISO). A date field reaches further. */
export const firstChoices = (today: string, n = 14): string[] => Array.from({ length: n }, (_, i) => iso(addDays(parseIso(today), i + 1)))

// ---------- Week ----------
export function baseAssign(p: Profile, w = 1): Partial<Record<SessionId, number | null>> {
  const all = phaseSessions(p, w)
  const lr = all.filter((id) => liftOf(p, id))
  const ex = all.filter((id) => added(p, id))
  const out = coreAssign(p, w, all.filter((id) => !isExtra(id) && !lr.includes(id)))
  return lr.length ? placeLiftRuns(p, out, lr) : ex.length ? placeExtras(p, out, ex) : out
}

/** 2 days with a race (founder, Dec 18, 2026): each run goes on the day of the full body it follows. A run whose full body
 *  has left the week (the maintenance phase keeps 1) takes a free training day; a week still empty keeps it out. */
function placeLiftRuns(p: Profile, out: Partial<Record<SessionId, number | null>>, lr: SessionId[]): Partial<Record<SessionId, number | null>> {
  const res = { ...out }
  const used = new Set(Object.values(out).filter((d): d is number => d != null))
  for (const id of lr) {
    const lift = liftOf(p, id)!
    if (lift in out) { res[id] = out[lift] ?? null; continue }
    const free = used.size ? p.days.find((d) => !used.has(d)) : undefined
    res[id] = free ?? null
    if (free != null) used.add(free)
  }
  return res
}

/** Her added runs: a free training day first (1 session a day is easier), else after a lifting session on the same day,
 *  upper body first (an easy run can follow lifting, letter lifting-and-running-same-week), never 2 added runs on 1 day. A
 *  week still empty (before her first session) keeps them out. */
function placeExtras(p: Profile, out: Partial<Record<SessionId, number | null>>, ex: SessionId[]): Partial<Record<SessionId, number | null>> {
  const res = { ...out }
  const used = Object.values(out).filter((d): d is number => d != null)
  if (!used.length) { for (const id of ex) res[id] = null; return res }
  const on = (d: number) => (Object.keys(out) as SessionId[]).filter((id) => out[id] === d)
  const rank = (d: number) => { const s = on(d); return s.some((id) => META[id].kind === 'run') ? 9 : s.some((id) => META[id].focus === 'upper') ? 1 : s.some((id) => META[id].focus === 'full') ? 2 : 3 }
  const taken = new Set<number>()
  for (const id of ex) {
    const free = p.days.find((d) => !used.includes(d) && !taken.has(d))
    const dbl = [...new Set(used)].filter((d) => !taken.has(d) && rank(d) < 9).sort((a, b) => rank(a) - rank(b) || a - b)[0]
    const d = free ?? dbl ?? null
    res[id] = d
    if (d != null) taken.add(d)
  }
  return res
}

function coreAssign(p: Profile, w: number, ids: SessionId[]): Partial<Record<SessionId, number | null>> {
  // Weeks before her first session are empty (a first session moved past the sign-up week)
  const fIso = p.firstOn && p.firstDay != null ? parseIso(p.firstOn) : null
  const fw = fIso ? weekIndexOf(p.startDate, fIso) : 0
  const fd = fIso ? weekday(fIso) : p.firstDay
  if (p.firstDay != null && w < fw) return Object.fromEntries(ids.map((id) => [id, null]))
  // Week 1 can start mid-week: only days from sign-up (or the day she moved her first session to) onward, most important
  // sessions first. That day gets a session (members come to train, not to read "rest day"), unless it would stack the
  // same muscle group 2 days in a row: then onboarding starts her on her next clean day (cleanStart, founder Dec 13, 2026)
  if (w === fw && fd != null && (fd > 0 || !p.days.includes(fd))) {
    const later = p.days.filter((d) => d > fd)
    const days = [fd, ...later].slice(0, ids.length)
    // A short first week tries both sides gently: easy run before intervals, before the app knows your pace
    const order = [...ids].sort((a, b) => FIRST_WEEK.indexOf(a) - FIRST_WEEK.indexOf(b))
    let keep = order.slice(0, days.length)
    // Across the week edge: a Sunday session meets next week's Monday one. Same recovery rules as inside a week (never
    // the same muscle group 2 days in a row, no hard run the day after legs...): when the first pick clashes, the next session in the
    // first-week order that fits takes its place.
    const nextMon = days.includes(6) ? (Object.entries(baseAssign(p, w + 1)) as [SessionId, number | null][]).find(([, d]) => d === 0)?.[0] ?? null : null
    // The placement scores Sunday against next week's Monday, not against this week's own Monday
    const place = (k: SessionId[]) => assign(k, days, undefined, nextMon)
    const edge = (k: SessionId[]) => { const o = place(k); const sun = k.find((id) => o[id] === 6); return sun != null && nextMon != null ? pairPenalty(sun, nextMon) : 0 }
    if (nextMon && edge(keep) >= 5) {
      // Swap one pick for a later one, the least important pick first; with no clean fit, the mildest pairing
      const rest = order.slice(days.length)
      const alt = keep.map((_, i) => keep.length - 1 - i).flatMap((i) => rest.map((x) => keep.map((y, j) => (j === i ? x : y))))
      keep = [keep, ...alt].reduce((b, k) => (edge(k) < edge(b) ? k : b), keep)
    }
    const out: Partial<Record<SessionId, number | null>> = place(keep)
    for (const id of ids) if (!keep.includes(id)) out[id] = null
    return out
  }
  // Build your own: pinned sessions keep their day, the rest are placed around them with the same recovery rules
  const pins = pinsOf(p, ids)
  if (!Object.keys(pins).length) return assign(ids, p.days)
  const fixed: (SessionId | null)[] = Array(7).fill(null)
  for (const [id, d] of Object.entries(pins) as [SessionId, number][]) fixed[d] = id
  return { ...assign(ids.filter((id) => pins[id] == null), p.days.filter((d) => !fixed[d]), fixed), ...pins }
}

/** Weekly run-time guard: at most 10% above the highest weekly run time of the last 2 weeks, 20% under 10 km a week
 *  (runRate). Before her first logged run, her starting point (the guide's weekly km) is the reference, growing at the
 *  same rate each week. Floor: the entry-level week, or 40 min from a lower starting point, so a missed week restarts at
 *  base, never at zero. */
const START_FLOOR = 40
function runCap(p: Profile, w: number, ids: SessionId[], logs: Log[]): { cap: number; ref: number; start?: true; race?: true } | null {
  const d = runStartMin(p)
  const table = ids.filter((id): id is 'easy' | 'long' => id === 'easy' || id === 'long').reduce((a, id) => a + baseMins(p, id, 0), 0)
  const floor = d != null ? Math.min(table, Math.max(START_FLOOR, d)) : table
  if (!logs.some((l) => l.type === 'run' && l.week < w)) {
    const from = p.planFrom ?? 0
    if (d == null || w < from) return null
    let ref = d
    for (let k = from; k < w; k++) ref *= runRate(p, ref)
    return { cap: Math.max(floor, ref * runRate(p, ref)), ref, start: true }
  }
  if (w < 1 || !logs.some((l) => l.week === w - 1)) return null
  const runMin = (wk: number) => logs.filter((l) => l.type === 'run' && l.week === wk).reduce((a, l) => a + l.durationSec / 60, 0)
  // Founder, Dec 18, 2026: while the 2 weeks it reads hold the race week or a recovery week, the reference is her last
  // full build week before the race x this week's recovery factor, so the light weeks no longer drag the cap down
  const post = postRaceRef(p, w, runMin)
  if (post != null) return { cap: Math.max(floor, post * runRate(p, post)), ref: post, race: true }
  const ref = Math.max(runMin(w - 1), runMin(w - 2))
  return { cap: Math.max(floor, ref * runRate(p, ref)), ref }
}
/** The weekly-cap reference after a race: the run minutes of her last full build week (2 weeks or more before the race,
 *  no deload, runs logged) x week w's recovery factor (1 past the recovery weeks). null when the 2 weeks the cap reads
 *  hold no race or recovery week, or with no such build week. */
function postRaceRef(p: Profile, w: number, runMin: (wk: number) => number): number | null {
  const wtr = weeksToRace(p, w)
  if (wtr == null || wtr > -2 || !p.race) return null
  const n = AFTER_RACE[afterGroup(p.race.kind)].weeks.length
  if (-wtr > n + 2) return null
  const raceW = w + wtr
  for (let k = raceW - 2; k >= raceW - 8; k--) {
    if (deloadWeek(p, k)) continue
    const m = runMin(k)
    if (m > 0) return m * (afterRace(p, w)?.run ?? 1)
  }
  return null
}

/** Load growth bounds: the most an easy run grows to (min), the long run with no race or a short race (a race's own long
 *  run cap when longer: 105 half, 150 marathon), and the largest step over the table in a week. Volume grows through more
 *  runs before ever-longer ones. LOAD_CUT_MIN: the most the load cap shortens the easy runs (40% at most). */
export const GROW_MAX = { easy: 75, long: 90, k: 3 }
/** Founder, Dec 16, 2026 (step 3): a member who already runs 300 min a week or more on average over her last 4 weeks
 *  (about 60 km) earns longer runs: 90 min easy, 120 min long. With 5 runs that is about 440 min, 80 to 100 km. The
 *  single-run guard (10% over her longest run of 30 days) still sets the pace of each step. A reasoned threshold. */
export const GROW_BIG = { min: 300, easy: 90, long: 120 }
export function bigRunner(logs: Log[], w: number): boolean {
  const wk = [1, 2, 3, 4].map((k) => logs.filter((l) => l.type === 'run' && l.week === w - k).reduce((a, l) => a + l.durationSec / 60, 0))
  return wk.reduce((a, x) => a + x, 0) / 4 >= GROW_BIG.min
}
/** The most a run grows to: 75 min easy, the long run 90 (90 and 120 for a big runner), or its race's long-run cap when longer. */
export const growTop = (p: Profile, isLong: boolean, big = false) => (isLong
  ? Math.max(big ? GROW_BIG.long : GROW_MAX.long, p.race && RACE_LONG_CAP[p.race.kind] !== Infinity ? RACE_LONG_CAP[p.race.kind] : 0)
  : big ? GROW_BIG.easy : GROW_MAX.easy)
const LOAD_CUT_MIN = 0.6

export function weekPlan(p0: Profile, w: number, ov: WeekOverride | undefined, logs: Log[]): PlannedSession[] {
  const p = planFor(p0, w)
  const ids = phaseSessions(p, w)
  // Her "All next ones" day moves (engine/edits.ts) sit on the coach's placement; this week's moves (assign) on top
  const a0 = baseAssign(p, w)
  const aBase = { ...a0 }
  applyDays(p, w, ids, a0)
  const a: Partial<Record<SessionId, number | null>> = { ...a0, ...(ov?.assign ?? {}) }
  // Done sessions sit on the day they were done
  const doneIds = new Set<SessionId>()
  for (const l of logs) if (l.week === w && ids.includes(l.sessionId)) { a[l.sessionId] = weekdayFromIso(l.date); doneIds.add(l.sessionId) }
  // Founder, Dec 18, 2026: on 2 days with a race, a run follows its full body when the lift moves, unless she moved the run
  for (const id of ids) {
    const lift = liftOf(p, id)
    if (lift && ids.includes(lift) && !doneIds.has(id) && a[id] === aBase[id] && aBase[id] === aBase[lift]) a[id] = a[lift] ?? null
  }
  // Founder, Dec 18, 2026: after a half marathon, HYROX or marathon, no leg session in the 2 days after the race (3 after
  // a marathon). A leg session there moves to a free training day after them, else swaps with a later session without
  // legs, a day away from other leg sessions first, else waits for next week.
  const ar = afterRace(p, w)
  const raceDrop: Partial<Record<SessionId, string>> = {}
  const raceMoved: Partial<Record<SessionId, number>> = {}
  if (ar?.k === 1 && ar.rule.noLegs > 0) {
    const noLeg = (d: number) => daysAfterRace(p, w, d) <= ar.rule.noLegs
    const busy = (d: number) => ids.some((x) => a[x] === d)
    for (const id of ids.filter((x) => legLoad(x) && !doneIds.has(x) && a[x] != null && noLeg(a[x]!))) {
      const d = a[id]!
      const free = p.days.filter((k) => !noLeg(k) && !busy(k) && awayOn(p, iso(dateOf(p.startDate, w, k)))?.kind !== 'off').map((k) => ({ k, swap: null as SessionId | null }))
      const swaps = ids.filter((x) => x !== id && !legLoad(x) && !doneIds.has(x) && a[x] != null && !noLeg(a[x]!) && !ids.some((y) => y !== x && a[y] === a[x])).map((x) => ({ k: a[x]!, swap: x as SessionId | null }))
      const nextToLegs = (k: number) => ids.some((y) => y !== id && legLoad(y) && a[y] != null && (a[y] === (k + 1) % 7 || a[y] === (k + 6) % 7))
      const to = [...free, ...swaps].sort((x, y) => Number(nextToLegs(x.k)) - Number(nextToLegs(y.k)))[0]
      if (!to) { raceDrop[id] = `No leg session in the ${ar.rule.noLegs} days after your race. Your full plan returns next week.`; continue }
      a[id] = to.k
      if (to.swap) a[to.swap] = d
      raceMoved[id] = d
      // its run after the lift goes with it
      for (const r of ids) if (liftOf(p, r) === id && !doneIds.has(r) && a[r] === d) a[r] = a[id]!
    }
  }
  // "This week is different" (engine/away.ts): the period of each day. No training: its sessions move to the free training
  // days after it, most important first, else they pause. A paused session is never a missed one.
  const per = awayDays(p, w)
  const off = (d: number) => per[d]?.kind === 'off'
  const paused = new Set<SessionId>()
  if (per.some((x) => x?.kind === 'off')) {
    const last = Math.max(...per.map((x, k) => (x?.kind === 'off' ? k : -1)))
    const taken = new Set(ids.filter((id) => a[id] != null && (doneIds.has(id) || !off(a[id]!))).map((id) => a[id]!))
    const free = p.days.filter((d) => d > last && !off(d) && !taken.has(d))
    // Most important first, each muscle group twice a week before anything else (keepFor)
    const moving = ids.filter((id) => a[id] != null && !doneIds.has(id) && off(a[id]!))
    const kept = keepFor(moving, free.length, PRIORITY, ids.filter((id) => a[id] != null && !moving.includes(id)))
    for (const id of moving) if (!kept.includes(id)) { a[id] = null; paused.add(id) }
    for (const id of kept) a[id] = free.shift()!
  }
  // Founder, Dec 18, 2026 (SEC-16): sick with fever or chest symptoms: the sessions from that day pause until her
  // symptom-free day ("Feeling better" on Today). Paused, never missed, the days stay paused once she is better.
  const sick = new Set<SessionId>()
  if (p.sick) for (const id of ids) if (a[id] != null && !doneIds.has(id) && sickPaused(p, iso(dateOf(p.startDate, w, a[id]!)))) { a[id] = null; paused.add(id); sick.add(id) }
  const week: (SessionId | null)[] = Array(7).fill(null)
  ids.forEach((id) => { const d = a[id]; if (d != null && !week[d]) week[d] = id })
  const setup = ov?.setup ?? p.setup
  const deload = deloadWeek(p, w)
  const early = earlyDeload(p, w)
  const wtr = weeksToRace(p, w)
  const rDay = raceDay(p)
  const easy = easyOnly(p, refDate(p, w))

  // Race week: the race replaces training on its day, legs rest the 3 days before, nothing after
  if (wtr === 0 && rDay != null) {
    for (const id of ids) {
      const d = a[id]
      if (d == null || doneIds.has(id)) continue
      if (d === rDay) raceDrop[id] = 'Race day: the race is your session.'
      else if (d > rDay) raceDrop[id] = 'After your race: rest. Training returns next week.'
      else if (legLoad(id) && d >= rDay - 3) raceDrop[id] = `Race on ${DAY_LONG[rDay]}: no heavy legs in the last 3 days.`
    }
  }

  // Weekly run-time guard
  const cap = deload || wtr === 0 || wtr === -1 || comeback(p, logs, w) || walkStage(p, logs, refDate(p, w)) != null ? null : runCap(p, w, ids, logs)
  let opts: RunOpts = {}
  if (cap) {
    // The cap reads the whole week: a quality run counts as it is, the easy runs (an intervals day run easy included) scale
    const open = ids.filter((id) => META[id].kind === 'run' && !doneIds.has(id) && !raceDrop[id]).map((id) => ({ id, r: runPlan(p, id, w, logs, { day: a[id] ?? undefined }) }))
    const fixed = open.filter((x) => x.r.type === 'intervals').reduce((s, x) => s + x.r.totalMin, 0)
    const planned = open.filter((x) => x.r.type !== 'intervals').reduce((s, x) => s + x.r.totalMin, 0)
    const doneMin = logs.filter((l) => l.type === 'run' && l.week === w).reduce((s, l) => s + l.durationSec / 60, 0)
    if (planned + fixed + doneMin > cap.cap && planned > 0) {
      const scale = Math.max(0.4, (cap.cap - doneMin - fixed) / planned)
      const up = Math.round((runRate(p, cap.ref) - 1) * 100)
      // Founder, Dec 18, 2026 (SEC-09): pregnancy holds the weekly run time (+0%)
      const hold = 'During pregnancy, weekly running stays at that level.'
      opts = { scale, scaleWhy: cap.start && Math.round(cap.ref / 5) === 0
        // "Not running now": she starts from zero, the 40 min floor holds until her logged runs lift it
        ? `Run time capped at ${fmtDur(cap.cap, 5)} this week: you start with short runs, and the cap grows with each run you log. Sudden jumps in running are the top cause of running injuries.`
        : cap.start
        ? up === 0 ? `Run time capped at ${fmtDur(cap.cap, 5)} this week: you run about ${fmtDur(cap.ref, 5)} a week now. ${hold}`
          : `Run time capped at ${fmtDur(cap.cap, 5)} this week: you run about ${fmtDur(cap.ref, 5)} a week now, and running grows ${up}% a week at most. Sudden jumps in running are the top cause of running injuries.`
        : cap.race
        ? `Run time capped at ${fmtDur(cap.cap, 5)} this week, from your last full week before the race. Running builds back step by step.`
        : cap.ref > 0
        ? up === 0 ? `Run time capped at ${fmtDur(cap.cap, 5)} this week: the ${fmtDur(cap.ref, 5)} you ran in a recent week. ${hold}`
          : `Run time capped at ${fmtDur(cap.cap, 5)} this week: ${up}% above the ${fmtDur(cap.ref, 5)} you ran in a recent week. Sudden jumps in running are the top cause of running injuries.`
        : 'Your recent runs were missed: run time restarts at base level and builds again from there.' }
    }
  }

  // Training load (load.ts, founder Dec 16, 2026): the week's load, lifting and running in one unit, stays under her
  // history x 1.10. Over it: the easy and long runs shorten. Under it, with a run-time cap in place: they grow, with no
  // note (the member just progresses). Strength first keeps its short runs. A light week, a comeback or run-walk skip it.
  // Founder, Dec 18, 2026: a recovery week after a race is light too, so it neither drags the history nor grows
  const lightW = (k: number) => deloadWeek(p, k) || [0, 1, -1].includes(weeksToRace(p, k) ?? 9) || afterRace(p, k) != null
  const lc = !deload && wtr !== 0 && wtr !== 1 && !ar && !comeback(p, logs, w) && walkStage(p, logs, refDate(p, w)) == null ? loadCap(logs, w, lightW) : null
  if (lc) {
    const open = ids.filter((id) => !doneIds.has(id) && !raceDrop[id] && !paused.has(id))
    const runs = open.filter((id) => META[id].kind === 'run').map((id) => ({ id, r: runPlan(p, id, w, logs, { day: a[id] ?? undefined }) }))
    const eff = (t: RunPlan['type']) => (t === 'intervals' ? EFFORT.intervals : t === 'long' ? EFFORT.long : EFFORT.easy)
    const easyMin = runs.filter((x) => x.r.type !== 'intervals').reduce((a, x) => a + x.r.totalMin, 0) * (opts.scale ?? 1)
    const easyLoad = runs.filter((x) => x.r.type !== 'intervals').reduce((a, x) => a + x.r.totalMin * eff(x.r.type), 0) * (opts.scale ?? 1)
    const hardLoad = runs.filter((x) => x.r.type === 'intervals').reduce((a, x) => a + x.r.totalMin * EFFORT.intervals, 0)
    const liftLoad = open.filter((id) => META[id].kind === 'strength')
      .reduce((a, id) => a + strengthMinutes(plannedExercises(p, id, w, logs, setup), p.experience === 'beginner', { p, logs, w }) * EFFORT.strength, 0)
    const room = lc.cap - (weekLoad(logs, w) + easyLoad + hardLoad + liftLoad)
    if (room < 0 && easyLoad > 0) {
      const k = Math.max(LOAD_CUT_MIN, (easyLoad + room) / easyLoad)
      opts = { ...opts, scale: Math.max(0.4, (opts.scale ?? 1) * k), scaleWhy: opts.scaleWhy ?? 'Lighter runs this week: your training grows about 10% a week at most, from what you really did in the last 4 weeks. Steady growth keeps you injury-free.' }
    } else if (room > 0 && easyMin > 0 && cap && !opts.scale && priorityOf(p) !== 'strength') {
      const doneMin = logs.filter((l) => l.type === 'run' && l.week === w).reduce((a, l) => a + l.durationSec / 60, 0)
      const doneEasy = logs.filter((l) => l.type === 'run' && l.week === w && l.sessionId !== 'intervals').reduce((a, l) => a + l.durationSec / 60, 0)
      const fixed = runs.filter((x) => x.r.type === 'intervals').reduce((a, x) => a + x.r.totalMin, 0)
      // One growth factor for every easy and long run, each stopping at its top: the factor is solved so the room in
      // load and in run time is used by the runs that can still grow (a long run at its top leaves its share to the others)
      const big = bigRunner(logs, w)
      const easyRuns = runs.filter((x) => x.r.type !== 'intervals').map((x) => ({ m: x.r.totalMin, top: Math.max(x.r.totalMin, growTop(p, x.r.type === 'long', big)), e: eff(x.r.type) }))
      const at = (g: number) => easyRuns.reduce((a, x) => ({ min: a.min + Math.min(x.top, x.m * g), load: a.load + x.e * Math.min(x.top, x.m * g) }), { min: 0, load: 0 })
      // 80/20 reads the grown minutes: longer easy runs give the quality run room for more reps, so its own minutes and
      // load are read again at each factor and the week stays under both caps
      const q = runs.find((x) => x.r.type === 'intervals')
      const qAt = (easy: number) => (q ? runPlan(p, q.id, w, logs, { day: a[q.id] ?? undefined, easyMin: easy + doneEasy }).totalMin : 0)
      const fits = (g: number) => { const t = at(g), qm = q ? qAt(t.min) : fixed; return t.load + (qm - fixed) * EFFORT.intervals <= easyLoad + room && t.min + qm <= cap.cap - doneMin }
      let lo = 1, hi = GROW_MAX.k
      if (fits(hi)) lo = hi
      else for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid }
      if (lo > 1.05) opts = { ...opts, grow: lo }
    }
  }

  // 80/20 (founder, Dec 16, 2026): the quality run reads the week's other runs at their real minutes (grown, added,
  // capped; a done run at its logged time), not their base minutes
  const weekEasy = ids.filter((id) => META[id].kind === 'run' && id !== 'intervals' && a[id] != null && !raceDrop[id] && !paused.has(id))
    .reduce((t, id) => t + (doneIds.has(id) ? logs.filter((l) => l.week === w && l.sessionId === id).reduce((x, l) => x + l.durationSec / 60, 0) : runPlan(p, id, w, logs, { ...opts, day: a[id] ?? undefined }).totalMin), 0)

  const cuts = setCuts(p, w, logs, setup)
  const setRamp = cuts ? rampCap(p, w, 'sets') : null
  // First session back after a "No training" period: lighter once (AWAY_BACK). A comeback ramp, a deload or race week
  // already make it lighter.
  const back = !deload && wtr !== 0 && !comeback(p, logs, w) ? backFrom(p, logs, w) : null
  const dayIso = (d: number) => iso(dateOf(p.startDate, w, d))
  // Same day and 48 h (letters: lift-or-run-first, lifting-and-running-same-week). 2 sessions on one day: run first,
  // lift at least 6 h later; lift first when strength leads. Intervals on the day of heavy legs, or the day before or
  // after them, become an easy run of 30 min at most: a hard run needs 48 h from heavy legs.
  const on = (d: number) => ids.filter((x) => a[x] === ((d % 7) + 7) % 7 && !raceDrop[x] && !paused.has(x))
  const runFirst = priorityOf(p) !== 'strength'
  const legsNear = (d: number) => on(d).some(legLoad) ? 'today' : on(d - 1).some(legLoad) ? 'yesterday' : on(d + 1).some(legLoad) ? 'tomorrow' : null
  // Running first, an easy run sharing its day with legs goes first, 30 min at most. A run after the lift on 2 days with
  // a race always follows it (founder, Dec 18, 2026)
  const easyFirst = (id: SessionId, d: number) => priorityOf(p) === 'run' && (id === 'easy' || isExtra(id)) && !liftOf(p, id) && on(d).some((x) => META[x].kind === 'strength' && legLoad(x))
  const backId = back ? ids.filter((id) => a[id] != null && !doneIds.has(id) && !raceDrop[id] && dayIso(a[id]!) > back.a.to && !off(a[id]!)).sort((x, y) => a[x]! - a[y]!)[0] ?? null : null
  const cbNow = comeback(p, logs, w)
  const out: PlannedSession[] = ids.map((id) => {
    const m = META[id]
    let day = a[id] ?? null
    if (raceDrop[id]) day = null
    const aw = day != null ? per[day] : null
    const sSetup = awaySetup(aw) ?? setup
    // Her edits (engine/edits.ts): swaps take their slot, then her sets, reps, loads and added moves. The deload, taper
    // and comeback rules below and in suggest() run on what she chose
    const ed = m.kind === 'strength' ? editOf(p, w, ov, id) : null
    const sw = editSwaps(ed)
    let exercises = m.kind === 'strength' ? plannedExercises(awayProfile(Object.keys(sw).length ? { ...p, swaps: { ...p.swaps, ...sw } } : p, aw), id, w, logs, sSetup) : []
    if (ed) exercises = applyEdit(p, w, ed, exercises, logs, sSetup, deload)
    // Another kit: a move it cannot do leaves, main lifts never (the slot falls back to the closest move)
    if (sSetup !== setup) exercises = exercises.filter((e) => e.main || available(byId(e.exId), SETUP_EQUIPMENT[sSetup]))
    // Founder, Dec 18, 2026: a leg session the day after another one gets a lighter day (backToBack)
    const b2b = m.kind === 'strength' && day != null && legLoad(id) && on(day - 1).some(legLoad) ? backToBack(p, id, w, exercises, sSetup, logs) : null
    if (b2b) exercises = b2b.exercises
    const full = exercises.length
    // Less time: the main lift and the next 2 moves stay, the extra moves and finishers go
    if (aw?.kind === 'short') exercises = exercises.filter((e) => e.focus !== 'finisher').slice(0, 3)
    if (id === backId && back) exercises = exercises.map((e) => ({ ...e, sets: Math.max(2, e.sets - 1), ret: { factor: AWAY_BACK.load, since: back.since, week: 0, weeks: 1, gap: back.gap } }))
    const backWhy = back ? `First run back after ${back.gap} days off:` : ''
    const ro: RunOpts = id === backId && back
      ? id === 'intervals' ? { reps: AWAY_BACK.reps, repsWhy: `${backWhy} 25% fewer reps. Your full plan returns next session.` }
        : { ...opts, scale: (opts.scale ?? 1) * AWAY_BACK.run, scaleWhy: `${opts.scaleWhy ? `${opts.scaleWhy} ` : ''}${backWhy} 20% shorter. Your full plan returns next session.` }
      : opts // a quality run ignores the time scale (intervalsPlan); an intervals day run easy takes it
    const near = id === 'intervals' && day != null && !doneIds.has(id) ? legsNear(day) : null
    // the order on a shared day is the pair note's job (below). Founder, Dec 18, 2026: running first, an easy run before
    // legs on the same day runs 30 min at most (letter lift-or-run-first: a longer run before legs costs reps)
    const rOpts = { ...ro, day: day ?? undefined, ...(m.kind === 'run' && day != null && !doneIds.has(id) && easyFirst(id, day) ? { max: 30 } : {}) }
    const run = m.kind === 'run' ? runPlan(p, id, w, logs, near ? { ...rOpts, easyMin: weekEasy, easy: { max: 30, why: `Heavy legs ${near}: an easy run of 30 min at most instead of ${stationsWeek(p, w) ? 'run + stations' : 'intervals'}. A hard run needs 48 h from heavy legs.` } } : id === 'intervals' ? { ...rOpts, easyMin: weekEasy } : rOpts) : undefined
    const durationMin = run ? run.totalMin : strengthMinutes(exercises, p.experience === 'beginner', { p, logs, w })
    const notes: CoachNote[] = []
    if (deload) notes.push({ k: 'deload', text: deloadNote(p, id, w, early?.why, ids.some((x) => META[x].kind === 'run'), run?.walk != null) })
    if (m.kind === 'strength') {
      const ret = exercises.find((e) => e.ret)?.ret
      if (id === backId && back) notes.push({ k: 'return', text: `First session back after ${back.gap} days off: loads at ${Math.round(AWAY_BACK.load * 100)}%, 1 fewer set. Your full plan returns next session.` })
      else if (ret) notes.push({ k: 'return', text: `${ret.weeks > 1 ? `Comeback week ${ret.week + 1} of ${ret.weeks}` : 'Comeback week'} after ${ret.gap} days off: loads start at ${Math.round(ret.factor * 100)}% of what you lifted before${ret.week === 0 ? ', 1 fewer set' : ''}. ${ret.weeks > 1 ? 'They climb back about 10% a week.' : 'Your full plan returns next week.'}` })
      for (const e of exercises) {
        if (e.painSwap) notes.push({ k: 'pain', text: `Your ${zoneLabel(e.painSwap.zone)} hurt recently: ${byId(e.painSwap.from).name} becomes ${byId(e.exId).name}. Back after 2 pain-free sessions that load it, or 10 days with no new report.` })
        else if (e.pain) notes.push({ k: 'pain', text: `Your ${zoneLabel(e.pain)} hurt recently: ${byId(e.exId).name} stays, ${byId(e.exId).loadType === 'weight' ? '20% lighter' : '20% fewer reps'}, pain-free range only.` })
        // Founder, Dec 18, 2026 (SEC-02): the 7-day step after the zone clears
        else if (e.back?.ease) notes.push({ k: 'pain', text: `Your ${zoneLabel(e.back.zone)} is pain-free again: ${byId(e.exId).name} at 90% of your usual ${byId(e.exId).loadType === 'weight' ? 'load' : 'reps'} at most until ${fmtShort(easeUntil(e.back))}.` })
      }
      // Founder, Dec 18, 2026 (SEC-09): pregnancy caps effort at 7 out of 10 (RPE 7 = 3 reps left)
      if (pregnantOf(p)) notes.push({ k: 'hold', text: 'Pregnancy: effort 7 out of 10 at most, 3 or more reps left on each set. No load increase after a set at 8 out of 10.' })
      if (easy && exercises.some((e) => e.hold === 'easy')) notes.push({ k: 'hold', text: easyWhy(easy, 'No load increases') })
      if (wtr === 1 || wtr === 0) notes.push({ k: 'taper', text: `${wtr === 0 ? 'Race this week' : 'Race next week'}: 1 fewer set, loads stay the same. Strength holds while your legs freshen up.` })
      // Founder, Dec 18, 2026: recovery after a half marathon, HYROX or marathon
      const mv = raceMoved[id]
      if (mv != null && ar) notes.push({ k: 'race', text: `Moved from ${DAY_LONG[mv]}: no leg session in the ${ar.rule.noLegs} days after your race.` })
      if (ar?.k === 1 && ar.rule.legSet && !cbNow && exercises.some((e) => LOWER.includes(byId(e.exId).pattern))) notes.push({ k: 'race', text: `Week after your race: leg moves 1 set lighter${ar.rule.load ? `, at ${Math.round(ar.rule.load * 100)}% of your usual loads` : ''}. Upper body unchanged.` })
      if (b2b) notes.push({ k: 'hold', text: b2b.why })
      for (const e of exercises.filter((x) => x.focus)) {
        const f = focusList(p, w).find((x) => x.kind === 'lift' && x.exIds.includes(e.exId))
        const name = byId(e.exId).name
        const what = e.focus === 'first' ? `${name} goes first, with 1 extra set.` : `${name}, 2 extra sets at the end.`
        notes.push({ k: 'focus', text: f && f.metricId === TARGET_ID ? focusNote(p, f, what)
          : f && f.label !== name ? `Your focus, ${f.label}: ${what} You starred it in Progress.`
          : `Your focus: ${what} You starred it in Progress.` })
      }
      const cut = cuts ? exercises.reduce((n, e) => n + (cuts[e.slot] ?? 0), 0) : 0
      if (cut && setRamp) notes.push({ k: 'cap', text: `New plan, ramp week ${setRamp.k + 1} of ${setRamp.weeks}: ${cut} fewer set${cut > 1 ? 's' : ''} this session. Lifting volume rises ${pct(setRamp.rate)}% a week until your full plan.` })
      if (aw && aw.kind !== 'off') {
        const until = fmtShort(aw.to)
        const gone = full - exercises.length
        notes.push({ k: 'travel', text: aw.kind === 'bodyweight' ? `Bodyweight only until ${until}: the bodyweight version of your session. Your usual moves come back after.`
          : aw.kind === 'gym' ? `Another gym until ${until}: moves picked for ${KIT_TEXT[sSetup]}. Your usual moves come back after.`
          : `Less time until ${until}: main lift kept${gone > 0 ? `, ${gone} extra move${gone > 1 ? 's' : ''} dropped` : ''}. Your full session comes back after.` })
      } else if (setup !== p.setup) notes.push({ k: 'travel', text: 'Dumbbell week: the dumbbell version of your session. Your usual moves come back next week.' }) // a travel week from an older version
      const lead = exercises.find((e) => e.main)
      // choose() rotates only the slots with 2 options for the kit; the first block has nothing to rotate from
      const acc = blockNum(p, w) > 0 ? ' Accessory moves switch when your kit has 2 options. Main lifts stay the same.' : ''
      if (blockWeek(p, w) === 0 && lead && p.experience !== 'beginner') notes.push({ k: 'block', text: blockKind(p, w) === 'strength' ? `New block: heavier main lift, ${lead.repMin} to ${lead.repMax} reps, 3 min rest.${acc}` : `New block: ${lead.repMin} to ${lead.repMax} reps on the main lift, more total work.${acc}` })
    }
    if (run?.notes) notes.push(...run.notes.map((n) => (id === backId && n.text.includes(backWhy) && backWhy ? { ...n, k: 'return' as const } : n)))
    const title = run?.walk != null ? 'Run-walk' : run?.stations ? 'Run + stations' : run && run.type !== id && id === 'intervals' ? 'Easy run' : run?.name ?? m.title
    return {
      key: `${w}:${id}`, week: w, id, kind: m.kind, title, short: m.short, day, deload, setup: sSetup, notes,
      ...(hasEdit(p, ov, w, id) ? { edited: true as const } : {}),
      ...(sick.has(id) ? { sick: true as const } : paused.has(id) ? { away: 'off' as const } : aw ? { away: aw.kind } : {}),
      durationMin, why: raceDrop[id] ?? (sick.has(id) ? 'Paused while you are sick. Nothing counts as missed.' : paused.has(id) ? pausedWhy(p, w) : day == null ? (w === (p.planFrom ?? 0) && !ov?.assign?.[id] ? 'Your first week starts mid-week: this one joins from Monday.' : 'No free day left this week.') : run?.walk != null ? `Run-walk on ${DAY_LONG[day]}: short runs with walking breaks build your running base without overloading legs that are new to it.`
        : liftOf(p, id) && a[liftOf(p, id)!] === day ? `Easy run right after ${liftTitle(liftOf(p, id)!)}: tired legs can still jog at talking pace, and your engine grows for the race.`
        : (run?.stations ? (t: string) => t.replace(/^Intervals/, 'Run + stations') : (t: string) => t)(why(run && run.type !== 'intervals' && (id === 'intervals' || isExtra(id)) ? 'easy' : id, week, day))), exercises, run,
    }
  })
  // 2 sessions on one day, said once, on the session that comes first. Founder, Dec 18, 2026: an easy run comes after the
  // lift (right after, or later that day). Run first and 6 h between them stay for intervals, run + stations and the
  // long run; strength first lifts first. Running first runs an easy run before legs, 30 min at most (easyFirst).
  const first: Partial<Record<number, 'run' | 'strength'>> = {}
  for (const d of [0, 1, 2, 3, 4, 5, 6]) {
    const r = out.find((x) => x.day === d && x.kind === 'run' && on(d).includes(x.id)), l = out.find((x) => x.day === d && x.kind === 'strength' && on(d).includes(x.id))
    if (!r || !l) continue
    const hard = !!r.run && r.run.walk == null && (r.run.type === 'intervals' || r.run.type === 'long')
    const runOn = hard ? runFirst : easyFirst(r.id, d)
    const text = hard ? (runFirst ? '2 sessions today: run first, lift at least 6 hours later.' : '2 sessions today: lift first, run easy after, at least 6 hours later.')
      : runOn ? 'Easy run first, 30 min at most, then your lift right after or later today. A longer run before legs costs you reps.'
      : 'Lift first, then your easy run right after, or later today.'
    first[d] = runOn ? 'run' : 'strength'
    const s = runOn ? r : l
    const ns = (s.notes ??= [])
    ns.splice(s.kind === 'run' ? ns.length - (s.run?.notes?.length ?? 0) : ns.length, 0, { k: 'mix', text })
  }
  return out.sort((x, y) => (x.day ?? 9) - (y.day ?? 9) || (x.kind === y.kind ? 0 : x.kind === (first[x.day ?? 9] ?? (runFirst ? 'run' : 'strength')) ? -1 : 1))
}

/** "full body A": a lift's title inside a sentence. */
const liftTitle = (id: SessionId) => lc(META[id].title)

/** Founder, Dec 18, 2026: a leg session the day after another leg session. Its lunge slot becomes a core move (an upper
 *  body accessory when the session already has core work), and its main lift keeps its sets with no load increase (hold).
 *  Weekend-only members get full body A, then full body B the next day. */
function backToBack(p: Profile, id: SessionId, w: number, xs: PlannedExercise[], setup: EquipmentSetup, logs: Log[]): { exercises: PlannedExercise[]; why: string } {
  const tpl = TEMPLATES[id] ?? []
  const li = tpl.findIndex((s) => s.pattern === 'lunge')
  const at = li < 0 ? -1 : xs.findIndex((e) => e.slot === `${id}.${li}`)
  const main = xs.find((e) => e.main)
  let swap: { from: string; to: string } | null = null
  let out = xs.map((e) => (e.main ? { ...e, hold: e.hold ?? ('legs' as const) } : e))
  if (at >= 0) {
    const pattern: Pattern = tpl.some((s) => s.pattern === 'core') ? 'raise' : 'core'
    const eq = eqOf(setup)
    const pain = activePain(logs, refDate(p, w))
    const taken = new Set([...xs.map((e) => e.exId), ...(p.notInGym ?? []).map((n) => n.exId)])
    const ex = candidatesFor(pattern, eq).find((c) => available(c, eq) && !taken.has(c.id) && !stressOf(c).some((z) => pain.includes(z)))
    if (ex) {
      const old = xs[at]
      const range: [number, number] = ex.loadType === 'weight' ? (pattern === 'raise' ? [12, 15] : [10, 15]) : OWN_RANGE[ex.id] ?? [8, 15]
      const { pain: _p, painSwap: _s, focus: _f, load: _l, lighter: _g, ...keep } = old
      out = out.map((e, i) => (i === at ? { ...keep, exId: ex.id, repMin: range[0], repMax: range[1], rest: 60 } : e))
      swap = { from: byId(old.exId).name, to: byId(ex.id).name }
    }
  }
  const lead = main ? byId(main.exId).name : 'Your main lift'
  return { exercises: out, why: `Legs yesterday too: ${swap ? `${swap.from} becomes ${swap.to}, and ` : ''}${lead} gets no load increase today. Your legs get a lighter day.` }
}

/** Why a session of week w is paused: the "No training" period of that week. Nothing counts as missed. */
function pausedWhy(p: Profile, w: number): string {
  const a = awayDays(p, w).find((x) => x?.kind === 'off')
  return a ? `Paused: no training ${awayRange(a)}. Nothing counts as missed.` : 'Paused: no training this week. Nothing counts as missed.'
}

/** The note of an easy-only day (founder, Dec 18, 2026): still tired (CHG-16) or back from sick (SEC-16). */
function easyWhy(e: { why: 'tired' | 'sick'; until: string }, lead: string): string {
  return `${lead}: ${e.why === 'tired' ? 'you have felt tired for a while' : 'you are back from being sick'}. Easy days until ${fmtShort(e.until)}, then your plan picks up.`
}

/** The deload note on a session of week w. Strength-only plans never read about runs.
 *  Founder, Dec 18, 2026: the planned deload keeps the same weights (letter lifting-and-running-same-week). */
function deloadNote(p: Profile, id: SessionId, w: number, why: string | undefined, runs: boolean, walk: boolean): string {
  if (why) return `Deload brought forward: ${why}. Half the sets, loads at 80%${runs ? ', runs 40% shorter, no intervals' : ''}.`
  const need = (p.deloadNeed ?? []).find((d) => d.w === w)?.why
  if (META[id].kind === 'strength') return `Deload week${need ? `: ${lc(need)}` : ''}. Half the sets, same weights, 3 reps left in the tank. Your build weeks turn into progress.`
  if (walk) return 'Deload week: 25% fewer run-walk repeats, same stage.'
  if (id === 'intervals') return 'Deload week: short reps at your 5K pace, about half the usual distance.'
  return `Deload week: runs ${Math.round((1 - deloadRunFactor(p, w)) * 100)}% shorter, same easy pace.`
}

// ---------- Program: what the member is training for, in one line ----------
export interface Program { name: string; line: string }

/** The program this week in a name and one line, with the numbers of the rules above.
 *  One copy source for Today, Plan, Profile and the first week. Week events (early deload, comeback,
 *  race countdown, starred metrics) stay in weekFocus. Pass the logs when known: run-walk depends on them. */
export function program(p0: Profile, w: number, logs: Log[] = []): Program {
  const p = planFor(p0, w)
  const hybrid = p.mode === 'hybrid', beg = p.experience === 'beginner', heavy = blockKind(p, w) === 'strength'
  const pr = priorityOf(p), wtr = weeksToRace(p, w)
  const race = hybrid && p.race ? raceLabelOf(p.race) : null
  const runs = sessionsFor(p).filter((id) => META[id].kind === 'run')
  // every main lift of the week: the deadlift on Lower body B runs 1 rep lower than the squat
  const ranges = strengthIds(p).flatMap((id) => (TEMPLATES[id] ?? []).filter((s) => s.main)).map((s) => weightRange(p, w, s))
  const [lo, hi] = ranges.length ? [Math.min(...ranges.map((r) => r[0])), Math.max(...ranges.map((r) => r[1]))] : [6, 8]
  const mainSets = setsFor(p, w, true), restSets = setsFor(p, w, false)
  const lifts = `${mainSets} sets of ${lo} to ${hi} reps`
  const holds = `Lifting holds: ${mainSets} sets on main lifts, ${restSets} on the rest.`
  const walk = runs.length > 0 && walkStage(p, logs, refDate(p, w)) != null
  const raceBlock = race != null && pr !== 'strength' && wtr != null && wtr >= 2 && wtr <= 8

  const name = !hybrid ? (beg ? 'Strength foundation' : heavy ? 'Strength block' : 'Volume block')
    : race && wtr === 0 ? `${race} race week`
    : race && wtr === 1 ? `${race} taper`
    : raceBlock ? `${race} race block`
    : pr === 'strength' ? 'Strength first' : pr === 'run' ? 'Running first' : 'Balanced hybrid'

  // Run minutes come from the week's own sessions, so the line matches what Today and Plan show
  let wk: PlannedSession[] | null = null
  const planned = () => (wk ??= weekPlan(p, w, undefined, logs))
  const runMin = (id: SessionId) => planned().find((s) => s.id === id)?.run?.totalMin ?? runPlan(p, id, w, logs).totalMin
  const span = (xs: number[]) => (Math.min(...xs) === Math.max(...xs) ? fmtDur(xs[0]) : `${fmtDur(Math.min(...xs))} to ${fmtDur(Math.max(...xs))}`)
  if (race && wtr === 0) {
    const rm = planned().filter((s) => s.kind === 'run' && s.day != null && s.run).map((s) => s.run!.totalMin)
    return { name, line: `Race on ${DAY_LONG[raceDay(p)!]}. ${walk ? 'Runs stay run-walk, ' : rm.length ? `Runs of ${span(rm)}, ` : ''}${mainSets} sets on main lifts. Legs rest in the 3 days before.` }
  }
  if (race && wtr === 1) return { name, line: `Race next week: ${walk ? 'runs stay run-walk' : 'easy and long runs 30% shorter'}, ${mainSets} sets on main lifts, loads stay the same. You arrive fresh.` }
  if (deloadWeek(p, w)) {
    const run = walk ? 'run-walk as usual' : [runs.includes('easy') ? `easy runs ${fmtDur(runMin('easy'))}` : '', runs.includes('long') ? `long run ${fmtDur(runMin('long'))}` : ''].filter(Boolean).join(', ')
    // Founder, Dec 18, 2026: a planned deload keeps the same weights; an early one runs at 80%
    const early = earlyDeload(p, w) != null
    return { name, line: `Deload week: half the sets, ${early ? 'loads at 80%' : 'same weights'}${run ? `, ${run}` : ''}. ${mainSets} sets on main lifts with ${early ? DELOAD.rirEarly : DELOAD.rir} reps left in the tank.` }
  }
  if (!hybrid) {
    return {
      name, line: beg ? `Main lifts: ${lifts}. The weight goes up once every set reaches the top of its range.`
        : heavy ? `Main lifts: ${lifts}, 3 min rest. Heavier loads turn the muscle you built into max strength.`
        : `Main lifts: ${lifts}, 2.5 min rest. More total work builds muscle for your next strength block.`,
    }
  }
  if (raceBlock) {
    const er = runs.includes('long') ? 'long' : runs.includes('easy') ? 'easy' : null
    const long = er && !walk ? runMin(er) : 0
    return { name, line: `Race in ${wtr} weeks.${long ? ` ${er === 'long' ? 'Long' : 'Easy'} run this week: ${fmtDur(long)}.` : ''} ${holds}` }
  }
  if (race && pr === 'strength' && wtr != null && wtr >= 2 && wtr <= 10 && runs.length) {
    const er = runs.includes('long') ? 'long' : 'easy'
    const long = walk ? 0 : runMin(er)
    return { name, line: `Race in ${wtr} weeks.${long ? ` ${er === 'long' ? 'Long' : 'Easy'} run this week: ${fmtDur(long)}.` : ''} ${legPrep(p, w) ? 'Leg moves 1 set lighter, so you run fresher. Upper body unchanged.' : `Main lifts: ${lifts}.`}` }
  }
  const walkLine = walk ? 'Your runs are run-walk until you run 30 min non-stop.' : null
  if (pr === 'strength') return { name, line: `Main lifts: ${lifts}.${runs.length ? ` ${walkLine ?? 'Easy runs stay at 35 min or less, so your legs recover for heavy lifts.'}` : ''}` }
  const more = [runs.includes('easy') ? 'easy runs 5 min longer' : '', runs.includes('long') ? 'long runs 10 min longer' : ''].filter(Boolean).join(', ')
  const moreLine = more ? `${more.charAt(0).toUpperCase()}${more.slice(1)} than balanced.` : ''
  if (pr === 'run') return { name, line: `${runs.length && (walkLine ?? moreLine) ? `${walkLine ?? moreLine} ` : ''}${holds}` }
  // ENG-7: the next lighter week from this week, not a fixed "week 5"; intervals change shape rather than grow
  const light = Array.from({ length: 2 * OLD_LEN }, (_, k) => w + k).find((x) => deloadWeek(p, x)) ?? blockPos(p, w).start + blockLen(p, w) - 1
  const grows = [runs.includes('easy') ? 'easy' : '', runs.includes('long') ? 'long' : ''].filter(Boolean).join(' and ')
  const build = `${grows ? `${grows.charAt(0).toUpperCase()}${grows.slice(1)} runs get longer until week ${light}.` : 'Interval sets change each week.'} Every run gets lighter in week ${light + 1}.`
  return { name, line: `Main lifts: ${lifts}.${runs.length ? ` ${walkLine ?? build}` : ''}` }
}

/** Where a week sits before a race the plan trains for, with the names program() uses. */
export type RacePhase = 'build' | 'block' | 'taper' | 'race' | 'after'
export const PHASE_LABEL: Record<RacePhase, string> = { build: 'Build', block: 'Race block', taper: 'Taper', race: 'Race week', after: 'Week after' }

/** The race phase of week w: race block 2 to 8 weeks out (not for strength first), taper 1 week out, race week, week after.
 *  null without a race the plan trains for (no race, no date, a meet or a show), or after the week after. */
export function racePhase(p0: Profile, w: number): RacePhase | null {
  const p = planFor(p0, w)
  const wtr = weeksToRace(p, w)
  if (wtr == null || wtr < -1) return null
  if (wtr === -1) return 'after'
  if (wtr === 0) return 'race'
  if (wtr === 1) return 'taper'
  return priorityOf(p) !== 'strength' && wtr <= 8 ? 'block' : 'build'
}

/** One line per session: what it trains, in numbers. Shown under the session title. */
export function sessionFocus(s: PlannedSession): string {
  const r = s.run
  if (r) {
    if (r.walk != null) return `Run-walk stage ${r.walk + 1} of ${WALK_STAGES.length}: builds up to 30 min of running non-stop.`
    if (r.type === 'intervals') return r.stations ? `Run + stations: ${r.summary}.` : s.deload ? `${r.name ?? 'Short reps'}, deload week: ${r.summary} at your 5K pace, relaxed.` : `${r.name ?? 'Quality run'}: ${r.summary}.`
    return `${r.type === 'long' ? 'Endurance' : 'Aerobic base'}: ${fmtDur(r.totalMin)} in zone 2.`
  }
  const m = s.exercises.find((e) => e.main) ?? s.exercises[0]
  if (!m) return ''
  const ex = byId(m.exId)
  return `Main lift: ${ex.name}, ${m.sets} sets of ${m.repMin} to ${m.repMax}${ex.loadType === 'time' ? ' s' : ' reps'}.`
}

/** Week-level events: what is different this week, and why. The program itself is program(). */
export function weekFocus(p0: Profile, w: number, logs: Log[]): string[] {
  const p = planFor(p0, w)
  const out: string[] = []
  const wtr = weeksToRace(p, w)
  const cb = comeback(p, logs, w)
  const early = earlyDeload(p, w)
  const away = awayWeekLine(p, w, sessionsFor(p).some((id) => META[id].kind === 'run'))
  if (away) out.push(away)
  if (early) out.push(`Deload brought forward: ${early.why} in the last 10 days. A lighter week now protects the next 4.${sessionsFor(p).some((id) => META[id].kind === 'run') ? ' Easy runs only.' : ''}`)
  // Race week, taper and race block are in the program's name: only the countdown and the week after show here
  if (p.mode === 'hybrid' && p.race && wtr != null) {
    const race = raceLabelOf(p.race)
    const ar = afterRace(p, w)
    // Founder, Dec 18, 2026: the recovery follows the distance (AFTER_RACE)
    if (ar) out.push(afterLine(ar))
    else if (wtr >= 2 && priorityOf(p) === 'strength') out.push(`${race} in ${wtr} weeks. Strength stays first. ${wtr <= 10 ? 'Your easy run grows for the race' : 'Your easy run starts growing 10 weeks out'}, and leg moves drop 1 set from 4 weeks out.`)
    else if (wtr > 8) out.push(`${race} in ${wtr} weeks. The race block starts in ${wtr - 8} week${wtr - 8 > 1 ? 's' : ''}.`)
  }
  if (cb) out.push(cb.weeks > 1 ? `Comeback week ${cb.week + 1} of ${cb.weeks}: ${cb.gap} days off, so loads and run time restart lower and climb back fast.` : `Comeback week: ${cb.gap} days off, so loads and run time restart a little lower. Your full plan returns next week.`)
  if (p.focus?.length) out.push(focusActive(p, w, logs) ? `Your focus: ${p.focus.map((f) => f.label).join(' and ')}. A little more work on ${p.focus.length > 1 ? 'them' : 'it'} this week, set in Progress.` : `Your focus, ${p.focus.map((f) => f.label).join(' and ')}, pauses this week: recovery comes first.`)
  // The goal-change ramp comes last, so a race countdown, an early deload or a comeback keeps the first line
  const rr = rampNow(p, w, logs)
  if (rr) out.push(`Your new plan ramps in: week ${rr.k + 1} of ${rr.weeks}. ${rr.run && rr.sets ? 'Running and lifting rise' : rr.run ? 'Running rises' : 'Lifting rises'} about ${pct(rr.rate)}% a week.`)
  return out
}

/** The week line of a recovery week after a race. */
function afterLine(ar: NonNullable<ReturnType<typeof afterRace>>): string {
  const cut = Math.round((1 - ar.run) * 100), r = ar.rule
  const back = ar.k === ar.n ? 'Normal training returns next week.' : 'Training builds back step by step.'
  if (ar.k > 1) return `${ar.k} weeks after your race: ${cut}% less running, ${ar.q === 'strides' ? 'easy runs with strides' : ar.q === 'thr' ? 'threshold or sub-threshold work only' : 'sub-threshold work only'}. ${back}`
  if (ar.q === 'day5') return `Week after your race: ${cut}% less running. Strides from day 3, quality from day 5. ${back}`
  const legs = r.noLegs ? ` No leg session for ${r.noLegs} days, then leg moves 1 set lighter${r.load ? ` at ${Math.round(r.load * 100)}% loads` : ''}.` : ''
  return `Week after your race: ${cut}% less running, all easy, no intervals.${legs} ${back}`
}

/** The ramp of week w when it really trims the week (runRamp or setCuts), else null: run-walk, a deload or a week
 *  already under its cap shows no ramp line. k and weeks: the longer of the two ramps. */
export function rampNow(p0: Profile, w: number, logs: Log[] = []): { k: number; weeks: number; rate: number; run: boolean; sets: boolean } | null {
  const p = planFor(p0, w)
  const run = runRamp(p, w, logs) != null, sets = setCuts(p, w, logs) != null
  if (!run && !sets) return null
  const cs = [run ? rampCap(p, w, 'run') : null, sets ? rampCap(p, w, 'sets') : null].filter((x) => x != null)
  const top = cs.reduce((a, b) => (b.weeks > a.weeks ? b : a))
  return { k: top.k, weeks: top.weeks, rate: Math.max(...cs.map((x) => x.rate)), run, sets }
}

function weekdayFromIso(s: string): number {
  const [y, m, d] = s.split('-').map(Number)
  return (new Date(y, m - 1, d).getDay() + 6) % 7
}

/** The order sessions are kept in when days run short (missed days, "No training", more sessions than days). Founder
 *  rule (Dec 13, 2026): every muscle group at least twice a week, all year, so both full bodies outrank intervals and
 *  easy runs in every priority. keepFor reads it after the muscle-group count. */
const PRIORITY: SessionId[] = ['lower', 'full_a', 'full_b', 'intervals', 'upper', 'long', 'lower_b', 'upper_b', 'easy', 'easy_b', 'easy_c']
/** A short first week: the first lifting session, an easy run, the second lifting session (docs/coaching-engine.md,
 *  Short first week), intervals last: the app does not know her pace yet. */
const FIRST_WEEK: SessionId[] = ['lower', 'full_a', 'easy', 'upper', 'full_b', 'long', 'lower_b', 'upper_b', 'intervals', 'easy_b', 'easy_c']

/** The n sessions kept when days run short. First the founder rule (Dec 13, 2026): the most muscle-group sessions,
 *  each group counted up to twice with the sessions already done this week (a full body counts for legs and upper
 *  body). Then the order (PRIORITY, or a starred run first). A maintenance week has 1 full body: the count is the same
 *  for every pick, so the order decides. */
export function keepFor(rest: SessionId[], n: number, order: SessionId[] = PRIORITY, done: SessionId[] = []): SessionId[] {
  const sorted = [...rest].sort((a, b) => order.indexOf(a) - order.indexOf(b))
  if (n >= sorted.length) return sorted
  if (n <= 0) return []
  const cov = (xs: SessionId[]) => { const all = [...done, ...xs]; return Math.min(2, all.filter(legLoad).length) + Math.min(2, all.filter(upperLoad).length) }
  let best: SessionId[] | null = null, bestCov = -1
  const pick = (i: number, cur: SessionId[]) => {
    if (cur.length === n) { const c = cov(cur); if (c > bestCov) { best = [...cur]; bestCov = c } return } // sorted: the first of a tie is the most important
    for (let k = i; k <= sorted.length - (n - cur.length); k++) pick(k + 1, [...cur, sorted[k]])
  }
  pick(0, [])
  return best ?? sorted.slice(0, n)
}

/** Missed-session handling: move what still fits, drop the least important, never stack. */
export function reconcile(p0: Profile, w: number, todayIdx: number, ov: WeekOverride | undefined, logs: Log[], skippedToday: string[]): WeekOverride | null {
  const p = planFor(p0, w)
  const plan = weekPlan(p, w, ov, logs)
  const done = new Set(logs.filter((l) => l.week === w).map((l) => l.sessionId))
  const missed = plan.filter((s) => s.day != null && !done.has(s.id) && (s.day < todayIdx || (s.day === todayIdx && skippedToday.includes(s.key))))
  if (!missed.length) return null
  const firstFree = missed.some((s) => s.day === todayIdx) ? todayIdx + 1 : todayIdx
  const fixed: (SessionId | null)[] = Array(7).fill(null)
  plan.forEach((s) => { if (done.has(s.id) && s.day != null) fixed[s.day] = s.id })
  const remaining = plan.filter((s) => !done.has(s.id) && s.day != null).map((s) => s.id)
  const freeDays = p.days.filter((d) => d >= firstFree && !fixed[d] && awayOn(p, iso(dateOf(p.startDate, w, d)))?.kind !== 'off') // never onto a day off (engine/away.ts)
  const rf = focusList(p, w).find((f) => f.kind === 'run')
  const key: SessionId | null = rf?.kind === 'run' ? (rf.run === 'speed' ? 'intervals' : enduranceRun(p)) : null
  const order = key ? [key, ...PRIORITY.filter((x) => x !== key)] : PRIORITY // a starred run is the last one dropped
  // Founder, Dec 18, 2026: on 2 days with a race, a run after the lift goes where its full body goes
  const follow = remaining.filter((id) => { const l = liftOf(p, id); return l != null && remaining.includes(l) })
  const keep0 = keepFor(remaining.filter((id) => !follow.includes(id)), freeDays.length, order, [...done])
  const keep = [...keep0, ...follow.filter((id) => keep0.includes(liftOf(p, id)!))]
  const dropped = remaining.filter((id) => !keep.includes(id))
  const placed = assign(keep0, freeDays, fixed)
  const newAssign: Partial<Record<SessionId, number | null>> = { ...(ov?.assign ?? {}) }
  for (const id of keep0) newAssign[id] = placed[id] ?? null
  for (const id of follow) if (keep.includes(id)) newAssign[id] = newAssign[liftOf(p, id)!] ?? null
  for (const id of dropped) newAssign[id] = null

  const parts: string[] = []
  for (const s of missed) {
    const nd = newAssign[s.id]
    parts.push(nd == null ? `${s.title} is dropped this week.` : `${s.title} moves from ${DAY_LONG[s.day!]} to ${DAY_LONG[nd]}.`)
  }
  for (const id of dropped) if (!missed.find((m) => m.id === id)) parts.push(`${META[id].title} is dropped this week.`)
  const left = freeDays.length
  const reason = left === 0
    ? 'No training days left this week. Fresh start on Monday.'
    : `${left} training day${left > 1 ? 's' : ''} left this week, so ${keep.slice(0, 2).map((id) => lc(META[id].title)).join(' and ')} come${keep.length > 1 ? '' : 's'} first.`
  return { ...ov, assign: newAssign, note: `${parts.join(' ')} ${reason} No catch-up: stacking sessions raises injury risk more than it builds fitness.`, seen: false }
}

/** True when logging this session completes its week: the rare moment that earns the strong haptic. */
export function completesWeek(p: Profile, logs: Log[], session: PlannedSession): boolean {
  const ids = new Set(logs.filter((l) => l.week === session.week && l.key !== session.key).map((l) => l.sessionId))
  ids.add(session.id)
  return ids.size >= sessionsFor(planFor(p, session.week)).length
}

// ---------- Added runs: the coach asks first (founder, Dec 16, 2026) ----------
/** Weeks before the coach asks again after a no. */
export const EXTRA_ASK_AGAIN = 6
/** No's before the coach stops asking. */
export const EXTRA_NO_MAX = 2
/** The run the coach offers this week, or null: a 4th (then a 5th) easy run, once her runs are at their longest. Asked
 *  only to running first and balanced members past their first block, who did every planned run in the last 2 weeks,
 *  never in a light week (deload, taper, race), a comeback or run-walk, 6 weeks after a no and never after 2 no's. Her runs are at their
 *  longest when the long run (or, with none, every easy run) sits within 5 min of its growth top and her other easy runs
 *  run 50 min or more (45 for the 5th). More running from there comes from one more run, not longer ones. */
export function extraRunOffer(p0: Profile, w: number, logs: Log[]): { n: 1 | 2; day: number | null; after: SessionId | null } | null {
  const p = planFor(p0, w)
  // 2 days with a race: both days already end with a run, no day is left for another (founder, Dec 18, 2026)
  if (p.mode !== 'hybrid' || priorityOf(p) === 'strength' || p.experience === 'beginner' || customSessions(p) || liftRunsOn(p)) return null
  const cur = p.extraRuns?.n ?? 0
  if (cur >= 2 || blockNum(p, Math.max(0, w)) === 0) return null
  if (p.extraNo && (p.extraNo.n >= EXTRA_NO_MAX || w - p.extraNo.w < EXTRA_ASK_AGAIN)) return null
  if (deloadWeek(p, w) || deloadWeek(p, w + 1) || [0, 1, -1].includes(weeksToRace(p, w) ?? 9) || comeback(p, logs, w) || walkStage(p, logs, refDate(p, w)) != null) return null
  const runIds = sessionsFor(p).filter((id) => META[id].kind === 'run')
  const did = (k: number) => logs.filter((l) => l.type === 'run' && l.week === k).length >= runIds.length
  if (!did(w - 1) || !did(w - 2)) return null
  const wk = weekPlan(p, w, undefined, logs).filter((s) => s.kind === 'run' && s.run)
  const big = bigRunner(logs, w)
  const top = growTop(p, true, big)
  const long = wk.find((s) => s.id === 'long')
  const easy = wk.filter((s) => s.run!.type === 'easy' && s.id !== 'long')
  const full = long ? long.run!.totalMin >= top - 5 : easy.length > 0 && easy.every((s) => s.run!.totalMin >= growTop(p, false, big) - 5)
  if (!full || !easy.every((s) => s.run!.totalMin >= (cur ? 45 : 50))) return null
  const n = (cur + 1) as 1 | 2
  const q: Profile = { ...p0, extraRuns: { n, from: w + 1 } }
  const a = baseAssign(q, w + 1)
  const id = EXTRA_RUNS[n - 1], day = a[id] ?? null
  const after = day == null ? null : (Object.keys(a) as SessionId[]).find((x) => x !== id && a[x] === day && META[x].kind === 'strength') ?? null
  return { n, day, after }
}

/** Her runs a week, set by hand in Profile (founder, Dec 16, 2026, step 3): extra 0, 1 or 2 added runs. An added run starts
 *  the week after w, at 30 min easy; a run she keeps keeps its first week. Choosing her runs answers the coach's question,
 *  so its no's are cleared. */
export function extraRunsPatch(p: Profile, extra: 0 | 1 | 2, w: number): Pick<Profile, 'extraRuns' | 'extraNo'> {
  if (extra === 0) return { extraRuns: undefined, extraNo: undefined }
  const cur = p.extraRuns
  const from = cur ? cur.from : w + 1
  const from2 = extra === 2 ? (cur?.n === 2 ? cur.from2 ?? cur.from : w + 1) : undefined
  return { extraRuns: { n: extra, from, ...(from2 != null ? { from2 } : {}) }, extraNo: undefined }
}
/** Her coach-built runs a week, before any added run. */
export const baseRunCount = (p: Profile) => sessionsFor({ ...p, extraRuns: undefined }).filter((id) => META[id].kind === 'run').length
