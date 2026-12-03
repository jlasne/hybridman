# Hybridman V1: what we need from Diogo and the team

**tl;dr** The V1 app runs end to end on an Android phone today. Every coaching rule inside is our default. We need Diogo to validate 6 rule sets, film 23 videos and write 12 short messages. The team needs 3 partner accesses. With these, V1 goes from "working beta" to "Diogo's method in an app".

Target: answers within 2 weeks, videos within 6 weeks.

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
- Deload week: 90% of the load, 1 set less.
- Deload runs: easy run 25 min, long run 35 min, intervals cut to 4 × 400 m.
- Build weeks: easy run 30 to 40 min, long run 45 to 60 min, intervals 5 × 800 m up to 5 × 1000 m.

**Questions:** block length, deload depth, and whether the deload is fixed or triggered by fatigue.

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

## 5. Exercise library (25 moves)

For each move we need: rep range, load step, and 3 coaching cues in Diogo's words. Our drafts are in the app now.

Squat: Back Squat, Leg Press, Goblet Squat
Hinge: Deadlift, Romanian Deadlift, Dumbbell RDL, Leg Curl
Single leg: Sandbag Walking Lunge, Dumbbell Walking Lunge, Bulgarian Split Squat, Reverse Lunge
Push: Bench Press, Dumbbell Bench Press, Push-up, Overhead Press, Dumbbell Shoulder Press
Pull: Barbell Row, Seated Cable Row, One-arm Dumbbell Row, Pull-up, Lat Pulldown, Dumbbell Pullover
Core and conditioning: Plank, Hanging Knee Raise, Row Erg

**Questions:** moves to add or remove, and which swaps he approves (the app offers swaps by movement pattern and equipment).

## 6. Videos (2 of 25 done)

Live now: walking lunge (sandbag and dumbbell share it) and row erg. 23 to film.

Spec per video:
- Vertical 9:16, 1080p, 8 to 15 seconds, loop-ready, no sound needed.
- 3 clean reps, side view, neutral background.
- 1 still frame for the thumbnail.

Suggested shoot: 1 session of about 3 hours covers all 23.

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
