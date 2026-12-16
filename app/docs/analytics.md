# Analytics (PostHog)

Anonymous product analytics: which screens members open and where the funnel drops (onboarding, paywall, first
session). Body, health, nutrition, food, weight, check-in and lift or run numbers never leave the phone.

## Status

- **On since 10 Dec 2026.** Project in the PostHog organization "hybridmanapp", **EU Cloud** (project 392697). The public
  token and host are in `app/.env.production`, so local Android builds and Codemagic iOS builds both carry them.
- Checked on a production build: events (`/e/`) and replay (`/s/`) reach `eu.i.posthog.com` with status 200.
  Headless Chrome is dropped by PostHog's bot filter; real phones are not.
- No key (a build without `.env.production`): PostHog never loads, nothing is sent, the app behaves as before.
- Off in tests (`MODE=test`, and the tests never pass a key).
- Files: `src/engine/analytics.ts` (the allowlist, pure), `src/analytics.ts` (the SDK wrapper and `useScreen`),
  `tests/analytics.test.ts` (`npm run test:analytics`, part of `npm test`).

## SDK choice

**posthog-js 1.452.0** (exact pin), PostHog's web SDK, running inside the Capacitor WebView. Same code on Android and iOS.

Why not `@capawesome/capacitor-posthog` (PostHog's recommended Capacitor plugin):
- The latest on npm today is 8.6.2, built for Capacitor 8. It also needs posthog-js as a peer, so the web SDK ships anyway.
- It adds the native PostHog SDKs on both platforms: more native risk (SPM resolution, AGP 9), more data types to declare.
- Native session replay cannot mask DOM text inside a WebView: it needs screenshot mode, which records the numbers on
  screen. posthog-js records the DOM, so text can be masked before it leaves the phone.
- Trade-off: no native lifecycle events (app installed, app opened in background). Screen views and funnel events
  cover what we need.

## Setup

1. Create the PostHog project (US or EU cloud).
2. In `app/.env.local` (gitignored by `*.local`):
   - `VITE_POSTHOG_KEY=phc_...` (the public project key).
   - `VITE_POSTHOG_HOST=https://eu.i.posthog.com` only for an EU project. Default: `https://us.i.posthog.com`.
3. For a Codemagic build, set the same two variables in the workflow environment.
4. PostHog project settings:
   - Turn on "Discard client IP data".
   - Session replay: turn it on, then check one recording on a device (see "Session replay").
   - Leave autocapture, heatmaps, web vitals and surveys off (the app also forces them off).

## How it works

- `main.tsx` calls `initAnalytics()` before the first render. It never blocks the render: posthog-js loads in the
  background as its own chunk, and events sent before it is ready wait in a queue of 100 at most.
- Identity: a random id that PostHog keeps in this phone's localStorage. No `identify()` anywhere, no name, no email.
  `person_profiles: 'identified_only'`, so no person profiles are created.
- Nothing is downloaded from PostHog at runtime: `disable_external_dependency_loading` is on and the replay recorder
  is bundled (`posthog-js/dist/lazy-recorder`). The app only fetches PostHog's JSON config and posts events.
- Off: autocapture, page views and page leave, heatmaps, dead clicks, rage clicks, exception capture, web vitals and
  network timing, console logs in replay, surveys, web experiments, product tours, the toolbar.

### Two gates

1. `track(event, props)` checks the allowlist (`clean`). An unknown event, an unknown key, or a value that is not one
   of that key's listed words drops the **whole event**. No property takes a number or free text.
2. PostHog's `before_send` runs `gate` on everything the SDK is about to send. Only our events, `$screen` with a listed
   screen name, `$snapshot` (replay) and `$opt_in` pass. Person properties (`$set`, `$set_once`) are removed.

PostHog adds its own `$` properties to each event: OS and version, device type, screen and viewport size, language,
time zone, library version, session id, the anonymous id. No app data is in them.

## Screens

A `$screen` event with `$screen_name` each time the screen on top changes. Layers register while open (`useScreen`);
the one opened last is on top, so closing a layer sends the screen under it again.

| Screen name | Where |
|---|---|
| `onboarding` | First run questions (steps below) |
| `guide` | The numbers guide |
| `paywall` | Our paywall, or Superwall's (StoreWall) |
| `today`, `program`, `fuel`, `dashboard`, `offers` | The 5 tabs (`fuel` since v1.9, `offers` the Partners tab since v1.10) |
| `profile` | Profile, from the avatar |
| `exercise` | Exercise detail |
| `session_preview` | A session's preview |
| `program_library`, `program_detail` | Programs: the library, one program |
| `food`, `weight`, `performance` | Dashboard and Today layers |
| `workout`, `run_session`, `session_summary` | A session, its summary |
| `share` | The share studio, from the session summary |
| `sheet_checkin`, `sheet_max_ask` | Before a session: how do you feel, a missing max |
| `sheet_plan_rules`, `sheet_glossary`, `sheet_start_over`, `sheet_demo`, `sheet_hr_setup`, `sheet_restore`, `sheet_health`, `sheet_delete_body`, `sheet_coach`, `sheet_goal` | Profile sheets |
| `sheet_weigh_day`, `sheet_weigh_check`, `sheet_weigh_tune` | Weight sheets |
| `sheet_fuel_why`, `sheet_fuel_history`, `sheet_fuel_health`, `sheet_fuel_check` | Fuel sheets (history: the on-target calendar, no food data sent) |
| `sheet_goals_edit`, `sheet_progress_guide` | Progress sheets: edit your goals (order, add, remove, goal value), the Progress guide |
| `sheet_session_type` | Programs: pick a session type |
| `sheet_locked` | The lock after the free session: See plans, or chat with us |

Other sheets send no view. A sheet gets one with `<Sheet name="...">` and an entry in `SCREENS`. The test pins the list:
a rename breaks the PostHog charts, so it changes only on purpose, here too.

## Events

Every value is one of the listed words. Nothing else is accepted.

| Event | Properties | Sent when |
|---|---|---|
| `onboarding_step_viewed` | `step`: the step id (`welcome`, `goal`, ... `reveal`); the body steps (sex to check-in) are one `body` step | Each onboarding screen. The id only, never the answer. Which body steps are asked depends on the answers (age, a lose or gain goal, a planned cut), so they all send `body`, once per entry |
| `onboarding_completed` | `plan_mode`: `hybrid` or `strength` | The reveal's button |
| `paywall_viewed` | `placement`: `signup`, `open` or `gate`; `arm`; `via`: `app` or `superwall` | The paywall shows |
| `paywall_skipped` | same | "Continue free for now", Back, or Superwall's close |
| `purchase_started` | `plan`: `yearly` or `monthly`; `via` | The buy button (our paywall) |
| `purchase_completed` | `plan` (our paywall only); `via` | The store confirms |
| `purchase_cancelled` | `plan`; `via` | The store sheet is closed (our paywall) |
| `purchase_restored` | `via` | A restore finds a subscription |
| `session_started` | `session_type`: `strength` or `run` | After the check-in, or a resumed session |
| `session_completed` | `session_type` | A session is logged |
| `run_logged` | none | A run is logged. No distance, time or pace |
| `support_opened` | `from`: `today`, `paywall` or `locked` | The Support button |
| `backup_exported` | `from`: `profile`, `today` or `paywall` | A backup file was saved |
| `offer_claimed` | `partner`: `liquid_energy`, `equip`, `wolaco`, or `other` for a brand added later | A claim button on the Partners tab. No code, no link |
| `session_shared` | `frame`: `scan`, `session` or `best` | The Share button in the share studio. No number, no photo |
| `app_opened` | none | The app opens, and each return from the background (native only) |

Every event also carries 2 properties, registered once at load (`SUPER` in `engine/analytics.ts`): `platform` (`ios`,
`android` or `web`) and `app_version` (`1.8.0`, from package.json). A value outside that shape is removed; the event
still goes. `web` is the browser preview: the PostHog dashboard leaves it out.

`arm`: `control`, `annual_higher`, `monthly_higher` (the price test, docs/paywall.md), or `in_app` for our own React
paywall (no test). With Superwall live the arm is not sent: the app does not learn it (see "Open points").

Never sent: the readiness answer (it is check-in data), loads, sets, reps, effort, distance, time, pace, heart rate,
body numbers, goals, dates, names, the race, prices.

## Session replay

- Every input is masked (`maskAllInputs`), and **every text node** is masked (`maskTextSelector: '*'`) to a fixed
  `***` (`maskTextFn`, `maskInputFn`): replays show the layout, never a number from the screen, nor its length.
- Whole areas are blocked (`ph-no-capture`, an empty box in the replay): the health and check-in forms, the max ask,
  the onboarding body steps (sex to check-in), the daily fuel card and its sheets, Weight, Food, Performance, the
  Dashboard tab, a strength session, a run and the session summary. Answer cards keep a fixed order, so even with
  every word masked a picked card would tell the answer.
- Attributes (`maskAttributeFn`, `engine/analytics.ts maskAttribute`): only layout attributes stay (`class`, `id`,
  `role`, the open state). Selection state (`aria-checked`, `aria-pressed`, `aria-selected`, `aria-current`) is masked,
  and `class` loses its state and value words (`on`, `cur`, `past`, a trend colour, `kg` or `lb`...). `aria-label`,
  `title`, `alt`, `placeholder`, `value` and `data-*` are masked.
  Inline styles lose their custom properties (`--k`, `--p`: engine values) and every size, position or numeric value.
  Links lose their query.
- `svg` and `canvas` are blocked (a grey box): charts, rings and icons. A weight trend line is body data even without
  its numbers.
- No network headers or bodies, no console logs.
- Checked offline (headless Chrome, intercepted network): text arrives as asterisks, `aria-label` as `***`, no script
  is downloaded from PostHog.
- To check on a device: one recording on Android and one on iOS, through onboarding, a session and the Dashboard.

## Opt-out

- Profile > Your data > "Share anonymous usage data". On by default. Shown only when the build has a key.
- Off: `opt_out_capturing()` and `stopSessionRecording()` at once, the queue is emptied, and the choice is kept on this
  phone (localStorage `hybridman.analytics.off`). At the next launch PostHog does not even load.
- On again: `opt_in_capturing()`, replay restarts. posthog-js also keeps its own opt-out, so when sharing is back on
  at a later launch, `init()` opts in again (`has_opted_out_capturing`).
- "Start over" keeps the choice.

## Store declarations

- iOS `PrivacyInfo.xcprivacy`: Product Interaction (already declared with Analytics), Device ID and Other Diagnostic
  Data now also list the Analytics purpose. No new data type. Not tracking: no ATT prompt.
- App Store privacy labels and Play Data safety: declare Product interaction (app interactions, replay of masked
  screens), Device or other IDs (the random id), Diagnostics (OS, device). Not linked to identity in practice, but the
  manifest says linked: keep the two consistent. PostHog is a service provider (not "sharing" on Play).
- Health and fitness data: none is sent to PostHog.

## Open points

- The price-test arm with Superwall live: Superwall knows it, the app does not. Options: Superwall's PostHog
  integration (it forwards its own paywall and transaction events with the experiment and variant), or a plugin event
  listener, if the Capacitor plugin exposes one. Until then, compare arms in Superwall's dashboard.
- With Superwall live, `purchase_started` and `purchase_cancelled` are not sent: they happen inside Superwall's screen.
- GDPR: sharing is on by default (opt-out). For EU members, PostHog plus replay may need opt-in consent. A founder and
  legal decision; switching to opt-in is one default in `src/analytics.ts`.
- Session replay inside the Capacitor WebView is checked in headless Chrome only. Check one real recording per
  platform (iOS WKWebView with `capacitor://localhost`, Android WebView).
- The Privacy Policy must name PostHog (and Superwall, Reception).
- To check in one real recording: no network entries (the barcode lookup puts the barcode in its URL).
  `capture_performance: false` should override PostHog's remote setting.
- New screens that show body, health, food, check-in or training answers must carry `ph-no-capture`.
