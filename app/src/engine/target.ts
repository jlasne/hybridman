// Targets and countdowns (v1.7). A target is chosen when there is no competition. Its length ends on a block deload
// (BLOCK_LEN = 5: weeks 10, 15 and 20), so she tests fresh. The anchor (the competition date, else the target date)
// sets the graph horizon (onboarding.ts loadProjection) and the dashboard countdown.
// A target adds no new rule: heavier, faster and longer reuse the focus rules (plan.ts targetFocus). Build muscle,
// Lose fat and Stay consistent change no training until Diogo sets their rules, and the screens say so.
import { byId } from '../data/exercises'
import { RACE_LABEL, TARGET_LABEL, TARGET_TRAINS, daysBetween, weeksToRace } from './coach'
import { addDays, fmtDay, fmtDur, iso, lc, parseIso, todayLocal, weekIndexOf } from './dates'
import { BLOCK_LEN, META, PHASE_LABEL, deloadWeek, enduranceRun, plannedExercises, racePhase, runPlan, sessionsFor, targetLift, targetWeek, type RacePhase } from './plan'
import type { Mode, Profile, RaceKind, Target, TargetKind, TargetWeeks } from './types'

export const TARGET_WEEKS: TargetWeeks[] = [10, 15, 20]
/** The length a target gets at sign-up: onboarding asks no date (founder, Dec 9, 2026), so a first target runs one
 *  10-week block and ends on its deload. */
export const TARGET_DEFAULT_WEEKS: TargetWeeks = 10

/** The 4 rows of the Target step, by goal. Hybrid: Lift heavier, Run faster (5 km), Run longer, Lose fat.
 *  Strength only: Lift heavier, Build muscle, Lose fat, Stay consistent. */
export const targetKinds = (mode: Mode): TargetKind[] => (mode === 'hybrid' ? ['heavier', 'faster', 'longer', 'fat'] : ['heavier', 'muscle', 'fat', 'consistent'])

/** 0-based plan week a target of `weeks` ends on: the first block deload week (4, 9, 14, 19...) at least `weeks` weeks
 *  from the current week, so the last week before the date is lighter. At sign-up (week 0) it is exactly weeks - 1;
 *  later (a target set in Profile) it rounds up to the next deload. startIso: Profile.startDate. */
export function targetEndWeek(startIso: string, weeks: TargetWeeks, today = todayLocal()): number {
  const cur = Math.max(0, weekIndexOf(startIso, today))
  return Math.ceil((cur + weeks) / BLOCK_LEN) * BLOCK_LEN - 1
}

/** ISO date a target of `weeks` ends on: the Sunday of its deload week (targetEndWeek). */
export const targetDate = (startIso: string, weeks: TargetWeeks, today = todayLocal()): string =>
  iso(addDays(parseIso(startIso), targetEndWeek(startIso, weeks, today) * 7 + 6))

/** One "By when?" chip. weeks: the chip (10, 15, 20). week: the 0-based plan week it ends on. date: ISO, label:
 *  "Sun, Feb 7". deloads: the 1-based plan weeks of the deloads from now to the date, the last one included (5, 10). */
export interface TargetChoice { weeks: TargetWeeks; week: number; date: string; label: string; deloads: number[] }

/** The 3 chips under "By when?": 10, 15 and 20 weeks, each ending on a deload week. */
export function targetChoices(startIso: string, today = todayLocal()): TargetChoice[] {
  const cur = Math.max(0, weekIndexOf(startIso, today))
  return TARGET_WEEKS.map((weeks) => {
    const week = targetEndWeek(startIso, weeks, today)
    const date = iso(addDays(parseIso(startIso), week * 7 + 6))
    const deloads: number[] = []
    for (let w = BLOCK_LEN; w <= week + 1; w += BLOCK_LEN) if (w - 1 >= cur) deloads.push(w)
    return { weeks, week, date, label: fmtDay(date), deloads }
  })
}

/** The Profile.target value for a choice. */
export const makeTarget = (startIso: string, kind: TargetKind, weeks: TargetWeeks, today = todayLocal()): Target =>
  ({ kind, weeks, date: targetDate(startIso, weeks, today) })

/** What a target changes, in 1 line with her own numbers. trains false: "Your training stays the same." */
export interface TargetEffect { trains: boolean; line: string }
export const SAME = 'Your training stays the same.'

/** The effect of target `kind` on profile p (a draft is fine: the target need not be saved), read on her next build week. */
export function targetEffect(p: Profile, kind: TargetKind, today = todayLocal()): TargetEffect {
  const same = (lead = ''): TargetEffect => ({ trains: false, line: lead ? `${lead} ${SAME}` : SAME })
  if (!TARGET_TRAINS[kind]) return same()
  const q: Profile = { ...p, target: makeTarget(p.startDate, kind, 20, today) }
  const off: Profile = { ...p, target: undefined }
  let w = Math.max(1, weekIndexOf(p.startDate, today))
  while (deloadWeek(q, w) || [0, 1, -1].includes(weeksToRace(q, w) ?? 9)) w++ // a build week: focus pauses on deload and race weeks
  if (kind === 'heavier') {
    const ex = targetLift(q)
    if (!ex) return same()
    const ids = sessionsFor(q).filter((id) => META[id].kind === 'strength')
    const hosts = ids.filter((id) => plannedExercises(q, id, w).some((e) => e.exId === ex && e.focus === 'first'))
    const before = ids.map((id) => plannedExercises(off, id, w).find((e) => e.exId === ex)?.sets).find((x) => x != null)
    if (!hosts.length || before == null) return same()
    return { trains: true, line: `${byId(ex).name} gets 1 extra set in ${hosts.map((id) => META[id].title).join(' and ')}: ${before + 1} instead of ${before}.` }
  }
  if (p.mode !== 'hybrid') return same()
  const id = kind === 'faster' ? 'intervals' : enduranceRun(q)
  if (!sessionsFor(q).includes(id)) return same(kind === 'faster' ? 'Your week has no intervals.' : '')
  const a = runPlan(off, id, w), b = runPlan(q, id, w)
  if (a.walk != null) return same('Run-walk comes first.')
  if (kind === 'faster') return { trains: true, line: `Intervals get 1 extra rep: ${a.summary} becomes ${b.summary}.` }
  if (b.totalMin <= a.totalMin) return same()
  return { trains: true, line: `Your ${lc(META[id].title)} is 10% longer in build weeks: ${fmtDur(a.totalMin)} becomes ${fmtDur(b.totalMin)}.` }
}

// ---------- Anchor and countdown ----------
/** The date the plan points at: a competition with a date first, else the target. week: its 0-based plan week. */
export type Anchor =
  | { kind: 'race'; race: RaceKind; label: string; date: string; week: number; trains: boolean }
  | { kind: 'target'; target: TargetKind; label: string; date: string; week: number }

export function anchorOf(p: Profile): Anchor | null {
  if (p.race?.date) {
    return { kind: 'race', race: p.race.kind, label: RACE_LABEL[p.race.kind], date: p.race.date, week: weekIndexOf(p.startDate, parseIso(p.race.date)), trains: weeksToRace(p, 0) != null }
  }
  if (p.target) return { kind: 'target', target: p.target.kind, label: TARGET_LABEL[p.target.kind], date: p.target.date, week: targetWeek(p)! }
  return null
}

/** The competition picked with "No date yet": the dashboard asks for its date ("Add your HYROX date"). */
export const pendingRace = (p: Profile): RaceKind | null => (!p.race?.date && p.plannedRace ? p.plannedRace : null)

/** The dashboard countdown. days and weeks to go (weeks rounded, as in onboarding.ts weeksAway), the plan week she is
 *  in and the anchor's (1-based, for the 3-lane progress line), the race phase (null for a target, a meet or a show).
 *  null without an anchor, or once its date has passed (a race keeps its "Week after"). */
export interface Countdown { anchor: Anchor; days: number; weeks: number; weekOf: number; totalWeeks: number; phase: RacePhase | null; phaseLabel: string | null }

export function countdown(p: Profile, today = todayLocal()): Countdown | null {
  const anchor = anchorOf(p)
  if (!anchor) return null
  const days = daysBetween(iso(today), anchor.date)
  const w = Math.max(0, weekIndexOf(p.startDate, today))
  const phase = anchor.kind === 'race' ? racePhase(p, w) : null
  if (days < 0 && phase !== 'after') return null
  // A race: whole weeks to go ("in 12 weeks", as Program and the competition screen say). A target: the weeks left,
  // this one included, so the day she picks "15 weeks" reads "15 weeks left"
  const weeks = anchor.kind === 'target' ? Math.max(0, anchor.week - w + 1) : Math.max(0, Math.floor(days / 7))
  return { anchor, days, weeks, weekOf: w + 1, totalWeeks: Math.max(w + 1, anchor.week + 1), phase, phaseLabel: phase ? PHASE_LABEL[phase] : null }
}
