// Billing (v1.8, docs/paywall.md). One interface, one provider at a time. Today the provider is a stub: it lists the 2
// plans with their US display prices, purchase() answers 'unavailable' and restore() does nothing, because no store
// product exists yet. Every member passes the paywall with "Continue free for now".
// Later: a RevenueCat provider (Capacitor plugin, entitlement `pro`, offering `default` with $rc_annual and
// $rc_monthly) implements the same interface and is set once at startup with setBillingProvider(). The screens never
// change: they read products(), access(), purchase() and restore() only.
// Nothing here holds body, food or training data. The access cache lives in its own key, outside AppState, so a
// restored backup file can never grant access.

export type PlanId = 'yearly' | 'monthly'

export interface Product {
  plan: PlanId
  /** Play product: subscription `hybridman_pro`, base plan `yearly` or `monthly` (RevenueCat: hybridman_pro:yearly) */
  productId: string
  /** The store's own formatted price, local currency: "$239.88" */
  price: string
  /** Price in micros (239880000), to compute the monthly equivalent and the saving in the same currency */
  micros: number
  currency: string
  period: 'year' | 'month'
}

export interface Access {
  active: boolean
  plan: PlanId | null
  expiresAt: string | null // ISO date from the last successful check
  lastCheckedAt: string
  source: 'play' | 'restore' | 'founder'
  pending?: boolean // a slow payment method: "Payment pending"
}

export type PurchaseResult = 'purchased' | 'pending' | 'cancelled' | 'unavailable' | 'error'
export type RestoreResult = 'restored' | 'none' | 'unavailable' | 'error'

export interface BillingProvider {
  /** 'stub' today, 'revenuecat' later */
  name: string
  /** true once real purchases work. The screens say so when it is false. */
  live: boolean
  products(): Promise<Product[]>
  access(): Promise<Access | null>
  purchase(plan: PlanId): Promise<PurchaseResult>
  restore(): Promise<RestoreResult>
}

/** The US display prices the founder set (billing-needs.md). The stub shows them; a real provider replaces them with
 *  the store's localized prices. */
export const DISPLAY_PRODUCTS: Product[] = [
  { plan: 'yearly', productId: 'hybridman_pro:yearly', price: '$239.88', micros: 239_880_000, currency: 'USD', period: 'year' },
  { plan: 'monthly', productId: 'hybridman_pro:monthly', price: '$29.99', micros: 29_990_000, currency: 'USD', period: 'month' },
]

export const stubProvider: BillingProvider = {
  name: 'stub',
  live: false,
  products: async () => DISPLAY_PRODUCTS,
  access: async () => null,
  purchase: async () => 'unavailable',
  restore: async () => 'unavailable', // no-op: nothing to restore until a store product exists
}

let provider: BillingProvider = stubProvider
/** Called once at startup by a real provider (RevenueCat). */
export const setBillingProvider = (p: BillingProvider) => { provider = p }
export const billing = (): BillingProvider => provider

// ---------- Prices on screen (Google Play rules, docs/paywall.md) ----------
/** A price in the product's currency from micros: 19_990_000 USD -> "$19.99". Rounded down to the cent, so 12 months
 *  of it never add up to more than the yearly price. */
export function money(micros: number, currency: string): string {
  const v = Math.floor(micros / 10_000) / 100
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(v) } catch { return `${v.toFixed(2)} ${currency}` }
}

/** The yearly price shown per month, smaller and never lime: "$19.99/mo, billed yearly". */
export const perMonth = (yearly: Product) => money(yearly.micros / 12, yearly.currency)

/** "Save 33%": computed from the 2 store prices, only in the same currency and only when the yearly plan really costs
 *  less. null hides the badge. */
export function savePercent(yearly: Product | undefined, monthly: Product | undefined): number | null {
  if (!yearly || !monthly || yearly.currency !== monthly.currency) return null
  const full = monthly.micros * 12
  if (full <= yearly.micros) return null
  return Math.floor(((full - yearly.micros) / full) * 100)
}

/** The fine print's lead, bound to the selected plan: "$239.88 today, then every year until you cancel." */
export const renewLine = (p: Product) => `${p.price} today, then every ${p.period} until you cancel.`

export const TERMS_URL = 'https://hybridman.app/terms'
export const PRIVACY_URL = 'https://hybridman.app/privacy'
/** Google Play's subscription center, for "Manage subscription" once billing is live. */
export const MANAGE_URL = 'https://play.google.com/store/account/subscriptions?package=app.hybridman.muscles'

// ---------- Access ----------
const ACCESS_KEY = 'hybridman.access'
/** Offline grace after the paid period ends (spec rule 12). */
export const OFFLINE_GRACE_DAYS = 7

export function cachedAccess(): Access | null {
  try {
    const raw = localStorage.getItem(ACCESS_KEY)
    return raw ? (JSON.parse(raw) as Access) : null
  } catch { return null }
}
export function saveAccess(a: Access | null): void {
  try { if (a) localStorage.setItem(ACCESS_KEY, JSON.stringify(a)); else localStorage.removeItem(ACCESS_KEY) } catch { /* storage full */ }
}

/** Access on `today` (ISO) from the cache: active and not past its end plus the offline grace. */
export function hasAccess(today: string, a: Access | null = cachedAccess()): boolean {
  if (!a?.active) return false
  if (a.source === 'founder' || !a.expiresAt) return true
  const end = new Date(`${a.expiresAt.slice(0, 10)}T00:00:00`)
  end.setDate(end.getDate() + OFFLINE_GRACE_DAYS)
  return new Date(`${today}T00:00:00`) <= end
}

/** At app start only (never during a workout): ask the provider and keep its answer. The stub answers null, so the
 *  cache stays as it is. */
export async function refreshAccess(): Promise<Access | null> {
  try {
    const a = await provider.access()
    if (a) saveAccess(a)
    return a ?? cachedAccess()
  } catch { return cachedAccess() }
}

// ---------- The founder flag ----------
const HIDE_KEY = 'hybridman.paywall'
/** Hides the paywall entirely: a build made with VITE_PAYWALL=off (the founder's own APK), or any build after
 *  `localStorage.setItem('hybridman.paywall', 'off')` in the web inspector. Remove the key to see it again. */
export function paywallHidden(): boolean {
  if (import.meta.env.VITE_PAYWALL === 'off') return true
  try { return localStorage.getItem(HIDE_KEY) === 'off' } catch { return false }
}
/** Preview for the founder and screenshots: `localStorage.setItem('hybridman.paywall', 'preview')` opens the sign-up
 *  paywall (outcome, then plans) at every launch, for the member on this phone. Remove the key to stop. */
export function paywallPreview(): boolean {
  try { return localStorage.getItem(HIDE_KEY) === 'preview' } catch { return false }
}

/** v1.8: the paywall is built and skippable. Every member can pass it with "Continue free for now" until real billing
 *  ships. Set to false only together with a live provider. */
export const PAYWALL_SKIPPABLE = true
