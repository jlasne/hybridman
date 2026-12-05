# Paywall (v1.8)

Status, Dec 5, 2026: v2 built and skippable. No real billing yet. Every member passes it with "Continue free for now".
Real billing (RevenueCat on Google Play) plugs in later without touching the screens.

## tl;dr

- v2 (Dec 5, 2026): one screen, shown **after the member enters her maxes** in the numbers guide, not after the reveal.
- The screen: Diogo's photo, "Built from your numbers" (her best sets and the loads they set), "What happens next"
  with real plan dates, what is included, then a sticky sheet with the 2 plans side by side, one lime button, the fine
  print and "Continue free for now".
- At app open, while the member has no subscription: the same screen in a compact form (cadence below, unchanged).
- Prices: $199.00/year (big) with "$16.58/mo, billed yearly" (199 / 12, rounded down to the cent) (small, white), or $29.99/month. No trial.
- "Continue free for now" always. Android Back does the same. Nobody is blocked.
- Billing today is a stub: "Start my plan" records the tap as interest and opens the plan.
- The founder flag hides the paywall entirely.

## What is built

| File | What |
|---|---|
| `src/screens/Paywall.tsx`, `paywall.css` | The one screen, sign-up and app-open versions, and the sticky decision sheet |
| `src/engine/paywallCopy.ts` | Pure helpers: title, sub line, timeline nodes, fine print, and the flow rules (when it shows) |
| `src/engine/outcome.ts` | The outcome numbers, read from the plan engine at render time, never stored. `first` (the proof rows) is filled for every shape |
| `src/billing.ts` | The billing interface, the stub provider, prices, access cache, founder flag |
| `src/App.tsx` | Opens the paywall after the guide's last answer (`Guide onFinal`), on an early exit from the guide, and at app open |
| `src/screens/Guide.tsx` | `onFinal`: a new sign-up's last answer hands over to the paywall in place of the first-session screen |
| `AppState.paywall` (types.ts) | The paywall log: first and last day shown, views, plan changes, skips, "Start my plan" taps |
| `tests/paywall.test.ts` | `npm run test:paywall`: outcome numbers for Sam, proof rows, copy, timeline, flow rules, prices, access, stub |

### When it shows

1. **Sign-up.** "Set my starting numbers" on the reveal opens the numbers guide. Each answer is saved at once.
   When the last answer is saved, the paywall opens (`why: 'signup'`). Skip or buy lands on Today, with today's
   check-in when today has a session. The first-session screen is not shown in this case: the proof card carries its loads.
2. **Nothing to ask.** If the guide has no question for her, the paywall opens right after the reveal.
3. **Leaving the guide early.** Back out of the guide as a new sign-up: the paywall opens once, with the answers given
   so far. Every answer "I don't know": the guide still ends, the paywall opens with its fallback card.
4. **App killed mid-guide, or a coach message tap mid-guide.** A coach message tap that closes the guide opens the
   sign-up paywall, as the guide's own exit does. At the next launch the app-open paywall stays away while the sign-up
   paywall is still owed (`paywall.first` unset) and the guide still gates. The gate reopens the guide; the paywall
   follows its last answer. Once the paywall cannot be skipped, that launch opens the sign-up version instead, so the
   app is never free mid-guide.
5. **App open.** At launch, if the member has no subscription: the first launch after the update, then every 7 days
   while it can be skipped (once a day once billing is real). Never over a workout. A coach message tap closes it.
6. **Never:** with the founder flag, or with active access. Then the guide ends on the first-session screen, as before.

The sign-up paywall is owed until it has shown once on this profile (`AppState.paywall.first`), and only to a new
sign-up: onboarded on or after `PAYWALL_V2_FROM` (2026-12-05, read from `profile.signup.at`) with nothing logged
(`freshSignup`, engine/paywallCopy.ts). An older member keeps the app-open paywall, even with the guide still to do.
Start over clears the log. No new AppState field: old saves load and behave as before.

### The sign-up screen, top to bottom

- **Status-bar shade:** clear over the photo, glass once the content scrolls under it. Nothing in the top corners:
  Restore lives in the footer, not where people look for a close button.
- **Photo:** `/media/diogo-coach.jpg`, full-bleed, 244 px (176 px on short phones), a "Programmed by Coach Diogo" chip.
- **Header:** "Your plan is ready", then the title with the date in the serif:
  - race with a taper: "Sam, trained and tapered by *Mar 6*"
  - race without a taper, or a target: "Sam, 51 sessions to *Mar 6*"
  - neither: "Sam, 20 sessions ready to *Jan 10*"
  Sub line: "13 weeks, 51 sessions, 2 deloads. Built from your 3 maxes and your 5 km time." (block: "5 weeks. ..."). With no number given: "Built from your answers."
- **Built from your numbers:** up to 3 rows from the next 7 days, no icons. A lift: "Back Squat, Your best: 100 kg × 6",
  then the load the coach sets ("85 kg", "Mon · × 6 to 8"). Loads stay in kg, the guide's and the workout's lifting
  unit; an lb member also reads "load 187 lb" in the sub line. A run: "Easy run, From your 5 km: 25:00", "6:21 /km",
  "Tue · 40 min". Every row says its day. A load shows
  only when it comes from her own number. Strength-only members get no run row. Fallback with no number: "Your first
  week", the first 3 sessions with their day and length, and "You find your load in set 1. The coach takes it from there."
- **What happens next:** 3 to 4 dated nodes. Race: today's session 1, race block start, a deload, race day with the
  taper date. Target: session 1, a deload, the target week, the target. Block: session 1, the deload, block end, block 2
  with its reps. More than 4: the deload goes first, then the race block. The goal line ("Goal 82 kg. Plan pace: about
  May 2027. A plan estimate.") shows only when the nutrition safety rules allow it.
- **Included:** loads and paces adjust after every logged session; deloads (and the taper); daily calories and protein
  from her goal when the food side is open to her, else pain swaps and readiness checks.
- **Footer:** "Your training and body data stay on this phone." Restore purchases, Terms, Privacy.
- **Sticky sheet:** Yearly (preselected, "Save 44%" on a cyan badge) and Monthly ("$359.88 a year", 12 x the monthly
  price, a real anchor with no strike-through) side by side, the one lime "Start my plan", the fine print for the chosen
  plan (or a status note in its place), "Continue free for now" in grey, secondary. 16 px of padding under the sheet.
- No reviews, ratings, member counts, timers, scarcity, guilt, trial or refund promise.

### Prices and fine print (Google Play rules)

- The billed amount is the big price. The monthly equivalent is smaller and white, never lime.
- "Save 44%" (12 x $29.99 = $359.88 against $199.00, rounded down) is computed from the 2 store prices, same currency only, on a cyan badge (never lime).
- Fine print, following the chosen plan:
  - stub (today): "Subscriptions open later. Your plan is free for now."
  - live and skippable: "$199.00 today, then every year until you cancel. Cancel anytime in Google Play."
  - live and required: "Hybridman needs a subscription. $199.00 today, then every year until you cancel. Cancel anytime in Google Play."
- Restore purchases, Terms (https://hybridman.app/terms), Privacy (https://hybridman.app/privacy). Placeholder pages.
- A 400 ms tap guard after the screen lands before "Start my plan" takes a tap.

### States

- Live prices loading: placeholder bars, the button reads "Loading prices". After 8 s: "Prices did not load. Check your
  connection." and the button reads "Try again". The skip stays active.
- Purchase busy: "Opening Google Play", the plan tiles are inert. Purchased: access saved, the paywall closes.
- Pending: "Payment pending. Your plan opens as soon as Google Play confirms it." Cancelled: nothing happens.
- Not on sale (the stub): the tap counts (`tries`), the note says the plan is free for now (in the fine print's
  slot), the plan tiles hide, the button becomes "Continue free for now" and the skip link goes.
- Error: "Google Play did not answer. Check your connection and try again."

### App open (compact)

Same frame and sheet. A 160 px photo with no chip, "Mon, Dec 7 · Your plan is saved" (the date in the eyebrow), "Sam, 51 sessions to
*Mar 6*", weeks and days left and the next session, the timeline from "This week: 3 of 4 sessions left", "Your plan and
your 12 logged sessions are kept.", and the safety tools that stay open without paying: Export backup, Delete body data
(with a confirm sheet), Get help (the support chat, Android only).

### Flags

| Flag | Effect |
|---|---|
| `VITE_PAYWALL=off` at build time | The founder's own APK: no paywall |
| `localStorage.setItem('hybridman.paywall', 'off')` | Same, on any build (web inspector). Remove the key to undo |
| `localStorage.setItem('hybridman.paywall', 'preview')` | Opens the sign-up version at every launch, for previews and screenshots |
| `PAYWALL_SKIPPABLE` (billing.ts) | `true` in v1.8. Set to `false` only together with a live provider |

### Data

- The paywall log (`AppState.paywall`) holds dates and counts only. `plans` now counts views where the member changed
  the plan tile (once per view). It goes into backups like the rest of the state.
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
5. Decide `PAYWALL_SKIPPABLE`. With `false`, the skip disappears and Back leaves the app.
