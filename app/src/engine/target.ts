// Targets and countdowns (v1.7). A target is chosen when there is no competition. Its length ends on a block deload
// (4-week blocks: weeks 8, 12 and 16), so she tests fresh. The anchor (the competition date, else the target date)
// sets the graph horizon (onboarding.ts loadProjection) and the dashboard countdown.
// A target adds no new rule: heavier, faster and longer reuse the focus rules (plan.ts targetFocus). Build muscle,
// Lose fat and Stay consistent change no training until Diogo sets their rules, and the screens say so.
import { byId } from '../data/exercises'
import { raceLabelOf, RACE_TRAINS, TARGET_LABEL, TARGET_TRAINS, daysBetween, weeksToRace } from './coach'
import { addDays, fmtDay, fmtDur, iso, lc, parseIso, todayLocal, weekIndexOf } from './dates'
import { META, isDeload, PHASE_LABEL, deloadWeek, enduranceRun, plannedExercises, racePhase, runPlan, sessionsFor, targetLift, targetWeek, type RacePhase } from './plan'
import type { Mode, Profile, RaceKind, Target, TargetKind, TargetWeeks } from './types'

export const TARGET_WEEKS: TargetWeeks[] = [8, 12, 16]
/** The length a target gets at sign-up: onboarding asks no date (founder, Dec 9, 2026), so a first target runs 12 weeks
 *  (3 blocks, the letters' 8 to 12 weeks per priority) and ends on a deload. */
export const TARGET_DEFAULT_WEEKS: TargetWeeks = 12

/** A profile, or only its start date: a new member's plan, 4-week blocks from week 0. */
type Start = string | Pick<Profile, 'startDate' | 'block4' | 'planFrom'>
const startOf = (s: Start): Pick<Profile, 'startDate' | 'block4' | 'planFrom'> => (typeof s === 'string' ? { startDate: s, block4: 0 } : s)

/** The target rows, by goal. Hybrid: Lift heavier, Run faster (5 km), Run longer (the screens add "Become a hybrid
 *  athlete" on top: no target). Strength only: Lift heavier, Build muscle, Stay consistent. Lose fat left the list
 *  (founder, Dec 13, 2026): the body goal sets it. A member who already has it keeps it. */
export const targetKinds = (mode: Mode): TargetKind[] => (mode === 'hybrid' ? ['heavier', 'faster', 'longer'] : ['heavier', 'muscle', 'consistent'])

/** 0-based plan week a target of `weeks` ends on: the first block deload week (3, 7, 11, 15...) at least `weeks` weeks
 *  from the current week, so the last week before the date is lighter. At sign-up (week 0) it is exactly weeks - 1;
 *  later (a target set in Profile) it rounds up to the next deload. */
export function targetEndWeek(start: Start, weeks: TargetWeeks, today = todayLocal()): number {
  const p = startOf(start)
  let w = Math.max(0, weekIndexOf(p.startDate, today)) + weeks - 1
  while (!isDeload(p, w)) w++
  return w
}

/** ISO date a target of `weeks` ends on: the Sunday of its deload week (targetEndWeek). */
export const targetDate = (start: Start, weeks: TargetWeeks, today = todayLocal()): string =>
  iso(addDays(parseIso(startOf(start).startDate), targetEndWeek(start, weeks, today) * 7 + 6))

/** One "By when?" chip. weeks: the chip (8, 12, 16). week: the 0-based plan week it ends on. date: ISO, label:
 *  "Sun, Feb 7". deloads: the 1-based plan weeks of the deloads from now to the date, the last one included (4, 8). */
export interface TargetChoice { weeks: TargetWeeks; week: number; date: string; label: string; deloads: number[] }

/** The 3 chips under "By when?": 8, 12 and 16 weeks, each ending on a deload week. */
export function targetChoices(start: Start, today = todayLocal()): TargetChoice[] {
  const p = startOf(start)
  const cur = Math.max(0, weekIndexOf(p.startDate, today))
  return TARGET_WEEKS.map((weeks) => {
    const week = targetEndWeek(p, weeks, today)
    const date = iso(addDays(parseIso(p.startDate), week * 7 + 6))
    const deloads: number[] = []
    const q = { ...p, target: { kind: 'heavier', weeks, date } } as Profile
    for (let w = cur; w <= week; w++) if (deloadWeek(q, w)) deloads.push(w + 1)
    return { weeks, week, date, label: fmtDay(date), deloads }
  })
}

/** The Profile.target value for a choice. */
export const makeTarget = (start: Start, kind: TargetKind, weeks: TargetWeeks, today = todayLocal()): Target =>
  ({ kind, weeks, date: targetDate(start, weeks, today) })

/** What a target changes, in 1 line with her own numbers. trains false: "Your training stays the same." */
export interface TargetEffect { trains: boolean; line: string }
export const SAME = 'Your training stays the same.'

/** The effect of target `kind` on profile p (a draft is fine: the target need not be saved), read on her next build week. */
export function targetEffect(p: Profile, kind: TargetKind, today = todayLocal()): TargetEffect {
  const same = (lead = ''): TargetEffect => ({ trains: false, line: lead ? `${lead} ${SAME}` : SAME })
  if (!TARGET_TRAINS[kind]) return same()
  const q: Profile = { ...p, target: makeTarget(p, kind, 16, today) }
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
    return { kind: 'race', race: p.race.kind, label: raceLabelOf(p.race), date: p.race.date, week: weekIndexOf(p.startDate, parseIso(p.race.date)), trains: weeksToRace(p, 0) != null }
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
  // this one included, so the day she picks "12 weeks" reads "12 weeks left"
  const weeks = anchor.kind === 'target' ? Math.max(0, anchor.week - w + 1) : Math.max(0, Math.floor(days / 7))
  return { anchor, days, weeks, weekOf: w + 1, totalWeeks: Math.max(w + 1, anchor.week + 1), phase, phaseLabel: phase ? PHASE_LABEL[phase] : null }
}

// ---------- "How much does this race matter?" (founder, Dec 16, 2026) ----------
// Asked at sign-up, and again when a strength-first member adds or changes a race in Profile or Progress (ui/RaceLead.tsx).
export type RaceLead = 'finish' | 'goal'
/** The question is asked: a hybrid member on strength first, a race the plan trains for, with a date. */
export const asksLead = (p: Profile, kind: RaceKind | null, date: string) =>
  p.mode === 'hybrid' && (p.priority ?? 'balanced') === 'strength' && !!kind && RACE_TRAINS[kind] && !!date
/** The profile fields an answer writes, as onboarding does: "It's my main goal" turns the plan balanced (race block,
 *  lifting at maintenance); "I want to finish it" keeps strength first. */
export const leadPatch = (lead: RaceLead | null): Partial<Profile> => (lead === 'goal' ? { priority: 'balanced' } : {})
