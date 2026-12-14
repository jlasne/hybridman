# Agent prompt: Hybridman iOS, App Store review submission + screenshots

You are taking Hybridman (iOS app "Hybridman", bundle id `app.hybridman.muscles`, version 1.8) to App Store review.
Two jobs, run side by side:
- **Job A:** check every item Apple needs, fix what is missing, then prepare the submission.
- **Job B:** design and produce the App Store screenshots, the header asset and the search results asset.

Repo: `jlasne/hybridman`. The app code is on the branch **`app`**, folder `app/`. The website (privacy, terms,
support pages) is on `main`, folder `src/app/`. Never merge `app` into `main`: a root `app/` folder breaks the website build.

## House rules (all of them, no exception)

1. **Ask Jeremy before every outward action:** the final "Submit for Review", any upload to App Store Connect,
   any change to pricing, agreements, Superwall or Codemagic. Show him what you will send, then wait for his OK.
2. Never put a secret in chat, a commit or a file in git (keystore passwords, API keys, .p8 files). Public `pk_` and `phc_` keys are fine.
3. Body and health data never go to Superwall, PostHog or Reception. Check that the App Privacy answers match this.
4. Never touch the "Pelvic Health Class" Superwall project. Modify nothing in PostHog project 331822 (read only).
5. The folder `streetlifting_coaching` is read only.
6. No em dashes in any text you write: copy, screenshots, review notes, commits.
7. Copy rules: sentences under 30 words, data instead of adjectives, no weasel words, plain words.
8. Every coaching claim in the copy must match the app and the Hybridman letters (https://www.hybridman.app/letters).
   Never invent a rule. Current plan rules: every muscle group trained twice a week, never the same muscle group
   2 days in a row, a 4-week strength maintenance (1 full body a week) before a dated race for running-first members.
9. Validate on a small scope first: show Jeremy 1 item, get his OK, then do the rest.
10. Report to Jeremy in French: tl;dr first, then decisions and key points only, no code.

## Job A: review checklist

Work through every line. For each: OK, fixed (what you did), or blocked (what Jeremy must do). Deliver this table first.

### Build
- [ ] iOS build from branch `app` via Codemagic (workflows are started by hand, pick branch `app`). Version 1.8,
      build number = latest uploaded + 1 (Codemagic does it). Processed in App Store Connect, no warning.
- [ ] Export compliance: `ITSAppUsesNonExemptEncryption` is set in Info.plist. Check the value matches the answer in App Store Connect.
- [ ] The build runs on a real iPhone through TestFlight: onboarding, Today, one strength session, one guided run,
      Fuel, Progress, paywall, restore purchases. No crash, no dev tools, no debug text, no "beta" label.
- [ ] iPhone only (TARGETED_DEVICE_FAMILY = 1): no iPad screenshots needed. Confirm "iPad apps on Mac" settings.

### App information and version page
- [ ] Name, subtitle, category (Health & Fitness), secondary category, age rating questionnaire, content rights.
- [ ] Description, keywords (100 characters), promotional text, support URL, marketing URL, copyright.
- [ ] Subscription disclosure in the description: price, period, auto-renewal, cancel anytime in Settings, plus links
      to Terms of Use (EULA) and Privacy Policy (guideline 3.1.2).
- [ ] Review notes: the app has no login (say so), how to reach the paywall, how to test restore, that health and
      body data stay on the phone, and who Diogo is (coach behind the app). Contact: Jeremy.

### Legal pages (likely blocker)
- [ ] https://hybridman.app/privacy and https://hybridman.app/terms are live and complete. The privacy page source
      still holds [PLACEHOLDERS] (`docs/legal/privacy.md` on `main`). List what is missing, draft the text,
      get Jeremy's OK, then publish through `main`.
- [ ] The privacy notice names Superwall, Apple and Google (app user ID, purchase records), PostHog (app analytics,
      read `app/docs/analytics.md` for what is sent) and Reception (support chat).
- [ ] The paywall footer links Terms and Privacy to those live pages, and "Restore purchases" works.

### App Privacy labels
- [ ] Answer from the code, not from memory: read `app/docs/analytics.md`, `app/docs/paywall.md`, `app/src/support.ts`.
      Expected at least: Purchase history, Product interaction / usage data, Identifiers (app user ID). Body and
      health data: not collected (they stay on the device). Tracking: none, unless the code says otherwise.

### Subscriptions
- [ ] Paid Apps agreement active (bank, tax). Subscription group with the plans in `app/docs/paywall.md`
      (control: $199.00/year, $29.99/month, no trial). Each product: display name, description, review screenshot
      of the paywall, "Ready to Submit", attached to version 1.8.
- [ ] Superwall: iOS app connected (App Store Connect API key, In-App Purchase key, Server Notifications v2).
- [ ] One sandbox purchase and one restore pass on the TestFlight build.

### Guideline risk check (write the risk and the fix for each)
- [ ] 1.4.1 health: nutrition and training advice show "Not medical advice" where they give numbers.
- [ ] 2.1 completeness: no placeholder screens, every link works, the support chat answers.
- [ ] 2.3 metadata: screenshots show the real app, no price, "free", "#1", "best" or store badges.
- [ ] 3.1.2 subscriptions: price and terms clear on the paywall before purchase.
- [ ] 5.1.1 data: no account, so no account deletion needed. Confirm there is no sign-in anywhere.
- [ ] 4.2 minimum functionality: fine (full app). Note it anyway.

### Submission
- [ ] Fill everything, attach build, products and screenshots. Show Jeremy the final summary (screenshots sheet,
      description, review notes, privacy answers). Press "Submit for Review" only after his OK.
- [ ] Then watch for Apple's reply. On a rejection: quote the guideline, propose the fix, wait for Jeremy.

## Job B: screenshots and Apple header assets

### Screenshots: done and validated by Jeremy, upload them as they are

`deliverables/store/appstore-v18/` holds the 8 iPhone 6.9 in screenshots (1320 x 2868), in this order:

| # | Eyebrow (keyword) | Headline (accent word) | Phone | Lifted card |
|---|---|---|---|---|
| 1 | HYBRID TRAINING | Strength and running in *one plan.* | Right | Week strip (lift and run days) |
| 2 | STRENGTH TRAINING | The exact *weight* for every set. | Left | Back squat 90 kg x 6 |
| 3 | DAILY CHECK-IN | Your workout *adapts* in 1 tap. | Centre | "Tired" answer |
| 4 | RUNNING PLAN | Every run gets its *target pace.* | Right | Pace and heart rate zone row |
| 5 | PROGRESS TRACKER | Track your *5K time* and your lifts. | Left | 5K time row |
| 6 | NUTRITION | *Calorie and protein* targets every day. | Centre | Fat going down, muscle protected |
| 7 | WORKOUT SCHEDULE | Gym and runs in the *right order.* | Right | Coach note on the session order |
| 8 | TRAINING PROGRAM | 4-week blocks with *deloads* built in. | Left | Current block |

Headlines explain how the method works; eyebrows and accent words carry search keywords (Apple reads screenshot
text). Keep the keywords field in App Store Connect consistent with them. Never use the HYROX brand name.

Do not change them. Apple scales the 6.9 in set to the smaller iPhones. If App Store Connect asks for 6.5 in
(1284 x 2778), re-render from the same sources, never stretch.

The system, to reuse for the header and search assets (inspired by the Healthclass "Again" kit):
- Flat background #F6F6F2 on every frame. No gradient, no line across frames.
- Eyebrow: the logo's 3 slanted bars, then the keyword in Hanken Grotesk 700, 34 px, 0.16em tracking.
- Headline: Archivo 800, width 78%, 132 px at 1320 wide, 2 lines. One accent word or phrase in blue #107BCC
  with a cyan #24C7D6 bar under it. No subtitle.
- One realistic iPhone (titanium edge, side buttons), straight, 1000 px wide, under the headline, cropped by the
  bottom edge, placed right, left, then centre in turn.
- One real card from the screen lifted at 1.2 to 1.35x over its own position, crossing the phone's edge.
- Captures: web build, `VITE_DEMO=1 VITE_PAYWALL=off VITE_POSTHOG_KEY=`, Playwright 440 x 956 CSS, scale 3.

### Still to make
- App Store header asset ("Header" tab): 5244 x 2950 and 3840 x 1646. Headline "Hybrid training: strength and
  running in one plan." in the same light system, one real phone (Today), text inside Apple's safe area.
- Search results asset ("Search Results" tab): same system, headline and one phone, readable on a 360 pt wide card.
- The photos in the app are 720 px wide. For the header, ask Jeremy for full-resolution photos from Diogo's Drive.
- Show both to Jeremy before any upload.

### Order of work
1. Make the header and search assets, show them to Jeremy, wait for his OK.
2. Upload the 8 screenshots, the header and the search assets only after his OK.
