# Hybridman · design language v2

Set once, before any screen. Every screen follows these rules, so the app reads as one product.
Code: `src/styles.css` (tokens, background, press, components), `src/ui/kit.tsx` (icons, the split H, haptics).
Reference: Health Class (`healthclass/docs/design-language.md`) for how an app breathes. We copy its principles, never
its colors: Hybridman stays near-black, with its own lime, cyan and blue.

Status: proposal, 2026-12-04. Rollout: build 1 onboarding question and Today first, validate, then extend.
v1.7 update, 2026-12-05: the ground lifts to #0C0D0E, grey cards return (section 2), icons move to Phosphor (section 6),
3 tabs in a floating pill (section 15), the new welcome and onboarding flow (13.4, 13.8).

## 0. Why v2

v1 has the right brand and no system:
- Today, Plan and Progress stack bordered #121212 cards. Every block has the same weight, so nothing leads.
- Lime shows up in 5 places on Today: the Today chip, the Start button, the strength day rings, the active tab icon,
  the reminder and backup buttons. The next action has to fight for the eye.
- Every default button spins a gradient border, forever. Motion with no meaning.
- The background is flat black: no light, no depth.
- Gray words in #6B6B6B are 3.9:1, under the 4.5:1 minimum.
- One 450 ms fade-up for everything. No press, no screen push, 3 haptics for every kind of tap.

v2 fixes it with 4 ideas: transparent first, one lime element per screen, a still background with light, and motion and
haptics scaled to how rare the moment is.

## 1. Palette: a near-black ground, lime for the next action, cyan for structure, blue to balance

The ground (#0C0D0E, a lifted near-black with a cool hint) carries the app. Pure black stays only as ink on a lime or
cyan fill, and in shades and scrims. White is words and strength. Lime is the next action. Cyan is structure and running. Blue
balances. Red is safety only. Nothing else: no orange, purple, gold or green, in a card, a chart or a badge.

| Role | Token | Hex | Use |
|---|---|---|---|
| Ground | `--bg` | #0C0D0E | every screen, the status bar, the Android window and splash, theme-color |
| Card | `--card` (`--raise`) | #16181A | tiles, answer cards, sheets, chips on the ground |
| Card 2 | `--card-2` (`--well`, `--surface`) | #1F2225 | inside a card: icon circles, steppers, inputs, thumbnails; a pressed tile; tiles inside a sheet |
| Card 3 | `--card-3` (`--well-2`, `--s2`, `--gray-900`) | #2A2D31 | tracks (progress, slider), empty dots, what sits inside a tile in a sheet |
| Line | `--line` | rgba(255,255,255,.07) | dividers inside a card |
| Ink on a fill | `--black` | #000000 | words and checks on lime or cyan only; never a ground |
| Hairline | `--hair` / `--hair-2` (`--stroke`) | rgba(255,255,255,.08) / .14 | lines between rows / rings of answers, chips, inputs |
| Ink | `--ink`, `--ink-2`, `--muted`, `--dim` | #FFFFFF / #D4D4D4 / #959595 / #858585 | titles and numbers / body / second line / metadata |
| Faint | `--faint` (`--gray-2`) | #6B6B6B | chevrons, dots, empty glyphs: never words |
| Lime (the pop) | `--lime` / `--lime-dk` | #E0FBAC / #C5DD97 | the next action (black words), its pressed layer; the logo's first lane |
| Lime tints | `--lime-off` / `--lime-mist` | rgba(224,251,172,.14) / .05 | the next action before it is ready; the glow at the right |
| Cyan (structure, running) | `--cyan` / `--cyan-ink` | #24C7D6 / #7FE3EC | chosen answers, switches on, picked days, done checks, eyebrows, links, the why line, run sessions; cyan-ink for small words on a cyan tint |
| Cyan tints | `--cyan-tint` / `--cyan-mist` | rgba(36,199,214,.12) / .06 | a chosen answer's fill, the top glow |
| Blue (balance) | `--blue` / `--blue-2` / `--blue-ink` | #0099FF / #107BCC / #7CC8FF | one calm shape per screen: rest day, deload week, recovery; the bottom glow; blue-ink for words |
| Blue tints | `--blue-tint` / `--blue-mist` | rgba(0,153,255,.14) / .07 | the calm shape's fill |
| Signal | `--red` / `--red-tint` | #FF6B5E / rgba(255,107,94,.12) | pain, injury, "book a physical therapist" |

**Session kinds come from the logo.** Strength is white (the H's solid leg). Running is cyan (a lane). Rest, deload
and recovery are blue (the calm lane). A done day fills with its kind color and holds a black check.

**The pop rule.** Each screen has one lime element: the next action. A second action is a cyan text link. A sheet counts
as its own screen (the screen under it dims to 40%). A screen with no next action (a done day, a rest day) has no lime.
In the workout player the lime element moves: it is the check of the next set to log, then Finish once every set is done.
Lime never marks a tab, a toast, a chip, a done check, a stat, a chart bar or a card border. v1 classes that break the
rule, and what they become: `.chip.on`, `.toggle.on`, `.day-btn.on`, `.rpe.on`, `.star-btn.on`, `.check.on` (a logged
set), `.build-dot` go cyan; `.ws-dot.str`, `.sess-badge.str` go white; `.tab.on svg` goes white with the lane tick;
`.toast` goes white glass; `.why.lime`, `.chip.lime-o`, `.add-metric`, `.target.lead`, `.zone-row.on`, `.bars .bar.full`
go cyan.

**One exception: heart-rate zones.** The zone tags and pills keep their 5 colors (#9AA3AD, #0099FF, #24C7D6, #E0FBAC,
#FF6B5E) because the color is the information. Nowhere else.

**Contrast** (WCAG, measured). Black on lime is 18.6:1 and on lime-dk 14.2:1, black on cyan 10.2:1: both fills take
black words. White on cyan is 2.1:1 and white on blue 3.0:1: never white words on those fills. #0099FF is 7.0:1 on
black, for shapes and big numbers; blue words use blue-ink (11.6:1). Muted #959595 is 7.0:1 on black and 5.8:1 on
well-2. Dim #858585 is 5.7:1 on black and 4.7:1 on well-2. Faint #6B6B6B is 3.9:1, so it never carries words: v1's
`.dim`, inactive tab labels and table heads move to `--dim` or `--muted`. On every tint, white is 16:1 or more, cyan
7.8:1 or more, muted 5.3:1 or more. A disabled next action (lime-dk on lime-off) is 10.8:1. The glows stay at alpha .18
or less, so muted words over them keep 5.2:1. On the v1.7 ground (#0C0D0E) white is 19.5:1, muted 6.5:1 and dim
(#8C8C8C) 5.8:1; on a card (#16181A) muted is 5.9:1 and dim 5.3:1; on card-2 (#1F2225) muted is 5.3:1 and dim 4.8:1.

## 2. Shapes: cards return

v1.7: grey cards on the near-black ground (STNDR's craft). A tab page is a stack of tiles, so the screen fills to the
pill bar with real content, never an empty bottom third.

- **Tile** (`.tile`): `--card`, 16 px corners, 16 px padding, a 1 px ring at 5% white and a 1 px light on its top edge.
  No border color, no shadow. A tile that opens something is a `<button class="tile">`: pressed, it sinks to 98% and
  fills with card-2.
- **Inside a tile:** rows (`.li`, 56 px or taller) with a 1 px `--line` between them; icon circles (`.ico-circle`, 52 or
  36 px, card-2); a second action as `.btn.soft` (card-2). A tile's foot (`.tile-foot`) sits on a line.
- **Photo tile** (`.tile-photo`): Diogo's photo under a fade to the ground, the words at the bottom. The Program card,
  an exercise without a video. Today's session hero stays the larger photo card (24 px corners).
- **Stat tile** (`.stat-tile`): an icon, then at the bottom a number with its unit, its label, one sub line. 2 to a row
  (`.tile-grid`), `.wide` takes the row. Deloads and rest: `.tone-blue`.
- **Answer card** (`.answer-card`): one answer, 64 px, an icon circle, the label, a tick. Chosen: a cyan tint and a 2 px
  cyan ring.
- **In a sheet** (the sheet is card grey): tiles and answers step up to card-2, what sits inside them to card-3.

Still shapes, on top of the cards: the lime button (one per screen), a chosen answer (cyan), the day circles, and one
blue shape when the screen needs calm (the rest day, the deload week).

Lists outside a tile stay rows with a hairline between them (v1.6 screens not yet moved to tiles).

Sheets: `--card`, 28 px top corners, a grabber, no border.

Layout: 18 px side gutter (16 px under 370 px wide), 28 px between sections, 44 px minimum tap target, works at 360 px
wide, never a sideways scroll.

**Only what works.** A feature that does not work yet does not appear: no "coming soon", no locked rows, no tab or row
that leads to an empty promise.

## 3. Five motifs, repeated

1. **The lanes.** Lime, cyan, blue, left to right (`--grad-lanes`). Two forms. The fill: progress lines, the onboarding
   bar, the build load, "Hybrid" in the welcome title. The lane
   line: a 1 px track with a tick at each step, like lane markings: the 5-week block, the gap chart's axis. Never a button
   fill, never on a shape taller than 6 px (text excepted).
2. **The split H.** The logo: one solid leg for strength, three lanes for endurance. It gives 2 glyphs: `leg` (one solid
   rounded bar) for strength and `lanes` (three thin bars) for running. They replace the dumbbell and the runner inside
   day circles and session rows.
3. **Dotted circles.** Days to come: a 2 px dotted ring in the kind color at 45%. Done: filled with the kind color, a
   black check. Today: a 2 px solid white ring. Missed: a faint hairline ring, a gap to fill, never red. No session: a
   4 px blue dot.
4. **Big numbers.** Every number that matters is set in Archivo 600, tabular, at least twice the size of the words
   around it, its unit in Hanken 13 px muted beside it: "4 sessions", "102.5 kg", "5:12 /km". Numbers count up at
   checkpoints only.
5. **The human word.** One word or short phrase per screen in Instrument Serif italic, lowercase, inside an uppercase
   Archivo title: the member's name, "you", "why", Diogo's sign-off. 1.12 em of the title, white, letter-spacing 0. Never
   two on one screen, never on a button.

## 4. Diogo

The human in the app, the way Health Class has its cat and its doctor. One Diogo per screen at most, always doing what
the screen is about.

| Where | How |
|---|---|
| Welcome | full-bleed video (`/media/diogo.mp4`), muted, poster `/media/diogo.jpg` |
| Onboarding questions | his one-line answer to the step before: avatar 36 px and a bubble, in place of the gray sub line |
| Your week (reveal) | his sign-off under the week, in Instrument Serif italic, written on left to right |
| Today | his note in the session's why line; no face |
| Profile | the coach row: photo, link to his 1-to-1 coaching |

Bubble: `--well`, corners 18 18 18 6, "Diogo" in 11.5 px Hanken 700 cyan, his line in 15.5 px ink-2. Avatar: round, a
2 px black gap and a hairline ring. His words are his, word for word.

## 5. Logo

The split H: white leg, lanes in lime, cyan and blue, on black (`Mark` in kit.tsx). The wordmark: "HYBRIDMAN" in Archivo
900, "MUSCLES & MILES" in 8.5 px caps, muted. App icon and splash: the mark on black. Clear space: 2 lane widths. Never
recolor the leg, outline the mark or set it on lime or cyan.

## 6. Icons

One family: Phosphor (`@phosphor-icons/react`), mapped by name in `Icon` (kit.tsx), so screens write `<Icon n="today" />`
and never import Phosphor directly. Weight: fill for the solid glyphs that carry meaning (the tab icons, a session's kind,
a done check), bold for lines and actions (chevrons, back, search, play). One weight per glyph, set in the map, so a
glyph looks the same everywhere. Sizes: 22 in the tab bar, 20 in rows and header buttons, 22 in answers and stat tiles,
16 in a why line, 14 inside a day circle. Color: ink by default inside a tile; cyan for structure (an answer's icon, a
row's icon); white when active; black on a lime or cyan fill; blue-ink for deloads and rest. Active tab: the icon and
its label in white on a 14% white inner pill. Header buttons (back, support, profile): 40 px circles, no fill, a hair-2
ring; inside a tile, a card-2 fill and no ring.

The split H stays our own mark (`Mark` in kit.tsx): Phosphor never replaces the logo.

## 7. Type

Archivo 600, uppercase, for titles and numbers (900 for the wordmark only). Hanken Grotesk 400 and 700 for words.
Instrument Serif italic 400 for the human word. Write strings in sentence case: the CSS sets the caps.

| Style | Font | Size / line / tracking | Use |
|---|---|---|---|
| Hero `.d-hero` | Archivo 600 caps | 52 / .90 / -.01em | the welcome title only |
| D1 `.d-xl` | Archivo 600 caps | 40 / .92 / -.005em | onboarding questions, today's session, your week, the summary |
| D2 `.d-l` | Archivo 600 caps | 32 / .95 / -.005em | tab page titles |
| D3 `.d-m` | Archivo 600 caps | 24 / 1 / 0 | section and sheet titles |
| D4 `.d-s` | Archivo 600 caps | 18 / 1.05 / 0 | row titles: sessions, exercises |
| Label `.d-xs` | Archivo 600 caps | 14 / 1.1 / .04em | set table heads, small labels |
| N1 `.n-xl` | Archivo 600 tabular | 88 / .90 | the run clock, one number per onboarding screen, the build percent |
| N2 `.n-l` | Archivo 600 tabular | 56 / .95 | the summary's lead stat, the gap chart's end |
| N3 `.n-m` | Archivo 600 tabular | 34 / 1 | stats in rows |
| N4 `.n-s` | Archivo 600 tabular | 22 / 1 | counts in a line, dates in the calendar |
| Lead `.lead` | Hanken 400 | 17 / 1.45 | onboarding sub line, sheet body |
| Answer | Hanken 700 | 17 / 1.25 | answer labels |
| Body | Hanken 400 / 700 | 15 / 1.45 | text |
| Small `.small` | Hanken 400 / 700 | 13 / 1.4 | second lines, units |
| Eyebrow `.eyebrow` | Hanken 700 caps | 11 / 1.2 / .14em | cyan over a title; muted for metadata |
| Button | Archivo 600 caps | 15 / 1 / .06em | every button but the text link (Hanken 700 15) |
| Tab | Hanken 700 caps | 10.5 / 1.1 / .04em | tab labels |
| Human word `.serif` | Instrument Serif italic | 1.12 em of its line | 1 per screen |

Under 370 px wide: 52 becomes 44, 40 becomes 34, 88 becomes 72. Two display sizes per screen at most. Titles wrap
balanced, body text wraps pretty, a title takes 3 lines at most.

## 8. Background

Black, a cyan glow at the top, a blue glow at the bottom left, a faint lime glow at the right. It stays still. It moves
only between onboarding steps (section 13). One fixed layer, `.bg`, behind everything, with 3 glow elements, so the
light moves with transform and opacity only.

| Glow | Size (of the screen) | Center | Color | Alpha, center to edge |
|---|---|---|---|---|
| Top | 140% x 46% | x 50%, y -10% | cyan #24C7D6 | .18 to 0 |
| Bottom left | 90% x 40% | x -12%, y 104% | blue #0099FF | .16 to 0 |
| Right | 70% x 34% | x 110%, y 60% | lime #E0FBAC | .05 to 0 |

Each glow is `radial-gradient(closest-side, color, transparent)` on an element of that size and place. The workout and
run players keep the top glow only, at .10: a quieter room to focus. Video screens (welcome, build) and today's hero put
their video above the glows. When a large title scrolls away, the top bar turns rgba(0,0,0,.72) with a 20 px blur and a
hairline, like the tab bar.

## 9. Motion

- **Press:** every button, answer and row sinks to 96% (98% when wider than 240 px, 95% for chips and icon buttons) in
  90 ms, cubic-bezier(.2,.8,.4,1). On release it springs back (stiffness 520, damping 17): a 700 ms curve, settled by
  420 ms, 1% overshoot. Use the `scale` property, so it never fights a transform.
- **Enter:** items rise 22 px and fade in on a spring (stiffness 260, damping 22, 533 ms), 40 ms apart, 8 at most; the
  rest land with the 8th. It replaces `.stagger`'s 50 ms fade-up.
- **Pick:** the tapped answer goes to 97.5%, then 101.2%, then 100% in 320 ms; a cyan ring bursts from its check (scale
  1 to 2.2, opacity .55 to 0, 480 ms); the check fills on cubic-bezier(.34,1.56,.64,1) in 320 ms; the other answers dim
  to 40% in 200 ms; the next step comes 440 ms after the tap.
- **Pop:** a done check, a new best, a calendar circle grows from 60% on a spring (stiffness 420, damping 16, 783 ms).
- **Push:** a pushed screen (an exercise, the profile) slides in from the right, 420 ms,
  cubic-bezier(.32,.72,0,1); the screen under it moves 30% left under a 40% black shade. Back is the same in reverse.
- **Up:** the players and sheets rise from the bottom in 480 ms on the same curve, and leave in 440 ms. The scrim fades
  to rgba(0,0,0,.6).
- **Tabs:** cross-fade in 180 ms, linear. No slide, no rise on a tab switch.
- **Onboarding steps:** the bar and the button stay put. The old content fades and moves 24 px toward the back in 200 ms.
  The new content enters line by line from 24 px on the side she travels to: 440 ms, cubic-bezier(.16,1,.3,1), delays of
  110 ms plus 36 ms a line. Going back: 340 ms, 100 ms plus 20 ms a line.
- **Progress line:** the fill grows on a spring (stiffness 190, damping 17, 767 ms), then a light runs along it in 620 ms.
- **Count-up:** 900 ms, ease-out cubic, at checkpoints only.
- **Glows:** 1200 ms, cubic-bezier(.32,.72,0,1), between onboarding steps only.
- Transform and opacity only (plus stroke-dashoffset for drawn lines). No loop on a still screen: the spinning button
  border goes. The welcome and build videos are the only things that play on their own.
- Reduced motion: everything lands at once, videos show their poster.
- A new screen takes taps 450 ms after it lands, so a double tap never answers a question she has not seen.
- **Back, on Android:** the phone's back button closes the top layer first: a sheet, then a pushed screen (an exercise,
  the profile), then the player asks to end the session, then a tab goes back to Today. Only on Today, or on the welcome
  screen, does it leave the app. In onboarding it goes to the step before.

## 10. Haptics, by how often the action happens

kit.tsx has 3 helpers today: `tap` (light impact), `hit` (medium impact), `win` (success). v2 adds 3: `pick`, `big`,
`warn`.

| Helper | Native call | Actions |
|---|---|---|
| `pick` (new) | `Haptics.selectionStart`, `selectionChanged`, `selectionEnd` | answers, chips, days, toggles, tabs, RPE, stepper + and - (many times a session) |
| `tap` | `Haptics.impact({ style: ImpactStyle.Light })` | rows, back, links, a sheet opening, a set logged (often) |
| `hit` | `Haptics.impact({ style: ImpactStyle.Medium })` | the lime button: build my plan, continue, start; rest is over (a few times a day) |
| `win` | `Haptics.notification({ type: NotificationType.Success })` | session saved, the plan built, a check-in done, a backup saved |
| `big` (new) | `Haptics.impact({ style: ImpactStyle.Heavy })` | a week done, a 5-week block done, a new best (rare) |
| `warn` (new) | `Haptics.notification({ type: NotificationType.Warning })` | something blocked: fewer than 2 days picked, pain reported |

```ts
pick: () => Haptics.selectionStart().then(() => Haptics.selectionChanged()).then(() => Haptics.selectionEnd()).catch(() => {}),
big: () => Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {}),
warn: () => Haptics.notification({ type: NotificationType.Warning }).catch(() => {}),
```

Changes in today's code: answers, chips, days, toggles, tabs, RPE and steppers go from `tap` to `pick`. A logged set
(`Workout.tsx` toggleSet) goes from `hit` to `tap`. Rest over goes from `win` to `hit`: it calls her back to the bar.
A new best goes from `win` to `big`. The reveal's buttons go from `win` to `hit`; `win` moves to the build reaching
100%. Every button gives one haptic, one per tap, none while scrolling. The rarer the action, the stronger the haptic.

## 11. Copy

1. No em dashes.
2. Under 30 words a sentence.
3. A number instead of an adjective.
4. No weasel words.
5. The "so what" test: every line earns its place.
6. The simplest words.
7. Say what to do, not what to avoid.

For every line: is it needed to act? Can it be shorter? Does it carry a number?

Formats: kg and km; paces 5:12 /km; times 27:30; durations 65 min or 4 h 20; dates Mon 7 Dec. Sentence case in the
strings; the CSS sets the caps.

| v1 | v2 |
|---|---|
| "60 seconds · no account needed" | removed |
| "Get stronger. Run further. Know why." | "You want to be an ~~Iron~~ Hybridman. Run miles. Build muscle. The next complete athlete is *you*." |
| "Muscles grow and endurance builds between sessions, not during them." | "Muscles and endurance grow while you rest. A 20 to 30 min walk helps." |
| "Every exercise fits your equipment. No machine you don't have." | "Every exercise uses the equipment you have." |
| "Nobody maxes strength and endurance at the same time." | "One quality leads, the other holds. Switch any time." |

IRONMAN is a registered trademark: it appears only as the struck word, in plain type, never with their logo.

## 12. Psychology

- **The why, always.** Every load, pace, deload and swap carries one line with her numbers: "Squat 82.5 kg: you did
  80 kg x 8 at RPE 7 last week." This is what makes the app feel like a coach. It sits in the why line: a 2 px cyan
  rule, ink-2 words, the numbers in white bold.
- **Progress at checkpoints only:** after a session (the summary), on Monday (the week review), on the Progress tab, at
  the end of a 5-week block. Today shows the week's circles: no bar, no percent, no "3/4 done".
- **Congratulate at the end, never during:** a logged set gets its cyan check, nothing more. A new best gets a "Best" tag
  on the set and a `big` haptic; the words come in the summary. The session's end gets one line, the burst and `win`.
- **A missed day is a gap, not a failure:** a faint ring, never red. The plan reworks the week and says how.
- **Only what works:** no "coming soon", no teaser, no locked feature (section 2).
- **The gap:** onboarding shows where she is today and where the plan takes her in 12 weeks, with her numbers (13.5).
- **Ask what sorts members:** onboarding questions stay in the niche (racing, HYROX, gym setup, running base). Each one
  changes the plan and tells us which members pay. One screen asks where she found Hybridman.

## 13. Onboarding

### 13.1 How a question screen breathes

- One question per screen. Nothing scrolls: when it runs tall, the sub line leaves first, then gaps shrink from 28 to
  16 px, then Diogo's bubble leaves.
- From the top: the bar (48 px: a 40 px back circle, the lane line, no step count), 28 px, the eyebrow (cyan, the topic:
  "Your week", "Your running"), 10 px, the question (D1, 40 px caps, 3 lines at most, one human word in serif), 12 px,
  the sub line or Diogo's answer (17 px muted, 2 lines at most), 28 px, the answers. The lime button sits at the bottom
  over a 26 px black shade.
- A single-pick screen has no Continue: the tap is the answer. Multi-pick, number and text screens end on a lime
  Continue, lime-off until the answer is valid.
- **Answers:** 2 to 4 rows, 64 px tall, 10 px apart, transparent with a hairline ring, 18 px corners. A cyan icon (26 px)
  on the left with no tile, the label in Hanken 700 17 white, one second line in 13 muted with a number when possible
  ("4 sets on main lifts"), the check circle on the right. Chosen: the cyan tint and a 2 px cyan ring fade in over
  180 ms, the check pops, a ring bursts, the others dim to 40%, the next step comes at 440 ms, `pick` haptic.
  5 options or more: chips that wrap, 32 px tall, 8 px apart.
- **Numbers** (5 km time, maxes, age): one number per screen, centered, 88 px Archivo, the unit beside it in 15 px muted,
  44 px minus and plus circles on the sides, a slider under it drawn as the lane line (6 px well-2 track, lane fill,
  32 px white thumb). A why line under it turns the number into the plan: "Easy runs at 6:35 /km, intervals at 5:12 /km."
  "I don't know it" is a cyan link: the number becomes "By feel".
- **Days:** 7 circles of 44 px in one row. A picked day is cyan with a black letter, the others a dotted ring. Under them
  in big numbers: "4 sessions · 4 h 20 a week", then one line: "Each session takes 60 to 75 min. Block that time now."
  The minutes come from the week's sessions (`durationMin` in plan.ts). Continue with 1 day: `warn` haptic, a 6 px shake
  in 360 ms, "Pick at least 2 days" in ink.

### 13.2 The background, step by step

`.bg` gets `--k` = step / (steps - 1). Over the whole flow the top cyan glow slides 160 px left to right (about 16 px a
step), the blue glow rises 48 px, the lime glow at the right goes from 40% to 100% of its .05 alpha. Each change runs
1200 ms on cubic-bezier(.32,.72,0,1), while the new content enters, so the eye follows the words, not the light. Nothing
else changes: no new color, no pattern, no motion while she reads.

### 13.3 Video

Two screens only: the welcome and the build. Muted, plays inline, poster first, plays 650 ms after the screen lands,
pauses when the app is hidden or the screen leaves. Reduced motion: the poster stays.

### 13.4 Welcome

v1.7. Diogo's run clip full bleed (`/media/run.mp4`), a fade to the ground from 62% down. The split H top left. Then,
bottom aligned, two sentences and one button:
- the title, in two parts: "You can be *more* than an athlete." (the lead, "more" in serif), then "Become a Hybridman."
  (the hero, condensed caps, "Hybrid" in the lane fill). The whole title reads as one sentence to a screen reader;
- the lime button "Build my plan", a light crossing it once.
No eyebrow, no sub line, no fine print under the button. No progress bar on this screen.

### 13.5 The gap

"Your next 12 weeks". A 200 px chart: the lane line as the x axis, a tick per week, weeks 5 and 10 in blue
(deloads). Left, a white 10 px point with today's number above it ("27:30", N3, "5 km now"). Right, a cyan 14 px point
with a cyan-mist halo and the plan's number ("25:40", N2, "5 km, estimate"). A 3 px lane-fill line draws from left to
right in 1200 ms, starting 300 ms after the screen lands; the end number counts up on the same clock; a flat 1 px dashed
hair-2 line holds today's level; the space between the two fills with cyan-mist once the line lands (300 ms); `pick`
haptic when the number lands. The why line: which numbers and which rule made the estimate. Strength only: the squat
or the main lift's best. No numbers given: sessions and hours ("38 sessions, 41 h of training"). The estimate comes from
the engine's own progression; it is labeled "estimate", every time.

### 13.6 Build

The training clip behind (`/media/run.mp4` for hybrid, `/media/lunge.mp4` for strength) at 42%, under a black gradient.
Centered: the eyebrow "Building your plan", the percent in N1 counting up, the lane line under it (6 px) filling on the
same clock, then the plan's lines one under the other. Each line waits on a dotted 22 px circle in ink-2; at its turn
the circle fills cyan, a black check pops, the words turn white, `pick` haptic. Line i lands at 900 + 700 x i ms (about
4.4 s for 5 lines), so she sees the plan being made. At 100%: `win` haptic, a 700 ms hold, a 320 ms cross-fade to her
week. No button. Reduced motion: every line checked at once, a 1200 ms hold.

### 13.7 Your week (the reveal)

- The eyebrow "Week 1 of 5", the title "Here's your week, *Jeremy*" (D1, the name in serif).
- The calendar: 7 columns. Each has the weekday letter (11 px caps, muted; today white), the date (N4), and a 36 px day
  circle: a planned day to come is a dotted ring in its kind color with its glyph (leg or lanes); today with a session is
  a 2 px white ring; a day before sign-up is a faint hairline; a day without a session is a blue dot.
- Under it: "4 sessions · 4 h 20 this week" in N4 and small.
- The sessions as rows on hairlines: the weekday and date on the left, the title (D4), "65 min · 6 exercises" in small
  muted, the why line (2 lines at most), a faint chevron: a tap opens the session sheet.
- Enter: the circles pop one by one, 60 ms apart, then the rows rise 40 ms apart, then Diogo's sign-off writes on
  (900 ms). `win` haptic when the screen lands (once, if the build did not already give it).
- The lime button: "Start today's session" when today has one, "Open my plan" otherwise. With Start, a cyan "Later" link.

### 13.8 The flow this doc assumes

v1.7 (signup v3, `screens/Onboarding.tsx`). The question list belongs to the product; each screen follows its kind
above. No sub lines under the questions: a helper is 1 short line at most.

| # | Screen | Kind | Note |
|---|---|---|---|
| 1 | Welcome | video | "You can be more than an athlete. Become a Hybridman." and the lime "Build my plan" |
| 2 | What do you train for | single pick | strength only, strength first, balanced, running first; each with its lifts and runs on her days |
| 3 | Trained with a coach before | single pick | personal coach, app or program, my own training, starting out; sets the experience level |
| 4 | Where do you train | single pick | gym, home, dumbbells; each with its number of moves |
| 5 | Your days | days | 7 circles, sessions and hours per week |
| 6 | A competition | chips, then a date | the family, the kind, the date or "No date yet"; "No competition for now" opens the target |
| 7 | A target | chips | only with no competition; the goal and 10, 15 or 20 weeks, ending on a deload week |
| 8 | Your next weeks | chart | the plan's load week by week (no estimate), with its sessions, hours and deloads |
| 9 | Your sex | single pick | "Stays on this phone" |
| 10 | Age, height, weight | number dials | one per screen; ft and lb under the metric number |
| 11 | Goal weight | number dial | "Keep my weight" as the cyan link |
| 12 | Where did you find us | chips | attribution, a cyan "Skip" link |
| 13 | Your first name | text | lime "Build my plan", a cyan "Skip" link |
| 14 | Build | video and load | no button |
| 15 | Your week (reveal) | calendar | the lime "Set my starting numbers" |
| 16 | The numbers guide | one question per screen | `screens/Guide.tsx`: the best set on each main lift, how long she runs non-stop, each with "I don't know"; then Today |

The hard gate: until the guide is done, starting a session opens the guide (App.tsx, `needsSetup` in engine/guide.ts).
A member who signed up before v1.7 never sees it: the v1.6 check-in asks a missing lift. Body numbers stay on the phone: never in support
metadata.

## 14. CSS tokens

A ready-to-paste `:root` that keeps every v1 name as an alias, then the key components, written on the class names
`styles.css` already uses. `linear()` easings need Chrome 113 or later (the Android WebView updates itself); an older
engine falls back to `ease`.

```css
:root {
  /* ground and neutrals (v1.7: the near-black ground and the grey cards; every v1 name stays an alias) */
  --bg: #0C0D0E; --black: #000; --white: #fff;   /* --black: ink on lime or cyan only, never a ground */
  --card: #16181A; --card-2: #1F2225; --card-3: #2A2D31;
  --card-ring: rgba(255, 255, 255, .05); --card-hi: rgba(255, 255, 255, .04); --line: rgba(255, 255, 255, .07);
  --raise: var(--card);
  --well: var(--card-2); --surface: var(--card-2);
  --well-2: var(--card-3); --s2: var(--card-3); --gray-900: var(--card-3);
  --hair: rgba(255, 255, 255, .08); --hair-2: rgba(255, 255, 255, .14); --stroke: var(--hair-2);
  --ink: #FFFFFF; --ink-2: #D4D4D4; --muted: #959595; --gray: var(--muted); --dim: #858585;
  --faint: #6B6B6B; --gray-2: var(--faint); /* 3.9:1: never words */

  /* the pop: the next action, one per screen */
  --lime: #E0FBAC; --lime-dk: #C5DD97; --lime-off: rgba(224, 251, 172, .14); --lime-mist: rgba(224, 251, 172, .05);
  /* structure and running */
  --cyan: #24C7D6; --cyan-ink: #7FE3EC; --cyan-tint: rgba(36, 199, 214, .12); --cyan-mist: rgba(36, 199, 214, .06);
  /* balance: one calm shape per screen */
  --blue: #0099FF; --blue-2: #107BCC; --blue-ink: #7CC8FF; --blue-tint: rgba(0, 153, 255, .14); --blue-mist: rgba(0, 153, 255, .07);
  /* safety only */
  --red: #FF6B5E; --red-tint: rgba(255, 107, 94, .12);
  /* session kinds, from the split H */
  --k-str: var(--ink); --k-run: var(--cyan); --k-rest: var(--blue);

  /* motifs */
  --grad-lanes: linear-gradient(90deg, var(--lime), var(--cyan), var(--blue));
  --grad-rule: linear-gradient(90deg, var(--lime) 0%, var(--cyan) 22%, var(--blue-2) 49%, rgba(0, 0, 0, 0) 94%);
  --sheen: linear-gradient(100deg, #fff 0%, #fff 26%, var(--blue) 38%, var(--lime) 50%, var(--blue) 62%, #fff 74%, #fff 100%);

  /* type */
  --display: 'Archivo', system-ui, sans-serif;
  --text: 'Hanken Grotesk', system-ui, sans-serif;
  --serif: 'Instrument Serif', Georgia, serif;

  /* motion */
  --ease: cubic-bezier(.22, 1, .36, 1);      /* v1, kept for old rules */
  --ios: cubic-bezier(.32, .72, 0, 1);       /* screens, sheets, glows */
  --out: cubic-bezier(.16, 1, .3, 1);        /* content entering */
  --sink: cubic-bezier(.2, .8, .4, 1);       /* press down */
  --bounce: cubic-bezier(.34, 1.56, .64, 1); /* a check filling */
  /* springs sampled at 60 fps (same math as Health Class fx.js) */
  --t-press: 700ms; /* stiffness 520, damping 17 */
  --spring-press: linear(0, .372 4.9%, .861 9.8%, 1.178 14.6%, 1.257 19.5%, 1.175 24.4%, 1.05 29.3%, .962 34.1%, .935 39%, .952 43.9%, .983 48.8%, 1.008 53.7%, 1.016 58.5%, 1.013 63.4%, 1.005 68.3%, .999 73.2%, .996 78%, .996 82.9%, .998 87.8%, 1);
  --t-rise: 533ms; /* stiffness 260, damping 22 */
  --spring-rise: linear(0, .185 6.5%, .447 12.9%, .68 19.4%, .847 25.8%, .949 32.3%, 1.002 38.7%, 1.023 45.2%, 1.026 51.6%, 1.021 58.1%, 1.014 64.5%, 1.008 71%, 1.004 77.4%, 1.001 83.9%, 1);
  --t-pop: 783ms; /* stiffness 420, damping 16 */
  --spring-pop: linear(0, .305 4.3%, .741 8.7%, 1.077 13%, 1.227 17.4%, 1.219 21.7%, 1.129 26.1%, 1.03 30.4%, .965 34.8%, .944 39.1%, .954 43.5%, .978 47.8%, .999 52.2%, 1.011 56.5%, 1.013 60.9%, 1.009 65.2%, 1.003 69.6%, .999 73.9%, .997 78.3%, .998 87%, 1);
  --t-bar: 767ms; /* stiffness 190, damping 17 */
  --spring-bar: linear(0, .141 4.4%, .366 8.9%, .595 13.3%, .785 17.8%, .921 22.2%, 1.005 26.7%, 1.047 31.1%, 1.06 35.6%, 1.056 40%, 1.044 44.4%, 1.03 48.9%, 1.018 53.3%, 1.008 57.8%, 1.002 62.2%, .998 66.7%, .997 71.1%, .996 75.6%, .998 84.4%, 1);

  /* layout */
  --gut: 18px;
  --top: max(env(safe-area-inset-top), 0px);
  --bottom: max(env(safe-area-inset-bottom), 0px);
  --tab-h: 68px;
}
@media (max-width: 369px) { :root { --gut: 16px; } }

/* ---------- Background layer: still light. Markup, first child of .app and .ob:
   <div class="bg" aria-hidden="true" style="--k: 0"><i></i><i></i><i></i></div>
   --k goes 0 to 1 across onboarding; it stays 0 everywhere else.
   z-index -1: .app and .ob are fixed, so each is a stacking context; the layer paints over their black background and
   under all their content, with no change to any other rule. */
.bg { position: fixed; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; background: var(--bg); }
.bg i { position: absolute; display: block; will-change: transform; transition: transform 1200ms var(--ios), opacity 1200ms var(--ios); }
.bg i:nth-child(1) { /* top, cyan: 140% x 46% centered at 50% -10% */
  left: -20%; top: -33%; width: 140%; height: 46%;
  background: radial-gradient(closest-side, rgba(36, 199, 214, .18), rgba(36, 199, 214, 0));
  transform: translate3d(calc((var(--k, 0) - .5) * 160px), 0, 0);
}
.bg i:nth-child(2) { /* bottom left, blue: 90% x 40% centered at -12% 104% */
  left: -57%; top: 84%; width: 90%; height: 40%;
  background: radial-gradient(closest-side, rgba(0, 153, 255, .16), rgba(0, 153, 255, 0));
  transform: translate3d(0, calc(var(--k, 0) * -48px), 0);
}
.bg i:nth-child(3) { /* right, lime: 70% x 34% centered at 110% 60% */
  left: 75%; top: 43%; width: 70%; height: 34%;
  background: radial-gradient(closest-side, rgba(224, 251, 172, .05), rgba(224, 251, 172, 0));
  opacity: calc(.4 + var(--k, 0) * .6);
}
.bg.quiet i:nth-child(n + 2) { display: none; }     /* the players */
.bg.quiet i:nth-child(1) { opacity: .55; }          /* .18 x .55 = .10 */

/* video behind the welcome and the build */
.bg-video { position: absolute; inset: 0; z-index: 0; overflow: hidden; background: #000; }
.bg-video video, .bg-video img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 30%; }
.bg-video.dim video, .bg-video.dim img { opacity: .42; }
.bg-video::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0, 0, 0, .3) 0%, rgba(0, 0, 0, .1) 30%, rgba(0, 0, 0, .85) 62%, #000 84%); }

/* ---------- Type */
.display { font-family: var(--display); font-weight: 600; text-transform: uppercase; letter-spacing: -.005em; line-height: .95; text-wrap: balance; }
.d-hero { font-size: 52px; line-height: .9; letter-spacing: -.01em; }
.d-xl { font-size: 40px; line-height: .92; }
.d-l { font-size: 32px; line-height: .95; }
.d-m { font-size: 24px; line-height: 1; letter-spacing: 0; }
.d-s { font-size: 18px; line-height: 1.05; letter-spacing: 0; }
.d-xs { font-size: 14px; line-height: 1.1; letter-spacing: .04em; }
.num { font-family: var(--display); font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: -.01em; }
.n-xl { font-size: 88px; line-height: .9; }
.n-l { font-size: 56px; line-height: .95; }
.n-m { font-size: 34px; line-height: 1; }
.n-s { font-size: 22px; line-height: 1; }
.unit { margin-left: 4px; font: 400 13px/1 var(--text); letter-spacing: 0; color: var(--muted); }
.serif { font-family: var(--serif); font-style: italic; font-weight: 400; text-transform: none; letter-spacing: 0; }
.display .serif { font-size: 1.12em; line-height: .8; }
.lead { font: 400 17px/1.45 var(--text); color: var(--muted); text-wrap: pretty; }
.muted { color: var(--muted); }
.dim { color: var(--dim); }
.small { font-size: 13px; line-height: 1.4; }
.eyebrow { font: 700 11px/1.2 var(--text); letter-spacing: .14em; text-transform: uppercase; color: var(--cyan); }
.eyebrow.meta { color: var(--muted); }
/* a page title with the lanes under it (tab pages) */
.title-rule::after { content: ""; display: block; width: 40px; height: 3px; margin-top: 12px; border-radius: 2px; background: var(--grad-lanes); }
@media (max-width: 369px) { .d-hero { font-size: 44px; } .d-xl { font-size: 34px; } .n-xl { font-size: 72px; } }

/* ---------- Enter: rise on a spring, 40 ms apart, 8 at most */
@keyframes rise { from { opacity: 0; translate: 0 22px; } to { opacity: 1; translate: 0 0; } }
.stagger > * { animation: rise var(--t-rise) var(--spring-rise) both; }
.stagger > :nth-child(2) { animation-delay: 40ms; }  .stagger > :nth-child(3) { animation-delay: 80ms; }
.stagger > :nth-child(4) { animation-delay: 120ms; } .stagger > :nth-child(5) { animation-delay: 160ms; }
.stagger > :nth-child(6) { animation-delay: 200ms; } .stagger > :nth-child(7) { animation-delay: 240ms; }
.stagger > :nth-child(n + 8) { animation-delay: 280ms; }

/* ---------- Button: the lime one is the next action; the white one retires into it */
.btn {
  --press: .98;
  position: relative; isolation: isolate; display: flex; align-items: center; justify-content: center; gap: 8px;
  width: 100%; height: 56px; padding: 0 22px; border: 0; border-radius: 16px;
  background: transparent; color: var(--ink); box-shadow: inset 0 0 0 1px var(--hair-2);
  font: 600 15px/1 var(--display); letter-spacing: .06em; text-transform: uppercase; white-space: nowrap;
  transition: scale var(--t-press) var(--spring-press), opacity 200ms linear;
}
.btn::before { display: none; } /* the spinning border goes */
.btn::after { content: ""; position: absolute; inset: 0; z-index: -1; border-radius: inherit; background: var(--well-2); opacity: 0; transition: opacity 140ms linear; pointer-events: none; }
.btn:active { scale: var(--press); transition: scale 90ms var(--sink); }
.btn:active::after { opacity: 1; transition-duration: 60ms; }
.btn.lime, .btn.primary { background: var(--lime); color: #000; box-shadow: 0 14px 30px -18px rgba(224, 251, 172, .55); }
.btn.lime::after, .btn.primary::after { background: var(--lime-dk); }
.btn.lime:disabled, .btn.primary:disabled { opacity: 1; background: var(--lime-off); color: var(--lime-dk); box-shadow: none; }
.btn:disabled { opacity: .35; }
.btn:disabled::after { display: none; }
.btn.ghost { height: 44px; background: none; box-shadow: none; color: var(--cyan); font: 700 15px/1 var(--text); letter-spacing: 0; text-transform: none; }
.btn.ghost::after { background: var(--cyan-mist); }
.btn.sm { --press: .95; width: auto; height: 40px; padding: 0 16px; border-radius: 12px; font-size: 13px; }

/* ---------- Answer (choice). Markup: .ico (svg), .t (label), .s (second line), .tick (svg always there).
   Add .picked to the tapped one for its burst, .is-picked to the list. */
.choice {
  --press: .985;
  position: relative; isolation: isolate; display: flex; align-items: center; gap: 14px; width: 100%; min-height: 64px;
  padding: 12px 14px 12px 16px; border: 0; border-radius: 18px; text-align: left; color: var(--ink);
  background: transparent; box-shadow: inset 0 0 0 1px var(--hair-2);
  transition: scale var(--t-press) var(--spring-press), opacity 200ms linear;
}
.choice::before { content: ""; position: absolute; inset: 0; z-index: -1; border-radius: inherit; pointer-events: none; background: var(--cyan-tint); box-shadow: inset 0 0 0 2px var(--cyan); opacity: 0; transition: opacity 180ms linear; }
.choice.on { border-color: transparent; background: transparent; }
.choice.on::before { opacity: 1; }
.choice:active { scale: var(--press); transition: scale 90ms var(--sink); }
.choice .ico { flex: none; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 0; background: none; color: var(--cyan); }
.choice .ico svg { width: 26px; height: 26px; }
.choice .t { font: 700 17px/1.25 var(--text); color: var(--ink); }
.choice .s { margin-top: 3px; font: 400 13px/1.35 var(--text); color: var(--muted); text-wrap: pretty; }
.choice .tick { position: relative; isolation: isolate; flex: none; margin-left: auto; display: grid; place-items: center; width: 24px; height: 24px; border: 0; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--hair-2); color: #000; }
.choice .tick::before { content: ""; position: absolute; inset: 0; z-index: -1; border-radius: inherit; background: var(--cyan); opacity: 0; transform: scale(.4); transition: opacity 140ms linear, transform 320ms var(--bounce); }
.choice .tick svg { opacity: 0; transform: scale(.4); transition: opacity 160ms linear, transform 320ms var(--bounce); }
.choice.on .tick { background: none; border-color: transparent; box-shadow: none; }
.choice.on .tick::before, .choice.on .tick svg { opacity: 1; transform: none; }
.choice .tick::after { content: ""; position: absolute; inset: 0; border-radius: 50%; box-shadow: 0 0 0 2px var(--cyan); opacity: 0; pointer-events: none; }
@keyframes pick { 30% { scale: .975; } 65% { scale: 1.012; } }
@keyframes burst { from { transform: scale(1); opacity: .55; } to { transform: scale(2.2); opacity: 0; } }
.choice.picked { animation: pick 320ms ease-out; }
.choice.picked .tick::after { animation: burst 480ms cubic-bezier(.2, .7, .3, 1) forwards; }
.is-picked { pointer-events: none; }
.is-picked .choice:not(.on) { opacity: .4; }

/* ---------- Chip */
.chip {
  display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border: 0; border-radius: 16px;
  background: transparent; color: var(--ink-2); box-shadow: inset 0 0 0 1px var(--hair-2);
  font: 700 12.5px/1 var(--text); white-space: nowrap;
  transition: background-color 180ms linear, color 180ms linear, box-shadow 180ms linear, scale var(--t-press) var(--spring-press);
}
button.chip:active { scale: .95; transition: scale 90ms var(--sink); }
.chip.on { background: var(--cyan); color: #000; box-shadow: none; }
.chip.cyan, .chip.lime-o { background: var(--cyan-mist); color: var(--cyan-ink); box-shadow: inset 0 0 0 1px rgba(36, 199, 214, .3); }
.chip.blue { background: var(--blue-mist); color: var(--blue-ink); box-shadow: inset 0 0 0 1px rgba(0, 153, 255, .3); }
.chip.red { background: var(--red-tint); color: var(--red); box-shadow: inset 0 0 0 1px rgba(255, 107, 94, .3); }

/* ---------- Row list: rows on black, a hairline between, no card */
.list { background: none; border: 0; border-radius: 0; overflow: visible; }
.list > * + * { border-top: 0; box-shadow: inset 0 .5px 0 var(--hair); }
.li { position: relative; isolation: isolate; display: flex; align-items: center; gap: 14px; width: 100%; min-height: 56px; padding: 14px 0; text-align: left; color: inherit; background: none; }
.li > svg:first-child { flex: none; color: var(--cyan); }
.li > svg:last-child:not(:first-child) { flex: none; color: var(--faint); }
.li:active { background: none; }
button.li::before { content: ""; position: absolute; inset: 0 calc(var(--gut) * -1); z-index: -1; background: var(--well-2); opacity: 0; transition: opacity 160ms linear; }
button.li:active::before { opacity: 1; transition-duration: 60ms; }

/* ---------- The why line: one sentence with her numbers */
.why { display: flex; gap: 10px; align-items: flex-start; padding: 2px 0 2px 12px; border: 0; border-radius: 0; background: none; box-shadow: inset 2px 0 0 var(--cyan); font: 400 14px/1.45 var(--text); color: var(--ink-2); }
.why b { color: var(--ink); font-weight: 700; }
.why > svg { display: none; }
.why.lime { background: none; border: 0; box-shadow: inset 2px 0 0 var(--cyan); color: var(--ink-2); }
.why.warn { background: none; border: 0; box-shadow: inset 2px 0 0 var(--red); color: var(--ink-2); }
.why.warn > svg { display: block; color: var(--red); }

/* ---------- Progress: the lane line. Markup: <div class="ob-progress" role="progressbar" style="--k: .43; --n: 9"><b></b></div>
   The fill grows on a spring; a 2 px gap at each step reads as lane markings; <b> carries the light. */
.ob-progress { position: relative; flex: 1; display: block; height: 4px; border-radius: 2px; overflow: hidden; background: var(--well-2); }
.ob-progress::before { content: ""; position: absolute; inset: 0; border-radius: inherit; background: var(--grad-lanes); transform-origin: 0 50%; transform: scaleX(var(--k, 0)); transition: transform var(--t-bar) var(--spring-bar); }
.ob-progress::after { content: ""; position: absolute; inset: 0; background: repeating-linear-gradient(90deg, transparent 0 calc(100% / var(--n, 8) - 2px), #000 calc(100% / var(--n, 8) - 2px) calc(100% / var(--n, 8))); }
.ob-progress b { position: absolute; left: 0; top: 0; bottom: 0; width: calc(var(--k, 0) * 100%); overflow: hidden; }
.ob-progress b::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, rgba(255, 255, 255, 0) 70%, rgba(255, 255, 255, .7) 90%, rgba(255, 255, 255, 0)); opacity: 0; transform: translateX(-100%); }
@keyframes glint { 25% { opacity: .9; } to { opacity: 0; transform: translateX(0); } }
.ob-progress.is-up b::after { animation: glint 620ms cubic-bezier(.45, 0, .55, 1) 800ms; }
.ob-progress i { display: none; } /* v1 segments */
.progress-line i { background: var(--grad-lanes); }

/* ---------- Day circles: dotted for days to come */
.ws-day.today { background: none; outline: 0; }
.ws-dot { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; border: 2px dotted var(--hair-2); color: var(--faint); }
.ws-dot.str { border-color: rgba(255, 255, 255, .45); color: var(--ink-2); }
.ws-dot.run { border-color: rgba(36, 199, 214, .55); color: var(--cyan); }
.ws-dot.done { border: 0; background: var(--k-str); color: #000; animation: none; }
.ws-dot.done.run { background: var(--k-run); }
.ws-dot.miss { border: 1px solid var(--hair-2); color: var(--faint); } /* a gap, never red */
.ws-day.today .ws-dot:not(.done) { border: 2px solid var(--ink); color: var(--ink); }
.ws-dot:empty, .ws-dot.rest { border-color: transparent; }
.ws-dot:empty::after, .ws-dot.rest::after { content: ""; width: 4px; height: 4px; border-radius: 50%; background: var(--blue); }

/* ---------- Tabs (v1.7): 3 tabs in a floating pill; the active one white on a 14% white inner pill (section 15) */
.pill-tabbar { position: absolute; left: 16px; right: 16px; bottom: calc(var(--bottom) + 12px); height: 64px; padding: 4px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; border-radius: 32px; background: rgba(28, 30, 33, .78); backdrop-filter: blur(24px) saturate(140%); box-shadow: inset 0 0 0 1px var(--hair), 0 12px 32px -12px rgba(0, 0, 0, .7); }
.pill-tab { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; border-radius: 28px; color: var(--muted); font: 700 11px/1 var(--text); }
.pill-tab.on { background: rgba(255, 255, 255, .14); color: var(--ink); }

/* ---------- Header buttons, toast, sheet */
.icon-btn, .me-btn { border: 0; border-radius: 50%; background: none; box-shadow: inset 0 0 0 1px var(--hair-2); color: var(--ink); transition: scale var(--t-press) var(--spring-press); }
.icon-btn:active, .me-btn:active { scale: .94; transform: none; transition: scale 90ms var(--sink); }
.toast { background: rgba(242, 242, 242, .94); color: #000; box-shadow: 0 12px 30px -14px rgba(0, 0, 0, .8); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); }
.scrim { background: rgba(0, 0, 0, .6); }
.sheet { background: var(--raise); border-top: 0; border-radius: 28px 28px 0 0; box-shadow: inset 0 .5px 0 var(--hair-2), 0 -20px 50px -20px rgba(0, 0, 0, .9); animation: sheetUp 480ms var(--ios) both; }

/* ---------- Reduced motion: everything lands at once, videos keep their poster */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 1ms !important; animation-delay: 0ms !important; transition-duration: 1ms !important; }
  .bg-video video { display: none; }
}
```

## 15. Navigation (v1.7)

Three tabs, founder's call: **Today**, **Program**, **Dashboard**. They sit in a floating pill (`.pill-tabbar`), 64 px
tall, 16 px from the screen edges and 12 px above the safe area, over a blur. Each tab is a Phosphor icon (22 px, fill)
over its label (11 px Hanken 700). The active tab is white on a 14% white inner pill; the others are muted. No lime, no
lane tick. A tap on another tab gives a `pick` haptic; a tap on the active tab does nothing. The screens clear the pill
(`.app.pill-nav .screen`), so the last tile never hides under it. Tab page titles run condensed, 36 px, with no lanes
under them.

| Tab | Icon | Holds |
|---|---|---|
| Today | `today` (a barbell) | today's session, the week strip, Support (its unread count sits on this tab), the avatar to Profile |
| Program | `program` (layers) | 3 views on a segmented control: Week, Plan, Exercises |
| Dashboard | `dashboard` (4 tiles) | progress, the countdown to the competition or target |

**Program.** The segmented control (`.seg.prog-seg`) switches 3 views; Week is the default.
- **Week:** a head tile (this week, next week or week N; the dates as "Dec 7 to 13"; the 5-week block bar; sessions and
  hours), the week's focus line, then the days. A day is its date and its session tiles, or a thin "Rest" line with
  the blue dot. Week 1 starts on the day she joined: the days before are not shown. A tap opens the session preview (a
  sheet); a logged session opens its log. A session to come has a cyan "Edit session" link under its lime Start
  (founder R2): the sheet turns into its moves, each with swap and remove, then "Add a move" and "Move to another day";
  every change ends on "Just this session" (lime) or "All next ones" (cyan link), with one blue line when the week gets
  heavy. Under the days, on this week only, "Do another session": a quiet tile whose
  sheet lists the week's sessions still to come and the ones that did not fit; a pick starts it now. Then, at the very
  bottom, a discreet "This week is different?" button (a period set reads as its summary on a blue tint, a calm
  week). A 4-session week fits one 390 x 844 screen.
- **Plan:** the program on Diogo's photo (its name, its line, the block bar), the current block's 5 weeks (each a row
  that opens that week; done weeks muted, the deload in blue, the competition or target week when it falls inside),
  then one tile with Programs by goal, Build your own (straight to her program's build view) and Your sessions. Nothing beyond the block: in its last week, the next block
  shows under it with one intro line. How your plan works lives in Profile.
- **Exercises:** the search, the filter chips ("In your program" first, then All and the patterns), one tile of moves.
  A row opens the exercise on top.

**Exercise page.** Pushed from the right over the tab (`.player`). Diogo's video, or the name on a gym photo when there
is none; "In your week" with the session, today's load and its why; Diogo's 3 cues; the alternatives. An alternative
opens on top of it: the pages stack.

**Android Back**, top layer first: a sheet closes; then the guide goes back an answer; then the top exercise page
closes (the stack, one by one); then the profile; then Program's Plan or Exercises go back to Week; then any tab goes
back to Today; then the app leaves.

**Profile** stays behind the avatar on Today. It is not a tab.
