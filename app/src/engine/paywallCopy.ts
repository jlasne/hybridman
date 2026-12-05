// Paywall v2 (docs/paywall.md): the words and the flow rules, kept pure so tests can read them without React.
// Every line comes from the member's own plan (engine/outcome.ts) and the numbers she gave in the guide. Nothing invented:
// no ratings, reviews, member counts or trial.
import { fmtShort, iso, parseIso, addDays } from './dates'
import type { Outcome } from './outcome'
import type { PaywallLog, Profile } from './types'

/** A run of text; b: set in white bold (the numbers). */
export type Seg = { t: string; b?: boolean }

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
/** "Sam, x" or "X" when the name is empty. */
const named = (name: string, rest: string) => (name ? `${name}, ${rest}` : cap(rest))

// ---------------------------------------------------------------- the numbers she gave
/** How many lift numbers she gave (maxes, added-weight sets, pull-up or dip reps, onboarding maxes) and whether she gave a
 *  5 km time. "I don't know" answers are not numbers. */
export function numbersGiven(p: Profile): { lifts: number; fiveK: boolean } {
  const maxes = Object.values(p.maxes ?? {}).filter((m) => m && (m.w > 0 || m.r > 0)).length
  const added = Object.values(p.addedMax ?? {}).filter((m) => m && m.w > 0).length
  const base = Object.values(p.baselines ?? {}).filter((v) => typeof v === 'number' && v > 0).length
  return { lifts: maxes + added + base, fiveK: !!p.fiveK }
}

/** "Built from your 3 maxes and your 5 km time." / "Built from your max." / "Built from your answers." */
export function builtLine(p: Profile): Seg[] {
  const { lifts, fiveK } = numbersGiven(p)
  if (!lifts && !fiveK) return [{ t: 'Built from your answers.' }]
  const out: Seg[] = [{ t: 'Built from your ' }]
  if (lifts === 1) out.push({ t: 'max' })
  else if (lifts > 1) out.push({ t: `${lifts}`, b: true }, { t: ' maxes' })
  if (fiveK) out.push({ t: lifts ? ' and your 5 km time' : '5 km time' })
  out.push({ t: '.' })
  return out
}

// ---------------------------------------------------------------- the header
/** The title: its lead in Archivo caps, its date in the serif (design rule 5). */
export function titleParts(o: Outcome): { lead: string; em: string } {
  const em = fmtShort(o.end)
  if (o.shape === 'block') return { lead: named(o.name, `${plural(o.sessions, 'session')} ready to`), em }
  if (o.shape === 'race' && o.hasTaper) return { lead: named(o.name, 'trained and tapered by'), em }
  return { lead: named(o.name, `${plural(o.sessions, 'session')} to`), em }
}

/** The sub line under the sign-up title: plan facts, then where they come from. */
export function subLine(o: Outcome, p: Profile): Seg[] {
  const out: Seg[] = []
  if (o.shape === 'block') {
    out.push({ t: `${o.weeks}`, b: true }, { t: o.weeks === 1 ? ' week. ' : ' weeks. ' })
  } else {
    out.push({ t: `${o.weeks}`, b: true }, { t: o.weeks === 1 ? ' week, ' : ' weeks, ' }, { t: `${o.sessions}`, b: true }, { t: o.sessions === 1 ? ' session' : ' sessions' })
    if (o.deloads.length) out.push({ t: ', ' }, { t: `${o.deloads.length}`, b: true }, { t: o.deloads.length === 1 ? ' deload' : ' deloads' })
    out.push({ t: '. ' })
  }
  return [...out, ...builtLine(p)]
}

// ---------------------------------------------------------------- "What happens next"
export type NodeKind = 'now' | 'next' | 'deload' | 'end'
export interface TimeNode { key: string; date: string; when: string; text: Seg[]; kind: NodeKind }

/** The short day word of a date column: "Today", "Tue" (this week), else "Jan 4". */
export function dayCol(date: string, today: string): string {
  if (date === today) return 'Today'
  const diff = Math.round((parseIso(date).getTime() - parseIso(today).getTime()) / 86400000)
  if (diff > 0 && diff < 7) return parseIso(date).toLocaleDateString('en-US', { weekday: 'short' })
  return fmtShort(date)
}

const DELOAD_TEXT: Seg[] = [{ t: 'Deload week. ' }, { t: 'Lighter loads, you recover.' }]

/** 3 to 4 dated steps of her plan. Sign-up: session 1 first. App open: this week first. When there are more than 4, the
 *  deload goes first, then the race block. Every date is a plan date from the engine. */
export function timelineNodes(o: Outcome, today: string, mode: 'signup' | 'open' = 'signup', fmtMin: (m: number) => string = (m) => `${m} min`): TimeNode[] {
  const first: TimeNode = (() => {
    if (mode === 'open') {
      const left = Math.max(0, o.thisWeekTotal - o.pastThisWeek)
      const text: Seg[] = o.thisWeekTotal
        ? [{ t: 'This week: ' }, { t: `${left} of ${o.thisWeekTotal}`, b: true }, { t: ' sessions left' }]
        : [{ t: 'This week: rest' }]
      return { key: 'now', date: today, when: 'Now', text, kind: 'now' }
    }
    if (!o.next) return { key: 'now', date: today, when: 'Today', text: [{ t: 'Your plan starts' }], kind: 'now' }
    return { key: 'now', date: o.next.date, when: dayCol(o.next.date, today), kind: 'now', text: [{ t: 'Session 1: ' }, { t: o.next.title, b: true }, { t: `, about ${fmtMin(o.next.minutes)}` }] }
  })()
  const startMonday = o.cells[0]?.monday ?? today
  const mids: (TimeNode & { rank: number })[] = []
  const end: TimeNode[] = []
  if (o.shape === 'race') {
    if (o.blockFrom && o.blockFrom > startMonday && o.blockFrom > today) mids.push({ key: 'block', date: o.blockFrom, when: fmtShort(o.blockFrom), kind: 'next', text: [{ t: 'Race block starts' }], rank: 2 })
    const dl = o.deloads.find((x) => x.date > today && x.date !== o.blockFrom)
    if (dl) mids.push({ key: 'deload', date: dl.date, when: fmtShort(dl.date), kind: 'deload', text: DELOAD_TEXT, rank: 1 })
    end.push({ key: 'end', date: o.end, when: fmtShort(o.end), kind: 'end', text: [{ t: `${o.label}`, b: true }, { t: ' race day.' }, ...(o.hasTaper && o.taperFrom ? [{ t: ` Taper from ${fmtShort(o.taperFrom)}.` }] : [])] })
  } else if (o.shape === 'target') {
    const lastMonday = o.cells.length > 1 ? o.cells[o.cells.length - 1].monday : null
    const dl = o.deloads.find((x) => x.date > today && (!lastMonday || x.date < lastMonday))
    if (dl) mids.push({ key: 'deload', date: dl.date, when: fmtShort(dl.date), kind: 'deload', text: DELOAD_TEXT, rank: 1 })
    if (lastMonday && lastMonday > today) mids.push({ key: 'tweek', date: lastMonday, when: fmtShort(lastMonday), kind: 'next', text: [{ t: 'Target week. ' }, { t: 'A lighter week, so you test fresh.' }], rank: 2 })
    end.push({ key: 'end', date: o.end, when: fmtShort(o.end), kind: 'end', text: [{ t: `${o.label}`, b: true }, { t: ' target.' }] })
  } else {
    const dl = o.deloads.find((x) => x.date > today)
    if (dl) mids.push({ key: 'deload', date: dl.date, when: fmtShort(dl.date), kind: 'deload', text: DELOAD_TEXT, rank: 1 })
    end.push({ key: 'end', date: o.end, when: fmtShort(o.end), kind: 'end', text: [{ t: `Block ${o.block} ends, ` }, { t: `${o.sessions}`, b: true }, { t: ` ${o.sessions === 1 ? 'session' : 'sessions'} in.` }] })
    if (o.nextBlockReps) {
      const nb = iso(addDays(parseIso(o.end), 1))
      end.push({ key: 'nextblock', date: nb, when: fmtShort(nb), kind: 'next', text: [{ t: `Block ${o.block + 1}: ${o.nextBlockReps}, ` }, { t: 'from your real numbers.' }] })
    }
  }
  let list = [...mids]
  while (1 + list.length + end.length > 4 && list.length) {
    const lo = list.reduce((a, b) => (b.rank < a.rank ? b : a))
    list = list.filter((x) => x !== lo)
  }
  const out = [first, ...list.map(({ rank: _r, ...n }) => n), ...end].sort((a, b) => a.date.localeCompare(b.date))
  // Session 1 stays on top even when it is later than an early node
  return [out.find((n) => n.key === 'now')!, ...out.filter((n) => n.key !== 'now')]
}

// ---------------------------------------------------------------- the fine print
/** The fine print under the button, for the chosen plan. renew: billing.ts renewLine(chosen). */
export function finePrint(live: boolean, skippable: boolean, renew: string): string {
  if (!live) return 'Subscriptions open later. Your plan is free for now.'
  return `${skippable ? '' : 'Hybridman needs a subscription. '}${renew} Cancel anytime in Google Play.`
}

// ---------------------------------------------------------------- when it shows
/** The sign-up paywall is still owed: not hidden, no access, and never shown on this profile (a reset clears the log). */
export const signupWallDue = (wallDue: boolean, log: PaywallLog | undefined): boolean => wallDue && !log?.first

/** After the reveal: the guide when it has questions (the paywall follows its last answer), else the paywall when it is
 *  due, else Today. */
export function afterReveal(needsGuide: boolean, wallDue: boolean): 'guide' | 'wall' | 'today' {
  if (needsGuide) return 'guide'
  return wallDue ? 'wall' : 'today'
}

/** At app open: once a day with real billing; while it can be skipped, once after the update then every 7 days. */
export function openDue(shown: string | undefined, today: string, skippable: boolean): boolean {
  if (!shown) return true
  const days = Math.round((parseIso(today).getTime() - parseIso(shown).getTime()) / 86_400_000)
  return days >= (skippable ? 7 : 1)
}

/** The day paywall v2 shipped. A profile made on or after it, with nothing logged yet, is a new sign-up: her paywall
 *  follows the numbers guide. Anyone older keeps the app-open paywall, even with the guide still to do. Nothing new is
 *  stored: it reads the onboarding date already saved (Profile.signup.at). */
export const PAYWALL_V2_FROM = '2026-12-05'

/** A new sign-up (see PAYWALL_V2_FROM). */
export const freshSignup = (p: Pick<Profile, 'signup'> | null | undefined, logs: number): boolean =>
  !!p?.signup?.at && p.signup.at >= PAYWALL_V2_FROM && logs === 0

/** Which paywall the launch opens, if any. A new sign-up who left mid-guide gets no app-open paywall while it can be
 *  skipped: hers follows the guide's last answer. Once it cannot be skipped she gets the sign-up version at launch, so
 *  nothing stays free. Existing members keep the app-open rule. The preview flag always opens the sign-up version. */
export function launchWall(x: { profile: boolean; preview: boolean; wallDue: boolean; openDue: boolean; log: PaywallLog | undefined; needsSetup: boolean; fresh: boolean; skippable: boolean }): 'signup' | 'open' | null {
  if (!x.profile) return null
  if (x.preview) return 'signup'
  if (!x.wallDue) return null
  if (x.fresh && !x.log?.first && x.needsSetup) return x.skippable ? null : 'signup'
  if (!x.openDue) return null
  return 'open'
}
