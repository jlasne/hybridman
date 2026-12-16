// Product analytics, the pure part (docs/analytics.md). Everything PostHog may receive is listed here: the screen names,
// the event names, and for each event the property keys and the exact string values each key may take. Nothing else
// leaves the phone: an event, a key or a value outside these lists is dropped whole (clean returns null).
// The hard rule: body, health, nutrition, food, weight, check-in and lift or run numbers never leave the device. So no
// property takes a number, and no value is free text: every value is one of a few fixed words.

/** Every screen and important sheet, by a stable name. A rename here is a break in the PostHog charts. */
export const SCREENS = [
  // The first run
  'onboarding', 'guide', 'paywall',
  // The 3 tabs and the layers over them
  'today', 'program', 'dashboard', 'fuel', 'offers', 'profile', 'exercise',
  'session_preview', 'program_library', 'program_detail', 'food', 'weight', 'performance',
  // A session
  'workout', 'run_session', 'session_summary', 'share',
  // Sheets (ui/kit.tsx Sheet name)
  'sheet_checkin', 'sheet_max_ask',
  'sheet_plan_rules', 'sheet_glossary', 'sheet_start_over', 'sheet_demo', 'sheet_hr_setup', 'sheet_restore',
  'sheet_health', 'sheet_delete_body', 'sheet_coach', 'sheet_goal',
  'sheet_weigh_day', 'sheet_weigh_check', 'sheet_weigh_tune',
  'sheet_fuel_why', 'sheet_fuel_history', 'sheet_goals_edit', 'sheet_progress_guide', 'sheet_fuel_health', 'sheet_fuel_check',
  'sheet_session_type', 'sheet_locked',
] as const
export type ScreenName = (typeof SCREENS)[number]

/** Onboarding step ids (screens/Onboarding.tsx Scr): only the id of the screen, never its answer. The body steps (sex to
 *  check-in) are one step, 'body': which of them are asked depends on the answers (the goal weight steps only for an
 *  adult with a lose or gain goal, the check-in only when the engine plans a cut), so their ids would tell. */
export const ONBOARDING_STEPS = ['welcome', 'goal', 'coach', 'setup', 'days', 'race', 'racedate', 'target', 'graph', 'body',
  'source', 'name', 'build', 'reveal'] as const
const BODY_STEPS = new Set(['sex', 'age', 'height', 'weight', 'goaldir', 'goalkg', 'health', 'checkin'])
/** The step id as sent: a body step reads 'body'. */
export const stepOf = (scr: string): string => (BODY_STEPS.has(scr) ? 'body' : scr)

const PLACEMENTS = ['signup', 'open', 'gate'] as const
/** The price test arms (docs/paywall.md "Price test"), and in_app: our own React paywall, no test running. */
export const ARMS = ['control', 'annual_higher', 'monthly_higher', 'in_app'] as const
const PLANS = ['yearly', 'monthly'] as const
const VIA = ['superwall', 'app'] as const
const SESSION_TYPES = ['strength', 'run'] as const
const MODES = ['hybrid', 'strength'] as const
const FROM = ['today', 'profile', 'paywall', 'locked'] as const
const PARTNERS = ['liquid_energy', 'equip', 'wolaco', 'other'] as const // data/partners.ts KNOWN_PARTNERS

type Values = readonly string[]
/** Event name -> allowed property keys -> allowed values. Keys are optional; a value must be one of the listed words. */
export const EVENTS: Record<string, Record<string, Values>> = {
  onboarding_step_viewed: { step: ONBOARDING_STEPS },
  onboarding_completed: { plan_mode: MODES },
  paywall_viewed: { placement: PLACEMENTS, arm: ARMS, via: VIA },
  paywall_skipped: { placement: PLACEMENTS, arm: ARMS, via: VIA },
  purchase_started: { plan: PLANS, via: VIA },
  purchase_completed: { plan: PLANS, via: VIA },
  purchase_cancelled: { plan: PLANS, via: VIA },
  purchase_restored: { via: VIA },
  session_started: { session_type: SESSION_TYPES },
  session_completed: { session_type: SESSION_TYPES },
  run_logged: {},
  /** The app opened: at launch and on each return from the background. Active members and retention count it. */
  app_opened: {},
  support_opened: { from: FROM },
  backup_exported: { from: FROM },
  /** A claim button on the Partners tab: which brand, by its id (any brand added later reads "other"). No code, no link. */
  offer_claimed: { partner: PARTNERS },
  /** The share button in the share studio sent an image to the system. Which frame only; no number, no photo. */
  session_shared: { frame: ['scan', 'session', 'best'] },
  /** The coach offered a 4th or 5th run (plan.ts extraRunOffer): her answer. */
  extra_run_answered: { answer: ['yes', 'no'], run: ['fourth', 'fifth'] },
}
export type EventName = keyof typeof EVENTS
/** PostHog's own screen event (posthog-js has no screen() on the web: a $screen capture is what the native SDKs send). */
export const SCREEN_EVENT = '$screen'

export type Props = Record<string, string>

/** The props as sent, or null when anything is outside the allowlist: an unknown event, an unknown key, a value that is
 *  not one of that key's words (a number, a name, free text). The whole event is dropped, not just the bad key, so a
 *  mistake shows as a missing event, never as data that left the phone. */
export function clean(event: string, props: Record<string, unknown> = {}): Props | null {
  const spec = Object.prototype.hasOwnProperty.call(EVENTS, event) ? EVENTS[event] : null
  if (!spec) return null
  const out: Props = {}
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined) continue
    const allowed = Object.prototype.hasOwnProperty.call(spec, k) ? spec[k] : null
    if (!allowed || typeof v !== 'string' || !allowed.includes(v)) return null
    out[k] = v
  }
  return out
}

export const isScreen = (name: unknown): name is ScreenName => typeof name === 'string' && (SCREENS as readonly string[]).includes(name)

/** PostHog adds its own properties (the `$` ones: library, OS, screen size, session id; and the project token and the
 *  random anonymous id): those stay. Ours must pass clean again. */
const POSTHOG_KEYS = new Set(['token', 'distinct_id'])
const OWN = (k: string) => k.startsWith('$') || POSTHOG_KEYS.has(k)
/** Events PostHog itself sends that we keep: the screen view, replay snapshots and the opt-in marker. Autocapture,
 *  exceptions, web vitals, heatmaps, identify and person updates are all off (analytics.ts) and dropped here too. */
const SYSTEM = new Set([SCREEN_EVENT, '$snapshot', '$opt_in'])

/** Two properties sent with every event (posthog.register in analytics.ts), so charts split by platform and version.
 *  Each takes a fixed shape only: a value outside it is removed, the event still goes. */
export const SUPER: Record<string, (v: unknown) => boolean> = {
  platform: (v) => v === 'ios' || v === 'android' || v === 'web',
  app_version: (v) => typeof v === 'string' && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v),
}
/** The super properties for this build: the platform word and the version from package.json. */
export function superProps(platform: string, version: string): Record<string, string> {
  const out: Record<string, string> = {}
  if (SUPER.platform(platform)) out.platform = platform
  if (SUPER.app_version(version)) out.app_version = version
  return out
}

/** The last check before anything is sent (PostHog before_send): an event outside the allowlist goes nowhere, a
 *  $screen keeps only a listed screen name, and person properties ($set, $set_once) are removed. */
export function gate<T extends { event: string; properties: Record<string, unknown>; $set?: unknown; $set_once?: unknown }>(cr: T | null): T | null {
  if (!cr) return null
  const props = { ...(cr.properties ?? {}) }
  for (const k of Object.keys(SUPER)) if (k in props && !SUPER[k](props[k])) delete props[k]
  const isOwn = (k: string) => OWN(k) || Object.prototype.hasOwnProperty.call(SUPER, k)
  if (SYSTEM.has(cr.event)) {
    if (cr.event === SCREEN_EVENT && !isScreen(props.$screen_name)) return null
    if (cr.event === SCREEN_EVENT && Object.keys(props).some((k) => !isOwn(k))) return null
  } else {
    const ours = Object.fromEntries(Object.entries(props).filter(([k]) => !isOwn(k)))
    if (!clean(cr.event, ours)) return null
  }
  const out: T = { ...cr, properties: { ...props } }
  delete out.$set; delete out.$set_once
  delete out.properties.$set; delete out.properties.$set_once
  return out
}

/** The PostHog key and host from the build (VITE_POSTHOG_KEY, VITE_POSTHOG_HOST). No key: analytics off. */
export function posthogConfig(env: Record<string, unknown>): { key: string; host: string } | null {
  const key = typeof env.VITE_POSTHOG_KEY === 'string' ? env.VITE_POSTHOG_KEY.trim() : ''
  if (!key || env.MODE === 'test') return null
  const host = typeof env.VITE_POSTHOG_HOST === 'string' && /^https:\/\/[a-z0-9.-]+$/i.test(env.VITE_POSTHOG_HOST.trim())
    ? env.VITE_POSTHOG_HOST.trim() : 'https://us.i.posthog.com'
  return { key, host }
}

/** The screen on top: the layer opened last. Layers register in the order they open (useScreen in analytics.ts). */
export function topOf(stack: { id: number; name: ScreenName }[]): ScreenName | null {
  let top: { id: number; name: ScreenName } | null = null
  for (const x of stack) if (!top || x.id > top.id) top = x
  return top?.name ?? null
}

// ---------- Session replay: attributes ----------
// Masking all text and inputs still leaves attributes, and some carry what the screen shows (aria-label "Today, 2 unread
// support replies", a dial's "0.5 kg less", a bar's width from a protein total). So replay keeps only the attributes
// that draw the layout, and inline styles lose their custom properties (--k, --p: values from the engine) and every
// size or position declaration. Every other attribute is replaced by a fixed mask.
// Selection state is masked too: answer cards keep a fixed order, so a checked card or an "on" class would show which
// answer was picked (a health condition, a check-in answer, an RPE) even with every word masked.
const KEEP_ATTRS = new Set(['class', 'id', 'role', 'type', 'rel', 'href', 'src', 'tabindex', 'disabled', 'hidden', 'lang', 'dir',
  'aria-hidden', 'aria-modal', 'aria-expanded', 'aria-disabled'])
/** Class words that carry a state or a value (a picked answer, the current week, a trend's colour, the load unit). */
const STATE_CLASSES = new Set(['on', 'cur', 'past', 'done', 'sel', 'selected', 'active', 'checked', 'picked', 'empty', 'err', 'warn',
  'td-warn', 'nu-none', 'red', 'blue', 'cyan', 'lime-o', 'lb', 'kg', 'dl', 'tp', 'an', 'deload', 'resting', 'paused', 'strong', 'easy', 'long'])
const SIZE_PROPS = /^(width|height|min-width|min-height|max-width|max-height|transform|translate|scale|left|right|top|bottom|inset|flex-basis|background-image|background|mask|clip-path)$/i
export const MASK = '***'

/** One attribute as session replay records it (PostHog session_recording.maskAttributeFn). */
export function maskAttribute(name: string, value: string): string {
  const n = name.toLowerCase()
  if (n === 'style') {
    return value.split(';').map((d) => d.trim()).filter((d) => {
      const i = d.indexOf(':')
      if (i < 0) return false
      const prop = d.slice(0, i).trim()
      return !prop.startsWith('--') && !SIZE_PROPS.test(prop) && !/\d/.test(d.slice(i + 1).replace(/#[0-9a-f]{3,8}\b/gi, ''))
    }).join('; ')
  }
  if (n === 'class') return value.split(/\s+/).filter((c) => c && !STATE_CLASSES.has(c)).join(' ')
  if (KEEP_ATTRS.has(n)) return /^(href|src)$/.test(n) && /[?#]/.test(value) ? value.replace(/[?#].*$/, '') : value
  return MASK
}
