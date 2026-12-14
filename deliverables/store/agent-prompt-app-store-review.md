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

### The frame (validated by Jeremy on frame 1, do not change the system)

Reference image: `deliverables/store/sample-frame-1.png` (1320 x 2868). Reproduce it exactly as a system:
- **Canvas:** 1320 x 2868 (iPhone 6.9 in, the master). Background #0C0D0E with 3 soft glows: cyan #24C7D6 top
  right, lime #E0FBAC bottom left, blue #0099FF center.
- **Eyebrow:** the 3 lanes glyph (3 small rounded bars lime, cyan, blue) + Hanken Grotesk 700, 34 px, 0.18em
  tracking, color #7FE3EC, uppercase, 1 to 4 words naming who it is for. Top at 236 px, left at 104 px.
- **Headline:** Archivo 800, width 72%, 178 px, line height 0.9, uppercase, white, 2 lines max, left at 96 px.
  One accent word in lime #E0FBAC with the lanes bar under it (16 px, rounded, gradient lime, cyan, blue).
- **Phone:** real app capture only. Capture the web build (branch `app`, `VITE_DEMO=1 VITE_PAYWALL=off
  VITE_POSTHOG_KEY=` vite build) with Playwright at 440 x 956 CSS, deviceScaleFactor 3. iPhone frame 1000 px wide,
  radius 150, Dynamic Island, a 9:41 status bar, bleeding off the bottom.
- **Lifted card:** one real card from the same capture, at about 1.18x, placed over its real position and crossing
  one phone edge, with a lime hairline and a deep shadow. It shows the proof of the headline.
- **Lanes stripe:** the 3 lanes from the logo cross behind the phone at -14 degrees.
- Fonts: the app's own (Archivo variable, Hanken Grotesk), embedded. Output flattened RGB PNG, no alpha.

### The 8 frames (frame 1 is fixed; propose copy for 2 to 8 to Jeremy before rendering them)

| # | Eyebrow | Headline (accent in *stars*) | App screen | Lifted card |
|---|---|---|---|---|
| 1 | FOR HYBRID ATHLETES | Get stronger. Run *further.* | Today, Full body A | The week strip |
| 2 | EVERY SET | Loads that *adjust.* | Workout, main lift set | Load x reps |
| 3 | EVERY RUN | Your *pace*, your heart rate | Guided run | Target pace line |
| 4 | TIRED OR SORE? | The session *adapts.* | Readiness check-in | The 3 answers |
| 5 | YOUR PROGRESS | Watch your max *grow.* | Progress, estimated max (Forge) | The lift trend |
| 6 | FUEL | Calories and protein, *set.* | Fuel, Today card | Calories and protein |
| 7 | RACE DAY | Peak on *race day.* | Plan, race block and taper | The race week |
| 8 | BY DIOGO | Built by *Diogo.* | Diogo's presence in the app | His message |

Frames 1 to 3 show side by side in search: they must tell what it is, who it is for, and why to believe it.
Every number on a screen must be a real value of the demo profile. Check each frame at 25% scale: headline and the
lifted card must read.

### Sizes to deliver
- iPhone 6.9 in: 1320 x 2868 (master). iPhone 6.5 in: 1284 x 2778 (re-render, do not stretch).
- App Store header asset (the "Header" tab in App Store Connect): 5244 x 2950 and 3840 x 1646. Same system:
  eyebrow, headline "Get stronger. Run *further.*", one real phone, lanes stripe, logo icon. Keep text inside
  Apple's safe area for the template.
- Search results asset (the "Search Results" tab): same system, purpose readable on a 360 pt wide card.
- Put the files in `deliverables/store/appstore-v18/` with a contact sheet. Commit on branch `app`.

### Order of work
1. Show Jeremy the copy for frames 2 to 8 in a table. Wait for his OK.
2. Render frames 2 and 3, show them with frame 1 side by side. Wait for his OK.
3. Render the rest, both sizes, the header and the search assets. Show the contact sheet.
4. Upload to App Store Connect only after his OK.
