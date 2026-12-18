# Hybridman nutrition targets: what the app suggests, and why

Version 1.3, 17 December 2026 (1.1 adds section 8, App wiring; 1.2 adds R15, a weight class for a meet; 1.3 moves every screen to the Fuel tab and matches R8, R13 and R14 to the code). Owner: product team. To validate: Diogo.

**tl;dr** The app shows one daily calorie target and one protein target, on the Fuel tab. The member can log her meals there too (section 9): logging never moves the target. The number comes from the member's body, the week's planned sessions and the goal. Safety rules run first and can switch the cut off. Every number below is our suggestion until Diogo validates it. Each number has a source, or is marked UNSOURCED. Code: `src/engine/nutrition.ts`, app glue in `src/engine/fuel.ts`. Tests: `npm run test:nutrition` (`tests/nutrition.test.ts`, 152 tests, `tests/fuel.test.ts`, 136 tests, `tests/food.test.ts`, 67 tests, `tests/meal.test.ts`, 49 tests).

---

## 0. Principles

1. **Safety rules run before any math.** Age, health answers, BMI and the under-fueling check-in can switch the cut off. They never switch it on.
2. **One number a day, the same every day of the week.** Body weight follows the average energy balance over weeks, not single days (Hall 2011).
3. **Fuel the training first.** A cut never goes under the energy the training needs (IOC REDs 2023).
4. **Slow and steady.** Lose 0.5% of body weight a week at most. Gain 0.25 to 0.5% a week.
5. **The number is an estimate, and says so.** Formulas miss real needs by about 11% (Bajunaid 2025). The app shows a likely range, then lets weigh-ins correct it.
6. **Every number explains itself** with the member's own numbers, one tap away.
7. **No harm by design.** No red or green, no streaks, no badges on calories or weight, no "calories burned" (Eikey 2021, Levinson 2017).
8. **Data stays on the phone.** Body data is health data under GDPR.

---

## 1. How the number is built

1. **Gates** (R1, exclusions): who gets a calorie number, a goal and protein.
2. **Resting burn** (R2): from sex, age, height and weight.
3. **Daily life** (R3): resting burn times an activity factor.
4. **Training** (R4, R5): what each planned session burns above daily life, spread over 7 days.
5. **Maintenance** (R6): daily life plus training, plus the weigh-in correction. A big training day has no cut (18 Dec 2026).
6. **Direction and pace** (R7 to R9): lose, maintain or gain, and how fast.
7. **Floors** (R10): a cut never goes under them.
8. **Protein** (R11).
9. **Rounding and copy** (R12).
10. **Weigh-in loop** (R13) and **under-fueling check-in** (R14).
11. **Weight class for a meet** (R15): an optional pace that lands on the class weight by a strength meet.

---

## 2. Rules

### R1. Gates

| Gate | Effect | Source |
|---|---|---|
| Under 18 | No calorie number, no goal weight, no weigh-in log. Protein only, after the health screen. Line: "You're still growing, so your plan fuels training and growth." | AAP 2016 advises against dieting in teens. The NIH planner is for adults. Mifflin was derived in ages 19 to 78, ten Haaf in 18 to 35 |
| Current BMI under 20 (under 70 y) or 22 (70 y and older) | No cut. Maintain or gain only | GLIM 2019 low-BMI criterion (we changed 18.5 to 20 after review) |
| Goal under BMI 20 (or 22) | Goal refused. The member stays at maintenance and types a new goal. No minimum is offered as a one-tap choice | GLIM 2019. No tappable minimum: our design choice (UNSOURCED) |
| Cut reaches the goal or the BMI floor | The cut stops, maintenance | NIH Body Weight Planner switches to maintenance after the goal |

Age is worked out from the birth month and year. Without the day, the birthday counts once the birth month is over, so the under-18 gate errs on the safe side (UNSOURCED).

Sources: https://www.who.int/data/gho/data/themes/topics/topic-details/GHO/body-mass-index · https://pmc.ncbi.nlm.nih.gov/articles/PMC6438340/ · https://www.niddk.nih.gov/bwp · https://pubmed.ncbi.nlm.nih.gov/2305711/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC4183531/ · https://renaissance.stonybrookmedicine.edu/sites/default/files/Preventing%20Obesity%20and%20Eathing%20Disorders%202016.pdf · https://doi.org/10.1136/bjsports-2023-106994

### R2. Resting burn (RMR)

- **Intermediate and advanced: ten Haaf** (built in athletes). RMR = 11.936 x kg + 587.7 x height_m - 8.129 x age + 191.027 x (1 if male) + 29.279.
- **Beginners: Mifflin-St Jeor.** RMR = 10 x kg + 6.25 x cm - 5 x age + 5 (male) or - 161 (female).
- **"Show me both":** the average of the male and female results. v1.8: onboarding asks Male or Female only; saves with `both` keep this rule.
- **Weight:** the trend weight when a weigh-in exists in the last 14 days. Otherwise a predicted weight (see R13). Recomputed every Monday.

Why: in a meta-analysis of 29 studies and 1,430 athletes, ten Haaf put 80.2% of athletes within 10% of measured RMR, Mifflin 52.2% (O'Neill 2023). Mifflin is the most reliable equation in general adults (Frankenfield 2005). UNSOURCED: beginners on Mifflin, ten Haaf past age 35, the average for "both" (the Academy of Nutrition and Dietetics supports showing both values for members on hormone therapy).

Sources: https://pmc.ncbi.nlm.nih.gov/articles/PMC10687135/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC4183531/ · https://pubmed.ncbi.nlm.nih.gov/2305711/ · https://pubmed.ncbi.nlm.nih.gov/15883556/ · https://pubmed.ncbi.nlm.nih.gov/12963943/ · https://pubmed.ncbi.nlm.nih.gov/28682934/ · https://www.eatright.org/health/wellness/healthful-habits/how-to-approach-sex-specific-nutrition-recommendations-for-transgender-people

### R3. Daily life

- Daily life = RMR x activity factor. Factor = **1.4 with ten Haaf, 1.5 with Mifflin**. No extra 10% for digestion: the factor already holds it.
- **Settings, "Outside training, I'm mostly":** sitting (default, +0), on my feet part of the day (+0.15), on my feet most of the day (+0.3). Added after review. The steps stay inside the FAO bands (sedentary 1.40 to 1.69, active 1.70 to 1.99). The step sizes are UNSOURCED.

Why: FAO/WHO/UNU 2001 defines the activity factor as total expenditure over BMR. NASEM 2023's "inactive" band covers basal burn, digestion and minimal activity. 1.4 and 1.5 are a DERIVED calibration: within 4% of the NASEM 2023 "inactive" equations in all 4 examples.

Sources: https://www.fao.org/4/Y5686e/y5686e07.htm · https://www.nationalacademies.org/read/26818/chapter/9 · https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html · https://pmc.ncbi.nlm.nih.gov/articles/PMC524030/

### R4. Training add-on

Only what each session burns **above** daily life for the same time is added. The app reads the week's sessions from the plan engine, as planned on Monday.

| Session | Add-on (kcal) |
|---|---|
| Legs and full body (lower, lower B, full A, full B) | (5.0 - factor) x kg x hours |
| Upper body (upper, upper B) | (3.5 - factor) x kg x hours |
| Run | kg x km - (factor - 1) x kg x hours. The km include warm-up, recovery and cool-down jogs |
| Run-walk | kg x (jog km + 0.6 x walk km) - (factor - 1) x kg x hours. Jog km = jog seconds / 450, walk km = other seconds / 750 (the engine's own split) |

- Gross session cost (for the floor, R10) = add-on + factor x kg x hours.
- No afterburn bonus, no watch calories, no compensation discount. The weigh-in loop corrects.
- **Dropped or moved sessions never lower the number** (after review). The app stores the Monday reading and keeps it until the next Monday. A weight or goal change can still update it mid-week. A plan change she makes re-reads the week at once (section 8, R4 row): a planned week off ("This week is different") can lower it, a missed session never does.
- Hills are ignored: the plan has no elevation.

Why: Compendium 2024 gives 1 MET as about 1 kcal per kg per hour, 5.0 METs for squats and deadlifts (02052), 3.5 for multiple exercises at 8 to 15 reps (02054). The ACSM running equation gives about 1.0 kcal per kg per km, so pace barely matters (di Prampero 2005 measured 0.91). Walking gives 0.56 to 0.63 (DERIVED). Afterburn is only 6 to 15% of the exercise cost (LaForgia 2006). Wrist estimates vary widely (O'Driscoll 2020). Mapping session types to METs is UNSOURCED.

Sources: https://pmc.ncbi.nlm.nih.gov/articles/PMC10818145/ · https://pacompendium.com/conditioning-exercise · https://pacompendium.com/running/ · https://pacompendium.com/walking/ · https://www.depts.ttu.edu/ksm/_documents/grad/acsm_comps/6c-23-2013_HFI_Metabolic_Calculations.pdf · https://pubmed.ncbi.nlm.nih.gov/16000549/ · https://pubmed.ncbi.nlm.nih.gov/15570150/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC4388468/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC5524349/ · https://pubmed.ncbi.nlm.nih.gov/17101527/ · https://pubmed.ncbi.nlm.nih.gov/34453886/ · https://pubmed.ncbi.nlm.nih.gov/30194221/

### R5. Race day

- Race week: the plan already drops the sessions on and around race day. The race is added as one session.
- **Running races:** kg x race km - (factor - 1) x kg x race hours. Race time = race km at the member's easy pace (5 km pace x 1.27, or 6:30 per km without a 5 km time). The baseline correction was added after review: it is worth over 20 kcal a day in a marathon. The race pace choice is UNSOURCED.
- **HYROX:** kg x 8 km - (factor - 1) x kg x run hours + (7.5 - factor) x kg x 0.55 h of stations.
- **ATHX and DEKA:** the same station proxy with the event's own running: DEKA FIT 5 km (10 x 500 m), DEKA MILE 1.6 km (10 x 160 m), DEKA STRONG none. ATHX uses the HYROX 8 km (UNSOURCED).
- Hybrid race days carry the label "rough estimate".
- Strength meets and physique shows: no race math.

Why: Brandt 2025, the first HYROX study (11 recreational athletes): median 86.5 min, 51.2 min of running over 8 km, 32.8 min of stations. Energy was not measured. Compendium 02040 (vigorous kettlebell circuit, 7.5 METs) is a proxy.

Sources: https://pmc.ncbi.nlm.nih.gov/articles/PMC11994925/ · https://pacompendium.com/conditioning-exercise · https://es.spartan.com/en/deka/fit · https://au.spartan.com/en/deka/mile · https://ca.spartan.com/en/deka/competition-formats

### R6. Maintenance: one number for the whole week, no cut on big days

- Maintenance = daily life + (the week's add-ons) / 7 + weigh-in correction.
- Recomputed every Monday, and when weight, goal or plan changes. Deload, taper and race weeks move it on their own.
- Sign-up week (week 0): week 1's sessions.
- Big days: 90 min or more of planned running that day (UNSOURCED threshold), or 2 sessions on one day. They get a fueling tip.
- **18 Dec 2026 (founder decision): no cut on a big day.** In a cut, a big day's target is maintenance (the week's number above, from the loads frozen on Monday): no deficit that day. Other days keep the usual cut; nothing is moved to them. The screen still shows one number, today's. Floors and exclusions are unchanged. The expected weekly loss counts the cut days only (cut x days without a big day / 7), so the weigh-in loop does not push the gap onto the other days. Maintain and gain members see no change.
- Copy on a big day: "Big training day: no cut today, you eat at maintenance to fuel it." Tip in a cut: "{Day}, {1h45 run | 2 sessions}: eat a carb-rich snack before and refuel after. No cut that day: you eat at maintenance." Without a cut the tip ends "Your daily number stays the same."
- Goal date, milestone, the Weight plan line, the Goals projection, the meet check and the goal editors' estimate (18 Dec 2026): a cut week loses cut x (7 - big days) / 7, with this week's big days carried forward. 2 big days make the goal about 7/5 as far. A gain is unchanged.

Why: body weight follows the average balance over weeks (Hall 2011). Simple rules keep people going: perceived complexity was the strongest predictor of quitting (Mata 2010). Recomputing from the new weight tracks the drop in expenditure as weight falls (Hall and Chow 2011, DERIVED). Fuel for the work required (ACSM/AND/DC 2016, Impey 2018).

Sources: https://pubmed.ncbi.nlm.nih.gov/21872751/ · https://pubmed.ncbi.nlm.nih.gov/19751781/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC3127505/ · https://www.dietitians.ca/DietitiansOfCanada/media/Documents/Resources/noap-position-paper.pdf · https://doi.org/10.1007/s40279-018-0867-7

### R7. Goal direction

- Picked from the weight on the day the goal is entered. Within 2% of body weight: maintain (recomposition). Below: lose. Above: gain.
- The mode holds until the trend or predicted weight crosses the goal, then switches to maintain.
- v1.8: the goal starts with a choice, Lose fat / Build muscle / Maintain my weight. "Maintain my weight" stores no goal (maintain, as "No weight goal, just fuel my training" did). Lose opens the dial under today's weight, Gain over it (20 kg at most). The BMI-floor refusal is unchanged.
- 17 Dec 2026: one goal editor for Profile and the Fuel tab (`BodyGoal` in `src/ui/GoalSheet.tsx`), with the onboarding's checks: the BMI-floor refusal, 20 kg of gain at most, the 2% band ("Within 2% of today: you eat at maintenance."), the meet switch (R15), a first goal 5% away.

Why: trained people can gain muscle and lose fat at once near maintenance (Barakat 2020). The 2% band and the hold-until-crossed logic are UNSOURCED.

Sources: https://doi.org/10.1519/SSC.0000000000000584 · https://www.niddk.nih.gov/bwp

### R8. Loss pace and race windows

- Cut = 0.5% of body weight a week x 1,100 kcal (7,700 kcal per kg / 7 days), kept **between 250 and 500 kcal a day**.
- **No weigh-in feedback** (log off, or no weight in the last 14 days): the cut stays at 250 kcal a day (added after review).
- **21-day rule** (review L4, founder OK 2026-12-05): in the app, weekly weigh-ins count as feedback, and so allow a cut up to 500 kcal, only once the fast-loss check can actually fire: the weekly path is eligible (1 or more weigh-ins in each of the last 6 weeks) or a usable weight (weigh-in, check-in or Profile weight) sits at least 21 days before the latest one, within the last 56 days. The code tests only the 21-day span: the weekly path always holds weights 29 or more days apart (one 35 to 41 days back, one in the last 7 days), so it is covered. The first weigh-in keeps the 250 cap, with the line "We keep the cut small until your weigh-ins cover 3 weeks." (`NutritionState.feedbackSpan`, set by `fuelState`). When the latest weight is stale, the predicted weight assumes the lifted cut only if the span was met at that weigh-in. 
- **Race block** (8 to 2 weeks out, balanced and running first; changed from 10 after review to match the plan's race block): 5 km, 10 km and hybrid races get a fixed 250 kcal cut. **Half marathon and marathon: no cut** (added after review).
- **Taper, race week and the week after: no cut.**
- Strength first keeps the normal cut until the taper.
- Goal more than 10% below the start weight: a first milestone at 90% of the start weight.
- Goal date: the weight is stepped forward week by week at the pace she really gets, then shown as a month. Weigh-in feedback as the cut has it now: none (250 kcal all the way), the 21-day wait (250 kcal for the weeks left of it, then the full cut), or counting (the full cut).
- **Goal screens' estimate** (17 Dec 2026, `goalEstimate`, `goalEstimateLine`): the same stepping. Onboarding assumes a new member: 250 kcal for 3 weeks, then the full cut, if she turns weigh-ins on ("About 16 weeks: 0.2 kg a week for 3 weeks, then 0.4 kg."). The Profile and Fuel goal editors use her own weigh-in feedback; with weigh-ins off: "About 27 weeks at 0.2 kg a week. Daily weigh-ins allow up to 0.4 kg."

Why: in elite athletes, 0.7% a week kept and gained lean mass, 1.4% did not (Garthe 2011). Slower loss preserves more muscle (Helms 2014, Roberts 2020). ACSM/AND/DC 2016: under 1% a week, cut 250 to 500 kcal a day, lose weight in the base phase, well before competition. Deficits near 500 blocked lean-mass gains (Murphy and Koehler 2022). A 2-week taper works (Bosquet 2007). First goal 5 to 10% (AHA/ACC/TOS 2013). 7,700 kcal per kg overstates early loss (Hall 2008): the loop corrects. UNSOURCED: the 8-week window, the fixed 250 in the block, the week after, the 250 cap without feedback.

Sources: https://doi.org/10.1123/ijsnem.21.2.97 · https://doi.org/10.1186/1550-2783-11-20 · https://doi.org/10.2478/hukin-2019-0096 · https://www.dietitians.ca/DietitiansOfCanada/media/Documents/Resources/noap-position-paper.pdf · https://doi.org/10.1111/sms.14075 · https://doi.org/10.1249/mss.0b013e31806010e0 · https://pubmed.ncbi.nlm.nih.gov/15487904/ · https://doi.org/10.1161/01.cir.0000437739.71477.ee · https://pubmed.ncbi.nlm.nih.gov/17848938/ · https://doi.org/10.1123/ijsnem.2017-0312

### R9. Gain pace

- Surplus = rate x kg x 1,100, **capped at 480 kcal a day**. Rate per week: 0.5% (beginner), 0.35% (intermediate), 0.25% (advanced).
- No surplus in the taper, race week and the week after.
- The goal screens' estimate and the Fuel goal line ("at the right one") use this pace for her level (`goalPace`), never a fixed 0.25%.

Why: gain 0.25 to 0.5% a week, advanced lifters at the low end (Iraki 2019). Faster gain mostly added fat, not strength (Helms 2023). Start at 360 to 480 kcal and monitor (Slater 2019). Mapping the 3 levels onto these points is our choice inside the sourced ranges.

Sources: https://doi.org/10.3390/sports7070154 · https://doi.org/10.1186/s40798-023-00651-y · https://doi.org/10.3389/fnut.2019.00131 · https://doi.org/10.1080/17461391.2011.643923

### R10. Floors

A floor only limits a cut. It never pushes the target above maintenance, except after a negative weigh-in correction (see below).

- Floor = the highest of:
  - **Absolute:** 1,200 kcal (female formula), 1,500 (male formula or "both").
  - **Energy availability:** 30 kcal per kg of fat-free mass + the week's gross session cost / 7.
  - **Fuel:** (4 x protein g + 4 x 3 g/kg carbs) / 0.8, so fat stays at 20% or more.
- Fat-free mass: body fat from Deurenberg (1.20 x BMI + 0.23 x age - 10.8 x male - 5.4), **minus 2 standard errors (8.2 points)**, at least 5%. "Both" uses the male term. An optional "Body fat %, if you know it" can only raise fat-free mass. (2 standard errors and the field were added after review: BMI reads muscle as fat, which lowered the floor for lean lifters.)
- If the target falls under the floor, the cut shrinks. Under 250 kcal of cut left: maintenance.
- A negative weigh-in correction never takes the target under the floor, in any mode (added after review).
- The floor is never shown to the member.

Why: energy availability at or under 30 kcal per kg of fat-free mass carries health risk; the male threshold seems lower, so 30 for everyone is conservative (IOC REDs 2023). Fat under 20% of energy is discouraged; light training needs 3 to 5 g/kg of carbs (ACSM/AND/DC 2016). Weight-loss diets of 1,200 to 1,500 kcal (women) and 1,500 to 1,800 (men) (AHA/ACC/TOS 2013). Deurenberg 1991 (n = 1,229, standard error 4.1% fat). UNSOURCED: gross session cost, the weekly average, 2 standard errors, the 5% clamp.

Sources: https://doi.org/10.1136/bjsports-2023-106994 · https://www.dietitians.ca/DietitiansOfCanada/media/Documents/Resources/noap-position-paper.pdf · https://doi.org/10.1161/01.cir.0000437739.71477.ee · https://www.niddk.nih.gov/bwp · https://pubmed.ncbi.nlm.nih.gov/2043597/

### R11. Protein

- Reference weight = the lower of body weight and 30 x height_m² (fat above BMI 30 left out).
- **2.2 g/kg during a cut, 1.8 g/kg otherwise.** Rounded to 5 g. Runners get the same as lifters.
- Range in the why sheet: 1.8 to 2.4 g/kg (cut) or 1.6 to 2.2 g/kg.

Why: muscle gains plateau at 1.62 g/kg, up to 2.2 may be prudent (Morton 2018, 49 trials). Endurance athletes need about 1.65 to 1.83 g/kg (Kato 2016). 1.4 to 2.0 g/kg for most exercising people, more in a cut (ISSN 2017). 1.6 to 2.4 g/kg when losing weight (Hector and Phillips 2018; Longland 2016). Cap body weight at BMI 30 (Weijs 2024, clinical data: extrapolated here).

Sources: https://doi.org/10.1136/bjsports-2017-097608 · https://doi.org/10.1371/journal.pone.0157406 · https://doi.org/10.1186/s12970-017-0177-8 · https://doi.org/10.1123/ijsnem.2017-0273 · https://doi.org/10.3945/ajcn.115.119339 · https://doi.org/10.1097/MCO.0000000000001087

### R12. Rounding and display

- Headline: "about" one number, rounded to 50 (UNSOURCED; RP Diet Coach rounds to 100). In a cut, never under the floor rounded up to 50.
- **Maintain and gain:** likely range 85% to 115% of the target (widened from 10% after review).
- **Cut: nothing under the headline is ever shown.** Only "Your real need may be up to {top}: eat more on hungry or heavy days." (after review: a low end read as an allowed minimum).
- After the weigh-in loop has run: "Based on your weigh-ins", no range.
- **On Fuel** (17 Dec 2026): under the bars of the Today card, "Target ≈ {number} kcal." then the range line. Tapping it opens "Why this number": the range line, the situation line, the protein rate, the split with her numbers, the tips. Protein only: "Target: {g} g of protein a day."
- Parts are rounded first so they add up: maintenance shown = (daily life + training) rounded + correction rounded.
- Pace shown = shown cut / 1,100, to 0.1 kg.
- Settings "Show my calorie number" off: protein and tips only.
- Never shown: watch "calories burned", calories per session, red or green, streaks or badges on calories or weight, daily weigh-in reminders.

Why: even the best athlete equation misses 1 athlete in 5 by more than 10% (O'Neill 2023). The best equation from 6,497 measurements misses total expenditure by 11.2% on average (Bajunaid 2025), so a 15% band holds about 71% of members (DERIVED). A numeric range costs little trust (van der Bles 2020). People drop an algorithm after seeing it err, so saying the number will move protects trust (Dietvorst 2015). Red numbers, streaks and a focus on calories burned harmed users with eating disorders (Eikey 2021, Levinson 2017, Moody 2025).

Sources: https://pmc.ncbi.nlm.nih.gov/articles/PMC10687135/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC11772230/ · https://pubmed.ncbi.nlm.nih.gov/32205438/ · https://pubmed.ncbi.nlm.nih.gov/25401381/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC8485346/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC5700836/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC12547374/ · https://docs.rpstrength.com/docs/diet-coach-app/1.22-beta/concepts/calories/

### R13. Weigh-in loop

- **v1.8: opt-in.** The engine's default (on from 25, off under 25) stays in `nutrition.ts`, but the app passes `log = true` only after the member turns weekly weigh-ins on (the first saved weigh-in does it). Never under 18, never with an eating disorder or a pregnancy (section 9). Morning weigh-ins, after the toilet, before food.
- **Chart:** raw dots plus a trend line. Trend = trend + a x (weight - trend), a = 1 - 0.9^(days since the last weigh-in), seeded with the first.
- **Current weight:** the trend when a weight was typed in the last 14 days. Otherwise a **predicted weight**: the last trend stepped forward at the planned pace, week by week (added after review: without it, a cut never stopped for members with the log off).
- **Data rules** (after review): daily path = 16 or more weigh-ins in 28 days and 4 or more in each of the last 3 weeks. Weekly path = 1 or more in each of the last 6 weeks, slope over 42 days. Weigh-ins in the 7 days after a new goal, a pause or a planned change of 200 kcal or more are left out.
- **Normal step:** at least 28 days since the goal and 14 days since the last change. Since 10 Dec 2026 it applies on its own at the weigh-in, with the toast "Saved. Your target rises by {x} kcal." (or "drops"): the question "Did you eat close to your target most days?" is no longer asked (`tunePatch` stays for older callers). Gap = slope - planned pace. Change only when the gap is over 0.15 kg a week **and over 2 standard errors of the slope** (after review). Gap up to 0.25: 100 kcal. Over 0.25: 150 kcal. Weight above plan lowers the target, below plan raises it.
- **Overrides:**
  - Losing more than 1% of body weight a week: in a cut, the cut **pauses** at once, whatever the spacing (after review; it was +150 only). At maintenance or in a gain, +150, at most once every 14 days like a normal step (`weighInPatch`), and never stacked on the same day. A check-in card explains it. With the log off, 2 typed weights at least 3 weeks apart can fire it (UNSOURCED): a check-in weight or a weight typed in Profile. On the same day, the latest weight decides (a weight set back the same day lifts a pause set that day).
  - Weight rising while maintenance is near the floor: no lower step, card "check with a dietitian or doctor".
  - Trend at the BMI floor: no cut (R1).

Why: more than 28 days of daily weights are needed for a 95% interval under 300 kcal a day; daily noise is about 0.5 kg (Hall and Chow 2011). Exponential smoothing fit observed weights best (Turicchi 2020). Hacker's Diet: 10% daily smoothing. MacroFactor, Carbon and RP recalibrate weekly from trend weight (industry docs). Late-diet changes of 100 to 200 kcal (Helms 2014). Daily weighing caused no harm in adults (Steinberg 2014), possible harm in teens and young women (Pacanowski 2015). UNSOURCED: the 0.15 band, step sizes, 14-day spacing, the 200 kcal and 7-day exclusions, the under-25 default, the 2-standard-error rule.

Sources: https://pmc.ncbi.nlm.nih.gov/articles/PMC3127505/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC7519428/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC7192384/ · https://fourmilab.ch/hackdiet/www/subsubsection1_4_1_0_8_3.html · https://macrofactor.com/algorithm-accuracy/ · https://docs.rpstrength.com/docs/diet-coach-app/1.22-beta/concepts/weight/ · https://help.joincarbon.com/en/articles/6004812-weekly-check-in-in-carbon-how-it-works-and-what-to-expect · https://pmc.ncbi.nlm.nih.gov/articles/PMC4033492/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC4157390/ · https://link.springer.com/doi/10.1007/s13679-015-0142-2

### R14. Under-fueling check-in

- Asked **before the first cut starts** (after review), then every 28 days while a cut runs. It also asks for one current weight.
- No answer within 7 days of the due date: maintenance. The Fuel tab shows the check-in whatever the weigh-ins (17 Dec 2026): due, "Your 4-week check-in is due. Answer it by {date} to keep your current target."; missed, "Your 4-week check-in is waiting. Your cut is paused until you answer it." Both with "Start the check-in".
- Questions:
  - Everyone: "In the last 2 years, have you had a stress fracture or a bone stress injury?"
  - Female formula: "Have you missed 3 or more periods in a row lately?" and "Are your periods usually more than 35 days apart?". Each has the answer "I don't get periods for another reason (contraception, menopause, pregnancy)", which never counts as yes.
  - Hormonal birth control (asked once, editable in Settings): the period questions are dropped, "Lately, have you noticed a lower sex drive?" is asked instead. The IOC tool says menstrual status cannot be judged on hormonal contraception.
  - Male formula: "Lately, have you noticed a lower sex drive or fewer morning erections?"
  - "Show me both": every question, each with "Not for me".
- **Any yes:** maintenance, plain words about under-fueling, a suggestion to see a doctor. Nobody is notified. The member restarts a goal by hand. A restart within 12 weeks of a yes needs "My doctor said OK" (12 weeks UNSOURCED).

Why: IOC REDs 2023 (CAT2): missing 3 or more cycles and bone stress injuries are primary indicators, cycles over 35 days a secondary one, low libido and fewer morning erections emerging male indicators. The 4-week interval is UNSOURCED.

Source: https://doi.org/10.1136/bjsports-2023-106994

### R15. Weight class for a meet (v1.8 beta 5)

**tl;dr** A member with a dated powerlifting or streetlifting meet and a loss or gain goal can turn on one switch: "Make weight for my meet". The goal weight becomes her class weight. The plan paces the cut or the surplus to reach it a week before the meet, inside every rule above. When a safe pace cannot get there, the app says so plainly and suggests another class or a later meet. No water cut, ever.

- **Where:** one switch row under the goal weight dial (onboarding) and under the goal weight stepper (Profile, Your body goal). No new screen. Off by default. Shown only with a dated powerlifting or streetlifting meet ahead (`WEIGH_IN_KINDS`); physique shows and running or hybrid races never show it. Stored as `NutritionData.makeWeight`.
- **Arrival:** the class weight is due `MEET_ARRIVE_DAYS` (7) days before the meet. That week runs at maintenance with the line "Meet on {date}: you eat at maintenance and drink as usual, to arrive fueled." No dehydration, no water or sodium manipulation, no last-week cut.
- **Pace:** each week, the kcal a day that closes the gap by the arrival date: gap / weeks left x 1,100. It is never above the R8 cut or the R9 surplus for that week. So every existing rule holds: 0.5% a week, the 250 to 500 kcal band, the 480 kcal surplus cap, the 250 kcal cap without weigh-in feedback, the 21-day rule, the floors (R10), the race windows, the check-in and every exclusion. A paced cut never goes under 250 kcal: with more time than it needs, the member arrives early and holds at maintenance (the R7 goal-reached rule). A paced surplus never goes under 100 kcal (`MEET_MIN_SURPLUS`). After the meet date, the usual pace resumes.
- **Can she make it?** The app steps the safe pace (the R8 or R9 plan, no pacing) from today to the arrival date, in weekly steps, with weigh-in feedback as the cut has it now. During the 21-day wait, the first weeks (the weeks left of the wait) go at 250 kcal, then the full cut, assuming she keeps weighing in. Floors are left out, as in the predicted weight.
  - Reached: "Your plan reaches {class} by {arrival date}, a week before your meet."
  - Not reached: "At a safe pace you reach about {kg} by your meet on {date}. Aim for a heavier class, or a meet from {date}." (gain: "a lighter class"). The later date is the safe-pace goal date plus 7 days. With weekly weigh-ins off, when they alone would make it: "Weekly weigh-ins allow a faster safe pace."
- **Where it shows:** the Fuel tab's "Why this number" sheet (one line after the protein rate), the goal editor before she saves (onboarding, Profile, Fuel). The cut line ends "paced to your meet" while the pace is slower than R8 or R9.
- **Who never gets it:** an eating disorder answer (no goal at all, and the switch goes with the goal: `healthPatch`), under 18 (no goal), pregnancy, any exclusion that holds the target at maintenance (kidney disease blocks a paced cut, a paced gain still runs). Removing the goal weight clears the switch (`goalPatch`).
- **Weigh-in check (R13):** the planned pace is the paced pace, so a slower paced cut is never "corrected" faster.

Why: making weight by rapid loss and dehydration is common in weight-class sports and carries health and performance risks; we keep the slow loss of R8 and plan none of it. UNSOURCED: the 7-day arrival, the 100 kcal minimum surplus, the 3-week wait in the reach estimate.

---

## 3. Exclusions

The health screen is one multi-select: Pregnant / Breastfeeding / Eating disorder now or in the past / Kidney disease / Diabetes on insulin or tablets / Weight or diet managed by a doctor (weight-loss medication included) / None of these. Pregnant and Breastfeeding are offered to the female formula and "Show me both" only; a stale answer from before a change to the male formula never applies and is dropped from the save (if it was the only answer, the screen is asked again). Nothing is pre-selected. Everyone answers it, under 18 too. **Until it is answered, the app shows maintenance only, with no protein grams and no cut or surplus** (after review). It is asked again when a new loss goal is set, with nothing pre-selected, unless the goal is under the BMI floor: then the refusal shows at once.

| Case | What the app does | Source |
|---|---|---|
| Under 18 | Protein only (1.8 g/kg, UNSOURCED for teens), after the health screen. No number, no goal, no log, no fueling tips | AAP 2016, NIH planner |
| Pregnant | No number, no protein, no goal (a goal weight is not kept), no fueling tips. "Your midwife or doctor sets your nutrition during pregnancy." | IOM 2009 recommends gain in every BMI class |
| Breastfeeding | Maintenance: no cut and no surplus, whatever the goal. Note: needs rise about 330 kcal a day (months 0 to 6) and 400 (months 6 to 12) | Dietary Guidelines 2020 to 2025 |
| Eating disorder, now or past | No cut, no goal (a goal weight is not kept). Number hidden by default; on opt-in, the maintenance range only. Protein as a range. No fueling tips (no gram targets for food). Helpline card, also with the targets switched off. No in-app quiz such as SCOFF | Lahteenmaki 2009 (low predictive value) |
| Kidney disease | Protein hidden, no cut. With a gain goal the card adds "Your doctor or dietitian sets your protein." | KDIGO 2024: 0.8 g/kg in CKD G3 to G5, avoid over 1.3 g/kg |
| Diabetes on medication, or a doctor-managed diet | Maintenance until "My doctor said OK" | Hypoglycemia rationale UNSOURCED |
| Any yes at the check-in | Maintenance until a manual restart | IOC REDs 2023 |
| Strength meets, physique peak week | No acute cut, water, sodium or carb-load targets. Only the gradual rules apply. Physique show-prep protein stays out of v1 | ACSM/AND/DC 2016, Helms 2014 |
| Race carb loading and in-race fueling | Tips only, the number never changes. Half marathon and marathon: 10 to 12 g/kg of carbs for the 2 days before; 30 to 60 g an hour during, up to 90 g past 2.5 hours. With "Show my calorie number" off, the tips stay but never mention the number | ACSM/AND/DC 2016 |

**Helpline card (eating disorder):** US first (the app targets US members, founder 2026-12-05): ANAD Eating Disorders Helpline, 1-888-375-7767, Monday to Friday, 9 AM to 9 PM CT, closed weekends and US holidays, messages left after hours get a call back (checked 2026-12-05 on https://anad.org/get-support/eating-disorders-helpline/). Then France: Anorexie Boulimie Info Ecoute, 09 69 325 900, Monday, Tuesday, Thursday and Friday, 4 to 6 PM. Other countries: findahelpline.com. Last row: "Crisis line, 24/7: call or text 988. Emergency: 911 in the US, 112 in Europe." with call chips 988, 911 and 112 (988 is 24/7, https://988lifeline.org/). findahelpline.com's US eating listing does not list ANAD; NEDA's helpline is left out (no source shows it reopened). Sources disagree on the French hours: check every line before each release. https://findahelpline.com/organizations/anorexie-boulimie-info-ecoute · https://www.lequotidiendumedecin.fr/actus-medicales/sante-publique/une-ligne-pour-informer

**Disclaimer under the card and on the health screen:** "Not medical advice. If you have a health condition, talk to a doctor or dietitian before changing how you eat."

---

## 4. Copy

**What the card shows** (founder: very little text). The headline ("Calories: about {T} kcal", "Protein: {P} g"), the range line, then line 2 and the protein rate ("2.2 g of protein per kg of body weight." or "... per kg of a 95 kg reference weight."). Line 1 and the "This is a starting estimate" sentence of line 3 live in the why sheet. With the number hidden, or under 18, the card shows line 2 (never with a calorie figure) and the protein rate, as the protein headline holds the grams. Without any number (pregnancy) it shows lines 2 and 3 as before. A safety rule replaces them with its one line (under 18 keeps its protein line). A due check-in adds "Your 4-week check-in is due. Answer it by {due + 7 days} to keep your current target." v1.8 beta 6 (founder R7, 2026-12-05): the card itself shows only the calorie and protein targets, a safety rule's one line (flagged members, unchanged), the due check-in line and the buttons. The range line, line 2, the protein rate and the meet line move behind a small info icon in the card's header, which opens one sheet: those lines first, then "Why this number" (the split) and the fueling tips. The disclaimer stays under the numbers.

**The full copy** (`lines`)
1. "Your body needs about {M} kcal a day, your training included." (after weigh-in steps: "your training and weigh-ins included")
2. One of:
   - Cut: "Eating {cut} kcal less a day takes off about {kg} kg a week, a pace that protects muscle."
   - No feedback: "Eating 250 kcal less a day takes off about 0.2 kg a week. Without regular weigh-ins, we keep the cut small."
   - Gain: "Eating {surplus} kcal more a day adds about {kg} kg a week, a pace that limits fat gain."
   - Maintain: "You eat at maintenance: your weight holds while lifts and run times improve." Strength only: "You eat at maintenance: your weight holds while your lifts improve."
   - Goal reached: "You reached your goal: you eat at maintenance to hold it."
   - Race block, 5 km, 10 km, hybrid: "Race in {n} weeks: you eat 250 kcal less a day, a smaller cut while your training peaks."
   - Race block, half and marathon: "Race in {n} weeks: you eat at maintenance while your long run grows."
   - Taper: "Race in 1 week: you eat at maintenance to arrive fueled." Race week: "Race this week: ..." Week after: "Week after your race: you eat at maintenance while your body recovers."
   - Paced to a meet (R15): the cut or gain line ends "paced to your meet" in place of "a pace that protects muscle" or "a pace that limits fat gain". Meet week: "Meet on {date}: you eat at maintenance and drink as usual, to arrive fueled."
   - Floor: "Your target stays at {T} to fuel your {n} sessions. Your pace is now {kg} kg a week."
   - Floor, no cut left: "Your training needs all of it: you eat at maintenance to fuel your {n} sessions."
   - Goal refused: "That goal is below the range we support for your height. Your plan fuels your training at about {M} kcal."
   - Health screen not answered: "You eat at maintenance for now. Answer the health question to unlock your goal and protein target." Asked again for a new loss goal (protein already shows): "New goal: answer the health question again to start your cut. You eat at maintenance until then."
   - Kidney disease with a gain goal: the gain line, then "Your doctor or dietitian sets your protein."
3. "{P} g of protein a day ({g} g per kg). This is a starting estimate: ..." ending with "your weekly weigh-ins fine-tune it from week 6" (log on: the weekly path needs a weigh-in in each of the last 6 weeks), "update your weight at each 4-week check-in to fine-tune it" (log off, in a cut) or "it updates each Monday with your plan" (log off). After the loop has run: "Your number is based on your weigh-ins."

**Why sheet** (the split, with the member's numbers): resting burn, daily life (resting burn x factor), training (this week's sessions over 7 days), weigh-in correction, then it ends on the card's number. At maintenance: "Total: about {M} kcal a day holds your weight." In a cut: "Maintenance: about {M} kcal a day holds your weight." then "Your cut: {cut} kcal less a day, so about {T} kcal." (a gain: "Your gain: {surplus} kcal more a day, so about {T} kcal."). On a big day in a cut (18 Dec 2026): "Today is a big training day: no cut. Other days: {cut} kcal less, so about {T} kcal." where {T} is the regular-day number. Then the 11% line in a cut, or the "This is a starting estimate" sentence otherwise. With the number hidden there is no split: the sheet is called "Fueling tips" and holds the tips only.

---

## 5. Worked examples (computed by the code)

**Example 1.** Man, 30 y, 180 cm, 88 kg, goal 82 kg, balanced, intermediate, Mon, Tue, Thu, Sat, 5 km in 25:00, signed up Monday 30 Nov 2026. Week 1: full A 60 min (5 squat jumps x 2 first since 18 Dec 2026), easy run, full B 70 min (single-leg calf raises last), intervals (session time: the joint warm-up, warm-up sets and changeovers included). RMR 2,084.7 (ten Haaf). Daily life 2,918.5. Add-ons 316.8 + 463.5 + 369.6 + 481.1 = 1,631.0 a week, 233.0 a day. Maintenance 3,151.5. Cut 0.5% x 88 x 1,100 = 484. Floor: fat-free mass 74.7 kg (23.3% fat minus 8.2), energy availability 2,533.2, fuel 2,288. **Shown: about 2,650 kcal, "up to 3,050", 195 g protein. Goal in 15 weeks: March 2027.** Lines: "Your body needs about 3,150 kcal a day, your training included." / "Eating 500 kcal less a day takes off about 0.5 kg a week, a pace that protects muscle." / "195 g of protein a day (2.2 g per kg). This is a starting estimate: your weekly weigh-ins fine-tune it from week 6." No session reaches 90 min and no day has 2 sessions, so no big day this week. Week 5 with daily weigh-ins at -0.20 kg a week against about -0.44 planned: gap +0.24, so minus 100 kcal after a "yes". Card: "your training and weigh-ins included", "Based on your weigh-ins".

**Example 2.** Woman, 26 y, 167 cm, 62 kg, goal 62 kg, running first, intermediate, Mon, Tue, Thu, Fri, Sun, 5 km in 26:00, half marathon on Sunday 17 Jan 2027, signed up Monday 23 Nov 2026. RMR 1,539.4, daily life 2,155.2. Maintain. Week 1 (6 weeks out): 1,777.7 a week, maintenance 2,409.1, **about 2,400 kcal, range 2,050 to 2,750, 110 g protein**. Week 6 (taper): about 2,350, "Race in 1 week". Race week: maintenance 2,403.2, **about 2,400, range 2,050 to 2,750**, "Race this week", carb tips. With a 59 kg goal: half-marathon race block, so no cut until after the race ("Race in 6 weeks: you eat at maintenance while your long run grows.").

**Example 3.** Man, 41 y, 178 cm, 105 kg, goal 90 kg, strength only, intermediate, Mon, Wed, Fri, signed up Monday 30 Nov 2026. RMR 2,186.4, daily life 3,061.0, training 137.6 a day (963.4 a week, real warm-up sets counted since 17 Dec 2026, the joint warm-up at 3 min plus 1 min a drill since 18 Dec 2026), maintenance 3,198.6. Cut 577.5 capped at 500. Floor 2,569.5 (fat-free mass 79.0 kg), fuel 2,471.4. **Shown: about 2,700 kcal, "up to 3,100", 210 g protein (2.2 g per kg of a 95 kg reference weight). Milestone 94.5 kg in 24 weeks, 90 kg in 34 weeks (July 2027).** With Mifflin he would get about 100 kcal less.

**Example 4 (exclusion).** Woman, 19 y, 165 cm, 52 kg, goal 49 kg, balanced, beginner, Mon, Wed, Sat, 5 km in 30:00. BMI 19.1 is under 20: no cut, the goal is refused. Mifflin 1,295.3 x 1.5 = 1,942.9, training 79.1, maintenance 2,022.0. **Shown: about 2,000 kcal, range 1,700 to 2,350, 95 g protein.** "That goal is below the range we support for your height. Your plan fuels your training at about 2,000 kcal." No minimum goal is offered. Log off (under 25). A 54.5 kg goal would mean a gain of 286 kcal a day.

---

## 6. Changes after the safety review

**Applied:** predicted weight so a cut stops without weigh-ins; 250 kcal cap without weigh-in feedback; weigh-in steps need 2 standard errors and enough data; weekly weigh-ins use a 42-day window; the weigh-in correction shows as its own part; kg a week from the shown cut; the line-3 ending depends on the log; hormonal birth control and "no periods for another reason" in the check-in; the check-in before the first cut; a mandatory weight at each check-in; likely range 15%; no low end shown in a cut; a Settings choice for active jobs; race baseline correction; race block from 8 weeks, none for half and marathon; a negative correction never crosses the floor; "Show me both" defined downstream; fixed sign-up dates in the examples; health screen required for protein and any cut or surplus; fast loss pauses the cut; BMI floor 20 (22 from 70) and no tappable minimum goal; no log and no goal under 18; Monday-frozen training; fat-free mass minus 2 standard errors plus an optional body fat field; helpline hours.

**Not applied as written:**
- "Show the health screen only on the loss path": replaced by "health screen for everyone before protein or any cut or surplus". Kidney disease needs the protein number hidden at maintenance too (our 1.8 g/kg is above the KDIGO 1.3 limit), and an eating disorder needs the number hidden at maintenance.
- "Keep the daily life plus sessions split on the card": the split moved to the why sheet. On the card, tying food to sessions is the link the eating-disorder studies flag. The split stays one tap away.
- "End the cut when the projected goal month passes": the same loop as the predicted weight, so it is built once.

**Our own choices beyond the rule set (to check):** pregnancy hides protein as well as the number; the breastfeeding note asks the member to add 330 or 400 kcal; carb loading uses ACSM's 10 to 12 g/kg (the rule set said 7 to 12, which is the daily range for heavy training); race gross cost follows the R4 definition; age from birth month counts the birthday at the end of the month.

---

## 7. Questions for Diogo

1. Ten Haaf for intermediate and advanced members at any age, Mifflin for beginners. Ten Haaf was validated up to 35 and in non-obese athletes. OK, or Mifflin from 36 or BMI 30?
2. A 500 kcal cap for everyone (example 3 would get 578 otherwise). Keep?
3. Race block (8 to 2 weeks out): 250 cut for 5 km, 10 km and hybrid races, none for half and marathon. Taper, race week and week after: maintenance. Does this match your method?
4. No cut under BMI 20 (22 from 70). Lean women runners at BMI 19 to 20 cannot cut. Keep 20, or go back to 18.5?
5. Energy-availability floor at 30 kcal/kg fat-free mass for men too, with fat-free mass estimated 2 standard errors high. Keep?
6. Protein 1.8 g/kg (2.2 in a cut) of a BMI-30-capped weight. Which reference weight do you use with clients?
7. The health screen and the first check-in add 2 screens before a cut. OK?
8. Without weigh-ins, the cut stays at 250 kcal a day. OK?
9. Weigh-in log on by default from 25, off under 25. OK? (v1.8 ships it opt-in for every adult: the member turns weekly weigh-ins on.)
10. Long cuts: example 3 needs about 34 weeks. Should the app propose a maintenance break after 16 weeks (industry practice)?
11. HYROX, ATHX and DEKA race days use a kettlebell-circuit proxy. ATHX uses 8 km of running. Do you know its real running distance?
12. 2% dead band for "maintain". Right size?
13. Weight class for a meet (R15): at class weight 7 days before the meet, then maintenance. Is a week right for a 2-hour and a 24-hour weigh-in? Does Diogo want a weight class list per federation (chips) instead of the free dial?
14. R15 shows for powerlifting and streetlifting only. Add physique shows?
15. R15 is off by default, one tap to turn on. On by default when the member has a dated meet and picks Lose or Gain?

---

## 8. App wiring

**tl;dr** The engine stays pure. `src/engine/fuel.ts` reads the save, builds the engine's state and returns the patches the screens send. One store action, `fuel`, writes body and nutrition data. The weigh-in log is on in v1.8 (`WEIGH_IN_LOG = true`) and opt-in: until a member turns weekly weigh-ins on, her cut stays at 250 kcal a day. The food journal (section 9) is opt-in too.

**Where the data lives**
- `Profile.body`: sex (`male`, `female` or `both` for "Show me both"), age, height, weight, goal weight.
- `AppState.nutrition` (`NutritionData` in `types.ts`): goal date and start weight, weight date, activity, body fat %, health answer, "My doctor said OK", birth control, check-ins, pause, Monday freeze, "Show my calorie number", and `off` (targets switched off). Every field is optional. Old saves without it load unchanged.
- A new profile (`profile` action, with `n: startNutrition(...)` from the onboarding) and Reset start it empty.

**How a screen uses it**
- Read: `fuelTarget(s, today)` returns the target, or null with no profile or targets off. A save with no body numbers gets the no-data line.
- Write: `d({ t: 'fuel', patch })`, where the patch comes from `bodyPatch`, `healthPatch`, `checkInPatch`, `doctorOkPatch`, `freezePatch`, `deleteBodyPatch`, or `{ nutrition: { ... } }` for a plain setting.
- The engine gets the real date, the plan week Today shows, the logs, and, only while weekly weigh-ins are on, the stored weigh-ins and the correction (`weighInsOf`, `fuelState`).

**Where each rule shows up**

| Rule | Screen | Wiring |
|---|---|---|
| R1 gates, section 3 health screen | Onboarding health step, for every age (after the goal weight, or the weight under 18), its disclaimer over Continue; a sheet from the Fuel tab's "Answer the health question" (nothing pre-selected), also while food logging is closed; Profile "Health answers" (the stored answer) | `HealthChoices`, `HealthForm` (`layout` 'screen' or 'sheet'), `healthPatch` (an eating disorder or a pregnancy also drops the goal weight). Asked again on a new loss goal (`needs` holds 'health-screen'). Profile hides the goal weight under 18, with an eating disorder or a pregnancy |
| R2 "Show me both" | Old saves only (v1.8 removed the answer from onboarding) | `BodyStats.sex = 'both'` |
| R3 daily life | Profile setting "Outside training, I'm mostly" | `{ nutrition: { activity } }` |
| R4 Monday freeze | The app shell (`App.tsx`), the first time the app is open in a new plan week, even if Fuel is never opened | `freezePatch(s, today)`. A plan change from any screen moves `planKey(profile)`, and the shell then forces `freezePatch(s, today, true)`: mode, days, level, equipment, 5 km time, priority, runs, race, target, focus, swaps, start dates, and since 17 Dec 2026 "Build your own" (`custom`), extra runs, "Edit" > "All next ones" (`edits`), "This week is different" (`away`), weekly km, a moved first session and a goal change's ramp. "Just this session" edits live in the week override, which the freeze never reads (a moved or dropped session never lowers the number). Deloads brought forward by the engine, maxes, name, body and heart rate never force it |
| R6 to R12 the target | The Fuel tab (`screens/Fuel.tsx`): the Today card's bars and target line, "Why this number" (`WhySheet`), the tips still ahead this week (`tipsAhead`). Food logging closed: the numbers (`cellsOf`), the line and the buttons (`Notice`) | `target.kcal`, `rangeLine`, `card`, `why`, `tips`, `fuelNotice` |
| R7 goal | Onboarding goal weight; Profile and the Fuel tab: one editor (`BodyGoal`) | `bodyPatch` sets the goal date and start weight, clears them when the goal goes. After a new loss goal, Fuel asks the health question again, then the check-in |
| R15 meet | Onboarding goal weight (switch under the dial); Profile and Fuel, Your body goal (switch under the stepper); the line in Fuel's "Why this number" | `makeWeightPatch`, `NutritionData.makeWeight`; engine `meetOf`, `meetPace`, `meetPlan`, `meetPreview`, `meetLineOf`, `NutritionTarget.meet` and `meetLine`. `goalPatch` clears it with the goal |
| R10 body fat % | Profile, optional "Body fat %, if you know it" | `{ nutrition: { bodyFatPct } }` |
| R12 "Show my calorie number" | Profile toggle | `{ nutrition: { showKcal } }`. Off: no calorie figure in any card line, exclusion line or why sheet, only protein and tips |
| R13 weigh-in log | The Fuel tab: the morning weigh-in and "Your weight trend" card ("Turn on" while off) | `WEIGH_IN_LOG = true`, opt-in: `logOn(n)` is true only with `nutrition.log === true`. `weighInPatch` stores the weigh-in (one per day, the plan and maintenance of that day beside it), sets the body weight and `log`, and runs `weighInCheck`: a fast loss in a cut pauses at once, a fast loss outside a cut raises the target by 150, a normal step applies on its own (both at most once every 14 days). `logPatch(false)` stops the loop and keeps the weigh-ins. With the log off, the fast-loss override still runs on typed weights (`checkInPatch`, `bodyPatch`) |
| R14 check-in | A sheet from the Fuel tab when `checkInStatus` is needed, due or missed ("Start the check-in" in every state, weigh-ins on or off); the low-intake card's "Answer 4 quick questions" | `CheckInForm`, `checkInPatch` (saves the weight as today's body weight). The onboarding passes `askKg={false}` (the weight was asked 3 screens before) and lets its top back circle step back through the questions |
| "My doctor said OK" | A button on Fuel when `needs` holds 'doctor-ok'; Profile | `doctorOkPatch` |
| Helpline card | The Fuel tab, whenever `target.helpline`, and with the targets switched off when the health answer holds an eating disorder | `HELPLINE`, `Helpline` (`src/ui/FuelCard.tsx`) |
| Targets off, delete body data | Profile, section "Daily fuel" | `{ nutrition: { off: true } }`, `deleteBodyPatch(s)` (a switched-off target stays off) |
| Old saves | Load and "Restore from a backup" | `migrateFuel`: a v1.7 preview save (a goal weight, no goal date) gets its goal and weight dated once |

**Copy on every screen:** section 4 and R12. No red or green on numbers, no streaks, no "calories burned", no praise or blame about food, "about" before every kcal number. The disclaimer (`NUTRITION_DISCLAIMER`, `NutritionNote`) is visible wherever a number or the health screen shows.

**Privacy**
- Body, nutrition, food journal and weigh-in data stay on the phone: the app's local storage and the member's own backup file. They never go into support metadata (`support.ts` keeps an allowlist), logs, the console or any network call. The one exception is a barcode scan (off in v1.8): only the barcode goes to Open Food Facts.
- Android `allowBackup` stays true, so the phone's own encrypted backup can restore them on a new phone.
- The Google Play Data safety form must declare health data.

**Demo:** the dev demo history (`buildDemo`) adds a body (her own, or a man of 30, 180 cm, 82 kg) and the health answer "None of these", so Fuel shows the target.

---

## 9. Food journal and weigh-ins (v1.8, on the Fuel tab since v1.9)

**tl;dr** Both are optional, opt-in and hidden whenever the target's safety gates are closed. Since v1.9 both live on the Fuel tab: meals typed or dictated in the composer, one weigh-in each morning. Weigh-ins are smoothed and drive the R13 loop. All data stays on the phone. The v1.8 screens below (`Food.tsx`, `Weight.tsx`) are no longer mounted; their rules still hold.

**Gate** (`foodGate` in `src/engine/food.ts`, the same for weigh-ins): hidden with targets off, no body numbers, under 18, health screen not answered, an eating disorder, a pregnancy, or no number to show. Nothing invites these members to log food or weigh in (sample 08).

**Food journal** (`screens/Food.tsx`, opened from the "Food journal" row on the Progress fuel card)
- Protein: today's total against the daily target, with a per-meal tip (0.4 to 0.55 g per kg).
- Calories (founder 2026-12-05): today's logged total against the day's target, right under protein and in the same form ("about 880 of 2,700 kcal", kidney disease: the maintenance). Protein-only members see no calorie number; flagged members have no journal. Then the weekly line: the average of the logged days this week before today ("Mon to Wed"), or last week; it names its own target only when that average target differs from the day's by 50 kcal or more. Needs 2 logged days. No "remaining", "over", "budget", streaks, red or green.
- Quick add needs calories whenever they count (both numbers on, or kidney disease). Protein-only quick adds (calorie number off) store kcal 0, and a day that holds one never counts as a logged calorie day, even next to listed food, since that food's calories are missing: the weekly line, the weekly bars, the low-intake card, the recent logs and the expenditure estimate skip it (`countsKcal`, `loggedDays`, review L5). This also covers saves made in protein mode before the calorie number was turned on.
- "Show my calorie number" off: protein only. Kidney disease: the calorie line is the maintenance number, no cut.
- **Fuel history calendar** (founder 2026-12-10): a small calendar button on Fuel opens a month view. A past logged day is on target when protein reaches 90% of that day's target and energy sits within 10% of it (protein-only members: protein; kidney: energy). Each day uses the target saved that day (`foodDays`). Tap a day: totals against targets, the gap that kept it off target, and what was eaten. One insight line: on-target days out of logged days over the 28 days before today, needs 7 logged days; 80% or more reads "Steady", under 80% says recovery and strength gains come slower and how many more on-target days reach 80%. The 80% cut-off is UNSOURCED (the 80/20 rule of thumb). No streak, no red or green: cyan for on target, an amber ring for off target. Hidden behind the same gate as the journal. Code: `monthDays`, `steadiness` in `src/engine/meal.ts`, `src/screens/FuelCalendar.tsx`.
- Adding food: search the offline list, "Usual now" (foods of this time band in the last 28 days, a "Same as yesterday morning" row), Recent, Favorites, and Quick add (name, kcal, protein: calories are needed when they count). A usual food is 2 taps (open Add food, tap +). The last portion of each food is remembered.
- Pause for 1, 2 or 4 weeks, or turn it off. Entries are kept.
- Each logged day saves that day's target (`foodDays`), because past targets cannot be rebuilt later.

**Low-intake card** (sample 04c, `lowIntake`, `careCard`): logs about 600 kcal a day or more under the target in each of the last 2 weeks (7 days each, ending yesterday), with 4 or more logged days in each. Shown on the Fuel tab (and the Weight screen) with the check-in questions (R14). Never with protein only, the journal off or the gate closed. UNSOURCED: the 600 kcal gap and the 4-day minimum (question for Diogo).

**Weigh-ins** (the Fuel tab; v1.8: `screens/Weight.tsx`, `src/engine/weight.ts`)
- Fuel tab (v1.9): one weigh-in each morning, with "Skip today". One per day, the latest typed wins. The v1.8 weigh-in day (`weighDay`, Wednesday by default: weight peaks Sunday and Monday, Orsama 2014) is read only by the unmounted Weight screen and kept so old saves load. Units follow the kg or lb choice; storage is kg.
- Trend: the R13 smoothing. The plan line covers past days only: no new projection.
- Weekly bars from the scale: the trend change over the week x 7,700 kcal per kg / days, as a deficit (loss goal) or surplus (gain goal). The logs show as a tick on weeks with 4 or more logged days; the plan as a band. Footer: logs often miss some food.
- Cards: paused (fast loss in a cut, the target's own line on Fuel), weight rising near the floor and low intake (`careCard`, on Fuel too).

**Food data** (`public/data/foods.json`, built by `src/data/food/build.py`)
- USDA FoodData Central, Survey Foods (FNDDS 2021-2023, released Oct 2024), public domain. Per 100 g: kcal, protein, carbs, fat, and up to 3 household portions.
- Order: how often each food was reported in NHANES 2021-2023 day-1 recalls (DR1IFF_L).
- Left out: human milk, infant formula, baby food, "as ingredient" codes and the 899 add-on codes.
- About 310 hand-written short names (`src/data/food/aliases.tsv`), for example "Chicken breast, baked".
- Result: 5,232 foods, about 636 KB (about 159 KB gzip), loaded only when Add food opens.

**Barcode scan:** built but hidden (`BARCODE_SCAN = false` in `screens/Food.tsx`). No scanner plugin published before 21 Nov 2026 is known to work with Capacitor 9. The lookup (Open Food Facts, ODbL, cached by barcode on the phone, notice before the first scan) is ready; dev mode shows the button with a typed barcode.

**Where the data lives** (all optional in `NutritionData`): `log`, `weighIns`, `weighDay`, `tuneAsked`, `journal`, `foodLog`, `foodDays`, `foodMem`, `offCache`, `scanOk`. Old saves load unchanged.

**Tests:** `tests/food.test.ts` (gate, the real food file, search, portions, Usual now, weekly line, low intake, weigh-in patches, old saves, Open Food Facts answers).
