// Paywall (docs/paywall.md): the quiet plan line, the fine print and the flow rules, kept pure so tests can read them
// without React. The dream copy (headline, goal card) lives in engine/outcome.ts dream(). Nothing invented: no ratings,
// reviews, member counts or trial.
import { fmtShort, parseIso } from './dates'
import type { Outcome } from './outcome'
import { STOREFRONT } from './storefront'
import type { PaywallLog, Profile } from './types'

/** A run of text; b: set in white bold (the numbers). */
export type Seg = { t: string; b?: boolean }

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
  if (fiveK) out.push({ t: lifts ? ' and your 5K time' : '5K time' })
  out.push({ t: '.' })
  return out
}

// ---------------------------------------------------------------- the quiet proof line
/** The plan mechanics in one quiet line under the goal card (paywall v3): plan facts, then where they come from. */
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

// ---------------------------------------------------------------- dates
/** The short day word of a date column: "Today", "Tue" (this week), else "Jan 4". */
export function dayCol(date: string, today: string): string {
  if (date === today) return 'Today'
  const diff = Math.round((parseIso(date).getTime() - parseIso(today).getTime()) / 86400000)
  if (diff > 0 && diff < 7) return parseIso(date).toLocaleDateString('en-US', { weekday: 'short' })
  return fmtShort(date)
}

// ---------------------------------------------------------------- the fine print
/** The fine print under the button, for the chosen plan. renew: billing.ts renewLine(chosen). cancelIn: where the store
 *  cancels (storefront.ts): "Google Play" on Android and the web, "your iPhone Settings" on iOS. */
export function finePrint(live: boolean, skippable: boolean, renew: string, cancelIn = STOREFRONT.google.cancelIn): string {
  if (!live) return 'Subscriptions open later. Your plan is free for now.'
  return `${skippable ? '' : 'Hybridman needs a subscription. '}${renew} Cancel anytime in ${cancelIn}.`
}

// ---------------------------------------------------------------- when it shows
/** The sign-up paywall is still owed: not hidden, no access, and never shown on this profile (a reset clears the log). */
export const signupWallDue = (wallDue: boolean, log: PaywallLog | undefined): boolean => wallDue && !log?.first
// The sign-up paywall at the end of a new member's first run: only a fresh sign-up, and then with the preview flag or
// while it is owed. App uses it for the guide's last button ("Continue" or "Go to Today") and endFirstRun.
export const signupOwed = (x: { fresh: boolean; preview: boolean; wallDue: boolean; log: PaywallLog | undefined }): boolean =>
  x.fresh && (x.preview || signupWallDue(x.wallDue, x.log))

/** After the reveal: the guide when it has questions (the paywall follows its first-session screen), else the paywall
 *  when it is owed, else Today. The paywall is always the last screen of the first run, right before Today. */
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

/** What the launch opens, if anything. The sign-up paywall is the last screen of the first run, so it never jumps
 *  ahead of the numbers guide:
 *  - a new sign-up who left mid-guide (killed, Back, a coach message tap) with her paywall still owed: nothing while it
 *    can be skipped (Today's gate reopens the guide, the paywall follows it); once it cannot be skipped, the guide
 *    itself ('guide'), so nothing stays free and the order holds. The preview flag waits for the guide too.
 *  - a new sign-up who finished the guide but never reached her paywall (killed on the first-session screen): the
 *    sign-up version, then Today.
 *  - the preview flag: the sign-up version. Existing members keep the app-open rule. */
export function launchWall(x: { profile: boolean; preview: boolean; wallDue: boolean; openDue: boolean; log: PaywallLog | undefined; needsSetup: boolean; fresh: boolean; skippable: boolean }): 'signup' | 'open' | 'guide' | null {
  if (!x.profile) return null
  const owed = x.fresh && (x.preview || (x.wallDue && !x.log?.first))
  if (owed && x.needsSetup) return x.skippable ? null : 'guide'
  if (x.preview) return 'signup'
  if (!x.wallDue) return null
  if (owed) return 'signup'
  if (!x.openDue) return null
  return 'open'
}

/** Sessions a member without a subscription may do before the app locks (founder decision, Dec 8, 2026). */
export const FREE_SESSIONS = 1
/** The session gate (docs/paywall.md "Free session, then locked"): starting a NEW session (a draft or a done session
 *  reopened stays open) once her free sessions are logged, with no subscription, opens the paywall; closing it leaves
 *  the session locked. Only with a store that can sell (Superwall live): the stub or the founder flag never locks. */
export function sessionLocked(x: { live: boolean; hidden: boolean; access: boolean; logged: number; resume: boolean }): boolean {
  return x.live && !x.hidden && !x.access && !x.resume && x.logged >= FREE_SESSIONS
}
