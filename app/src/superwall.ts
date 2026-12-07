// The Superwall billing provider (docs/paywall.md "Superwall setup"). Set once at startup by initBilling(), only when
// this platform's public SDK key is in the build (VITE_SUPERWALL_ANDROID_KEY or VITE_SUPERWALL_IOS_KEY, from the
// gitignored .env.local or the CI environment). No key, or the web: nothing here runs, the stub stays, and the app
// behaves exactly as before.
// Plugin: @capawesome/capacitor-superwall (community plugin; Superwall's native SDK buys with StoreKit 2 and Google Play
// Billing). It has no products() and no direct purchase(): Superwall's own paywall sells, through a placement. So
// with this provider the app opens the Superwall paywall (present) instead of screens/Paywall.tsx, and the A/B price
// test runs there. The plugin is reached through the small SuperwallApi below, so the rest of the app never imports it.
// Privacy: no identify() (Superwall's anonymous id only), user attributes and placement params from the allowlist in
// engine/superwall.ts only. Superwall's SDK still records its own device and paywall events (docs/paywall.md).
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import {
  DISPLAY_PRODUCTS, refreshAccess, saveAccess, setBillingProvider, type Access, type BillingProvider, type PurchaseResult, type RestoreResult,
} from './billing'
import { iso, todayLocal } from './engine/dates'
import {
  PLACEMENT, accessFromStatus, registerOutcome, superwallKey, willPresent, type Placement, type PresentOutcome,
} from './engine/superwall'

/** The part of the plugin this app uses (a thin adapter: tests and a later plugin swap only touch this). */
export interface SuperwallApi {
  configure(o: { apiKey: string; options?: Record<string, unknown> }): Promise<void>
  register(o: { placement: string; params?: Record<string, string | number | boolean> }): Promise<{ result: string }>
  getPresentationResult(o: { placement: string; params?: Record<string, string | number | boolean> }): Promise<{ type: string }>
  restorePurchases(): Promise<void>
  getSubscriptionStatus(): Promise<{ status: string }>
  setUserAttributes(o: { attributes: Record<string, string | number | boolean | null> }): Promise<void>
  addListener(event: 'subscriptionStatusDidChange', fn: (e: { status: string }) => void): Promise<{ remove: () => Promise<void> }>
}

export interface SuperwallProvider extends BillingProvider {
  /** Opens the Superwall paywall behind a placement, when its campaign has one for this member. */
  present(placement: Placement, params?: Record<string, string | number | boolean>): Promise<PresentOutcome | 'error'>
  setAttributes(a: Record<string, string>): Promise<void>
}

/** How long access() waits for the store's first answer after launch before keeping the cache. */
const STATUS_WAIT_MS = 4000
const today = () => iso(todayLocal())

export function superwallProvider(api: SuperwallApi, now: () => string = today): SuperwallProvider {
  // The SDK answers UNKNOWN until it has heard from the store: wait for the first real status, a few seconds at most.
  // The listener is attached before the first read, so a change that lands in between is not missed.
  const status = (): Promise<string> => new Promise<string>((resolve) => {
    let done = false
    let handle: { remove: () => Promise<void> } | null = null
    let t: ReturnType<typeof setTimeout> | null = null
    const finish = (s: string) => { if (done) return; done = true; if (t) clearTimeout(t); handle?.remove().catch(() => {}); resolve(s) }
    api.addListener('subscriptionStatusDidChange', (e) => { if (e.status !== 'UNKNOWN') finish(e.status) })
      .then((h) => { handle = h; if (done) h.remove().catch(() => {}) }).catch(() => {})
    api.getSubscriptionStatus().then((r) => {
      if (r.status !== 'UNKNOWN') finish(r.status)
      else if (!done) t = setTimeout(() => finish('UNKNOWN'), STATUS_WAIT_MS)
    }, () => finish('UNKNOWN'))
  })

  const present = async (placement: Placement, params?: Record<string, string | number | boolean>): Promise<PresentOutcome | 'error'> => {
    try {
      // register() answers CANCELLED both when the member closes the paywall and when nothing was shown: ask first
      const pre = await api.getPresentationResult({ placement, params })
      if (!willPresent(pre.type)) return 'skipped'
      const out = registerOutcome((await api.register({ placement, params })).result)
      if (out === 'purchased' || out === 'restored') {
        const a = accessFromStatus(await status().catch(() => 'UNKNOWN'), now())
        // The store said yes; a status still UNKNOWN right after must not read as "no access"
        saveAccess(a?.active ? a : { active: true, plan: null, expiresAt: now(), lastCheckedAt: now(), source: 'play' })
      }
      return out
    } catch { return 'error' }
  }

  return {
    name: 'superwall',
    live: true,
    // No product API in the plugin: the Superwall paywall shows the store's localized prices itself. These display
    // prices (the control arm) are only a fallback for screens that list plans.
    products: async () => DISPLAY_PRODUCTS,
    access: async (): Promise<Access | null> => accessFromStatus(await status(), now()),
    // Only reached if screens/Paywall.tsx is shown while this provider is live (App.tsx opens the Superwall paywall
    // instead): the plan is chosen on Superwall's paywall, so this opens the sign-up placement.
    purchase: async (): Promise<PurchaseResult> => {
      const r = await present(PLACEMENT.signup)
      return r === 'purchased' || r === 'restored' ? 'purchased' : r === 'declined' ? 'cancelled' : r === 'skipped' ? 'unavailable' : 'error'
    },
    restore: async (): Promise<RestoreResult> => {
      try {
        await api.restorePurchases()
        const a = accessFromStatus(await status(), now())
        if (a) saveAccess(a)
        return a?.active ? 'restored' : 'none'
      } catch { return 'error' }
    },
    present,
    setAttributes: async (a) => { await api.setUserAttributes({ attributes: a }).catch(() => {}) },
  }
}

/** The live provider, when one was set at startup; null with the stub. */
let live: SuperwallProvider | null = null
export const superwall = (): SuperwallProvider | null => live

/** True when this build carries this platform's Superwall key. */
export const hasSuperwallKey = () => superwallKey(Capacitor.getPlatform(), import.meta.env) !== null

/** At startup, before the first render. Resolves at once (the stub stays) when this platform has no key. */
export async function initBilling(): Promise<void> {
  const key = superwallKey(Capacitor.getPlatform(), import.meta.env)
  if (!key) return
  try {
    const { Superwall } = await import('@capawesome/capacitor-superwall')
    const api = Superwall as unknown as SuperwallApi
    await api.configure({
      apiKey: key,
      options: {
        // Superwall's external data collection (Android) stays off: only what the paywall needs
        isExternalDataCollectionEnabled: false,
        paywalls: { automaticallyDismiss: true, shouldShowPurchaseFailureAlert: true },
      },
    })
    live = superwallProvider(api)
    setBillingProvider(live)
    // Keep access current while the app is open: every status the store reports is saved (a purchase, a renewal, an
    // expiry), and each return to the app asks again (an ACTIVE status is good until the day it was confirmed, plus
    // the offline grace). The launch check may have run before configure finished (main.tsx waits 1.5 s at most), so
    // ask once more now.
    api.addListener('subscriptionStatusDidChange', (e) => { const a = accessFromStatus(e.status, today()); if (a) saveAccess(a) }).catch(() => {})
    App.addListener('resume', () => { void refreshAccess() }).catch(() => {})
    void refreshAccess()
  } catch {
    live = null // the stub stays: the paywall behaves as before
  }
}
