# Paywall (v1.8)

Status, Dec 6, 2026: v3 built and skippable (v2's frame and flow, outcome-led content). No real billing yet. Every member passes it with "Continue free for now".
Real billing plugs in later without touching the screens. Dec 7, 2026: the provider will be **Superwall** (not RevenueCat),
on Google Play and the App Store. Not in the first store builds: billing stays the stub until then.

## tl;dr

- v2 (Dec 5, 2026): one screen, shown **after the member enters her maxes** in the numbers guide, not after the reveal.
- Dec 6, 2026 (founder: "the paywall must be at the very end of the onboarding"): the sign-up paywall is the **last
  screen of the first run**, after the guide and its first-session screen, right before Today. Nothing opens after it,
  and nothing (Back, a coach message tap, a relaunch) shows it earlier.
- v3 (Dec 6, 2026, founder note "Paywall outcome dream oriented"): the screen sells her finish line, not the plan
  mechanics. Headline: her goal and her date ("Sam, cross the HYROX finish line *Mar 6*"). Hero: a goal card, a line from
  Today to the goal's flag and her numbers now -> projected. The mechanics (weeks, sessions, deloads) are one quiet line.
- The screen: Diogo's photo strip, the dream headline, the goal card, the quiet plan line, what is included, then a
  sticky sheet with the 2 plans side by side, one lime button, the fine print and "Continue free for now".
- At app open, while the member has no subscription: the same screen in a compact form (cadence below, unchanged).
- Prices (control): $199.00/year (big) with "$16.58/mo, billed yearly" (199 / 12, rounded down to the cent) (small, white), or $29.99/month. No trial.
- "Continue free for now" always. Android Back does the same. Nobody is blocked.
- Billing today is a stub: "Start my plan" records the tap as interest and opens the plan.
- The founder flag hides the paywall entirely.
- The store's name follows the platform (`src/engine/storefront.ts`): Google Play on Android and the web, the App Store
  on iOS ("Cancel anytime in your iPhone Settings.", "No subscription found on this Apple Account.").

## Price test (founder decision, Dec 7, 2026)

3 arms, run as a Superwall experiment once real billing is live:

| Arm | Yearly | Monthly |
|---|---|---|
| Control | **$199.00** ("$16.58/mo, billed yearly", "Save 44%") | **$29.99** |
| Annual higher | **$249.00** ("$20.75/mo", "Save 30%") | $29.99 |
| Monthly higher | $199.00 ("Save 52%" against 12 x $34.99 = $419.88) | **$34.99** |

- `DISPLAY_PRODUCTS` (`src/billing.ts`) holds the control prices; the stub shows them today. Real billing shows the
  store's localized price of the product the member's arm points at.
- Store products to create: 4 price points ($199, $249 yearly; $29.99, $34.99 monthly). Play: base plans on
  `hybridman_pro` (ids are permanent); App Store: 4 products in one subscription group.

## What is built

| File | What |
|---|---|
| `src/screens/Paywall.tsx`, `paywall.css` | The one screen, sign-up and app-open versions, the goal card (`DreamCard`) and the sticky decision sheet |
| `src/engine/paywallCopy.ts` | Pure helpers: the quiet plan line (`subLine`, `builtLine`), fine print, and the flow rules (when it shows) |
| `src/engine/outcome.ts` | The outcome numbers, read from the plan engine at render time, never stored. v3: `dream()` (headline, goal card), `projectedRows()` (lift, 5 km, run-walk at the goal date), `weightGoal()` (the goal weight row behind the nutrition gates). `first` (v2's proof rows) is still computed, no longer shown |
| `src/billing.ts` | The billing interface, the stub provider, prices, access cache, founder flag |
| `src/App.tsx` | Opens the sign-up paywall at the end of the first run (`endFirstRun`, from the guide's `onDone` or the reveal), and at app open (`launchWall`) |
| `src/screens/Guide.tsx` | Always ends on the first-session screen. `next: 'wall'` makes its button read "Continue" (the paywall follows), else "Go to Today" |
| `AppState.paywall` (types.ts) | The paywall log: first and last day shown, views, plan changes, skips, "Start my plan" taps |
| `tests/paywall.test.ts` | `npm run test:paywall`: outcome numbers for Sam, proof rows, copy, the dream for every goal shape, flow rules, prices, access, stub |

### When it shows

The first run, in order: onboarding, reveal, numbers guide questions, "Your first session" screen, **sign-up paywall**,
Today with nothing open over it. The paywall is always the last screen.

1. **Sign-up.** "Set my starting numbers" on the reveal opens the numbers guide. Each answer is saved at once.
   After the last answer comes the first-session screen (her session 1 loads); its lime button reads "Continue" and
   opens the paywall (`why: 'signup'`). Skip or buy lands on Today. Today's check-in opens only when she taps Start.
2. **Nothing to ask.** If the guide has no question for her, the reveal button reads "Continue" and the paywall opens
   right after it, then Today.
3. **Leaving the guide early.** Back out of the guide's first screen: the guide closes, no paywall. Today's gate
   ("Set your starting numbers") reopens the guide on Start; the paywall stays owed and follows its first-session
   screen whenever she finishes it. She cannot start a session without the guide, so the paywall still comes before
   session 1. Every answer "I don't know": the guide still ends, the paywall opens with its block fallback.
4. **A coach message tap mid-guide.** It opens its screen and closes the guide; no paywall. Same as 3. Once the paywall cannot
   be skipped and she still owes it, a tap is counted but leaves her in the guide. A tap while the sign-up paywall is
   open is counted and moves nothing under it.
5. **App killed mid-way.** During onboarding: onboarding starts again (no profile saved yet). Mid-guide: the launch
   shows no paywall while it can be skipped; Today's gate reopens the guide. Once it cannot be skipped, the launch
   reopens the guide itself (`launchWall` returns `'guide'`), the guide has no way out but its end, and the paywall
   follows it. On the first-session screen (guide done, paywall never shown): the launch opens the sign-up version,
   then Today.
6. **Preview flag** (`hybridman.paywall = preview`): the sign-up version at every launch, except mid-guide for a new
   sign-up, where it waits for the end of the guide like the real one. A new sign-up with the flag sees it at the end of
   her first run.
7. **App open.** At launch, if the member has no subscription: the first launch after the update, then every 7 days
   while it can be skipped (once a day once billing is real). Never over a workout. A coach message tap closes it.
   Existing members (onboarded before `PAYWALL_V2_FROM`, or with a session logged) keep this rule, guide or not.
8. **Never:** with the founder flag, or with active access. Then the first-session button reads "Go to Today".

The sign-up paywall is owed until it has shown once on this profile (`AppState.paywall.first`), and only to a new
sign-up: onboarded on or after `PAYWALL_V2_FROM` (2026-12-05, read from `profile.signup.at`) with nothing logged
(`freshSignup`, engine/paywallCopy.ts). An older member keeps the app-open paywall, even with the guide still to do.
Start over clears the log. No new AppState field: old saves load and behave as before.

### The sign-up screen, top to bottom (v3)

- **Status-bar shade:** clear over the photo, glass once the content scrolls under it. Nothing in the top corners:
  Restore lives in the footer, not where people look for a close button.
- **Photo strip:** `/media/diogo-coach.jpg`, full-bleed, 178 px (140 px when the goal card has 3 rows, so its footnote
  clears the sheet at 390 x 844; 118 px on short phones), a "Programmed by Coach Diogo" chip. Coach credibility under the dream.
- **Headline (the dream):** an eyebrow, then her goal with the date in the serif. First match wins:

  | Shape | When | Eyebrow | Headline |
  |---|---|---|---|
  | race | a race the plan trains for | Your finish line | "Sam, cross the HYROX finish line *Mar 6*", "Sam, cross the 10 km finish line *Feb 27*", "Sam, cross the half marathon finish line *Apr 11*" |
  | meet | a dated powerlifting or streetlifting meet | Your meet day, projected | "Sam, a 127.5 kg squat by meet day *Apr 10*" (no lift gain to show: "Your goal", "Sam, your meet day") |
  | meet | a physique show | Your goal | "Sam, your show day *Apr 10*" |
  | target | Lift heavier, Run faster, Run longer | Your goal | "Sam, heavier lifts by *Feb 14*", "a faster 5 km by", "longer runs by" |
  | weight | a goal weight the nutrition gates allow, with a plan month | Your goal weight, on plan pace | "Sam, 82 kg by about *March 2027*" (lb: "Sam, 181 lb by about") |
  | target | Stay consistent | Your goal | "Sam, 40 sessions done by *Feb 14*" |
  | target | Build muscle, Lose fat (no goal weight) | Your goal | "Sam, your goal: more muscle by *Mar 21*", "Sam, your goal: leaner by" |
  | projection | no anchor, a lift max or a 5 km time | Your numbers, projected | "Alex, a 127.5 kg squat on plan by *Feb 28*", "a 24:10 5 km on plan by" |
  | block | nothing to project yet | Your first block | "Sam, your first 20 sessions done by *Jan 10*" (later blocks: "block 2 done by") |

  No name: the same line without "Sam, ". A date more than 300 days away carries its year ("Mar 4, 2028").
  Sub lines:
  - race: "Every week builds to race day. The last **2 weeks** taper so you start rested." (the taper length from the plan)
  - meet: "Your lifts build block by block, from your own maxes." Show: "Your training and daily fuel, counted down to
    show day." The plan does no meet peaking or show prep yet (coach.ts `RACE_TRAINS`), so the copy claims none.
  - weight: "**6 kg** down at about **0.4 kg** a week. That is about **0.5%** of your weight a week." (the average pace
    to the goal month, and its share of her weight; gain: "up")
  - Build muscle, Lose fat: "**15 weeks** of training and daily fuel aimed at it." Stay consistent: "Stay consistent.
    Every session you log counts toward it."
  - projection: "Projected from your numbers, if you train the plan."
  - block: "Your first block, built around your **4 days**. Your numbers start here." (later: "Block 2, built around your 4 days.")
- **The goal card:** a cyan line from "Today" (a white dot) to the goal's flag (trophy for a race or meet, flag for a
  target or projection, target icon for a weight goal), the goal on a pill ("HYROX", "82 kg", "127.5 kg"), "Today" and the
  goal date under it. Up for strength and races, down for a weight loss. The line is eased for projections (gains slow
  down) and straight for a steady pace (weight, sessions, the block). Then up to 3 rows, now -> goal:
  "5 km 25:00 > 24:10, projected", "Squat, est. max 120 > 127.5 kg, projected", "Weight 88 > 82 kg, about March 2027",
  "Weight 88 > 85 kg, on plan by Mar 6" (a race, meet or target card that ends before her goal date), "Run non-stop
  1 > 7 min, projected", "Sessions done 0 > 20, on plan". Races that are mostly running (run races, HYROX, ATHX, DEKA FIT,
  DEKA MILE) list the 5 km first. An lb member reads lifts in lb (her lifting load unit) and weight in lb (her body weight unit), with no kg line under them. Runs read /mi for a member in miles (targets on 5 s steps). Footnote when a
  row is projected: "Projected at the plan's pace, from your own numbers." The line draws in once (1.1 s), the flag pops
  after it; reduced motion shows it drawn.
- **The quiet plan line:** "13 weeks, 51 sessions, 2 deloads. Built from your 3 maxes and your 5 km time." (block and
  other undated shapes: "4 sessions a week, deloads planned. Built from ...").
- **Included:** loads and paces adjust after every logged session; deloads (and the taper); daily calories and protein
  from her goal when the food side is open to her, else pain swaps and readiness checks.
- **Footer:** "Your training and body data stay on this phone." Restore purchases, Terms, Privacy.
- **Sticky sheet:** Yearly (preselected, "Save 44%" on a cyan badge) and Monthly ("$359.88 a year", 12 x the monthly
  price, a real anchor with no strike-through) side by side, the one lime "Start my plan", the fine print for the chosen
  plan (or a status note in its place), "Continue free for now" in grey, secondary. 16 px of padding under the sheet.
- The headline, sub line and goal graph stay above the sheet at 390 x 844 and 360 x 740.
- No reviews, ratings, member counts, other people's photos, timers, scarcity, guilt, trial or refund promise.

### Honesty rules for the dream (v3)

- Only her own answers: goal type, race or meet and its date, target and its date, goal weight, maxes, 5 km time.
- Lift and 5 km projections reuse the onboarding projection (engine/onboarding.ts `projection`, the 12-week graph's
  rate by level and priority, frozen in the taper and race-block maintenance weeks), run on her plan from this week
  (an existing member's copy drops the week-indexed retarget and deloads, as the later-start copy does). Read at the
  goal date on the projection's own line (before the graph rounds its end) and never past week 12: held flat after it,
  no extrapolation. Never above the onboarding graph's own week-12 number.
- Lifts round down to 2.5 kg. lb: "now" is her start in lb (to the lb, what she typed), the gain rounds down to 5 lb,
  so the lb gain never reads larger than the kg gain. 5 km times round up to 5 s. A lift gain under 3% is hidden (inside
  the noise of an estimated max), and so is any row with no gain. A logged set above the guide's max lifts the start
  (estimated max, Epley).
- A cut (goal weight under her weight): no lift row at all. The projection does not model a deficit. The 5 km stays.
- Run-walk: the slow side of the graph's range (one stage every 3 runs) at whole weeks, so it is always a real stage.
  Tagged "projected".
- The weight date is the nutrition engine's own (`fuelTarget` goalWeeks, goalMonth), shown only when not excluded, no
  helpline, and a goal month exists. Its "now" is the engine's weight (the trend, or its prediction when weigh-ins are
  stale). Headline and row say "about <month>". On a card that ends sooner (race, meet, target), the row shows the
  engine's own weight on the card's end date (`projectKg`, rounded toward her start weight, hidden under 1 kg or 2 lb
  of change), tagged "on plan by <date>". A weight class paced to a meet the safe pace cannot make: no weight row.
- Every row says "projected", "on plan", "on plan by <date>" or "about". Body data stays on screen: never in
  notifications, support metadata or the paywall log.

### Prices and fine print (Google Play and App Store rules)

- The billed amount is the big price. The monthly equivalent is smaller and white, never lime.
- "Save 44%" (12 x $29.99 = $359.88 against $199.00, rounded down) is computed from the 2 store prices, same currency only, on a cyan badge (never lime).
- Fine print, following the chosen plan:
  - stub (today): "Subscriptions open later. Your plan is free for now."
  - live and skippable: "$199.00 today, then every year until you cancel. Cancel anytime in Google Play."
  - live and required: "Hybridman needs a subscription. $199.00 today, then every year until you cancel. Cancel anytime in Google Play."
  - on iOS the last sentence reads "Cancel anytime in your iPhone Settings." and the button while buying "Opening the App Store".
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

Same frame and sheet. A 160 px photo with no chip, "Mon, Dec 7 · Your plan is saved" (the date in the eyebrow), the
same dream headline ("Sam, cross the HYROX finish line *Mar 6*"), "12 weeks and 3 days to go. Next session Thu: Upper body."
(dated goals, "Today is the day." on the day itself; the others start at the next session), the goal card (shorter
graph, the one-line footnote "Projected from your own numbers."), "Your plan and your
12 logged sessions are kept.", and the safety tools that stay open without paying: Export backup, Delete body data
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

## What real billing needs later (Superwall)

Decision, Dec 7, 2026: Superwall, not RevenueCat. Superwall's native SDK buys and restores by itself (StoreKit 2 on iOS,
Google Play Billing on Android) and validates receipts, so RevenueCat is not needed. Not part of the first TestFlight
and Play builds: billing stays the stub there.

1. **Accounts:** Play Console payments profile (bank, tax), Apple Paid Apps agreement (bank, tax), a Superwall account
   with an iOS app and an Android app (free up to $10K a month of paywall-attributed revenue, then 1%).
2. **Products:** every price point of the price test above. Play: subscription `hybridman_pro`, base plans for each
   price, auto-renewing, no trial. App Store: one subscription group with the same plans. All products carry the `pro`
   entitlement in Superwall. Review local prices per country: "Save 30%" hides itself where the math differs.
   Play usually needs one AAB with the billing permission on a test track before products can be created.
3. **Connections:** App Store Connect API key and In-App Purchase key in Superwall, App Store Server Notifications v2
   (production and sandbox); on Google, a service account invited in Play Console (can take up to 48 hours) and
   real-time developer notifications over Pub/Sub. The app has no login: restore works on the store account.
4. **Keys in the app:** Superwall's public API keys only (one per platform). Never a secret key or a JSON key.
5. **Legal:** live Terms and Privacy pages (the privacy notice adds Superwall, Apple and Google: an app user ID and
   purchase records), the Play Data safety form and Apple's App Privacy labels ("Purchase history"), the store
   listing's first line "Subscription required: $29.99/month or $199.00/year."
6. **People who keep access:** the founder, Diogo, partners and testers as Play license testers and Apple sandbox or
   TestFlight testers. Existing v1.7 installs meet the paywall the day it stops being skippable, so the list comes
   before that release.

### Code steps once the accounts exist

1. A spike: `@capawesome/capacitor-superwall` (community plugin, listed by Superwall) on Capacitor 9 on one platform,
   one test paywall, one test purchase. Check first that a release for Capacitor 9 exists (the docs say 0.2.x, the npm
   registry showed only 0.1.5 on Dec 7) and that its iOS side builds with Swift Package Manager on Codemagic. Override
   Superwall Android to 2.7.4 or later for test mode.
2. **Open point, the screen:** the plugin has no direct `purchase(product)`: purchases go through paywalls that
   Superwall presents (built in its editor, or as React code in the "Superwall Framework", public beta). So either this
   React paywall moves into the Framework, or we write our own native bridge with direct purchase. Decided at the spike.
3. A `superwallProvider` implementing `BillingProvider` (billing.ts): `access()` from the subscription status (`pro`
   entitlement, expiry into the cache), `purchase()`, `restore()`. Set it once at startup with `setBillingProvider()`,
   then `live: true`.
4. Then: Profile gets "Manage subscription" (`MANAGE_URL`: Google Play's subscription center on Android,
   apps.apple.com/account/subscriptions on iOS) and "Restore purchases"; the welcome screen gets "Already a member?
   Restore"; offline access keeps the paid period plus 7 days (`OFFLINE_GRACE_DAYS`, already in `hasAccess`); a
   "Payment pending" state is handled (`purchase()` returns `pending`).
5. Decide `PAYWALL_SKIPPABLE`. With `false`, the skip disappears and Back leaves the app.
