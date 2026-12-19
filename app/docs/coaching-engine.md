# Hybridman coaching engine: what the app decides, and why

Version 1.8 beta 6, 5 December 2026. Owner: product team. To validate: Diogo.

**tl;dr** The app coaches with fixed, readable rules. No AI decides a load or a run. The member does 3 things: says how they feel, ticks their sets, ends the session. Everything else adapts on its own and explains itself in one sentence. Each rule below lists its trigger, its effect, the reason behind it and the numbers we chose. All numbers are our defaults until Diogo validates them. Each rule has a scenario test (`npm run test:coach`, 500 tests).

---

## 0. Principles

1. **The member follows, the app thinks.** The promise is "switch off your brain, do the session, give feedback". The member is never asked to plan, calculate or choose a load.
2. **Feedback costs at most 1 tap, at a moment the member already stops.** The check-in before the session (Ready / Tired / Sore), the effort rating after each exercise or run, and the optional "Any pain?" chips at the end.
3. **When in doubt, the safest option wins.** Protecting the next 4 weeks beats squeezing out today.
4. **Every change says why.** The engine attaches a note to each adjusted session: "Comeback week 1 of 3 after 30 days off: loads start at 70%...". In the workout, each move shows a short tag (Load up, Hold, Step back...); a tap on it opens the reason (17 Dec 2026).
5. **One quality leads.** Nobody maxes strength and endurance at the same time. The member picks a priority, the plan grows one quality and holds the other.

How to read each rule: **Trigger** (what the app sees) → **Action** (what changes) → **Why** → **Numbers** (defaults to validate).

---

## 1. Balancing lifting and running (hybrid science)

### What the research says
- Running next to lifting slows lower-body strength and power gains (the "interference effect"). The effect grows with running volume, frequency and session length. Running interferes more than cycling. (Wilson et al., 2012)
- Recent data: done well, concurrent training does not reduce muscle growth or max strength, but it does reduce explosive strength, mostly when both happen in the same session. (Schumann et al., 2022)
- Strength holds with about one third of the usual volume, if intensity stays high. (Bickel et al., 2011; Spiering et al., 2021)
- Endurance athletes progress best with about 80% of running at easy intensity. (Seiler, 2010)

### Rules in the app

| Rule | Action | Why |
|---|---|---|
| Priority, set at sign-up and in Profile | **Strength first**: 1 run a week at 4 days, easy runs capped at 35 min, long run capped at 60 min. **Balanced**: 2 runs at 4 days. **Running first**: 2 runs at 4 days, a quality run and the long run since 16 Dec 2026 (3 at 5 days), +5 min easy, +10 min long, lifting at maintenance | One quality grows, the other holds |
| **Twice a week per muscle group** (1.8, founder rule, 13 Dec 2026) | Every hybrid week trains each muscle group 2 times or more, all year. 2 days: full A and full B, no run (the block card says a 3rd day adds runs). 3 days: full A, a run, full B (running first: full A, full B, long run). 4 days: balanced and running first use full A and full B plus 2 runs (running first: a quality run and the long run); strength first keeps lower, upper, easy run, full B | Strength needs 2 sessions per muscle group a week |
| **Strength first with a race** (founder, 16 Dec 2026; Profile and Progress 17 Dec 2026) | At sign-up, a strength-first member with a dated race the plan trains for gets one more question after the date, "How much does this race matter?". The same question comes back when she adds or changes a dated race in Profile or Progress, answered before saving; "It's my main goal" goes through the goal change (preview, then ramp): **I want to finish it** (strength leads, the easy run grows for the race, legs 1 set lighter 4 to 2 weeks out, then the 2-week taper) or **It's my main goal** (the plan becomes balanced: race block 8 weeks out with lifting at maintenance) | A race that matters needs the running to lead; a race for fun only needs fresh legs |
| **Training load** (founder, 16 Dec 2026, load.ts) | Every logged session counts effort x minutes (runs: their RPE; lifts: mean RPE minus 1; 150 units = 1 point). The history is a weighted average of the last 4 weeks; a planned light week (deload, taper, race week, week after) leaves it, a week with no training lowers it. The week's load stays under history x 1.10, 24 points at most. Over it: easy and long runs shorten (40% at most) with a note. Under it, with the run-time cap in place: easy and long runs grow, fully invisible (no note, no pace line), up to 75 min easy and 90 min long (a half 105, a marathon 150). Strength first keeps its short runs. Starts after 2 logged weeks; before, the tables and the declared volume lead | Foster 2001, Williams 2017. Growth 10% and the 24-point ceiling are reasoned choices. The ratio of recent to long-term load is never used as an injury predictor (Impellizzeri 2020) |
| **Added runs, asked first** (founder, 16 Dec 2026) | Once her runs are at their longest (long run within 5 min of its top, or every easy run with no long run, and her other easy runs at 50 min or more), Today asks for one more run, numbered from her coach-built runs: 2 runs get "Ready for a 3rd run?", 3 runs a 4th (17 Dec 2026). 30 min easy from next week, then it grows with her load like the others. On a free training day, else after a lifting session (upper body first), never next to another run on that day; the sheet then says "same day as your <session>: run first, lift at least 6 hours later". The sheet says what a no costs: "Without it, your running stops growing." A no is asked again 6 weeks later, never after 2 no's. A 5th run follows the same way (her other easy runs at 45 min or more). Running first and balanced, past block 1, every planned run done the 2 weeks before, never in a light week, a comeback or run-walk. Never for beginners or a plan she built herself (17 Dec 2026) | More running comes safely from more runs, not ever-longer ones (Frandsen 2025: single-run spikes) |
| **Longer runs for big runners** (founder, 16 Dec 2026, step 3) | A member who ran 300 min a week or more on average over her last 4 weeks (about 60 km) grows her easy runs to 90 min and her long run to 120 (a marathon keeps 150). With 5 runs: about 440 min, 80 km for a 5K in 18:30. Added runs grow from 30 min up to that top | Reasoned threshold; the single-run guard (Frandsen 2025) still sets each step |
| **Runs a week, by hand** (founder, 16 Dec 2026, step 3) | Profile, Training: "Runs a week" with her coach runs, +1 or +2 (running first and balanced, coach-built plan, hidden for beginners). An added run starts the next week at 30 min easy; a kept run keeps its first week. Setting it clears the coach's no's. The added-run sheet on Today says she can add it in Profile | Her choice; the load cap and run guards still apply |
| **Recovery budget** (founder, 16 Dec 2026) | The heaviest week a member may build on n days: the max of the strength-only week and her own priority's week. 4 days: 10 strength first and balanced, 11 running first | Running first's quality run costs 1 more; the other priorities keep their limit |
| **Maintenance phase** (1.8, founder rule, 13 Dec 2026) | Running first with a dated race: the 4 weeks before race day (race week included) keep 1 full body a week, the runs stay. The block card says so. Never all year, never on balanced or strength first, never on a plan she built herself | 1 session a week holds strength for a few weeks while running leads |
| Maintenance lifting | Main lift 3 sets, accessories 2 sets, intensity unchanged | A third less volume keeps strength (Bickel 2011) |
| Accessories | Shoulder raise on upper days, biceps and triceps on upper B. Removed in running-first and race blocks | Extra volume only when recovery allows |
| Scheduling | Never the same muscle group 2 days in a row (legs, and upper body too). No intervals the day after legs. No legs the day after a long run. Easy run placed after leg days | Hard leg work and hard running compete for the same recovery |
| Intensity split (16 Dec 2026) | Easy and long runs in zone 2 (heart rate leads). One quality run a week, picked for the race goal (section 6). Quality work stays at 20% of the week's run time at most, counted in time on the real planned minutes of every run that week (17 Dec 2026) | 80/20 in time: about 80% below the first threshold (Seiler 2010, Sylta 2014) |

**Numbers to validate:** run counts per priority, the 35 and 60 min caps, the maintenance set counts.

---

## 2. Lifting progression

| Rule | Trigger | Action | Why |
|---|---|---|---|
| Load up | All sets at the top of the range, RPE 8.5 or less | +1 step: 2.5 kg upper-body barbells and small cables, 5 kg lower-body barbells and most machines, 2 kg dumbbells, 1 kg curls and raises, 10 kg leg press | Double progression: reps first, then load |
| Hold | All reps done at RPE 9+ | Same weight once more | Own the load before adding |
| Add reps | Inside the range | Same weight, +1 rep target | Steady progress without risk |
| **Body-weight moves and holds** (17 Dec 2026) | A move with no load (push-up, pull-up, plank, air squat) | +1 rep (or +5 s) on the lowest set, up to the top of the range, then hold there. RPE 9.5 or more: same reps. Tired or sore check-in: same reps. A painful zone: 20% fewer reps or seconds, pain-free range only. Pull-ups and dips at the top of the range at RPE 8.5 or less take a belt load (+2.5 kg), for every member except a body-weight setup | The same safety and effort rules as a loaded move. Before: reps climbed with no cap and ignored effort, pain and the check-in |
| **Belt load step back** (17 Dec 2026) | Pull-ups and dips with a belt: reps under the range at the same belt load in 2 sessions in a row | One plate off (2.5 kg, 5 lb); under one plate, body weight | The two-miss rule of loaded moves |
| **Two misses before stepping back** (new) | Reps under the range at the same weight in 2 sessions in a row | −5%, one load step at least (17 Dec 2026: a 40 kg squat goes to 35, not back to 40), never under the empty bar | One bad day is noise. Two is a signal. Before: one bad day dropped the load |
| One miss | First session under the range | Same weight, target the bottom of the range | Gives the member a second chance |
| **Warm-up sets** (17 Dec 2026) | Every move on a weight or body weight, before its first work set (holds excepted) | First big lift of each body area: full ramp (60 kg+: empty bar × 10, 40% × 5, 60% × 3, 80% × 1; under 60 kg: 50% × 8, 75% × 3). Every other move: one lighter set, 60% of the work weight for the work reps (lighter in weight, never in reps). First time on a move: the empty bar on a barbell, else a light weight, for the work reps. Body weight moves: body weight, half the reps. Not logged | Prepares joints and nervous system, low fatigue (Fradkin et al., 2010). Founder: every move keeps its lighter set, always |
| **Blocks alternate** (new) | Lifters not new to training (the coaching answer) | Odd blocks, block 1 first: volume, main lift 6 to 8 reps, 2.5 min rest. Even blocks: strength, main lift 4 to 6 reps, 3 min rest. The hinge day (lower body B) sits 1 rep lower: 5 to 7, and 3 to 5 in a strength block | Periodized programmes beat non-periodized ones for strength (Williams et al., 2017) |
| **Load re-based on a new rep range** (new) | First session of a block with a different range | New load = estimated max (Epley, counting the reps in reserve) converted to the new top reps with 2 in reserve, never under the last load in that range when the max allows it with 1 in reserve (1.8 beta 27). In a deload week, −20% (never under the empty bar), and the why line names that final weight (1.5, 1.8 beta 6) | No guessing when reps change |
| **Accessory rotation** (new) | New block | Accessory slots switch between the 2 best moves for the member's kit. Main lifts never rotate | Variety keeps progress going, main lifts stay comparable (Kassiano et al., 2022) |
| Readiness: Tired | Check-in before the session | 1 set less per move (min 2), no load increase, same reps on body-weight moves. The first set of each move says "Lighter day: no load increase today." Runs: intervals and run + stations become the week's easy run in zone 2; easy and long runs 25% shorter; run-walk unchanged | Training tired still counts; chasing records does not |
| Readiness: Sore | Check-in | Loads held, same reps on body-weight moves, swap suggested. Runs: as Tired | Avoid loading a sore area |
| **First session, light start** (1.3.1, every level in 1.7) | No history, no known max, and one of: under 1 year of lifting; "I don't know" answered (guide or check-in), at any level; a main lift of a v1.7 member that appeared after the guide (a new day, a new setup) | Start weight filled in: empty bar (20 kg, 40 kg for deadlifts), 10 kg goblet squat, 8 kg dumbbells (4 kg on isolation moves), 20 kg on machines, 40 kg leg press. Add weight set by set until 3 or 4 reps are left | A blank weight field stops a member who has no number. A light start is safe and the next sessions adjust. Before 1.7, "I don't know" past year 1 gave "pick a weight" |
| First session, 1 year and more | No history, no known max, no "I don't know" (accessories, v1.6 members) | Member picks a weight they could lift 2 or 3 more times. Said in plain words, no RPE | Experienced lifters know their numbers |
| **Start weight question** (1.5, v1.6 members) | Strength session, main lift with no logged set, no max of its own and no barbell max that maps to it, member past year 1, signed up before 1.7 | 1 question in the check-in, before "How do you feel today?": the heaviest recent set, in kg (step 2.5, the dumbbell step per hand) and reps (1, 3, 5 or 8). "I don't know" starts light and is never asked again. 2 lifts per check-in at most. Accessories are never asked. v1.7 sign-ups answer the numbers guide instead | One set calibrates an accessory. A main lift started blind costs a session |
| **Numbers guide** (1.7) | v1.7 sign-up, after the plan reveal, before session 1. No session starts until it is done | One question per screen, each with "I don't know": the best recent set (kg and reps) for each lift family in her week (gym and home: back squat, bench press, deadlift; dumbbells: goblet squat, then dumbbell bench and dumbbell RDL per hand). One answer starts every lift of its family through the ratios below (the bench answer starts the overhead press). "I don't know" starts the whole family light. Asked once: never again, even when the week changes. A member with a logged session, or anyone who signed up before 1.7, never sees it (the start weight question covers their missing lifts) | The plan she saw on the reveal does not move. The numbers only set first loads and the graph's rate |
| **Dumbbell to dumbbell** (1.7) | Dumbbell lift with no barbell number, a dumbbell set on its family | Its start comes from that set through both ratios: dumbbell press = 0.25 / 0.36 of the dumbbell bench set | A dumbbell member never gives a barbell number |
| **Start weight from a known number** (1.5) | First session on a lift with a known number | Order: the member's own set on that lift, then an onboarding max through its ratio, then a set on the barbell lift through the same ratio. Load = estimated max (Epley) converted to the top of the range, × 0.92: about 3 reps left. Example: 100 kg × 5 gives 85 kg × 8, or 90 kg × 6 in a strength block. Deload −20% (never under the empty bar), a painful zone −20%. The why line names the set and the weight shown, no RPE | A recent set is a number most lifters know. A tested 1-rep max is rare |

**Level (1.7):** the coaching answer alone sets it: "New to training" is beginner, every other answer intermediate. Lifts given in the numbers guide never change the level or the plan. They only refine the graph's monthly rate: all lifts under 60 kg squat, 40 kg bench, 70 kg deadlift give the beginner rate (8%); 2 lifts at 140, 110 or 180 kg and more give the advanced rate (1%).

**Units (1.8 imperial pass):** the engine stores kg, km and seconds per km; she sees her own units (Profile, Units: height, body weight, lifting loads, distance and pace). Each unit is her own choice (1.8 beta 11): onboarding offers Metric or Imperial (default from the phone region, sets all 4 at once), then each unit on its own where it is asked: cm or ft in on the height dial (with the Metric or Imperial switch, which reads "Your own mix" when the 4 disagree), kg or lb on the weight and goal weight dials, lifting loads (kg or lb) and runs (km or mi, hybrid plans) on top of the weight dial. One choice never flips the others, so a UK member keeps ft in, kg and km; what she picks is saved as the app's units. Every screen where she types or picks a value with a unit (start weights in the guide and the check-in, the workout load, Edit session, the weigh-in, the goal weight, the run log, Progress results and race distance, Profile body numbers, the 5K pace) has the same small unit chip (`src/ui/UnitChip.tsx`): one tap switches that unit app-wide, exactly as Profile > Units does, and a number already typed converts (values are kept metric): a typed best lift (guide or check-in) converts exactly (100 kg reads 220.5 lb, 225 lb reads 102.06 kg, and back), a working load in Edit session lands on the step of the new unit (225 lb reads 102.5 kg), a typed body weight, race distance or result goes back to exactly what she typed on a switch back. Switched mid-session, the workout's coach copy is rebuilt in the new unit and the sets not done yet move onto her plates (190 lb reads 85 kg; done sets keep what she lifted); the run screen reads its paces in the new unit. Profile > Units stays the place for everything and reads "Your own mix" when the 4 do not agree. In lb: steps of 10 lb lower body, 5 lb upper body and dumbbells, 2.5 lb small moves, 20 lb leg press; loads round to real plates (5 lb, 2.5 lb on small moves); light start 45 lb bar, 95 lb deadlift, 90 lb leg press, 40 lb machines (20 lb small), 15 lb dumbbells (10 lb small), 20 lb goblet; the belt steps 5 lb; warm-ups never under the 45 lb bar. A lb load is stored as exact kg, so 225 lb reads back 225 and never drifts. Estimated maxes read in whole lb. After a unit switch, the same load shows on her plates (100 kg reads 220 lb; 225 lb read in kg is 102.5 kg) and the next step lands on the new grid. Dumbbells in lb follow US racks: 2.5 lb steps up to 15 lb (5, 7.5, 10, 12.5, 15), then 5 lb (20, 25, 30); every rounding, progression step, light start, starting-point answer, swap and stepper tap lands on a real dumbbell (12.5 goes to 15, a 15 lb curl goes to 20, never 17.5); a step back after 2 missed sessions is one dumbbell down at least.. A dumbbell load logged off the rack (kg history, or a typed 17.5 lb) never rounds up into a bigger jump: a hold or chase-reps day keeps a whole 2.5 lb load, else takes the rack weight at or under it (1 lb over at most: 20 kg reads 45 lb, 8 kg reads 15 lb, 15 kg reads 30 lb); a step up goes to the first rack weight more than 1 lb over what she lifted, a full step when the rack has it (8 kg goes to 20 lb, 15 kg to 35 lb, 20 kg to 50 lb, 17.5 to 20); the coach names what she lifted ("+2 lb: you hit 3 × 12 at 33 lb", "15 lb, the closest dumbbell"). kg dumbbells unchanged. Members from before the imperial pass (body units saved, no load or distance): loads and distance follow her body weight unit, once, on load or restored backup (`migrateUnits`): lb body weight gives lb loads and miles; kg body weight gives kg and km, ft in included (the UK habit). Her kg history converts on display and snaps onto lb plates (100 kg reads 220 lb, next step 230 lb). The units are then saved, so they never flip, and Today shows one notice ("Loads in lb, runs in miles", or "Loads in lb" for a strength-only member; "Change it in Profile > Units.") until she closes it or taps it (opens Profile at Units); a units choice of her own in Profile also retires it, and a restored older backup keeps it closed; new and metric members never see it. Race metrics saved as "5 km time" or "10 km time" read "5K time", "10K time" (21.1 and 42.2 km: Half marathon, Marathon; 15 km stays). Paces: targets in miles on 5 s steps (5:00 /km is 8:05 /mi), her own runs to the second; interval reps stay in meters. Code: `src/engine/units.ts`.

**Numbers to validate:** load steps, RPE thresholds, warm-up percentages, rep ranges per block, the 0.92 start factor, the ratios between lifts (leg press 1.8 × squat, RDL 0.7 × deadlift, overhead press 0.62 × bench, and so on).

---

## 3. Fatigue and deload

Deload v2 (1.8 beta 6). The old week (90% loads, 1 set less) cut about 25% of sets. Athletes name "too heavy" and "too much volume" as the top reasons a deload fails (Rogerson 2024), and a cut of 25% or less is too small (Travis 2020). All numbers sit in `DELOAD` (`src/engine/plan.ts`).

| Rule | Trigger | Action | Why |
|---|---|---|---|
| Planned deload | Every 4th week (3 build weeks + 1). Members from before 1.8 beta 12 finish their 5-week block first, then switch | Lifting and running deload in the same week. Same days, same sessions, same main lifts | Strain counts across all sessions (Foster 1998, Meeusen 2013). Keep frequency and multi-joint lifts (Bell 2023) |
| **Deload brought forward** (automatic) | 3 fatigue signals or more in 10 days | The current week becomes a deload, in its stricter running form. The planned one, if 1 or 2 weeks later, is skipped | Deload when fatigued (Bell 2023: 100% agree). Fatigue is a pattern, not one number. Two deloads stay 2 weeks apart at least: in 4-week blocks an early deload lands in week 3 of the block, one week early (weeks 2 and 3 of block 1 and week 2 after an early deload are the exceptions) |
| **Taper wins** | A calendar deload on the taper week, race week or week after (weeks to race 1, 0, −1) | Skipped: the taper or after-race rules apply, cuts never stack. A deload 2 weeks out is kept: it keeps speed work, so it works as week 1 of a 2-week taper | Tapers of 8 to 14 days that cut volume 41 to 60% work best (Bosquet 2007, Wang 2023) |

**Lifting in a deload week**

| Item | Rule | Why |
|---|---|---|
| Sets | Half, rounded up, 2 at least: main 4 to 2, beginners 3 to 2, other moves 3 to 2, maintenance 2 stays 2. Replaces the comeback and taper set cuts (no stacking) | Coaches cut volume 30 to 50% (Bell 2022, Travis 2020) |
| Accessories | Lateral raise, biceps and triceps slots leave for the week. Core moves stay | Drop accessories first (Bell 2023: 85.7%, Pritchard 2016) |
| Load | 80% of the last build-week load, reps at the bottom of the range, never under the light start (the empty bar on a barbell). A load already at that floor stays | About 4 to 6 reps in reserve: "6 at 80% instead of 3 at 90%" (Bell 2022) |
| Effort | Every deload move says "Stop every set with 4 or more reps left". No focus bonus | Effort drives recovery on its own (Moran-Navarro 2017) |
| Known-max start, block re-base | 20% lighter, same floor; the why line names the weight shown | Same rule on every path |
| Bodyweight reps | About 60% of the last lowest set, 1 at least, and 2 under it from 3 reps up. Slow negatives: 3 per set. Timed moves: same seconds; row-erg at an easy effort | A 3-rep floor would send weak members to failure |
| Pull-ups and dips with a belt | 80% of the total load (body + belt), minus body weight, rounded to the 2.5 kg plate | 80% of the belt alone is about 93% of the real load |
| Comeback inside a deload | The lower of the comeback factor and 80% | No double cut |
| Warm-up sets | Kept. They scale from the working weight | The lift stays practised, nothing heavy |

**Resume after the deload.** Progression ignores sets logged in a deload week: "last time", the two-miss rule and the block re-base read build weeks only. Example: 100 kg × 8 in week 3, 80 kg × 6 in the deload, back to 100 kg (or 105 kg if earned) in week 5. A move met only in a deload week resumes from the deload weight / 0.8, rounded down to the plate step. Deload-week intervals never tune the next intervals.

**Running in a deload week**

| Item | Planned deload | Brought forward |
|---|---|---|
| Runs | Same number | Same number |
| Easy and long runs | Build minutes × 0.65 (−35%), or × 0.75 (−25%) when the build week runs under 150 min, rounded down to 5 min so the cut is never smaller than stated (50 min becomes 35, not 40). Floors: easy 20 min, long 30 min, never longer than the build run | × 0.6 (−40%), same floors |
| Easy pace | Unchanged, zone 2 | Unchanged |
| Intervals | 400 m reps at 5 km pace, "fast but relaxed", 2 min jog between. Count: half of the last build week's interval distance / 400 m, 4 to 8 reps (beginners 4) | Removed: an easy run (× 0.6) ending with 4 strides of 20 s, 60 s walk back |
| Run-walk | Same stage, 25% fewer repeats, 2 at least | Same |
| Weekly run cap | Off | Off |
| Week after | Nothing to add: new-block week 1 runs about 15 to 20% under the last build week | Easy and long runs × 0.9 for 1 week, as the cap still reads the week before the deload (Pfitzinger: 10 to 15% under plan) |

Why: keep intensity and frequency, cut volume (Bosquet 2007, Wang 2023); keep a little speed (McConell 1993: 4 weeks of easy running only made 5 km slower); fatigue-driven version easy only (Pfitzinger, Nuuttila 2022). The old fixed 25 and 35 min gave random cuts from −22% to −77%.

No full week off: 1 week of complete rest left squat strength about 4.5 kg lower (Coleman 2024).

Fatigue signals counted over 10 days:
- a lifting session averaging RPE 9.5+;
- an easy or long run rated 7/10 or harder;
- an interval session rated 9.5/10 or more;
- a check-in "Tired" or "Sore".

Guards: no early deload in week 1, within 2 weeks of another deload, during a comeback, or in the taper week, race week and week after. Removing a logged session (1.8 beta 6) undoes an early deload it tipped: the logs left score under 3 on the day it fired, and no session was logged in that week after it.

**Numbers to validate:** 3 signals, 10 days, the RPE thresholds; sets × 0.5, load × 0.8, 4 reps in reserve, bodyweight reps × 0.6; runs × 0.65, × 0.75 under 150 min, × 0.6 early, floors 20 and 30 min, run-walk × 0.75, 400 m reps, × 0.9 the week after an early deload. Founder choices (5 Dec 2026): beginners get the full deload in block 1; runners under 150 min a week get runs 25% shorter.

---

## 4. Comeback after a break (new)

**Trigger:** 12 days or more without any logged session.

| Days off | Lifting, week by week | Running, week by week | Intervals |
|---|---|---|---|
| 12 to 20 | 80%, 90%, then normal | 70%, 85%, then normal | Easy run in week 1 |
| 21 to 41 | 70%, 80%, 90%, then normal | 50%, 70%, 85%, then normal | Easy run in week 1 |
| 42+ | 60%, 70%, 80%, 90%, then normal | 40%, 55%, 70%, 85%, then normal | Easy run in weeks 1 and 2 |

- Lifting percentages apply to the last load lifted before the break. If the member recovers faster, normal progression takes over, capped at the pre-break load.
- Week 1 of a comeback: 1 set less per move.

**Why:** strength fades slowly, but tendons and bones adapt slower than heart and lungs, so running restarts lower than lifting (Mujika and Padilla, 2000). Starting well below the old level removes bad surprises. Climbing about 10% a week rebuilds momentum fast: the member feels strong from session 1.

**Numbers to validate:** the 12-day trigger and every percentage.

---

## 5. Pain (new)

**Input:** at the end of a session, optional chips: knee, lower back, shoulder, hip, ankle or shin, elbow or wrist. Default: "No pain".

| Rule | Action |
|---|---|
| Zone active | Reported in one of the last 2 sessions, within 10 days |
| Lifting | Each move that loads the zone is swapped for a pain-free move of the same pattern, then the same body region. If none exists, the move stays at −20% load (body weight: 20% fewer reps), pain-free range only, stop above 3/10. The first set of the move shows the 3/10 line. A comeback on the same move takes the lighter of the two loads |
| Running (knee, ankle, hip) | Intervals become an easy run. Run time −30%. Run-walk: 30% fewer repeats, same stage (17 Dec 2026). Walk if pain goes above 3/10 or changes the stride |
| Zone cleared | 2 sessions in a row without pain, or 10 days with no new report |
| Physical therapist flag | Same zone reported in 3 sessions or more over 21 days: a banner advises a physical therapist |

Movement-to-zone map (summary): squat → knee, hip, back. Hinge → back, hip. Lunge → knee, hip, ankle. Presses → shoulder, elbow. Rows → back, elbow. Pulldowns → shoulder, elbow. Leg press, hack squat and goblet squat → knee, hip only. Trap bar deadlift → back, hip, knee. Hip thrust → hip only. Leg curl → knee only. Machine, cable and dumbbell rows → elbow only. Chest press machine → shoulder only. Plank → no zone.

**Why:** pain that guides the load lets the member keep training without making it worse. The 0 to 10 pain-monitoring model allows mild pain during exercise; we use a stricter 3/10 limit (Silbernagel et al., 2007).

**Numbers to validate:** the 3/10 limit, −20%, −30%, 2 sessions, 3 reports in 21 days, the zone map.

---

## 6. Running

| Rule | Trigger | Action | Why |
|---|---|---|---|
| Volume steps | Block week | Easy 30, 35, 35 min (+5 per block, max +15). Long 45, 50, 55 min (+5 per block, max +20). Beginners −5 and −10. An old 5-week block adds a 4th step: easy 40, long 60 | Gradual build, then deload |
| **Quality run every week** (16 Dec 2026, replaces "4 runs out of 5 easy") | A quality slot in the plan | One quality run a week. New to training, or under 10 km a week at the start: easy runs with 4 strides of 20 s in the first block. The deload keeps its short, relaxed 400 m reps | Letter zone-2-vs-intervals: "Keep 1 hard session" a week. 80/20 is counted in time below |
| **Quality by goal** (16 Dec 2026) | Build weeks, rotated over 2 blocks | 5K (18 Dec 2026): threshold 5 × 3 min, 4 × 4 min, hill reps 8 × 1 min, then 5 × 1 km at 5K pace, 4 × 4 min, 5K pace. 10K (18 Dec 2026): threshold, 4 × 4 min, hills, then threshold, 4 × 4 min, 3 × 2 km at 10K pace. No sub-threshold for these 2 goals: it runs near half pace. Half: sub-threshold 3 × 10 min, threshold, 3 × 2 km at half pace, sub-threshold, 4 × 4 min, half pace. Marathon: 2 × 15 min at marathon pace, sub-threshold 3 × 10 min, marathon pace, sub-threshold, threshold, marathon pace (no VO2max). HYROX, ATHX, DEKA FIT and MILE: 4 × 4 min, 5 × 1 km at HYROX pace, sub-threshold, threshold, HYROX pace, 4 × 4 min. No race: 4 × 4 min, threshold, hills, fartlek 8 × 1 min, sub-threshold, 4 × 4 min. +1 rep a block (2 at most), beginners 1 fewer. Taper week: the race-pace session, 1 fewer rep. Race week: 4 × 1 min at race pace | Helgerud 2007 (4 × 4 min: VO2max +7.2% in 8 weeks), Barnes 2013 (hills: 5K about 2% faster), Daniels (cruise intervals, 1 km reps), Pfitzinger 2020 (marathon pace), Brandt 2025 (HYROX: running is 59% of race time). Session menus are coach practice |
| **Paces from the 5K** (16 Dec 2026) | A 5K time | Factors of 5K pace: 4 × 4 min 0.98, 1 km reps 1.00, 10K 1.04, threshold 1.07 at a 20 min 5K down to 1.04 at 35 min, sub-threshold threshold × 1.03 (5 min reps) or × 1.045 (10 min reps), half 1.09, marathon and HYROX 1.15. Hills by effort. No 5K time: by effort and zone | Daniels VDOT equations, Riegel up to the half. Marathon at 1.15: Riegel underestimates amateurs (Vickers 2016) |
| **80/20 in time** (16 Dec 2026; real minutes 17 Dec 2026) | Quality work vs the week's run time | Work 20% at most: warm-ups, recoveries and the easy runs count as easy. The week's run time is the real planned minutes of every other run (grown, shortened, added or logged); when load growth lengthens the easy runs, the quality run is read again at each step. HYROX run + stations counts as hard time. Too much: fewer reps. Under the session's useful minimum: shorter threshold reps, then hill reps, then an easy run with strides. A starred 5K time or the Run faster target adds its rep on top | Seiler 2010 counted sessions; time in zone is the reading that fits 2 to 3 runs a week (Sylta 2014). Amateurs do well with some threshold work (Rosenblat 2025) |
| **48 h from heavy legs** (1.8 beta 12) | Intervals and a heavy leg session (lower body, full body) less than 2 days apart, either way | The coach places them 2 days apart or more. When the days leave no room, the intervals become an easy run of 30 min at most, with the reason | Letter 09: 48 h between heavy legs and a hard run. Letter 01: a run before legs stays easy and under 30 min |
| **Same day** (1.8 beta 12) | A run and a lift on one day (the member moved one, or the week is full) | Run first, lift at least 6 h later; strength first: lift first, then an easy run. Said once, on the first session | Letter 09. Interference is smallest with 6 h or more between them (Wilson 2012) |
| **HYROX run + stations** (1.8 beta 13; 16 Dec 2026: the 4 × 4 weeks stay) | A hybrid plan with a dated HYROX race, a quality week 2 to 8 weeks before it that is not a 4 × 4 week (never a deload, the 2 taper weeks or the week after) | Intervals become run + stations: 4 rounds (5 from block 2; beginners 1 fewer at 800 m and about 60% of the station reps) of a 1 km run at HYROX race pace (5K pace + 15%) and a station, 90 s walk between rounds. Stations rotate by kit: burpee broad jumps, lunges (sandbag, dumbbells or bodyweight), dumbbell thrusters (wall-ball stand-in), 500 m row, 50 m farmers carry. No sled or SkiErg needed. A race with no date changes nothing. The 48 h rule and a tired check-in turn it into an easy run like intervals. The race format is fixed: no 80/20 cut, no interval tuning, no focus rep; its runs and stations count as hard time in the week's 80/20 (17 Dec 2026). Sources: The Sub-1:15 Blueprint and its 12-week plan, 100 HYROX Workouts |
| **Starting point** (16 Dec 2026) | Guide: "How much do you run a week?" after "30 min or more" (Not running now, under 10 km, 10 to 20, 20 to 30, 30 km or more, I don't know; miles in imperial) | Before her first logged run, the weekly cap starts from her answer (km × easy pace) and grows at its rate each week. Not running now: the cap starts at 40 min a week and grows with her logged runs, and the note says so (never "about 0 min"). As soon as her declared volume exceeds the template week (any answer, not only 30 km or more): easy and long runs scale up to her volume, 1.5 times the table at most (easy 60 min, long 120 min at most), priority and race caps still apply | The right volume from where she is, both ways |
| **Weekly run-time cap** (16 Dec 2026: 20% under 10 km) | The whole week: the quality run counts as it is, easy runs scale (40% of plan at least) | Never more than 10% above the highest weekly run time of the last 2 weeks; 20% while that week is under 10 km. Floor: the entry-level week, or 40 min from a lower starting point | 10% rule: no protective effect in novices (Buist 2008); under 30% over 2 weeks (Nielsen 2014). Founder rule: 10% from 10 km a week |
| **Single-run spike** (16 Dec 2026) | An easy or long run | Never more than 10% longer than her longest run of the last 30 days (logged runs only), 20 min at least | 5,200 runners: a single run 10 to 30% over the 30-day longest raised injury risk 64%; weekly change did not predict it (Frandsen 2025) |
| **Hold** (new) | Last week, an easy run rated 7/10+ or average heart rate 5+ bpm above zone 2 | Same duration as last week | Volume grows only once easy feels easy |
| **Learned easy pace** (new) | Last 3 easy or long runs | Pace guide = their average pace, +10 s/km for each run above zone 2 (or rated 6/10+ without heart rate). Kept within −15% / +25% of the 5 km-based pace | The guide follows real fitness, heat and fatigue |
| **Interval tuning** (new) | Last interval session rated 9.5/10+ | 1 rep less, same pace | Finishing every rep builds more than failing the last one |
| | Last 2 interval sessions rated 6.5/10 or easier | Reps 1.5% faster | Progress without a new race result |
| Paces from a race | A 5 km result logged in Progress | All paces reset from it (other distances converted with Riegel's formula) | A real result beats any estimate |
| **Run-walk** (new) | Member answers "How long can you run non-stop?" under 10 min or 10 to 30 min (4 answers; Profile asks the same, 17 Dec 2026) | All runs become run-walk. 8 stages, from 8 × (1 min run, 1:30 walk) to 2 × 15 min. 2 sessions at 6/10 or easier: next stage. 9/10 or more: back one stage. After stage 8: normal runs | Couch-to-5K logic: about 8 weeks to 30 minutes, without overloading new runners' legs |
| Heart-rate zones | Age, resting and max HR, or a 30-min threshold test | Best available method used automatically | Detailed in diogo-v1-inputs.md, section 11 |

**Numbers to validate:** the volume table, 10% and 20%, the starting-point scale (1.5 at most), the spike guard, the quality rotation and pace factors, the 20% hard share, the hold thresholds, +10 s/km, 1.5%, the run-walk stages.

---

## 7. Race (new)

**Input:** onboarding, Profile or Progress → the competition and its date.

| Kind | Training |
|---|---|
| 5 km, 10 km, half marathon, marathon | Race block, taper and race week below. Long run bonus 0, +5, +15, +30 min, capped at 60, 75, 105, 150 min |
| HYROX, ATHX | Same rules. Long run +5 min at most, capped at 75 min |
| DEKA FIT, DEKA MILE | Same rules. No long run bonus, capped at 60 min |
| DEKA STRONG | Same rules. No long run change (no running in the race) |
| Powerlifting meet, streetlifting meet, physique show | A countdown only. The training stays the same until Diogo sets peaking rules |
| "No date yet" (1.7) | A countdown prompt only ("Add your HYROX date"). No race week, no taper, no training change |

Races shape hybrid plans only. A strength-only member keeps the date for the countdown.

| Weeks to race | Running | Lifting |
|---|---|---|
| 8 to 2 (race block) | From 10 weeks out (full bonus at 5), the endurance run grows toward the race: up to +5 min (10 km), +15 (half), +30 (marathon), capped at 75, 105 and 150 min. The cap only bounds the bonus: it never cuts a run below its normal plan (a 5K keeps its 70 min long run, 17 Dec 2026). The race block itself (lifting at maintenance) is Balanced and Running first, 8 to 2 weeks out. The endurance run is the long run, or the easy run in a plan without one (balanced on 3 or 4 days, since 16 Dec 2026). Strength first (16 Dec 2026): the easy run gets the same race build and leaves its 35-min cap; leg moves (squat, hinge, lunge, quad, glute, calf) drop 1 set, 2 at least, 4 to 2 weeks out; upper body and core unchanged | Maintenance, unless priority is strength first |
| 1 | Easy and long runs −30%. Intervals: 1 rep less, same pace | 1 set less, no load increase |
| 0 (race week) | Easy runs −50%. Long run → 20-min shakeout. Intervals: half the reps, 400 m max | 1 set less. No leg session in the 3 days before the race. Nothing on race day or after |
| −1 (week after) | No intervals, runs −40%, all easy | Normal plan |

No calendar deload lands on weeks 1, 0 or −1: the taper wins (section 3).

**Why:** a 2-week taper that cuts volume by 40 to 60% while keeping intensity gives the best race performance (Mujika and Padilla, 2003).

**Limits:** marathon long runs stop at 150 min (hybrid members, not marathon specialists). HYROX has run + stations since beta 13 (section 6); ATHX and DEKA have no station work yet (no videos, not validated by Diogo).

**Race date:** from tomorrow to 365 days, at sign-up, in Profile and in Progress (17 Dec 2026). Coach messages name the race as Today does ("your 15K", "your trail half marathon").

### Target, when there is no competition (1.7)

**Input:** Profile (Target) or Programs ("Goal on top"); sign-up no longer asks it: what, and by when. 8, 12 or 16 weeks (default 12), each ending on the Sunday of a deload week (weeks 8, 12, 16), so the last week before the date is lighter. A target set later (Profile) ends on the first deload week at least that many weeks away.

| Target | Effect (until its date) | Rule reused |
|---|---|---|
| Lift heavier | The main lift of the first strength session (the squat) goes first with 1 extra set, in every session that has it | Focus metrics (section 8) |
| Run faster (hybrid) | Intervals +1 rep | Focus metrics, 5 km time |
| Run longer (hybrid) | The long run (or the easy run without one) +10% time in build weeks, within the existing caps | Focus metrics, longer distances |
| Build muscle, Lose fat, Stay consistent | None. The screen says "Your training stays the same." | Waiting for Diogo's rules |

A target shares the focus budget (10% of the week's sets) with starred metrics and comes first. It pauses on deload, comeback and race weeks, like any focus. Its note on a session names the date: "Your target, run faster by Mar 14: 1 extra rep."

### Anchor, countdown and load graph (1.7)

The anchor is the competition date, else the target date. The dashboard counts down to it (days, weeks, the plan week, the race phase: build, race block, taper, race week, week after). The load graph draws the plan's own lifting and running minutes per week, deload weeks, taper weeks and the anchor week, from the current week to the anchor: 8 weeks at least, 24 at most, 12 with no anchor. Its totals (sessions, hours, deloads) are counted over those weeks.

---

## 8. Life around the plan

| Rule | Trigger | Action |
|---|---|---|
| Missed session | A planned day passes without a log | The week reshuffles onto free days. If it does not fit, the coach keeps each muscle group twice a week first (done sessions count, a full body counts for both), then the priority: lower, full A, full B, intervals, upper, long, lower B, upper B, easy, added runs (founder, 13 Dec 2026). A dropped session reads "No free day left this week." The coach never puts 2 sessions in one day; she can, when she chooses it (Edit, Do another session) |
| **Sign-up day** (1.3.1) | First week | The sign-up day always gets a session, even if it is not one of the member's days. Week 1 holds at most the weekly session count. Members come to train: A "rest day" on day 1 breaks momentum |
| **Short first week** (1.3.1) | Sign-up mid-week | Order: the first lifting session, an easy run, the second lifting session, then the rest. Sunday is checked against next Monday, so no muscle group lands 2 days in a row across the week change. When her days force a clash, the plan starts 2 or 3 days later, clean (cleanStart). Intervals come last. The app does not know the member's pace yet. Day 1 must not be a hard session |
| **This week is different** (1.8 beta 6, replaces the travel week) | The member picks a situation and dates in the button at the bottom of the Week screen: "This week" (today to Sunday) or chosen dates, 28 days at most | 4 situations, below. The plan goes back to normal on its own after the last day. Deloads, the taper and every other rule still apply on top |
| · No training | Dates set as "No training" | Sessions on those days move to free training days after the period in the same week (twice per muscle group first, then the priority, never 2 in a day), else they pause. A paused session is never missed: no "Missed" chip, no reshuffle onto a day off, no missed-session message. Coach messages stay quiet on those dates (race day and race eve excepted). The first session back, until one is logged, is lighter: loads at 90% and 1 fewer set, or a run 20% shorter, or intervals with 25% fewer reps. A comeback ramp (12+ days without a log), a deload week or race week already lighten it, so it does not stack |
| · Bodyweight only | Dates set as "Bodyweight only" | Lifting sessions use the bodyweight kit: push-ups, air squats, single-leg RDLs, pike push-ups, doorframe rows, prone pulls, reverse lunges, planks. A move with no bodyweight version leaves (main lifts never: the slot takes the closest move). Runs as planned |
| · Another gym | Dates set as "Another gym" and its equipment (Full gym, Home gym, Dumbbells only, Bodyweight) | Lifting sessions use that kit for those dates. Runs as planned |
| · Less time | Dates set as "Less time" | Lifting sessions keep the main lift and the next 2 moves; accessories and focus finishers go. Runs as planned |
| · Not in my gym, during a period | "Not in my gym" in a session of a Bodyweight or Another gym period | The swap holds for that period's sessions only. Her home plans and her Profile list stay the same |
| **Leave or undo a session** (1.8 beta 6) | Leaving mid-session, or a done session from Today or Plan | Every logged set saves as a draft. Leaving: "Resume later" (lime) keeps the draft and the session stays to do; "Finish now" logs the done sets; "Discard" drops them. A done session can be reopened to add sets (its date and check-in stay) or removed after a confirmation. The plan, next loads, fatigue score and coach messages recompute from the logs left. Same for runs |
| **Starting point** (1.8 beta 6) | First set of a weighted move with no weight history, once per move | A short coach sheet: pick a weight you can lift for every rep with 3 to 4 reps left, a concrete hint (empty bar, light dumbbells). After set 1 she taps reps left: 5 or more is Up, 3 or 4 is Keep, 2 or fewer is Down; the next sets move one step |
| **Edit a session** (1.8 beta 6) | "Edit session" on the session sheet of any session to come, from Today or Program's week | Swap a move (the in-workout ranking: same pattern, her kit, never a move marked "Not in my gym"), add one (3 sets at the end, the coach's usual range for its kind), remove one (main lifts can be swapped, never removed), change sets (1 to 8), reps or load, or move it to another day. The sets, reps and load screen shows her usual numbers (a build week, before any deload, taper, comeback or pain cut), and only the fields she changes are saved: the others stay with the coach (a new block's rep range, the next loads). Each change asks "Just this session" (that week only) or "All next ones" (every session of that type from that week on). The coach keeps the rest on her choice: a deload halves her sets (2 at least) and takes her load to 80%, the moves she added leave the deload week like the accessories, the taper takes the same share off, a comeback or a painful zone lightens her load, and once she logs the move in a build week, progression runs from her sets (a deload-week log never ends her pick). A day already taken: the 2 sessions trade days, or she keeps both. "Back to the coach's plan" clears her changes |
| · Heavy week line | A change that adds legs or upper body 2 days in a row (or intervals the day after legs, legs the day after the long run), 2 sessions on one day, more sessions than her training days, or 25% more lifting sets in the week | One blue line before she confirms. She decides; nothing is blocked. A week the coach built itself never shows it |
| **Weekly recap** (new) | Monday to Wednesday | Card with last week's sessions, km and sets, plus what changes this week and why. Closes in 1 tap |
| Session notes | Any adjustment | Shown on the session preview, the workout and the run brief |
| **Focus metrics** (1.4) | Member stars up to 2 metrics in Progress | Starred lift: goes first in every session that has it, +1 set. Starred move missing from the plan: 2 sets at the end of the first session of its body region. 5 km time: intervals +1 rep. Longer distances and zone 2 pace: long run (or easy run) +10% time. A starred run is the last session dropped in a busy week. Extra lifting capped at 10% of the week's sets (min 2). Paused on deload, comeback and race weeks. Shown before confirming, and as a note on each session |
| **Your numbers today** (1.4) | End of a session | Every followed metric the session moved, against the previous value |
| **Program line** (1.5) | Always: Today (under the greeting, tap for the full line), Plan (above the week), Profile and the first week | A name and one line built from the plan's own numbers (`program()` in plan.ts). Strength only: Strength foundation (beginners), Volume block, Strength block. Hybrid: Balanced hybrid, Strength first, Running first; then the race names: race block (2 to 8 weeks out, not for strength first), taper (1 week out), race week. A deload week keeps the name and shows the deload sets and run minutes. The week's events (early deload, comeback, race countdown, the week after a race, starred metrics) stay separate |
| **Session line** (1.5) | Session preview and today's session | One line per session: the main lift and its sets and reps, or the run's minutes in zone 2, the interval reps, the run-walk stage |
| **Session time** (1.8; real warm-up sets 17 Dec 2026) | Every lifting session | The time to set aside, start to finish: 10 min general warm-up, 75 s per warm-up set the session screen shows (warmupOf, with the work weights known at plan time: 2 to 5 for a full ramp, 1 lighter set before other loaded moves, none for bodyweight and timed moves; 3 per main lift, 2 for beginners, without a member), 40 s per working set (timed moves: their own seconds), the planned rest, 90 s to move to each exercise, 5 min cool-down. Rounded to 5 min. A 4 to 5 move session lands at 55 to 75 min, a beginner full body at 50 to 65 (an intermediate full A with a 120 kg squat: 65 min). Runs keep their planned time (warm-up and cool-down jogs included), nothing hidden added. The calorie target reads the same minutes |
| **Durations** (1.8) | Every screen | Under 1 hour "45 min"; from 1 hour "1h", "1h15", "2h30". Weekly totals round to 15 min ("About 3h45 a week"). Never decimal hours |
| **Goal change** (1.8) | Member changes priority, mode, days, competition or target in Profile | Shown first: what changes (sessions in and out, sessions that move day, run minutes now, the first week and from the date the full plan arrives, sets, weekly time). Starts today when nothing was trained this week and a training day is left, else next Monday: this week keeps its plan and the member's moves. Run minutes and hard sets rise 20% a week at most: a bigger jump ramps over 1 to 3 build weeks (a deload, taper, race or after-race week keeps its step's cap and uses no step) from the last trained week (when it waits for Monday, the larger of this week and last week; else the old plan), starting at half the new plan at least, as a comeback restarts running. A new change while a ramp still runs carries the ramp on from where it stands; a change that leaves the typical week the same keeps the record in force. Cuts: interval reps and run time scale together; sets come off accessories first, never below 2 a move. Decreases apply at once. A body goal changes no training |

---

## 9. What the member does

| Moment | Taps | Required |
|---|---|---|
| Before the session | Ready / Tired / Sore | Yes, 1 tap |
| Before the first session on a main lift (v1.6 members) | Heaviest recent set (kg and reps), or "I don't know" | Once per lift, 2 lifts per check-in at most |
| After the plan reveal (1.7) | Numbers guide: 1 set per lift family, then "How long can you run non-stop?" (30 min or more, 10 to 30 min, under 10 min, I don't know), then the 5 km time after "30 min or more". "I don't know" on every screen | Yes, once. 30 min or more: normal runs. 10 to 30 and under 10: run-walk from stage 1 (a later start stage needs Diogo). I don't know: normal runs by feel, no 5 km time |
| Each set | Tick, change weight or reps if needed | Yes |
| After each exercise | Effort (reps left) | Yes, 1 tap |
| After a run | Time, distance, effort, optional heart rate | Prefilled |
| End of session | "Any pain?" | Optional, default "No pain" |
| Sign-up | Priority, competition or target, body numbers for the calorie target (sex, age, height, weight, goal weight: stored on the phone only, never sent to support) | 1 question per screen |
| Anytime | Race date, This week is different, edit a session to come | Optional |

---

## 10. Not covered without AI

- Technique correction: the member watches the videos.
- Free-text questions ("my knee hurts going downhill").
- Rare cases: illness, pregnancy, injury rehab. The app advises a professional. Pregnancy ticked on the health screen: Today shows once "Training while pregnant. Check your plan with your midwife or doctor before you train." (17 Dec 2026).

---

## 11. To validate with Diogo

1. Priorities: runs per week and caps (section 1).
2. Two-miss rule, warm-up percentages, block rep ranges, accessory rotation (section 2).
3. Fatigue signals and threshold, deload v2 numbers (section 3).
4. Comeback percentages (section 4).
5. Pain limits and the movement-to-zone map (section 5).
6. Run volume table, 10% cap, run-walk stages (section 6).
7. Race block and taper numbers (section 7).
8. ATHX and DEKA rules (today: HYROX's), peaking for meets and shows (section 7).
9. Rules for Build muscle, Lose fat and Stay consistent targets (section 7).
10. The run-walk start stage for "10 to 30 min" non-stop, and the light start weights at every level (sections 2 and 9).
11. Session time parts (10 min warm-up, 75 s warm-up sets, 90 s changeovers, 5 min cool-down) and the goal-change ramp (20% a week, 3 weeks at most, half the new plan to start) (section 8).
12. This week is different: the first session back at 90% with 1 fewer set (runs 20% shorter), the bodyweight moves, "Less time" keeping 3 moves (section 8).
13. Edit a session: her sets read against the coach's (a deload halves them, the taper takes the same share), the heavy-week line at 25% more sets (section 8).

---

## 12. Where it lives

| Part | File |
|---|---|
| Coaching rules (comeback, fatigue, pain, run-walk, learned paces, race) | `src/engine/coach.ts` |
| Plan, priorities, blocks, weekly cap, race week, notes | `src/engine/plan.ts` |
| Load suggestions, warm-up, two-miss rule, start weights (`knownMax`, `maxesToAsk`) | `src/engine/progress.ts` |
| Program line, session line | `src/engine/plan.ts` (`program`, `sessionFocus`) |
| Start weight question (v1.6 members) | `src/ui/MaxAsk.tsx`, shown in the check-in sheet (`src/App.tsx`) |
| Numbers guide: steps, answers, gate (`guideSteps`, `needsSetup`, `liftAnswer`, `runAnswer`, `fiveKAnswer`, `guidePatch`) | `src/engine/guide.ts`, screen `src/screens/Guide.tsx` |
| Targets, anchor, countdown (`targetChoices`, `targetEffect`, `anchorOf`, `countdown`) | `src/engine/target.ts`; target focus in `src/engine/plan.ts` (`targetFocus`, `focusList`) |
| Load graph (`loadProjection`), level and graph rate (`inferExperience`, `rateLevel`) | `src/engine/onboarding.ts` |
| Readiness check-in | `src/engine/adapt.ts` |
| Session time (`strengthTime`, `strengthMinutes`), goal-change weeks and ramp (`planFor`, `rampCap`, `setCuts`, `runRamp`) | `src/engine/plan.ts` |
| Goal change: record and preview (`retarget`, `retargetPreview`, `rampOf`) | `src/engine/retarget.ts` |
| Duration format (`fmtDur`) | `src/engine/dates.ts` |
| This week is different: periods, kits, the first session back, the week line (`awayOn`, `awaySetup`, `awayProfile`, `backFrom`, `withAway`, `endAway`); applied in `weekPlan` and `reconcile`, quiet coach messages in `planNudges` | `src/engine/away.ts`; sheet `src/ui/AwaySheet.tsx` |
| Edit a session: her changes, the day moves, the heavy-week line (`editOf`, `applyEdit`, `applyDays`, `editPatch`, `editWarning`); applied in `weekPlan`, her load in `suggest` | `src/engine/edits.ts`; sheet `src/ui/EditSession.tsx` (opened from `src/screens/SessionPreview.tsx`) |
| Scenario tests (500) | `tests/coach.test.ts`, run `npm run test:coach` |

---

## References

- Bell L et al. Deloading practices of strength and physique coaches (interviews). Front Sports Act Living, 2022.
- Bell L et al. Deloading: a Delphi consensus of strength and physique coaches. Sports Med Open 9:87, 2023.
- Bosquet L et al. Effects of tapering on performance: a meta-analysis. Med Sci Sports Exerc 39(8), 2007.
- Bickel CS, Cross JM, Bamman MM. Exercise dosing to retain resistance training adaptations in young and older adults. Med Sci Sports Exerc, 2011.
- Coleman M et al. Gaining more from doing less? The effects of a one-week deload period during supervised resistance training. PeerJ, 2024.
- Foster C et al. A new approach to monitoring exercise training. J Strength Cond Res 15(1), 2001.
- Impellizzeri FM et al. Acute:chronic workload ratio: conceptual issues and fundamental pitfalls. Int J Sports Physiol Perform, 2020.
- Williams S et al. Better way to determine the acute:chronic workload ratio? Br J Sports Med, 2017.
- Fradkin AJ, Zazryn TR, Smoliga JM. Effects of warming-up on physical performance: a systematic review with meta-analysis. J Strength Cond Res, 2010.
- Kassiano W et al. Does varying resistance exercises promote superior muscle hypertrophy and strength gains? A systematic review. J Strength Cond Res, 2022.
- McConell GK et al. Reduced training volume and intensity in runners (10 trained runners). Int J Sports Med 14(1), 1993.
- Morán-Navarro R et al. Recovery after resistance training leading or not to failure. Eur J Appl Physiol, 2017.
- Mujika I, Padilla S. Detraining: loss of training-induced physiological and performance adaptations. Sports Med, 2000.
- Mujika I, Padilla S. Scientific bases for precompetition tapering strategies. Med Sci Sports Exerc, 2003.
- Nielsen RO et al. Excessive progression in weekly running distance and risk of running-related injuries. J Orthop Sports Phys Ther, 2014.
- Rogerson D, ..., Bell L. Deloading practices of competitive strength and physique athletes (survey, n = 246). Sports Med Open, 2024.
- Schumann M et al. Compatibility of concurrent aerobic and strength training for skeletal muscle size and function: an updated systematic review and meta-analysis. Sports Med, 2022.
- Barnes KR et al. Effects of different uphill interval-training programs on running economy and performance. Int J Sports Physiol Perform 8:639, 2013.
- Buist I et al. No effect of a graded training program on the number of running-related injuries in novice runners. Am J Sports Med 36:33, 2008.
- Frandsen JSB et al. How much running is too much? Single-session spikes and running-related injuries (5,200 runners). Br J Sports Med, 2025.
- Helgerud J et al. Aerobic high-intensity intervals improve VO2max more than moderate training. Med Sci Sports Exerc 39:665, 2007.
- Rosenblat MA et al. Which training intensity distribution intervention will produce the greatest improvements? Sports Med 55:655, 2025.
- Seiler S. What is best practice for training intensity and duration distribution in endurance athletes? Int J Sports Physiol Perform, 2010.
- Silbernagel KG et al. Continued sports activity, using a pain-monitoring model, during rehabilitation in patients with Achilles tendinopathy. Am J Sports Med, 2007.
- Spiering BA et al. Maintaining physical performance: the minimal dose of exercise needed to preserve endurance and strength over time. J Strength Cond Res, 2021.
- Travis SK et al. Tapering and peaking maximal strength (narrative review). Sports 8:125, 2020.
- Wang Z et al. Tapering in endurance athletes: a meta-analysis. PLoS One 18(5):e0282838, 2023.
- Williams TD et al. Comparison of periodized and non-periodized resistance training on maximal strength: a meta-analysis. Sports Med, 2017.
- Wilson JM et al. Concurrent training: a meta-analysis examining interference of aerobic and resistance exercises. J Strength Cond Res, 2012.

## Changelog

- **1.8 beta 27 (19 Dec 2026)**: coherence audit over 12 member types and 24 weeks (scripts/coaching-audit.ts). Deload when needed: week 4 of a block is a deload only after a signal in the 2 weeks before it (2 tired or sore days, a lift down 2 sessions in a row, the same weight 1 RPE harder), else after 8 weeks of building at most; race weeks count as the deload; the target week is a deload; from 60 and in pregnancy every 4th week stays. A new rep range counts the reps in reserve and never starts under the last load in that range (the max allowing 1 rep left): no more lost block gains. Beginners: main lifts go up each week in the first 12 weeks while every set is done at RPE 8 or less. Running: the deload interval session never runs longer than the build week's; an added run never starts in a deload week. Responder audit (scripts/coaching-responders.ts: fast, normal, slow, slump members): an easy session (RPE 6.5 or less, or the top of the range at RPE 7 or less) jumps the load to 2 reps left at the bottom of the range, 10% at most; a barbell under 67.5 kg climbs 2.5 kg at a time from RPE 7.5; deload signals ignore 1 bad day (3% drop in all) and the extra rep at the same weight. Quality paces follow training from the last 5K time: 1.5% faster per 2 sessions at 6.5/10 or easier, cumulative, back 1.5% after a maximal one, 6% at most until a new 5K (the 1.5% used to reset after any normal session).
- **1.8 beta 26 (18 Dec 2026)**: 2 texts fixed. A held move now says why in the plan's words: "Legs yesterday too" after a leg day, "Race soon" in race week and the week before; "you said you feel off today" stays for a check-in only. The goal date, the first milestone, the Weight plan line and the goal editors' estimate count the big days without a cut (2 big days: about 7/5 as long).
- **1.8 beta 25 (18 Dec 2026)**: founder-validated critical pass. Pain: only a session that loads the zone clears it, then 7 lighter days (runs -15%, 25% fewer interval reps, moves at 90%); the pain cut is 80% of the last pain-free load, never stacked, never under the start weight, and climbs back 90% then 100%; the same pain within 14 days of clearing shows the physio banner. Pregnancy: effort 7/10, controlled intervals, no jumps or burpees, weekly running holds; breastfeeding with a baby under 12 weeks restarts running with run-walk; from 60, running grows 5% a week. Planned deload: half the sets, same weights, 3 reps left (80% loads only for a deload brought forward by fatigue); fatigue signals count 1 per day, on 2 days at least; a late early deload keeps next week's planned one; "Still tired" (4 tired or sore check-ins in 2 weeks) gives 7 easy days and the letter's sleep line; "Sick" check-in: fever rests and pauses the plan, above the neck gives 30 easy min, then easy days; comeback ramp from 7 full days off. Running: 4 bridge weeks after run-walk; recovery after a race by distance (marathon: 3 days without legs, 2 weeks without quality); an easy run comes right after the lift; back-to-back leg days lighten day 2; 2 days a week with a race adds a 20 min easy run after each full body. Warm-up: 3 min easy cardio and 1 drill per joint; hybrid plans add single-leg calf raises and a 2-set jump primer. Fuel: no cut on a day with 90 min of running or 2 sessions.
- **1.8 beta 24 (18 Dec 2026)**: 5K and 10K quality runs train what the race needs. Block 1 builds the engine: threshold, 4 × 4 min, hills. Block 2 is race-specific: 1 km reps at 5K pace or 2 km reps at 10K pace. The sub-threshold run leaves these 2 goals (it sits near half pace).
- **1.8 beta 23 (17 Dec 2026)**: the step back after 2 missed sessions is −5%, one load step at least. Before, rounding cancelled it on small loads (a 40 kg squat stayed at 40 with a "Step back" tag). On the empty bar the weight holds. Strength and safety gaps closed: body-weight moves read pain (20% fewer reps), the check-in and effort, and cap at the top of the range; pull-ups and dips take a belt there for every member with a belt, and step back one plate after 2 missed sessions; a comeback with a painful zone takes the lighter load; the first set of a protected or held move says why; a tap on a move's tag opens the reason; one swap path in both workout views; run-walk with a painful knee, ankle or hip runs 30% fewer repeats; pregnancy ticked shows a one-time training notice on Today. Running, race and week gaps closed (1.8 beta 23): the added-run offer counts her coach-built runs (2 runs get a 3rd) and never goes to beginners; load growth is fully invisible; 80/20 reads the real minutes of every run; a 1h15 long run on a tired day reads 56 min, not 56h15; the race long-run cap only bounds the bonus; a strength-first member adding a race in Profile or Progress is asked how much it matters; race dates from tomorrow to 365 days everywhere; coach messages name the race ("your 15K"); run + stations counts as hard time; a missed day keeps each muscle group twice a week first (both full bodies before the runs); the short first week starts with a lifting session; a dropped session says "No free day left this week"; session time counts the real warm-up sets.
- **1.8 beta 22 (17 Dec 2026)**: a lighter set before every move, always, including the first time on a move (empty bar or light weight); the lighter set is lighter in weight, same reps. Warm-up screen reads Warm-up, the sets, then the work sets in one line. Numbers guide: no line under the answers.
- **1.8 beta 21 (16 Dec 2026)**: longer runs for members already running 300 min a week (90 min easy, 120 min long), and "Runs a week" in Profile to add or remove the 4th and 5th runs by hand.
- **1.8 beta 20 (16 Dec 2026)**: added runs, asked first. Once the runs are at their longest, Today offers a 4th, then a 5th easy run; a no is asked again 6 weeks later, never after 2. Load growth now spreads over the runs that can still grow.
- **1.8 beta 19 (16 Dec 2026)**: training load. Each logged session counts effort x minutes; the week follows the member's last 4 weeks plus 10%, 24 points at most. Runs grow with no note when her history allows, shorten with a note when it does not.
- **1.8 beta 18 (16 Dec 2026)**: strength first with a race. Sign-up asks "How much does this race matter?" on its own screen: I want to finish it (easy run grows for the race, leg moves 1 set lighter 4 to 2 weeks out) or it's my main goal (balanced plan). Recovery budget follows the member's own priority: 4 days is 10, running first 11.
- **1.8 beta 17 (16 Dec 2026)**: running coaching v2. One quality run every week, picked and rotated by race goal (5K, 10K, half, marathon, HYROX, no race); hard running 20% of run time at most, counted in time; paces from the 5K by session type; running first on 4 days gets a quality run; new guide question on weekly km sets the starting volume; weekly cap 20% under 10 km a week, 10% above, reading the whole week; a single run never 10% over the longest of the last 30 days. Beginners run easy with strides in block 1.

- **1.8 beta 13 (10 Dec 2026)**: HYROX run + stations. In the last 8 weeks before a dated HYROX race, the hard-week intervals become runs at race pace with a station after each; stations need no sled or SkiErg and follow the member's kit. New coach message situation for that day (3 variants).
- **1.8 beta 14 (13 Dec 2026)**: founder rules: every muscle group twice a week (hybrid splits use full A and full B), never the same muscle group 2 days in a row, 4-week maintenance phase (1 full body a week) before a dated race for running first, clean start when the sign-up week would force a clash, estimated max from reps and reps in reserve (Forge).
- **1.8 beta 12 (9 Dec 2026)**: plan rules aligned with the letters. 4-week blocks: every 4th week is the deload; a member from before keeps the 5-week block in progress, then switches; targets of 8, 12 or 16 weeks (default 12). 4 runs out of 5 easy: intervals on block weeks 2 and 4, an easy run with 4 strides on weeks 1 and 3. 48 h between heavy legs and intervals, both ways: the coach places them apart, else the intervals become an easy run of 30 min at most. Same day: run first and lift 6 h later, or lift first when strength leads.
- **1.8 beta 11 (6 Dec 2026)**: each unit on its own: onboarding keeps Metric or Imperial and adds the height, weight, loads and runs units one by one (a UK member keeps ft in, kg and km); a small unit chip next to every typed value switches that unit app-wide; switched mid-workout or mid-run, the coach copy follows the new unit; a typed best lift converts exactly on a switch (100 kg reads 220.5 lb).
- **1.8 beta 10 (6 Dec 2026)**: old members who picked lb body weight get lb loads and miles once, with one dismissible notice on Today; "5 km time" and "10 km time" metrics renamed "5K time", "10K time"; lb dumbbells on US racks (2.5 lb steps up to 15 lb, then 5 lb).
- **1.8 imperial pass (6 Dec 2026)**: every number in her units (cm or ft in, kg or lb, kg or lb loads, km or mi), storage stays metric; lb loads on real US plates; estimated maxes in whole lb; paces per mile; race names 5K, 10K, Half marathon, Marathon.
- **1.8 beta 6 (5 Dec 2026)**: "This week is different" replaces the travel week: No training (plan pauses, nothing missed, quiet messages, lighter first session back), Bodyweight only, Another gym, Less time, for this week or chosen dates, back to normal on its own. Deload v2: half the sets, loads at 80% (never under the empty bar), 4 reps left, accessories out; runs 35% shorter (25% under 150 min a week), intervals as 400 m reps at 5 km pace; an early deload runs 40% shorter and easy only, then 10% under plan for 1 week; run-walk 25% fewer repeats; no calendar deload on the taper week, race week or week after; progression ignores deload-week sets. Edit a session from Today or Program: swap, add or remove a move, sets, reps or load, another day, for this session or all next ones; deloads, the taper and progression keep working on her choice; one line when the week gets heavy. "Build your own" one tap from Plan. Leave a session as a draft, reopen or remove a done one; the starting-point sheet for a first weight.
- **1.8 (Dec 2026)**: realistic session time (warm-up, warm-up sets, changeovers, cool-down); durations read "2h30"; goal changes start next Monday once the week is trained, show what changes first, and ramp run minutes and hard sets 20% a week at most.

- **1.7 (4 Dec 2026)**: numbers guide after the reveal, asked once, with "I don't know" on every screen and a hard gate before session 1; light start for "I don't know" at every level; level from the coaching answer alone, guide lifts refine the graph's rate only; dumbbell to dumbbell start weights; race kinds ATHX, DEKA FIT, DEKA MILE, DEKA STRONG (trained like HYROX), powerlifting, streetlifting, physique (countdown only), "No date yet"; targets of 8, 12 or 16 weeks ending on a deload, through the focus rules; countdown and load graph to the competition or target date.

- **1.5 (4 Dec 2026)**: each program shows its name and one line with its numbers (Today, Plan); one line per session; start weights from the member's heaviest recent set, asked once per main lift in the check-in; deload texts name the weight shown; block notes give the session's real rep range (6 to 8, not 6 to 10); the glossary underlines only "your focus".
- **1.4 (4 Dec 2026)**: focus metrics, metric changes on the session summary, training-day reminders, backup file, glossary, session history and performance explorer.
- **1.3.1 (4 Dec 2026)**: session on the sign-up day, gentle short first week, beginner start weights, strength-only notes never mention running.
- **1.3 (3 Dec 2026)**: priority and race, comeback, early deload, pain, weekly run cap, learned paces, interval tuning, run-walk, warm-up sets, two-miss rule, block periodization, accessory rotation, accessories, travel week, weekly recap.
- **1.2**: heart-rate zones, readiness check-in, custom progress metrics.
- **1.1**: progression, deload, missed-session reshuffle, scheduling rules.
