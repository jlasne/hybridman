// Product analytics (docs/analytics.md): PostHog's web SDK (posthog-js) inside the app's WebView, the same code on
// Android and iOS, no native plugin. On only when the build carries VITE_POSTHOG_KEY (a gitignored .env.local) and the
// member has not turned off "Share anonymous usage data" in Profile. No key (and the tests): nothing loads, nothing is
// sent, the app behaves exactly as without it.
// What may be sent is fixed in engine/analytics.ts (the allowlist). Body, health, nutrition, food, weight, check-in and
// lift or run numbers never leave the phone: no event property takes a number or free text, and session replay masks
// every input and every piece of text on screen.
import { useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { MASK, SCREEN_EVENT, clean, gate, isScreen, maskAttribute, posthogConfig, superProps, topOf, type EventName, type ScreenName } from './engine/analytics'

const APP_VERSION = Object.values(import.meta.glob<string>('../package.json', { eager: true, import: 'version' }))[0] ?? ''

/** The opt-out, on this phone (localStorage): '1' = the member turned sharing off. */
export const OFF_KEY = 'hybridman.analytics.off'

/** The part of posthog-js this file uses (a fake one in the tests). */
export interface AnalyticsClient {
  capture(event: string, props?: Record<string, unknown>): unknown
  opt_out_capturing(): void
  opt_in_capturing(): void
  has_opted_out_capturing?(): boolean
  stopSessionRecording?(): void
  startSessionRecording?(): void
}
export interface KeyStore { get(k: string): string | null; set(k: string, v: string | null): void }

const MAX_QUEUE = 100 // events before the SDK has loaded (a second or so at launch)

export function makeAnalytics(cfg: { key: string; host: string } | null, store: KeyStore, load: (cfg: { key: string; host: string }) => Promise<AnalyticsClient>) {
  let client: AnalyticsClient | null = null
  let pending: Promise<void> | null = null
  let queue: [string, Record<string, unknown>][] = []
  const sharing = () => store.get(OFF_KEY) !== '1'
  const on = () => !!cfg && sharing()

  const init = (): Promise<void> => {
    if (!cfg || !sharing() || client) return Promise.resolve()
    pending ??= load(cfg).then((c) => {
      client = c
      if (!sharing()) { c.opt_out_capturing(); c.stopSessionRecording?.(); queue = []; return }
      // posthog-js keeps its own opt-out: sharing turned back on in an earlier launch must opt in again here
      if (c.has_opted_out_capturing?.()) { c.opt_in_capturing(); c.startSessionRecording?.() }
      for (const [e, p] of queue.splice(0)) c.capture(e, p)
    }).catch(() => { queue = []; pending = null })
    return pending
  }
  const send = (event: string, props: Record<string, unknown>) => {
    if (!on()) return
    if (client) client.capture(event, props)
    else if (queue.length < MAX_QUEUE) queue.push([event, props])
  }

  return {
    /** True when this build carries a PostHog key: Profile shows the sharing switch only then. */
    configured: () => !!cfg,
    sharing,
    init,
    /** A listed event with listed values only (engine/analytics.ts clean): anything else is dropped whole. */
    track(event: EventName, props: Record<string, unknown> = {}): boolean {
      const p = clean(event, props)
      if (!p) { if (import.meta.env?.DEV) console.warn(`analytics: ${event} dropped (outside the allowlist)`); return false }
      send(event, p)
      return true
    },
    screen(name: ScreenName): boolean {
      if (!isScreen(name)) return false
      send(SCREEN_EVENT, { $screen_name: name })
      return true
    },
    /** Profile's "Share anonymous usage data": off stops capture and replay at once and is kept on this phone. */
    setSharing(v: boolean) {
      store.set(OFF_KEY, v ? null : '1')
      if (!v) { queue = []; client?.opt_out_capturing(); client?.stopSessionRecording?.(); return }
      if (client) { client.opt_in_capturing(); client.startSessionRecording?.() } else void init()
    },
  }
}
export type Analytics = ReturnType<typeof makeAnalytics>

const localKeys: KeyStore = {
  get: (k) => { try { return globalThis.localStorage?.getItem(k) ?? null } catch { return null } },
  set: (k, v) => { try { if (v == null) globalThis.localStorage?.removeItem(k); else globalThis.localStorage?.setItem(k, v) } catch { /* private mode: nothing kept */ } },
}

/** posthog-js, loaded only when there is a key. The replay recorder is bundled (posthog-js/dist/lazy-recorder: rrweb and the recording module), so the app
 *  never downloads code from PostHog at runtime (disable_external_dependency_loading). */
async function loadPosthog({ key, host }: { key: string; host: string }): Promise<AnalyticsClient> {
  const [{ default: posthog }] = await Promise.all([import('posthog-js'), import('posthog-js/dist/lazy-recorder')])
  posthog.init(key, {
    api_host: host,
    // Anonymous only: a random id kept on this phone, no identify() anywhere, no person profiles
    person_profiles: 'identified_only',
    persistence: 'localStorage',
    // Only the events this app sends on purpose: no autocapture (element text), no page views, no heatmaps or clicks
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    capture_dead_clicks: false,
    capture_heatmaps: false,
    rageclick: false,
    capture_exceptions: false, // an error message can carry a number from the screen
    capture_performance: false,
    mask_all_text: true,
    mask_all_element_attributes: true,
    disable_surveys: true,
    disable_web_experiments: true,
    disable_product_tours: true,
    disable_conversations: true,
    disable_external_dependency_loading: true,
    advanced_disable_toolbar_metrics: true,
    enable_recording_console_log: false,
    // Session replay: every input and every text node is masked, so on-screen numbers never appear. Charts and icons
    // are SVG: blocked (a weight trend line is body data even without its numbers). No canvas, no network bodies.
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: '*',
      // A fixed mask, so a masked number does not keep its length ("72.4" and "105.2" record the same)
      maskTextFn: () => MASK,
      maskInputFn: () => MASK,
      maskAttributeFn: (name, value) => maskAttribute(name, value), // labels and data-driven styles (engine/analytics.ts)
      // ph-no-capture: whole areas that show body, health, food, check-in or training answers (the health and check-in
      // forms, the body steps of onboarding, a session, food, weight, performance) record as an empty box
      blockSelector: 'svg, canvas, .ph-no-capture',
      recordHeaders: false,
      recordBody: false,
      captureCanvas: { recordCanvas: false },
    },
    // The last gate: an event outside the allowlist, or person properties, never leave (engine/analytics.ts gate)
    before_send: (cr) => gate(cr),
  })
  // Every event carries the platform word and the app version (engine/analytics.ts SUPER), nothing else
  posthog.register(superProps(Capacitor.getPlatform(), APP_VERSION))
  return posthog
}

export const analytics: Analytics = makeAnalytics(posthogConfig(import.meta.env ?? {}), localKeys, loadPosthog)
export const track = analytics.track
export const initAnalytics = analytics.init

/** app_opened at launch and on each return from the background (Capacitor App resume; the web has none). */
export function trackAppOpens() {
  track('app_opened')
  if (Capacitor.isNativePlatform()) void App.addListener('resume', () => { track('app_opened') }).catch(() => {})
}

// ---------- Screen views ----------
// Each screen or sheet registers while it is open (useScreen); the one opened last is on top. A view is sent when the
// top changes, after the render settles, so a layer that closes and opens in one commit sends one view.
let seq = 0
const stack: { id: number; name: ScreenName }[] = []
let shown: ScreenName | null = null
let flushT: ReturnType<typeof setTimeout> | null = null
const flush = () => {
  flushT = null
  const t = topOf(stack)
  if (t && t !== shown) { shown = t; analytics.screen(t) }
}
const later = () => { if (flushT == null) flushT = setTimeout(flush, 0) }

/** Counts a screen view while this layer is open. null or false: nothing (a layer that is closed). */
export function useScreen(name: ScreenName | null | false) {
  useEffect(() => {
    if (!name) return
    const e = { id: ++seq, name }
    stack.push(e)
    later()
    return () => { const i = stack.indexOf(e); if (i >= 0) stack.splice(i, 1); later() }
  }, [name])
}
