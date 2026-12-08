// Superwall, the pure part (docs/paywall.md "Superwall setup"). No Capacitor, no plugin: the provider in src/superwall.ts
// calls these, and tests/paywall.test.ts runs them in Node.
// Privacy rule: body, health, nutrition, food, weight, check-in and lift or run numbers never leave the phone. What goes
// to Superwall is the short allowlist below (paywallParams, userAttributes), built field by field, never by spreading
// app state. No name, no dates, no maxes, no 5 km time, no weight, no body-composition goal.
import type { Access } from '../billing'
import type { Outcome } from './outcome'
import type { PaywallLog, Profile, RaceKind, TargetKind } from './types'

/** Superwall placements. A placement with no campaign on the dashboard shows nothing (presentation 'skipped'). */
export const PLACEMENT = {
  /** The sign-up paywall: the last screen of the first run (App.tsx endFirstRun). Runs the 3-arm price test. */
  signup: 'onboarding_end',
  /** The app-open paywall for a member with no subscription (App.tsx launchWall). Optional campaign. */
  open: 'app_open',
  /** The session gate: a member without a subscription starts a session after her free one (App.tsx start). Same
   *  campaign as onboarding_end on the dashboard, so she sees the same price arm. */
  gate: 'session_gate',
} as const
export type Placement = (typeof PLACEMENT)[keyof typeof PLACEMENT]

export type SwPlatform = 'android' | 'ios' | 'web' | string
export interface SwEnv { VITE_SUPERWALL_ANDROID_KEY?: string; VITE_SUPERWALL_IOS_KEY?: string; [k: string]: unknown }

/** The public SDK key for this platform, or null: no key (or the web) keeps the stub, and the app behaves as before. */
export function superwallKey(platform: SwPlatform, env: SwEnv): string | null {
  const raw = platform === 'android' ? env.VITE_SUPERWALL_ANDROID_KEY : platform === 'ios' ? env.VITE_SUPERWALL_IOS_KEY : undefined
  const key = typeof raw === 'string' ? raw.trim() : ''
  return key ? key : null
}

/** The plugin's subscription status ("ACTIVE" | "INACTIVE" | "UNKNOWN"). The app has one entitlement, "pro", so
 *  ACTIVE means pro. Unknown (the SDK has not heard from the store yet) answers null: the cached access stays.
 *  An active status is good until the day it was confirmed, so with no network the offline grace (billing.ts
 *  OFFLINE_GRACE_DAYS) counts from the last launch that confirmed it. */
export function accessFromStatus(status: string | null | undefined, today: string): Access | null {
  if (status === 'ACTIVE') return { active: true, plan: null, expiresAt: today, lastCheckedAt: today, source: 'play' }
  if (status === 'INACTIVE') return { active: false, plan: null, expiresAt: null, lastCheckedAt: today, source: 'play' }
  return null
}

/** What a Superwall placement did: bought, restored, closed by the member, or nothing shown at all. */
export type PresentOutcome = 'purchased' | 'restored' | 'declined' | 'skipped'

/** Only "PAYWALL" presents. No campaign, no audience match, a holdout or a paywall that failed to load: 'skipped'. */
export const willPresent = (presentationType: string | null | undefined) => presentationType === 'PAYWALL'

/** register()'s result ("PURCHASED" | "RESTORED" | "CANCELLED") for a paywall that did present. */
export function registerOutcome(result: string | null | undefined): PresentOutcome {
  if (result === 'PURCHASED') return 'purchased'
  if (result === 'RESTORED') return 'restored'
  return 'declined'
}

/** The paywall log (AppState.paywall) after a Superwall placement, or null to leave it as it was. Only a paywall that
 *  really showed counts: nothing to show or an error (offline, config not loaded yet, no campaign) leaves first, shown
 *  and views alone, so the sign-up paywall stays owed (paywallCopy.ts signupWallDue) and the member stays in the test. */
export function wallLog(result: PresentOutcome | 'error', prev: PaywallLog | undefined, today: string): PaywallLog | null {
  if (result === 'skipped' || result === 'error') return null
  const p = prev ?? {}
  const log: PaywallLog = { ...p, first: p.first ?? today, shown: today, views: (p.views ?? 0) + 1 }
  return result === 'declined' ? { ...log, skips: (log.skips ?? 0) + 1, lastSkip: today } : log
}

// ---------- What the Superwall paywall may know (allowlist) ----------
const RACE_LABEL: Record<RaceKind, string> = {
  '5k': '5 km', '10k': '10 km', half: 'half marathon', marathon: 'marathon', hyrox: 'HYROX', athx: 'ATHX',
  'deka-fit': 'DEKA FIT', 'deka-mile': 'DEKA MILE', 'deka-strong': 'DEKA STRONG',
  powerlifting: 'powerlifting meet', streetlifting: 'streetlifting meet', physique: '', // a physique show is a body goal
}
/** Training goals only. Build muscle and Lose fat are body goals: they read as the plain "Your goal". */
const TARGET_LABEL: Record<TargetKind, string | null> = {
  heavier: 'Lift heavier', faster: 'Run faster', longer: 'Run longer', consistent: 'Stay consistent', muscle: null, fat: null,
}

/** Placement params for the paywall's copy (superwall/components/goal.ts reads them). Strings and small integers only. */
export interface PaywallParams {
  plan_mode: 'hybrid' | 'strength'
  /** race: a race the plan trains for; target: a dated training goal; block: no anchor, the first block */
  goal_kind: 'race' | 'target' | 'block'
  /** "HYROX", "10 km", "Lift heavier"; "" when the goal is private (body goals) or there is none */
  goal_label: string
  /** program length in plan weeks, 1 to 52. For a race this is the weeks to race day, so it hints at the race date
   *  (to the week); accepted: the paywall's "Week 13" line needs it (docs/paywall.md privacy table) */
  weeks: number
  /** sessions in a full week, 1 to 7 */
  sessions_per_week: number
  /** 1 while her free session is still ahead (the skip link reads "Try 1 session free"), 0 once it is used ("Not now") */
  free_session: 0 | 1
}

const clampInt = (n: number, lo: number, hi: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : lo)

export function paywallParams(p: Pick<Profile, 'mode' | 'race' | 'target'>, o: Pick<Outcome, 'shape' | 'weeks' | 'perWeek'> | null, freeLeft = true): PaywallParams {
  // A physique show is a body goal: it reads as a plain block, so neither the kind nor the label says it
  const kind = o?.shape === 'race' && p.race?.kind === 'physique' ? 'block' : o?.shape ?? 'block'
  const label = kind === 'race' && p.race ? RACE_LABEL[p.race.kind] ?? ''
    : kind === 'target' && p.target ? TARGET_LABEL[p.target.kind] ?? ''
    : ''
  return {
    plan_mode: p.mode === 'strength' ? 'strength' : 'hybrid',
    goal_kind: kind,
    goal_label: label,
    weeks: clampInt(o?.weeks ?? 0, 1, 52),
    sessions_per_week: clampInt(o?.perWeek ?? 0, 1, 7),
    free_session: freeLeft ? 1 : 0,
  }
}

/** The paywall version the member saw (docs/paywall.md v3), as a Superwall user attribute for audience filters. */
export const ONBOARDING_VERSION = 'v3'
/** User attributes: plan mode and the onboarding version. Nothing else is ever set. The user stays anonymous (no
 *  identify()): Superwall's own anonymous id is the only id. */
export const userAttributes = (p: Pick<Profile, 'mode'> | null) => ({
  plan_mode: p?.mode === 'strength' ? 'strength' : 'hybrid',
  onboarding_version: ONBOARDING_VERSION,
})
