# Hybridman V1: what we need from Diogo and the team

**tl;dr** The V1 app runs end to end on an Android phone today. Every coaching rule inside is our default. We need Diogo to validate 9 rule sets, film 15 moves plus running and Hyrox clips, and write 12 short messages. The team needs 3 partner accesses. With these, V1 goes from "working beta" to "Diogo's method in an app".

Target: answers within 2 weeks, videos within 6 weeks.

Every coaching rule in the app, with its trigger, effect, reason and numbers, is listed in [coaching-engine.md](coaching-engine.md). Section 11 there is the validation list.

---

## 1. Progression rules (validate or replace)

The app explains every load it suggests. These are the rules it applies now.

| Situation after a session | What the app does next time |
|---|---|
| Every set hits the top of the rep range, effort 8.5/10 or less | Load goes up 1 step (2.5 to 5 kg on barbell lifts) |
| Effort 9/10 or more | Same load, same target |
| 2 sets under the bottom of the range, or 1 set at 9.5/10+ | Load drops 5% |
| Anything else | Same load, chase 1 more rep |
| 2 sessions in a row at 9.5/10 average | Fatigue warning on the Today screen |

**Questions for Diogo**
1. Is "double progression with an effort cap" the method he wants? If not, which one?
2. Load step per lift: is 5 kg on squat and deadlift, 2.5 kg on bench and press right?
3. Should beginners and advanced lifters progress with different rules?

## 2. Training blocks and deload

- Blocks of 5 weeks: 4 weeks of build, 1 week of deload.
- Deload week (v2, 1.8 beta 6): half the sets (2 at least), loads at 80% of the last build week (never under the empty bar), 4 or more reps left, accessories out. Same days and main lifts.
- Deload runs: 35% shorter than the build week (25% when the week runs under 150 min), floors 20 min easy and 30 min long. Intervals: 400 m reps at 5 km pace, half of week 4's distance, 4 to 8 reps (beginners 4).
- Deload brought forward by fatigue: runs 40% shorter, easy only with 4 strides, then runs 10% under plan for 1 week.
- No calendar deload on the taper week, race week or week after: the taper wins.
- Build weeks: easy run 30 to 40 min, long run 45 to 60 min, intervals 5 × 800 m up to 5 × 1000 m.

**Numbers to validate:** sets × 0.5, load × 0.8, 4 reps in reserve, bodyweight reps × 0.6, runs × 0.65 / 0.75 / 0.6, floors 20 and 30 min, 400 m reps at 5 km pace. Founder choices: full deload for beginners in block 1, the lighter run cut under 150 min a week. Still open: deload of one mode only, race taper depth, meet peaking.

## 3. The hybrid week (lifting + running)

Rules the planner uses to place sessions on the user's days:
- No leg sessions 2 days in a row.
- No intervals the day after legs.
- No legs the day after the long run.
- Easy run placed the day after legs when possible.
- Long run on the weekend when possible.

Paces come from the user's 5 km time: easy run at 127% of 5 km pace, long run at 130%, intervals at 5 km pace.

**Questions:** confirm the 5 rules, the 3 pace ratios, and the session mix per number of days (2 to 6 days).

## 4. Missed session policy

When a session is missed, the app moves it to the next free training day. If the week is full, it drops the least important session. It never stacks 2 sessions on one day.

Current order of importance, highest first:
Lower body, Intervals, Upper body, Full body A, Full body B, Long run, Lower body B, Upper body B, Easy run.

**Question:** is this the right order?

## 5. Exercise library (51 moves)

For each move we need: rep range, load step, and 3 coaching cues in Diogo's words. Our drafts are in the app now.

Core moves (used in the plan, 25): Back Squat, Leg Press, Goblet Squat, Deadlift, Romanian Deadlift, Dumbbell RDL, Leg Curl, Sandbag Walking Lunge, Dumbbell Walking Lunge, Bulgarian Split Squat, Reverse Lunge, Bench Press, Dumbbell Bench Press, Push-up, Overhead Press, Dumbbell Shoulder Press, Barbell Row, Seated Cable Row, One-arm Dumbbell Row, Pull-up, Lat Pulldown, Dumbbell Pullover, Plank, Hanging Knee Raise, Row Erg.

New from the Drive clips (26, in the library and as swaps only): Hack Squat, Trap Bar Deadlift, Leg Extension, Hip Thrust, Calf Raise, Machine Shoulder Press, Incline DB Press, Chest Press Machine, Incline Machine Press, Pec Deck, Cable Fly, Machine Row, Machine Pulldown, Single-arm Pulldown, Lateral Raise, Cable Lateral Raise, Machine Lateral Raise, Rear Delt Fly, DB Curl, Incline DB Curl, Hammer Curl, Preacher Curl, Triceps Pushdown, Skull Crusher, DB Kickback, Overhead Extension.

**Questions:**
- Which of the 26 new moves enter the session templates (for example, arms and shoulders accessories at the end of upper days)?
- Which swaps he approves (the app offers swaps by movement pattern and equipment).

## 6. Videos (36 of 51 done)

The team's Drive held 78 clips (legs, back, chest, arms, shoulders, plus 1 promo). We used 34: 33 exercise loops and the promo as the welcome screen background.

Still missing, by priority:

| Gap | Moves | Who it blocks |
|---|---|---|
| Barbell basics | Bench Press, Barbell Row, Overhead Press, Deadlift, Romanian Deadlift | Every gym member, these are the main lifts |
| Home and dumbbell kit | Goblet Squat, Dumbbell RDL, Bulgarian Split Squat, Reverse Lunge, Push-up, Dumbbell Bench, One-arm DB Row, Pullover | Home gym and dumbbell-only members have almost no video today |
| Core | Plank, Hanging Knee Raise | All members |
| Running | Running form, 4 drills, strides, 5-min warm-up | Every hybrid member |
| Hyrox stations | Sled push and pull, wall balls, burpee broad jump, farmers carry, SkiErg, sandbag lunge | The Hyrox goal |
| Diogo on camera | 30-s intro, 1 tip per session type (6) | Trust and brand |

Spec per video:
- Vertical 9:16, 1080p or more, 8 to 15 seconds, loop-ready, no sound needed.
- 3 clean reps, side view, neutral background.

Suggested shoot: 1 session of about 4 hours covers the 15 moves, the running clips and the 6 tips.

**Rights to check:** other gym members and gym brands appear in some clips. We need their consent, or we crop them out.

## 7. Tone of voice (12 messages)

The app speaks in short coaching lines. We need Diogo's version of these, 1 to 2 sentences each:
1. Welcome line on first open
2. Load goes up
3. Same load, chase reps
4. Load goes down
5. Deload week starts
6. Session missed, week adjusted
7. Fatigue warning
8. New personal best
9. Session done
10. Rest day
11. Easy run felt too hard
12. End of a 5-week block

## 8. Onboarding questions (validate)

Current flow, about 60 seconds: goal (strength only or strength + run), training days, lifting experience, equipment, 5 km time, optional best lifts, first name. The plan is built and today's session can start right after.

**Question:** any question to add or remove?

## 9. Partner access (team)

| Integration | What it unlocks | Action |
|---|---|---|
| Health Connect (Android) | Import runs and heart rate | Declare data use in the Play Console |
| Garmin | Import runs, send sessions to the watch | Apply to the Garmin Connect Developer Program |
| Strava | Import runs | Create a Strava API app, request higher limits |

These show as "Beta" in the app until access is granted.

## 10. Also needed (team)

- Final app name and store listing text.
- Brand files: logo in vector format, final colours, fonts licence check.
- Google Play developer account to publish the beta.
- Privacy policy page (data stays on the phone in V1).


## 11. Heart-rate zones (validate)

Each run now shows a heart-rate zone, a pace and a time or distance. One of them leads, with a coach's goal.

- Easy and long runs: heart rate leads, zone 2. Pace is a guide.
- Intervals: pace leads. Reps target zone 4 (zone 3 in deload weeks), recoveries zone 1.
- Zones come from the best data the member gives:
  - Threshold heart rate from a 30-min test (most accurate).
  - Resting and max heart rate (heart-rate reserve method).
  - Age only: max = 208 - 0.7 x age, about 10 bpm of error.
- A disclaimer explains why heart rate moves: heat, sleep, caffeine, drift on long runs, wrist sensors. It is no medical advice.

**Questions:** does Diogo use these zones, or his own? Which test does he prefer?

## 12. "How do you feel today?" (validate)

Before each session the member taps Ready, Tired or Sore. The session adapts:

| Answer | Strength | Intervals | Easy or long run |
|---|---|---|---|
| Ready | As planned | As planned | As planned |
| Tired | 1 set less per move (min 2), no load increase | Swapped for an easy zone 2 run | 25% shorter |
| Sore | Loads held, swap button suggested | Swapped for an easy zone 2 run | 25% shorter |

**Question:** are these the right rules?

## 13. Progress metrics (validate)

Core: sessions done, consistency over 8 weeks, weekly km, sets lifted. The member then picks what to follow: a lift, a total (powerlifting or streetlifting), a race time (5 km to marathon), zone 2 pace, a Hyrox time, or their own metric. Lifts and zone 2 pace fill themselves from logged sessions. A race result can update the member's run paces.

**Question:** which metrics should be on by default for each profile?
