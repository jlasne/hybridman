# Paywall (v1.8)

Status, Dec 5, 2026: built and skippable. No real billing yet. Every member passes it with "Continue free for now".
Real billing (RevenueCat on Google Play) plugs in later without touching the screens.

## tl;dr

- 2 steps after "[name], here's your week": the member's own plan (step 1), then 2 plans (step 2).
- At app open, once a day at most, a compact step 1 shows while the member has no subscription.
- Prices: $199.00/year (big) with "$16.58/mo, billed yearly" (199 / 12, rounded down to the cent) (small, white), or $29.99/month. No trial.
- "Continue free for now" on every step. Android Back on step 1 does the same. Nobody is blocked.
- Billing today is a stub: "Start my plan" records the tap as interest and opens the plan.
- The founder flag hides the paywall entirely.

## What is built

| File | What |
|---|---|
| `src/screens/Paywall.tsx`, `paywall.css` | The 3 screens: outcome at sign-up (samples 01, 01d), outcome at app open (01e), plans (01b, 01c) |
| `src/engine/outcome.ts` | The outcome numbers, read from the plan engine at render time, never stored |
| `src/billing.ts` | The billing interface, the stub provider, prices, access cache, founder flag |
| `src/App.tsx` | Opens the paywall after onboarding (before the numbers guide) and at app open |
| `AppState.paywall` (types.ts) | The paywall log: first and last day shown, views, plans opened, skips, "Start my plan" taps |
| `tests/paywall.test.ts` | `npm run test:paywall`: outcome numbers for Sam, prices, saving, access, stub |

### When it shows

1. **Sign-up:** "Set my starting numbers" on the reveal opens the paywall. Skip or buy, then the numbers guide opens.
2. **App open:** at launch, if the member has no subscription and it has not shown today. Never over a workout.
   A coach message tap closes it, so the message opens its own screen.
3. **Never:** with the founder flag, or with active access.

### Step 1: the outcome (only real plan numbers)

- **Race the plan trains for:** "Sam, trained and tapered by Sat, Mar 6". The weeks as a timeline (build white, race
  block cyan, deloads blue, taper faded cyan, race week as a flag), sessions planned, sessions a week, deload weeks.
- **Target (10, 15 or 20 weeks):** "Sam, 40 sessions to Sun, Feb 14", same tile.
- **Neither:** "Sam, block 1 is loaded to Jan 10" with the first week's planned loads and paces. A load shows only when
  the coach computed it from the member's own max or logs, never the light default a new member gets before the guide.
- **Session 1** with its real duration. **Goal row** ("Goal 82 kg. Plan pace: about July 2027") only when the nutrition
  safety rules allow it (target not excluded, no helpline, goal month known); otherwise a training row.
- **Loss line, training time only:** "Each week you wait is 4 sessions fewer before Mar 6." plus the same engine run on a
  later start: the first Monday of January for a December sign-up, else next Monday. Shown only when it costs at least
  1 week and 3 sessions.
- No reviews, ratings, timers, scarcity, guilt or refund promise.

### Step 2: the plans (Google Play rules)

- The billed amount is the big price. The monthly equivalent is smaller and white, never lime.
- "Save 44%" (12 x $29.99 = $359.88 against $199.00, rounded down) is computed from the 2 store prices, same currency only, and stays neutral grey.
- The fine print follows the selected plan: "$199.00 today, then every year until you cancel."
- While billing is not live, the fine print starts with "Subscriptions are not on sale yet." instead of
  "Hybridman needs a subscription."
- Restore purchases, Terms (https://hybridman.app/terms), Privacy (https://hybridman.app/privacy). Placeholder pages.
- A 400 ms tap guard after each step change before "Start my plan" takes a tap.

### App open (01e)

Sessions left to the race or target, weeks and days left, the next session, the timeline from this week, the loss card,
"See plans", both prices, the skip, and the safety tools that stay open without paying: Export backup, Delete body data
(with a confirm sheet), Get help (the support chat, Android only).

### Flags

| Flag | Effect |
|---|---|
| `VITE_PAYWALL=off` at build time | The founder's own APK: no paywall |
| `localStorage.setItem('hybridman.paywall', 'off')` | Same, on any build (web inspector). Remove the key to undo |
| `localStorage.setItem('hybridman.paywall', 'preview')` | Opens the sign-up paywall at every launch, for previews and screenshots |
| `PAYWALL_SKIPPABLE` (billing.ts) | `true` in v1.8. Set to `false` only together with a live provider |

### Data

- The paywall log (`AppState.paywall`) holds dates and counts only. It goes into backups like the rest of the state.
- The access cache lives in its own key (`hybridman.access`), outside AppState, so a backup file can never grant access.
- Nothing about the paywall goes to support metadata. `src/support.ts` is untouched.

## What real billing needs later

From the billing checklist (samples/billing-needs.md), in short:

1. **Accounts:** Google Play Console with a payments profile (bank, tax), a Google Cloud project on the same account,
   a RevenueCat project (free under $2.5K tracked revenue a month, then 1%).
2. **Products:** subscription `hybridman_pro`, base plans `yearly` (US $199.00) and `monthly` (US $29.99), auto-renewing,
   no offer (no trial). Review local prices per country: "Save 44%" hides itself where the math differs.
   Play usually needs one AAB with the billing permission on internal testing before products can be created.
3. **Connections:** a service account JSON key (Play Android Developer API) uploaded to RevenueCat and invited in Play
   Console with financial access (can take up to 36 hours); a Pub/Sub topic for real-time notifications; the RevenueCat
   app for package `app.hybridman.muscles`; entitlement `pro`; offering `default` with `$rc_annual` and `$rc_monthly`;
   restore behavior "Transfer to new App User ID" (the app has no login).
4. **One key in the app:** the RevenueCat public Android SDK key (`goog_...`). Never the secret key or the JSON key.
5. **Legal:** live Terms and Privacy pages (the privacy notice adds RevenueCat and Google: a random app user ID and
   purchase records), the Play Data safety form ("Purchase history", service provider), the store listing's first
   line "Subscription required: $29.99/month or $199.00/year."
6. **People who keep access:** the founder, Diogo, partners and testers as Play license testers. Existing v1.7 installs
   meet the paywall the day it stops being skippable, so the list comes before that release.

### Code steps once the accounts exist

1. A spike: the RevenueCat Capacitor plugin on Capacitor 9 (a version published at least 14 days before), a debug APK,
   one test purchase with a license tester.
2. `android:launchMode` from `singleTask` to `singleTop` (RevenueCat needs it for bank-app checks).
3. A `revenuecatProvider` implementing `BillingProvider` (billing.ts): `products()` from the offering with Play's
   localized prices and micros, `access()` from the `pro` entitlement (expiry date into the cache), `purchase()`,
   `restore()`. Set it once at startup with `setBillingProvider()`, then `live: true`.
4. Then: Profile gets "Manage subscription" (`MANAGE_URL`) and "Restore purchases"; the welcome screen gets
   "Already a member? Restore"; offline access keeps the paid period plus 7 days (`OFFLINE_GRACE_DAYS`, already in
   `hasAccess`); a "Payment pending" state is handled (`purchase()` returns `pending`).
5. Decide `PAYWALL_SKIPPABLE`. With `false`, the skip disappears and Back on step 1 leaves the app.
