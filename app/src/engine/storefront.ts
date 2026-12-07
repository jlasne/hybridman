// The store the app was installed from, in words: the paywall, the onboarding Source chips and "Manage subscription"
// name Google Play on Android and the App Store on iOS. Pure: the platform comes in as a string (billing.ts reads it
// once from Capacitor.getPlatform()), so tests can read both sides. The web build (dev, previews) keeps the Google
// Play words, as before iOS existed.

export type StoreKind = 'apple' | 'google'

export interface Storefront {
  kind: StoreKind
  /** The store's name in a sentence: "Google Play", "the App Store" */
  the: string
  /** The same at the start of a sentence: "Google Play", "The App Store" */
  The: string
  /** Where she cancels: "Cancel anytime in Google Play." / "Cancel anytime in your iPhone Settings." */
  cancelIn: string
  /** The account the store bills: "No subscription found on this Google account." */
  account: string
  /** The store's own subscription page, for "Manage subscription" once billing is live. */
  manageUrl: string
}

export const STOREFRONT: Record<StoreKind, Storefront> = {
  google: {
    kind: 'google',
    the: 'Google Play',
    The: 'Google Play',
    cancelIn: 'Google Play',
    account: 'Google account',
    manageUrl: 'https://play.google.com/store/account/subscriptions?package=app.hybridman.muscles',
  },
  apple: {
    kind: 'apple',
    the: 'the App Store',
    The: 'The App Store',
    cancelIn: 'your iPhone Settings',
    account: 'Apple Account',
    manageUrl: 'https://apps.apple.com/account/subscriptions',
  },
}

/** Capacitor's platform ('ios', 'android', 'web') to the store: iOS is Apple, everything else Google Play. */
export const storeOf = (platform: string): StoreKind => (platform === 'ios' ? 'apple' : 'google')

export const storefrontFor = (platform: string): Storefront => STOREFRONT[storeOf(platform)]
