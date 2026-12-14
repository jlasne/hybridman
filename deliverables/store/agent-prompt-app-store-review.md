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

### Screenshots: new set, wait for Jeremy's OK before any upload

`deliverables/store/appstore-v18/` holds the 8 iPhone 6.9 in screenshots (1320 x 2868), in this order:

| # | Headline (accent words in lime) | Background photo | Foreground |
|---|---|---|---|
| 1 | Smart training for *hybrid athletes.* | Sandbag lunge | Phone: Today in a HYROX race block |
| 2 | Build *strength and cardio* in one plan. | Rower | Week card (lift and run days) + session note |
| 3 | The exact *weight* for every set. | Barbell plate | 90 kg x 6 set card |
| 4 | Every run at *your pace.* | Treadmill run | Pace and heart rate card |
| 5 | *Lose fat* or *gain muscle.* | Rower | Phone: Fuel, "Losing at the right pace" |
| 6 | *Calories and protein,* tracked. | Dumbbell press | Food log + calorie and macro card |
| 7 | Get ready for *HYROX* race day. | Sandbag lunge | HYROX race countdown card + race block card |
| 8 | Programmed by *Coach Diogo.* | Diogo curl | Phone: Program, HYROX race block |

The system, to reuse for the header and search assets (the old light system with eyebrow, underline and
blue accent is retired, do not use it):
- Full-bleed exercise photo, darkened. The top is solid #0C0D0E and fades into the photo under the headline.
- Headline: Archivo 800, width 78%, uppercase, 150 px at 1320 wide, white, 3 lines max, accent words in lime #E0FBAC.
  No eyebrow, no subtitle, no underline, no logo bars.
- Foreground: one straight iPhone (titanium edge) OR 1 to 2 real dark app cards. Never both.
- Photos: frames from the app's exercise videos (1080 px) and Diogo's video (540 px). Frames 3, 6 and 8 use
  the 540 px source and look soft at full size: ask Jeremy for full-resolution Diogo footage before upload.
- HYROX is a registered trademark. It is used as a descriptive race name (the app supports HYROX races).
  If Apple flags 5.2.1, replace "HYROX" by "hybrid race" in frame 7 and re-render.
- Captures: web build, `VITE_DEMO=1 VITE_PAYWALL=off VITE_POSTHOG_KEY=`, Playwright 440 x 956 CSS, scale 3.
  Race screens: demo profile with a HYROX race dated 5 weeks ahead.

### Still to make
- App Store header asset ("Header" tab): 3840 x 1646 (send this one) and 5244 x 2950 (keep in reserve).
  Redo it in the new system: lunge photo, headline "Smart training for *hybrid athletes.*", phone on Today,
  text inside Apple's safe area. The light version with "Strength and running coach" is retired.
- Search results asset ("Search Results" tab): 3840 x 2560, same system, headline and one phone, readable on a 360 pt card.
- Show both to Jeremy before any upload.

### Order of work
1. Make the header and search assets, show them to Jeremy, wait for his OK.
2. Upload the 8 screenshots, the header and the search assets only after his OK.
