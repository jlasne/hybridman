// "This week is different" (v1.8 beta 6, founder R4). Replaces the travel week, which only switched a week to dumbbells.
// A period has a kind and dates (both included). The plan reads the period covering each day and goes back to normal
// on its own after the last day. 4 kinds:
//   off         no training: the period's sessions move to free training days after it, else they pause. Nothing counts
//               as missed, coach messages stay quiet, the first session back is lighter (AWAY_BACK).
//   bodyweight  bodyweight versions of the lifts (the 'bodyweight' kit). Runs as planned.
//   gym         another gym: the equipment she picks, for those dates. Runs as planned.
//   short       less time: the main lift and the next 2 moves stay, the extra moves go. Runs as planned.
// "Not in my gym" during a bodyweight or gym period holds for that period only (Away.notInGym), never for her home plans.
// Deloads, the taper and every other rule still apply on top. Pure functions: plan.ts, nudge.ts and the screens read them.
import type { EquipmentSetup } from '../data/exercises'
import { addDays, dateOf, fmtDay, fmtShort, iso, mondayOf, parseIso } from './dates'
import type { Away, AwayKind, Log, NotInGym, Profile } from './types'

/** The longest period, in days: past 4 weeks the plan itself should change (Profile, Programs). */
export const AWAY_MAX_DAYS = 28
/** Past periods kept, so a paused week never turns into missed sessions later. */
const KEEP = 8
/** The first session after a "No training" period: loads at 90% and 1 fewer set, runs 20% shorter, intervals 25% fewer reps. */
export const AWAY_BACK = { load: 0.9, run: 0.8, reps: 0.75 }

export const AWAY_LABEL: Record<AwayKind, string> = {
  off: 'No training',
  bodyweight: 'Bodyweight only',
  gym: 'Another gym',
  short: 'Less time',
}

/** "moves picked for a home gym" */
export const KIT_TEXT: Record<EquipmentSetup, string> = { gym: 'a full gym', home: 'a home gym', dumbbells: 'dumbbells only', bodyweight: 'bodyweight' }

const plus = (d: string, n: number) => iso(addDays(parseIso(d), n))
const DAY_MS = 86400000
const days = (a: string, b: string) => Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / DAY_MS)

/** "Dec 7 to 13", "Dec 28 to Jan 3", "Dec 7" for 1 day. US dates, no dash. */
export function awayRange(a: Pick<Away, 'from' | 'to'>): string {
  if (a.from === a.to) return fmtShort(a.from)
  const f = parseIso(a.from), t = parseIso(a.to)
  return f.getMonth() === t.getMonth() ? `${fmtShort(f)} to ${t.getDate()}` : `${fmtShort(f)} to ${fmtShort(t)}`
}

/** The period covering an ISO day, or null. */
export const awayOn = (p: Pick<Profile, 'away'>, day: string): Away | null => (p.away ?? []).find((a) => a.from <= day && day <= a.to) ?? null
/** True on a day of a "No training" period. */
export const isOff = (p: Pick<Profile, 'away'>, day: string): boolean => awayOn(p, day)?.kind === 'off'
/** The period of each day of plan week w, Monday first. */
export const awayDays = (p: Profile, w: number): (Away | null)[] => Array.from({ length: 7 }, (_, k) => awayOn(p, iso(dateOf(p.startDate, w, k))))

/** The kit of a period's sessions: bodyweight, or the other gym's. null: her own. */
export function awaySetup(a: Away | null): EquipmentSetup | null {
  if (!a) return null
  if (a.kind === 'bodyweight') return 'bodyweight'
  if (a.kind === 'gym') return a.setup ?? null
  return null
}

/** Her profile as the period's sessions see it: the moves marked "Not in my gym" during the period leave them too. */
export function awayProfile(p: Profile, a: Away | null): Profile {
  const list = a?.notInGym ?? []
  if (!list.length) return p
  const ids = new Set(list.map((n) => n.exId))
  const swaps = { ...p.swaps }
  for (const n of list) if (n.slot && n.to) swaps[n.slot] = n.to
  return { ...p, notInGym: [...(p.notInGym ?? []).filter((n) => !ids.has(n.exId)), ...list], swaps }
}

/** The period that matters today: the one covering today, else the next one to come. null: a normal week. */
export function currentAway(p: Pick<Profile, 'away'>, today: string): Away | null {
  return (p.away ?? []).filter((a) => a.to >= today).sort((x, y) => x.from.localeCompare(y.from))[0] ?? null
}

/** "This week": today to Sunday. */
export function thisWeek(today: string): { from: string; to: string } {
  return { from: today, to: iso(addDays(mondayOf(parseIso(today)), 6)) }
}

/** A period is valid from today on, to on or after from, 28 days at most. */
export function validAway(a: Pick<Away, 'from' | 'to'>, today: string): boolean {
  return a.from >= today && a.to >= a.from && days(a.from, a.to) < AWAY_MAX_DAYS
}

/** The profile's periods with a new one: it replaces any period still to come. Past ones stay, and a period already
 *  running ends yesterday, like endAway (its past days keep their pause: nothing counts as missed). */
export function withAway(p: Pick<Profile, 'away'>, a: Away, today: string): Away[] {
  const cut = plus(a.from < today ? a.from : today, -1) // yesterday, like "Back to normal now"
  const keep = (p.away ?? []).flatMap((x) => (x.to < today ? (x.to < a.from ? [x] : []) : x.from <= cut ? [{ ...x, to: x.to < cut ? x.to : cut }] : []))
  return [...keep.slice(-KEEP), a]
}

/** "Back to normal now": the period covering today ends yesterday (gone if it started today), a period to come goes. */
export function endAway(p: Pick<Profile, 'away'>, today: string): Away[] | undefined {
  const out = (p.away ?? []).flatMap((a) => (a.to < today ? [a] : a.from < today ? [{ ...a, to: plus(today, -1) }] : []))
  return out.length ? out : undefined
}

/** "Not in my gym" during a period: the move leaves that period's sessions only. Returns the new list of periods. */
export function awayGonePatch(p: Pick<Profile, 'away'>, day: string, n: NotInGym): Away[] | undefined {
  const cur = awayOn(p, day)
  if (!cur) return p.away
  return (p.away ?? []).map((a) => (a === cur ? { ...a, notInGym: [...(a.notInGym ?? []).filter((x) => x.exId !== n.exId), n] } : a))
}

/** The "No training" period plan week w comes back from: it ended within the 2 weeks before week w's Sunday and no
 *  session was logged after it. gap: its days. since: the day before it (the loads to come back from end there). */
export function backFrom(p: Profile, logs: Log[], w: number): { a: Away; gap: number; since: string } | null {
  const mon = iso(dateOf(p.startDate, w, 0)), sun = iso(dateOf(p.startDate, w, 6))
  const a = (p.away ?? []).filter((x) => x.kind === 'off' && x.to < sun && x.to >= plus(mon, -14)).sort((x, y) => y.to.localeCompare(x.to))[0]
  if (!a || logs.some((l) => l.date > a.to)) return null
  return { a, gap: days(a.from, a.to) + 1, since: plus(a.from, -1) }
}

/** The week line of a period in plan week w (weekFocus), or null. Strength-only plans never read about runs. */
export function awayWeekLine(p: Profile, w: number, runs: boolean): string | null {
  const a = awayDays(p, w).find((x) => x)
  if (!a) return null
  const r = awayRange(a), back = fmtDay(plus(a.to, 1))
  const kept = runs ? ' Runs as planned.' : ''
  if (a.kind === 'off') return `No training ${r}. Your plan picks up on ${back}. Nothing counts as missed.`
  if (a.kind === 'bodyweight') return `Bodyweight only ${r}: bodyweight versions of your lifts.${kept} Back to normal on ${back}.`
  if (a.kind === 'gym') return `Another gym ${r}: moves picked for ${a.setup ? KIT_TEXT[a.setup] : 'its equipment'}.${kept} Back to normal on ${back}.`
  return `Less time ${r}: main lifts kept, extra moves dropped.${kept} Back to normal on ${back}.`
}
