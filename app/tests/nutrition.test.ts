// Scenario tests for the nutrition engine. Each test is one rule from docs/nutrition.md, on fixed dates.
// Run: npm run test:nutrition (this file, then tests/fuel.test.ts: the app glue in src/engine/fuel.ts)
import {
  nutritionTarget, weighInCheck, exerciseKcalPerDay, weekLoads, bmr, tenHaaf, mifflin, deficitPlan, surplusPlan, weightTrend, weightSlope,
  redsQuestions, goalAllowed, ageAt, ffmFor, loadKcal, RACE_KM, goalEstimate, goalEstimateLine, tipsAhead, weeksTo, projectKg, cutShareOf, NEW_MEMBER_FEEDBACK, NO_FEEDBACK_DEFICIT,
  type NutritionBody, type NutritionState, type NutritionTarget, type WeighIn,
} from '../src/engine/nutrition'
import { addDays, iso, parseIso } from '../src/engine/dates'
import type { Log, Profile, RunLog } from '../src/engine/types'

let pass = 0, fail = 0
const ok = (name: string, cond: boolean, info: unknown = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + JSON.stringify(info)}`) }
const near = (a: number, b: number, tol = 0.6) => Math.abs(a - b) <= tol
const day = (d0: string, n: number) => iso(addDays(parseIso(d0), n))
const all: NutritionTarget[] = [] // every target built below: the copy rules are checked on all of them at the end
const T = (...a: Parameters<typeof nutritionTarget>) => { const t = nutritionTarget(...a); all.push(t); return t }
/** Health screen answered "None of these", the goal and the first check-in on the sign-up day. */
const ready = (d: string, kg: number, extra: NutritionState = {}): NutritionState => ({ goalSet: d, health: { flags: [], date: d }, checkIns: [{ date: d, kg, yes: false }], ...extra })
/** Daily weigh-ins from d0 for n days: a straight line at `perWeek` kg a week, plus alternating noise. */
const daily = (d0: string, kg0: number, perWeek: number, n: number, noise = 0.05): WeighIn[] =>
  Array.from({ length: n }, (_, k) => ({ date: day(d0, k), kg: kg0 + (perWeek / 7) * k + (k % 2 ? noise : -noise) }))

// The 4 worked examples (docs/nutrition.md). Sign-up dates are fixed so the race countdowns hold (review A12).
const S1 = '2026-11-30', S2 = '2026-11-23'
const ex1: Profile = { name: 'A', mode: 'hybrid', priority: 'balanced', days: [0, 1, 3, 5], experience: 'intermediate', setup: 'gym', fiveK: 1500, baselines: {}, startDate: S1, firstDay: null, swaps: {} }
const b1: NutritionBody = { sex: 'male', age: 30, heightCm: 180, weightKg: 88, goalKg: 82 }
const ex2: Profile = { name: 'B', mode: 'hybrid', priority: 'run', days: [0, 1, 3, 4, 6], experience: 'intermediate', setup: 'gym', fiveK: 1560, baselines: {}, startDate: S2, firstDay: null, swaps: {}, race: { kind: 'half', date: '2027-01-17' } }
const b2: NutritionBody = { sex: 'female', age: 26, heightCm: 167, weightKg: 62, goalKg: 62 }
const ex3: Profile = { name: 'C', mode: 'strength', days: [0, 2, 4], experience: 'intermediate', setup: 'gym', fiveK: null, baselines: {}, startDate: S1, firstDay: null, swaps: {} }
const b3: NutritionBody = { sex: 'male', age: 41, heightCm: 178, weightKg: 105, goalKg: 90 }
const ex4: Profile = { name: 'D', mode: 'hybrid', priority: 'balanced', days: [0, 2, 5], experience: 'beginner', setup: 'gym', fiveK: 1800, baselines: {}, startDate: S1, firstDay: null, swaps: {} }
const b4: NutritionBody = { sex: 'female', age: 19, heightCm: 165, weightKg: 52, goalKg: 49 }

// 1. Example 1: man, 30 y, 180 cm, 88 kg, goal 82, balanced, 4 days
{
  const t = T(b1, ex1, 0, [], [], ready(S1, 88))
  const r = t.raw!
  ok('ex1: ten Haaf resting burn 2,084.7', near(r.rmr, 2084.7) && r.formula === 'ten-haaf', r.rmr)
  ok('ex1: daily life = RMR x 1.4 = 2,918.5', near(r.base, 2918.5) && r.pal === 1.4, r.base)
  const add = t.training!.sessions.map((s) => [s.id, Math.round(s.addOn * 10) / 10])
  // v1.8: lifting sessions count their real length (plan.ts strengthMinutes): lower 60 min (was 40), upper 70 (was 45). Runs unchanged.
  // v1.8: every muscle group twice a week (founder rule): balanced 4 days = full A, easy, full B, intervals
  // Dec 16, 2026: the quality run of a 2-run week keeps hard running at 20% of run time (threshold 4 x 3 min)
  // Founder, Dec 18, 2026: full A opens with the jump primer and takes the real warm-up (8 min, not 10), full B adds calf
  // raises: full B 369.6 (was 343.2), training 233.0 a day (was 229.2)
  ok('ex1: week 1 add-ons full A 316.8, easy 463.5, full B 369.6 (its real warm-up sets and calf raises), quality run 481.1', JSON.stringify(add) === JSON.stringify([['full_a', 316.8], ['easy', 463.5], ['full_b', 369.6], ['intervals', 481.1]]), add)
  ok('ex1: training 233.0 a day, maintenance 3,151.5', near(r.training, 233.0, 0.1) && near(r.m, 3151.5), [r.training, r.m])
  ok('ex1: lose, deficit 0.5% x 88 x 1,100 = 484', t.direction === 'lose' && near(r.deficit, 484, 0.01) && r.why === 'pace', [t.direction, r.deficit])
  ok('ex1: floor = energy availability 30 x FFM 74.7 + 291.7 = 2,533.2 (2 SE off body fat)', near(r.ffm, 74.72, 0.01) && near(r.eaFloor, 2533.2) && near(r.fuelFloor, 2288) && r.floor === r.eaFloor, r)
  ok('ex1: about 2,650 kcal, up to 3,050, nothing shown under it', t.kcal === 2650 && t.kcalUpTo === 3050 && t.kcalRange === null, [t.kcal, t.kcalUpTo, t.kcalRange])
  ok('ex1: 195 g protein (2.2 x 88)', t.proteinG === 195, t.proteinG)
  ok('ex1: goal in 15 weeks, March 2027', t.goalWeeks === 15 && t.goalMonth === 'March 2027' && t.milestoneKg === null, [t.goalWeeks, t.goalMonth])
  ok('ex1: card lines', JSON.stringify(t.lines) === JSON.stringify([
    'Your body needs about 3,150 kcal a day, your training included.',
    'Eating 500 kcal less a day takes off about 0.5 kg a week, a pace that protects muscle.', // 3,150 - 2,650 shown
    '195 g of protein a day (2.2 g per kg). This is a starting estimate: your weekly weigh-ins fine-tune it from week 6.',
  ]), t.lines)
  ok('ex1: why sheet adds up from rounded parts (2,900 + 250 = 3,150)', t.base === 2900 && t.exerciseKcalPerDay === 250 && t.maintenance === 3150 && t.why.some((x) => x.includes('2,900')) && t.why.some((x) => x.includes('250 kcal a day, this week')), t.why)
  ok('ex1: no floor shown anywhere', ![...t.lines, ...t.why, t.rangeLine ?? ''].some((x) => x.includes('2,522') || x.includes('2,500')))
}
// 2. Example 1 at week 5: the weigh-in loop takes one 100 kcal step
{
  const today = '2027-01-04' // week 5
  const wi = daily(S1, 88, -0.2, 36)
  const st = ready(S1, 88, { checkIns: [{ date: S1, kg: 88, yes: false }, { date: '2026-12-28', kg: wi[28].kg, yes: false }], today })
  const c = weighInCheck(b1, ex1, 5, [], wi, st)
  ok('ex1 week 5: daily path, slope -0.20 vs about -0.44 planned', c.eligible && c.path === 'daily' && near(c.slope!, -0.2, 0.02) && near(c.expected, -0.435, 0.01), c)
  ok('ex1 week 5: gap +0.24 -> minus 100 kcal, after a "yes"', c.step === -100 && c.correction === -100 && c.needsYes && !c.pause, c)
  const t = T(b1, ex1, 5, [], wi, { ...st, correction: { kcal: -100, date: today } })
  ok('after the step: maintenance shows the correction, training stays training', t.correction === -100 && t.maintenance === Math.round(t.raw!.m0 / 50) * 50 - 100 && t.lines[0] === `Your body needs about ${t.maintenance.toLocaleString('en-US')} kcal a day, your training and weigh-ins included.`, [t.maintenance, t.lines[0]])
  ok('after the step: "based on your weigh-ins", no range', t.calibrated && t.kcalUpTo === null && t.kcalRange === null && t.rangeLine === 'Based on your weigh-ins.' && t.why.includes('Weigh-ins: minus 100 kcal a day, from your weight trend.'), t)
  ok('after the step: trend weight feeds the target', !t.raw!.predicted && t.raw!.kg < 88 && t.raw!.kg > 86.5, t.raw!.kg)
  const again = weighInCheck(b1, ex1, 6, [], [...wi, ...daily('2027-01-05', wi[35].kg, -0.2, 7)], { ...st, today: '2027-01-11', correction: { kcal: -100, date: today } })
  ok('next change no earlier than 14 days later', !again.eligible && again.step === 0 && /14 days/.test(again.why), again)
}
// 3. Example 2: woman, 26 y, 167 cm, 62 kg, maintain, running first, half marathon on 17 Jan 2027
{
  const st: NutritionState = { goalSet: S2, health: { flags: [], date: S2 } }
  const w1 = T(b2, ex2, 1, [], [], st)
  ok('ex2 week 1 (6 weeks out): maintenance 2,409 -> about 2,400, range 2,050 to 2,750', near(w1.raw!.m, 2409.1) && w1.kcal === 2400 && JSON.stringify(w1.kcalRange) === '[2050,2750]', [w1.raw!.m, w1.kcal, w1.kcalRange])
  ok('ex2 week 1: 110 g protein (1.8 x 62), maintain line', w1.proteinG === 110 && w1.direction === 'maintain' && w1.lines[1] === 'You eat at maintenance: your weight holds while lifts and run times improve.', w1.lines)
  const w6 = T(b2, ex2, 6, [], [], st)
  // v1.8: lifting in maintenance for the 4 weeks before the race, 1 full body a week (intervals Tue, full A Thu, easy Fri, long Sun): 2,345
  ok('ex2 week 6 (taper): 2,363 -> about 2,350, race line', near(w6.raw!.m, 2363.1) && w6.kcal === 2350 && w6.lines[1] === 'Race in 1 week: you eat at maintenance to arrive fueled.', [w6.raw!.m, w6.lines])
  const w7 = T(b2, ex2, 7, [], [], st)
  const race = w7.training!.sessions.find((s) => s.id === 'race')!
  // v1.8: the long run sits on race day (Sunday) in the maintenance weeks, so it drops; full A (Thu) drops too. Intervals Tue, easy Fri, race Sun.
  ok('ex2 race week: full A and the long run dropped, race added as a session', w7.training!.n === 2 && !w7.training!.sessions.some((s) => s.id === 'full_a' || s.id === 'full_b' || s.id === 'long') && !!race, w7.training!.sessions)
  ok('ex2 race: 62 x 21.1 minus the daily-life rate for 139 min at easy pace = 1,250.6', near(race.addOn, 1250.6, 0.2), race)
  ok('ex2 race week: 2,403 -> about 2,400, "Race this week"', near(w7.raw!.m, 2403.2) && w7.kcal === 2400 && w7.lines[1] === 'Race this week: you eat at maintenance to arrive fueled.', [w7.raw!.m, w7.lines])
  ok('ex2 race week: carb-loading and in-race tips, number unchanged', w7.tips.length === 2 && w7.tips[0].includes('600 to 750 g') && w7.kcal === 2400, w7.tips)
  const w8 = T(b2, ex2, 8, [], [], st)
  ok('ex2 week after the race: recovery line', w8.lines[1] === 'Week after your race: you eat at maintenance while your body recovers.', w8.lines)
  const lose59 = T({ ...b2, goalKg: 59 }, ex2, 1, [], [], ready(S2, 62))
  ok('ex2 with a 59 kg goal: half-marathon race block, no cut (review S13)', lose59.goalMode === 'lose' && lose59.direction === 'maintain' && lose59.raw!.why === 'race-block-long' && lose59.lines[1] === 'Race in 6 weeks: you eat at maintenance while your long run grows.' && lose59.proteinG === 110, lose59.lines)
  const tenK = T({ ...b2, goalKg: 59 }, { ...ex2, race: { kind: '10k', date: '2027-01-17' } }, 1, [], [], ready(S2, 62))
  ok('10 km race block: fixed 250 kcal cut, 2.2 g/kg protein', tenK.raw!.deficit === 250 && tenK.raw!.why === 'race-block' && tenK.lines[1].startsWith('Race in 6 weeks: you eat 250 kcal less a day') && tenK.proteinG === 135, [tenK.raw, tenK.lines])
  const before = T({ ...b2, goalKg: 59 }, { ...ex2, race: { kind: '10k', date: '2027-03-14' } }, 1, [], [], ready(S2, 62))
  ok('race block starts at 8 weeks out (review A9): 14 weeks out, normal pace', before.raw!.why === 'pace' && near(before.raw!.deficit, 0.005 * 62 * 1100, 0.01), before.raw)
  const sf = T({ ...b2, goalKg: 59 }, { ...ex2, priority: 'strength' }, 1, [], [], ready(S2, 62))
  ok('strength first: no race block, normal cut until the taper', sf.raw!.why === 'pace', sf.raw!.why)
}
// 4. Example 3: man, 41 y, 178 cm, 105 kg, goal 90, strength only, 3 days
{
  const t = T(b3, ex3, 0, [], [], ready(S1, 105))
  const r = t.raw!
  ok('ex3: ten Haaf 2,186.4, daily life 3,061.0', near(r.rmr, 2186.4) && near(r.base, 3061.0), [r.rmr, r.base])
  // Founder, Dec 18, 2026: a full body warms up 8 min (3 min cardio, 5 drills), not 10: 963.4 a week (was 1,044.8)
  ok('ex3: 3 sessions 963.4 a week = 137.6 a day, maintenance 3,198.6', near(t.training!.addOnWeek, 963.375, 0.1) && near(r.training, 137.625, 0.1) && near(r.m, 3198.6), [t.training!.addOnWeek, r.m])
  ok('ex3: 0.5% x 105 x 1,100 = 577.5 capped at 500', r.deficit === 500 && r.why === 'cap', r)
  ok('ex3: floor 2,569 (FFM 79.0), fuel floor 2,471', near(r.eaFloor, 2569.5) && near(r.fuelFloor, 2471.4) && near(r.floor, 2569.5), r)
  ok('ex3: about 2,700, up to 3,100, 210 g on a 95 kg reference weight', t.kcal === 2700 && t.kcalUpTo === 3100 && t.proteinG === 210 && near(r.refKg, 95.05, 0.01), [t.kcal, t.kcalUpTo, t.proteinG])
  ok('ex3: protein line names the reference weight', t.lines[2].startsWith('210 g of protein a day (2.2 g per kg of a 95 kg reference weight).'), t.lines[2])
  // "Show me both", 172 cm, 100 kg, no goal: BMI-30 reference weight 88.8 kg, "an 89 kg"; strength only: no run copy
  const both = T({ sex: 'both', age: 29, heightCm: 172, weightKg: 100 }, ex3, 0, [], [], { health: { flags: [], date: S1 } })
  ok('reference weight 89 kg: "an 89 kg", 1.8 g per kg = 160 g', both.proteinG === 160 && both.lines[2].startsWith('160 g of protein a day (1.8 g per kg of an 89 kg reference weight).'), both.lines[2])
  ok('strength only at maintenance: the line names lifts, not run times', both.lines[1] === 'You eat at maintenance: your weight holds while your lifts improve.', both.lines[1])
  ok('ex3: milestone 94.5 kg in 24 weeks, 90 kg in 34 weeks (July 2027)', t.milestoneKg === 94.5 && t.milestoneWeeks === 24 && t.goalWeeks === 34 && t.goalMonth === 'July 2027', [t.milestoneKg, t.milestoneWeeks, t.goalWeeks, t.goalMonth])
  ok('ex3: Mifflin x 1.5 for a beginner = 2,943.8', near(bmr(b3, 'beginner').kcal * 1.5, 2943.75, 0.01))
}
// 5. Example 4 (exclusion): woman, 19 y, 165 cm, 52 kg, goal 49
{
  const t = T(b4, ex4, 0, [], [], ready(S1, 52))
  ok('ex4: BMI 19.1 under 20, the goal is refused (review S7)', t.excluded === 'low-bmi' && t.goalRefused && t.direction === 'maintain' && t.goalMode === 'lose', [t.excluded, t.direction])
  // Founder, Dec 18, 2026: full B adds calf raises, the warm-up is the real one: 79.1 training (was 76.9)
  ok('ex4: Mifflin 1,295.3 x 1.5 + 79.1 training = 2,022.0 -> about 2,000, range 1,700 to 2,350', near(t.raw!.rmr, 1295.25, 0.01) && near(t.raw!.m, 2022.0) && t.kcal === 2000 && JSON.stringify(t.kcalRange) === '[1700,2350]', [t.raw!.m, t.kcalRange])
  ok('ex4: 95 g protein, weigh-in log off under 25', t.proteinG === 95 && !t.logOn, [t.proteinG, t.logOn])
  ok('ex4: refusal copy, no tappable minimum goal', t.lines[1] === 'That goal is below the range we support for your height. Your plan fuels your training at about 2,000 kcal.' && !t.lines.join(' ').match(/50\.5|54\.5|lowest/i), t.lines)
  ok('goalAllowed: 49 kg refused; a gain goal is fine', goalAllowed(b4, 49) === 'too-low' && goalAllowed(b4, 55) === 'ok')
  const gain = T({ ...b4, goalKg: 54.5 }, ex4, 0, [], [], ready(S1, 52))
  ok('ex4 with a 54.5 kg goal: gain, beginner 0.5% x 52 x 1,100 = 286', gain.direction === 'gain' && near(gain.raw!.surplus, 286, 0.01) && gain.kcal === 2300, [gain.direction, gain.raw!.surplus, gain.kcal])
}
// 6. Exclusions
{
  const st = ready(S1, 88)
  ok('no body numbers: no target, asks for weight', T(null, ex1, 0).excluded === 'no-data' && T({ ...b1, weightKg: 0 }, ex1, 0).needs.includes('weight'))
  const teen = T({ ...b1, age: 17 }, ex1, 0, [], [], st)
  ok('under 18: no calorie number, protein only, no goal', teen.kcal === null && teen.kcalRange === null && teen.proteinG === 160 && teen.goalMode === 'maintain' && teen.excluded === 'under-18', teen)
  ok('under 18: "still growing" line, no weigh-in log even if asked', teen.lines[0] === "You're still growing, so your plan fuels training and growth." && !T({ ...b1, age: 17 }, ex1, 0, [], [], { ...st, log: true }).logOn, teen.lines)
  ok('under 18 without the health screen: no protein either', T({ ...b1, age: 17 }, ex1, 0).proteinG === null)
  const unscreened = T(b1, ex1, 0)
  ok('no health screen: maintenance only, no protein grams, screen needed (review S2)', unscreened.direction === 'maintain' && unscreened.kcal === 3150 && unscreened.proteinG === null && unscreened.needs.includes('health-screen') && unscreened.lines.length === 2, unscreened)
  const stale = T(b1, ex1, 1, [], [], { ...st, health: { flags: [], date: '2026-11-01' } })
  ok('new loss goal after the screen: asked again', stale.excluded === 'health-screen' && stale.direction === 'maintain', stale.excluded)
  // Pregnancy and breastfeeding are offered to the female formula and "Show me both": tested on b1's numbers with 'both'
  const bb1: NutritionBody = { ...b1, sex: 'both' }
  const preg = T(bb1, ex1, 0, [], [], { ...st, health: { flags: ['pregnant'], date: S1 } })
  ok('pregnant: no number, no protein, no goal, midwife line', preg.kcal === null && preg.proteinG === null && preg.goalMode === 'maintain' && preg.lines[0] === 'Your midwife or doctor sets your nutrition during pregnancy.', preg)
  const feed = T(bb1, ex1, 0, [], [], { ...st, health: { flags: ['breastfeeding'], date: S1 } })
  ok('breastfeeding: maintenance, 330 to 400 kcal note', feed.direction === 'maintain' && feed.kcal === feed.maintenance && feed.lines[1].includes('330 kcal'), feed.lines)
  const malePreg = T(b1, ex1, 0, [], [], { ...st, health: { flags: ['pregnant', 'breastfeeding'], date: S1 } })
  ok('a stale pregnancy or breastfeeding answer never applies to the male formula (review S10)', malePreg.excluded === null && malePreg.kcal === 2650 && malePreg.proteinG === 195, malePreg.excluded)
  const ed = T(b1, ex1, 0, [], [], { ...st, health: { flags: ['eating-disorder'], date: S1 } })
  ok('eating disorder: no cut, number hidden, protein as a range, helpline, no why sheet', ed.kcal === null && ed.kcalHidden && ed.goalMode === 'maintain' && JSON.stringify(ed.proteinRange) === '[140,195]' && ed.proteinG === null && ed.helpline && ed.why.length === 0, ed)
  const edOn = T(b1, ex1, 0, [], [], { ...st, showKcal: true, health: { flags: ['eating-disorder'], date: S1 } })
  ok('eating disorder, number opted in: the maintenance range only', !edOn.kcalHidden && edOn.kcal === null && JSON.stringify(edOn.kcalRange) === '[2700,3600]', edOn.kcalRange)
  const kid = T(b1, ex1, 0, [], [], { ...st, health: { flags: ['kidney'], date: S1 } })
  ok('kidney disease: protein hidden, no cut', kid.proteinG === null && kid.proteinRange === null && kid.direction === 'maintain' && kid.excluded === 'kidney', kid)
  const dia = T(b1, ex1, 0, [], [], { ...st, health: { flags: ['diabetes'], date: S1 } })
  ok('diabetes on medication: maintenance until "My doctor said OK"', dia.direction === 'maintain' && dia.needs.includes('doctor-ok'), dia)
  ok('diabetes, doctor said OK: the cut runs', T(b1, ex1, 0, [], [], { ...st, doctorOk: S1, health: { flags: ['diabetes'], date: S1 } }).direction === 'lose')
  ok('settings toggle off: number hidden, protein stays', (() => { const x = T(b1, ex1, 0, [], [], { ...st, showKcal: false }); return x.kcalHidden && x.kcal === 2650 && x.proteinG === 195 && x.rangeLine === null })())
  // R12 "protein and tips only": no calorie figure in any line, exclusion line or why sheet once the number is hidden
  const fig = (xs: (string | null)[]) => xs.some((l) => l != null && /\d kcal|stays at \d/.test(l))
  const off = T(b1, ex1, 0, [], [], { ...st, showKcal: false })
  ok('settings toggle off: no calorie figure in the lines, no why sheet, protein line kept', !fig(off.lines) && off.why.length === 0 && off.lines.length === 1 && off.lines[0].startsWith('195 g of protein'), off.lines)
  const offLow = T({ sex: 'female', age: 30, heightCm: 165, weightKg: 60, goalKg: 53 }, ex1, 0, [], [], { ...ready(S1, 60), showKcal: false })
  ok('settings toggle off, goal refused: the refusal line carries no number', offLow.excluded === 'goal-too-low' && !fig([offLow.exclusionLine, ...offLow.lines]) && offLow.exclusionLine!.startsWith('That goal is below the range'), offLow.exclusionLine)
  const offFeed = T(bb1, ex1, 0, [], [], { ...st, showKcal: false, health: { flags: ['breastfeeding'], date: S1 } })
  ok('settings toggle off, breastfeeding: no kcal note', offFeed.excluded === 'breastfeeding' && !fig([offFeed.exclusionLine, ...offFeed.lines]), offFeed.exclusionLine)
  ok('eating disorder: no line carries a calorie figure, hidden or opted in', !fig([...ed.lines, ed.exclusionLine]) && !fig([...edOn.lines, edOn.exclusionLine]) && edOn.why.length === 0, [ed.lines, edOn.lines])
  const low = T({ sex: 'female', age: 30, heightCm: 165, weightKg: 60, goalKg: 53 }, ex1, 0, [], [], ready(S1, 60))
  ok('goal under BMI 20 (53 kg at 165 cm): refused, maintenance', low.excluded === 'goal-too-low' && low.goalRefused && low.direction === 'maintain', low.excluded)
  ok('70 years and older: BMI floor 22', T({ sex: 'male', age: 72, heightCm: 170, weightKg: 62, goalKg: 59 }, ex3, 0, [], [], ready(S1, 62)).excluded === 'low-bmi')
  ok('a powerlifting meet changes nothing (no race math)', T(b1, { ...ex1, race: { kind: 'powerlifting', date: '2026-12-13' } }, 1, [], [], st).raw!.why === 'pace')
}
// 7. Under-fueling check-in (R14) and the fast-loss pause
{
  const base = ready(S1, 88)
  const needed = T(b1, ex1, 0, [], [], { ...base, checkIns: [] })
  ok('no check-in yet: the cut waits for it', needed.excluded === 'check-in-needed' && needed.direction === 'maintain' && needed.needs.includes('check-in'), needed)
  const due = T(b1, ex1, 4, [], [], { ...base, today: '2026-12-30' })
  ok('30 days after the check-in: due, the cut runs during 7 days of grace', due.checkInDue && due.direction === 'lose', [due.checkInDue, due.direction])
  const missed = T(b1, ex1, 5, [], [], { ...base, today: '2027-01-06' })
  ok('no answer after 35 days: maintenance', missed.excluded === 'check-in-missed' && missed.direction === 'maintain', missed.excluded)
  const yes = T(b1, ex1, 4, [], [], { ...base, checkIns: [...base.checkIns!, { date: '2026-12-28', kg: 86.5, yes: true }], today: '2026-12-28' })
  ok('any yes: maintenance, see a doctor', yes.excluded === 'reds' && yes.direction === 'maintain' && yes.lines[1].includes('doctor'), yes.lines)
  const restart = { ...base, goalSet: '2027-01-04', health: { flags: [], date: '2027-01-04' }, checkIns: [{ date: '2026-12-28', kg: 86.5, yes: true }, { date: '2027-01-04', kg: 86.5, yes: false }], today: '2027-01-04' }
  ok('restart within 12 weeks of a yes: needs "My doctor said OK"', T(b1, ex1, 5, [], [], restart).excluded === 'reds-restart')
  ok('restart with the doctor OK and a new check-in: the cut runs', T(b1, ex1, 5, [], [], { ...restart, doctorOk: '2027-01-02' }).direction === 'lose')
  ok('fast-loss pause holds until a new goal', T(b1, ex1, 3, [], [], { ...base, paused: '2026-12-14', today: '2026-12-14' }).excluded === 'paused')
  const qf = redsQuestions('female'), qp = redsQuestions('female', true), qm = redsQuestions('male'), qb = redsQuestions('both')
  ok('female: 2 period questions with a "no periods for another reason" answer, then bone', qf.map((q) => q.id).join() === 'periods-stopped,cycle-long,bone' && qf[0].skip!.includes('contraception'), qf)
  ok('hormonal birth control: periods dropped, sex drive asked (review A4)', qp.map((q) => q.id).join() === 'bone,libido', qp)
  ok('male: bone, sex drive and morning erections', qm.map((q) => q.id).join() === 'bone,libido-erections', qm)
  ok('"Show me both": every question, each with a skip (review A11)', qb.length === 4 && qb.filter((q) => q.id !== 'bone').every((q) => q.skip === 'Not for me'), qb)
}
// 8. Floors and caps
{
  const st = ready(S1, 88)
  const lean = T(b1, ex1, 0, [], [], { ...st, bodyFatPct: 8 })
  ok('known body fat 8%: FFM 81 kg, the floor (2,720) shrinks the cut to 431', near(lean.raw!.ffm, 80.96, 0.01) && near(lean.raw!.deficit, 431.1, 0.2) && lean.raw!.why === 'floor', lean.raw)
  ok('floor: the shown target is rounded up to the floor (2,750), pace line', lean.kcal === 2750 && lean.lines[1] === 'Your target stays at 2,750 to fuel your 4 sessions. Your pace is now 0.4 kg a week.', [lean.kcal, lean.lines[1]])
  const zero = T(b3, ex3, 0, [], [], { ...ready(S1, 105), bodyFatPct: 10 })
  ok('under 250 kcal of cut left: eat at maintenance', zero.raw!.deficit === 0 && zero.raw!.why === 'floor-zero' && zero.direction === 'maintain' && zero.proteinG === 170, zero.raw)
  ok('body fat % can only raise FFM', ffmFor(88, 180, 30, 'male', 40) === ffmFor(88, 180, 30, 'male'))
  ok('deficit kept between 250 and 500', deficitPlan(ex3, 44, 1, true).kcal === 250 && deficitPlan(ex3, 105, 1, true).kcal === 500 && deficitPlan(ex3, 80, 1, true).kcal === 440)
  ok('surplus capped at 480 (beginner, 100 kg)', surplusPlan({ ...ex3, experience: 'beginner' }, 100, 1).kcal === 480 && near(surplusPlan({ ...ex3, experience: 'advanced' }, 80, 1).kcal, 220, 0.01))
  const noLog = T(b1, ex1, 0, [], [], { ...st, log: false })
  ok('no weigh-in log: the cut stays at 250 (review S1)', noLog.raw!.deficit === 250 && noLog.raw!.why === 'no-feedback' && noLog.lines[1].includes('Without regular weigh-ins') && noLog.lines[2].includes('4-week check-in'), noLog.lines)
  // The weigh-in log ships in v1.8 (app: WEIGH_IN_LOG = false): nothing may promise weigh-ins while it is off
  const keepLog = T(b2, ex2, 1, [], [], { health: { flags: [], date: S2 }, log: false })
  const keepOn = T(b2, ex2, 1, [], [], { health: { flags: [], date: S2 }, log: true })
  ok('no weigh-in log, maintain: the range line promises no weigh-ins', keepLog.rangeLine === 'Likely range: 2,050 to 2,750 kcal.' && keepOn.rangeLine === 'Likely range: 2,050 to 2,750 kcal. Your weigh-ins narrow it.', [keepLog.rangeLine, keepOn.rangeLine])
  ok('no weigh-in log, cut: no line, range or why mentions weigh-ins as running', ![...noLog.lines, ...noLog.why, noLog.rangeLine ?? ''].some((l) => /your weigh-ins/i.test(l)) && noLog.why.some((l) => l.includes('check-in')), noLog.why)
  const absF = T({ sex: 'female', age: 30, heightCm: 160, weightKg: 55, goalKg: 52 }, ex3, 0, [], [], ready(S1, 55))
  const absB = T({ sex: 'both', age: 30, heightCm: 160, weightKg: 55, goalKg: 52 }, ex3, 0, [], [], ready(S1, 55))
  ok('absolute floor: 1,200 (female formula), 1,500 ("both")', absF.raw!.absFloor === 1200 && absB.raw!.absFloor === 1500)
  ok('"both": resting burn is the average of both results, FFM from the male term', near(absB.raw!.rmr, (tenHaaf(55, 160, 30, 1) + tenHaaf(55, 160, 30, 0)) / 2, 0.01) && near(absB.raw!.ffm, ffmFor(55, 160, 30, 'male'), 0.01))
  ok('Mifflin constants: +5 male, -161 female', mifflin(60, 165, 30, 1) - mifflin(60, 165, 30, 0) === 166)
  const neg = T(b2, ex2, 1, [], [], { goalSet: S2, health: { flags: [], date: S2 }, correction: { kcal: -1000, date: S2 } })
  ok('a negative correction never takes the target under the floor (review A10)', neg.kcal === Math.ceil(neg.raw!.floor / 50) * 50 && neg.kcal! > neg.maintenance, [neg.kcal, neg.raw!.floor, neg.maintenance])
}
// 9. Rounding and display
{
  const ts = [T(b1, ex1, 0, [], [], ready(S1, 88)), T(b2, ex2, 1, [], [], { health: { flags: [], date: S2 } }), T(b3, ex3, 0, [], [], ready(S1, 105)), T(b4, ex4, 0, [], [], ready(S1, 52))]
  ok('kcal on 50s, protein on 5s', ts.every((t) => t.kcal! % 50 === 0 && t.proteinG! % 5 === 0), ts.map((t) => [t.kcal, t.proteinG]))
  ok('daily life + training = maintenance shown', ts.every((t) => t.base + t.exerciseKcalPerDay === t.maintenance))
  ok('deficit shown = maintenance shown - target shown, pace from it', ts.every((t) => t.deficit === (t.direction === 'lose' ? t.maintenance - t.kcal! : 0) && t.weeklyKg === -Math.round(t.deficit / 110) / 10))
  ok('range: +/- 15% in maintain and gain, only the top in lose', ts[1].kcalRange![0] === 2050 && ts[0].kcalRange === null && ts[0].kcalUpTo === 3050)
}
// 10. Training read from the plan
{
  ok('sign-up week reads week 1', weekLoads(ex1, 0).planWeek === 1 && near(exerciseKcalPerDay(ex1, 0, 88, 1.4).perDay, 233.0, 0.1))
  const done: RunLog = { type: 'run', key: '1:intervals', week: 1, sessionId: 'intervals', date: '2026-12-09', durationSec: 1200, distanceKm: 3, rpe: 7 }
  const st = ready(S1, 88)
  ok('a session done short or moved this week never lowers the number (review S12)', T(b1, ex1, 1, [done] as Log[], [], st).kcal === T(b1, ex1, 1, [], [], st).kcal)
  const frozen = { ...weekLoads(ex1, 1), items: weekLoads(ex1, 1).items.slice(0, 2) }
  ok('frozen Monday loads are used for their week only', exerciseKcalPerDay(ex1, 1, 88, 1.4, [], frozen).n === 2 && exerciseKcalPerDay(ex1, 2, 88, 1.4, [], frozen).n === 4)
  const walk = exerciseKcalPerDay({ ...ex4, runBase: false, fiveK: null }, 1, 52, 1.5).sessions.find((s) => s.id === 'easy')!
  ok('run-walk: jog km at 7:30, walk km at 12:30, walking counts 0.6', near(walk.addOn, 52 * (480 / 450 + 0.6 * (1230 / 750)) - 0.5 * 52 * (29 / 60), 0.01), walk)
  const most = T(b1, ex1, 0, [], [], { ...st, activity: 'most' })
  ok('on my feet most of the day: factor 1.4 + 0.3', near(most.raw!.pal, 1.7, 1e-9) && near(most.raw!.base, 2084.66 * 1.7, 0.01))
  const hyrox: Profile = { ...ex1, race: { kind: 'hyrox', date: '2026-12-13' } }
  const hr = exerciseKcalPerDay(hyrox, 1, 80, 1.4)
  const rd = hr.sessions.find((s) => s.id === 'race')!
  ok('HYROX day: 8 km run minus the daily-life rate + 33 min of stations at 7.5 METs, rough estimate', hr.rough && near(rd.addOn, 80 * 8 - 0.4 * 80 * (8 * 381 / 60) / 60 + 6.1 * 80 * 0.55, 0.01) && RACE_KM['deka-strong'] === 0, rd)
  ok('hybrid race: the why sheet says rough estimate', T(b1, hyrox, 1, [], [], st).why.some((x) => x.includes('rough estimate')))
  ok('strength session: (MET - factor) x kg x hours', near(loadKcal({ id: 'upper', day: 0, min: 60, met: 3.5 }, 100, 1.4).addOn, 210, 0.01))
}
// 11. Race weeks in a cut
{
  const st = ready(S1, 88)
  const p: Profile = { ...ex1, race: { kind: '10k', date: '2026-12-27' } } // Sunday of week 3
  const lines = [1, 2, 3, 4].map((w) => T(b1, p, w, [], [], { ...st, today: day(S1, 7 * w) }))
  ok('10 km race block 2 weeks out: 250 kcal cut', lines[0].raw!.deficit === 250 && lines[0].raw!.why === 'race-block', lines[0].raw)
  ok('taper, race week and week after: no cut', lines.slice(1).every((t) => t.raw!.deficit === 0 && t.direction === 'maintain') && lines[1].lines[1] === 'Race in 1 week: you eat at maintenance to arrive fueled.' && lines[2].lines[1] === 'Race this week: you eat at maintenance to arrive fueled.' && lines[3].lines[1].startsWith('Week after your race'), lines.map((t) => t.lines[1]))
  ok('protein drops back to 1.8 g/kg when the cut pauses', lines[1].proteinG === 160 && lines[0].proteinG === 195, lines.map((t) => t.proteinG))
}
// 12. Weight without weigh-ins: predicted, and the cut stops at the goal (review A1, S1)
{
  const b: NutritionBody = { sex: 'female', age: 22, heightCm: 165, weightKg: 58, goalKg: 56.5 }
  const p: Profile = { ...ex4, experience: 'intermediate' }
  const base = ready(S1, 58, { checkIns: [{ date: S1, kg: 58, yes: false }, { date: '2026-12-28', kg: 57.5, yes: false }] })
  const mid = T(b, p, 6, [], [], { ...base, today: '2027-01-04' })
  ok('log off under 25: weight predicted after 14 days, 250 kcal cut', mid.raw!.predicted === false && mid.raw!.deficit === 250 && !mid.logOn, mid.raw)
  const later = T(b, p, 9, [], [], { ...base, today: '2027-02-01' })
  ok('5 weeks after the last weight, predicted 56.5 kg: goal reached, maintenance', later.raw!.predicted && later.raw!.kg === 56.5 && later.direction === 'maintain' && later.lines[1] === 'You reached your goal: you eat at maintenance to hold it.', [later.raw!.kg, later.lines])
  const trendHit = T(b1, ex1, 6, [], daily(S1, 88, -1.5, 43).map((x) => ({ ...x, kg: Math.max(81, x.kg) })), { ...ready(S1, 88), today: '2027-01-11', checkIns: [{ date: '2027-01-04', kg: 81, yes: false }] })
  ok('trend weight at the goal: the cut stops', trendHit.direction === 'maintain' && trendHit.raw!.kg <= 82, trendHit.raw!.kg)
}
// 13. Weigh-in loop: eligibility, steps, noise, overrides
{
  /** Check-ins on the sign-up day and on day 28, at the weight of the series that day. */
  const stFor = (wi: WeighIn[], extra: NutritionState = {}) => ready(S1, 88, { checkIns: [{ date: S1, kg: 88, yes: false }, ...(wi[28] ? [{ date: wi[28].date, kg: wi[28].kg, yes: false }] : [])], ...extra })
  const early = weighInCheck(b1, ex1, 3, [], daily(S1, 88, -0.2, 21), stFor(daily(S1, 88, -0.2, 21), { today: '2026-12-20' }))
  ok('too few weeks (20 days): no change', !early.eligible && early.step === 0 && /28 days/.test(early.why), early)
  const sparse = daily(S1, 88, -0.2, 36).filter((_, k) => k % 7 === 0 || k % 7 === 3)
  const few = weighInCheck(b1, ex1, 5, [], sparse, stFor(daily(S1, 88, -0.2, 36), { today: '2027-01-04' }))
  ok('2 weigh-ins a week: not enough, no change', !few.eligible && few.step === 0, few)
  const flatW = daily(S1, 88, 0, 36)
  const flat = weighInCheck(b1, ex1, 5, [], flatW, stFor(flatW, { today: '2027-01-04' }))
  ok('weight flat while a 0.44 kg loss is planned: one step of 150', flat.eligible && flat.step === -150 && flat.needsYes, flat)
  const planW = daily(S1, 88, -0.44, 36)
  const onPlan = weighInCheck(b1, ex1, 5, [], planW, stFor(planW, { today: '2027-01-04' }))
  ok('on plan: eligible, no change', onPlan.eligible && onPlan.step === 0, onPlan)
  const noisyW = daily(S1, 88, -0.2, 36, 1.0)
  const noisy = weighInCheck(b1, ex1, 5, [], noisyW, stFor(noisyW, { today: '2027-01-04' }))
  ok('same gap with 1 kg day-to-day noise: 2 standard errors exceed it, no change (review A2)', noisy.eligible && noisy.step === 0 && 2 * noisy.se! > Math.abs(noisy.gap!), noisy)
  const weekly = [7, 14, 21, 28, 35, 42, 49].map((k) => ({ date: day(S1, k), kg: 88 - (0.44 / 7) * k }))
  const wk = weighInCheck(b1, ex1, 7, [], weekly, ready(S1, 88, { checkIns: [{ date: S1, kg: 88, yes: false }, { date: '2027-01-11', kg: weekly[5].kg, yes: false }], today: '2027-01-18' }))
  ok('1 weigh-in a week for 6 weeks: weekly path, 42-day window', wk.eligible && wk.path === 'weekly', wk)
  const fastW = daily(S1, 88, -1.0, 36)
  const fast = weighInCheck(b1, ex1, 5, [], fastW, stFor(fastW, { today: '2027-01-04', correction: { kcal: 0, date: '2026-12-30' } }))
  ok('losing more than 1% a week in a cut: pause now, no "yes", outside the 14-day spacing (review S5)', fast.pause && fast.card === 'fast-loss' && !fast.needsYes && fast.step === 0, fast)
  const m2 = { goalSet: S2, health: { flags: [], date: S2 }, today: '2026-12-28' } as NutritionState
  const fastM = weighInCheck(b2, ex2, 5, [], daily(S2, 62, -0.8, 36), m2)
  ok('fast loss at maintenance: plus 150 at once', fastM.step === 150 && fastM.correction === 150 && !fastM.needsYes && fastM.card === 'fast-loss', fastM)
  const bLog: NutritionBody = { sex: 'female', age: 22, heightCm: 165, weightKg: 58, goalKg: 54.5 }
  const viaCheckIns = weighInCheck(bLog, { ...ex4, experience: 'intermediate' }, 4, [], [], ready(S1, 58, { checkIns: [{ date: S1, kg: 58, yes: false }, { date: '2026-12-28', kg: 55.5, yes: false }], today: '2026-12-28' }))
  ok('no weigh-in log: 2 check-in weights 4 weeks apart still catch fast loss', viaCheckIns.pause && viaCheckIns.path === 'check-ins', viaCheckIns)
  const floorHit = weighInCheck(b2, ex2, 5, [], daily(S2, 62, 0.3, 36), { ...m2, correction: { kcal: -550, date: '2026-11-30' } })
  ok('weight rising with a target near the floor: no lower step, check-in card (review A10)', floorHit.step === 0 && floorHit.card === 'rising-at-floor', floorHit)
  const tr = weightTrend([{ date: S1, kg: 80 }, { date: day(S1, 1), kg: 81 }, { date: day(S1, 3), kg: 80 }])
  ok('trend: a = 1 - 0.9^days, seeded with the first weigh-in', tr[0].trend === 80 && near(tr[1].trend, 80.1, 1e-9) && near(tr[2].trend, 80.1 + (1 - 0.81) * (80 - 80.1), 1e-9), tr)
  const sl = weightSlope(daily(S1, 80, -0.5, 28, 0), S1, day(S1, 27))!
  ok('slope: least squares in kg a week, zero error on a straight line', near(sl.slope, -0.5, 1e-9) && near(sl.se, 0, 1e-9) && sl.n === 28, sl)
}
// 14. Helpers
{
  ok('age from birth month and year', ageAt(2008, 12, '2026-12-04') === 17 && ageAt(2008, 11, '2026-12-04') === 18)
  ok('weekly add-on exported per day', near(exerciseKcalPerDay(ex3, 1, 105, 1.4).perDay * 7, 963.375, 0.1))
}
// 15. Review fixes (Dec 2026): safety copy and the card
{
  const st = ready(S1, 88)
  // S1: breastfeeding is maintenance plus the 330/400 note, also with a gain goal
  const bfGain = T({ ...b2, goalKg: 66 }, ex1, 0, [], [], { goalSet: S1, health: { flags: ['breastfeeding'], date: S1 } })
  const gainOnly = T({ ...b2, goalKg: 66 }, ex1, 0, [], [], { goalSet: S1, health: { flags: [], date: S1 } })
  ok('breastfeeding with a gain goal: no surplus, maintenance and the 330 kcal note (review S1)', gainOnly.direction === 'gain' && bfGain.direction === 'maintain' && bfGain.surplus === 0 && bfGain.kcal === bfGain.maintenance && bfGain.excluded === 'breastfeeding' && bfGain.exclusionLine!.includes('330 kcal'), [bfGain.direction, bfGain.exclusionLine])
  // S3: no fueling tips without a number or with an eating disorder; number-free tips when the number is hidden
  const race = { health: { flags: [] as NonNullable<NutritionState['health']>['flags'], date: S2 } }
  const tipsOf = (b: NutritionBody, extra: NutritionState = {}) => T(b, ex2, 7, [], [], { ...race, ...extra }).tips
  const shownTips = tipsOf(b2)
  ok('race week, number shown: carb tips that say eating above the number is planned', shownTips.length === 2 && shownTips[0].includes('Eating above your number on these days is planned.'), shownTips)
  ok('race week, pregnant, eating disorder or under 18: no tips (review S3)', tipsOf(b2, { health: { flags: ['pregnant'], date: S2 } }).length === 0 && tipsOf(b2, { health: { flags: ['eating-disorder'], date: S2 } }).length === 0 && tipsOf({ ...b2, age: 17 }).length === 0)
  const hiddenTips = tipsOf(b2, { showKcal: false })
  ok('race week, number hidden: the tips stay, with no "your number"', hiddenTips.length === 2 && !hiddenTips.some((x) => /number/i.test(x)), hiddenTips)
  // S6: the health question asked again for a new loss goal does not say protein is locked when it shows
  const again = T(b1, ex1, 1, [], [], { ...st, health: { flags: [], date: '2026-11-01' } })
  const first = T(b1, ex1, 0)
  ok('health asked again: its own line, protein still shows (review S6)', again.excluded === 'health-screen' && again.proteinG === 160 && again.exclusionLine === 'New goal: answer the health question again to start your cut. You eat at maintenance until then.' && first.exclusionLine!.includes('unlock your goal and protein target'), again.exclusionLine)
  // S7: a goal under the BMI floor typed on a later day is refused at once, before any health re-ask
  const lowLater = T({ sex: 'female', age: 30, heightCm: 165, weightKg: 60, goalKg: 53 }, ex1, 1, [], [], { goalSet: '2026-12-07', health: { flags: [], date: S1 }, today: '2026-12-07' })
  ok('too-low goal set later: refused at once, no health re-ask (review S7)', lowLater.excluded === 'goal-too-low' && lowLater.goalRefused && !lowLater.needs.includes('health-screen'), [lowLater.excluded, lowLater.needs])
  // S9: kidney disease with a gain goal says why protein is missing
  const kidGain = T({ ...b1, goalKg: 95 }, ex1, 0, [], [], { ...st, health: { flags: ['kidney'], date: S1 } })
  ok('kidney disease with a gain goal: the surplus line, then "your doctor or dietitian sets your protein" (review S9)', kidGain.direction === 'gain' && kidGain.proteinG === null && kidGain.exclusionLine!.startsWith('Eating ') && kidGain.exclusionLine!.endsWith('Your doctor or dietitian sets your protein.'), kidGain.exclusionLine)
  // UX-02: the why sheet ends on the card's number
  const lastKcal = (t: NutritionTarget) => { const xs = t.why.flatMap((l) => [...l.matchAll(/([\d,]+) kcal/g)].map((m) => +m[1].replace(/,/g, ''))); return xs[xs.length - 1] }
  const cut = T(b1, ex1, 0, [], [], { ...st, log: false })
  const gain = T({ ...b4, goalKg: 54.5 }, ex4, 0, [], [], ready(S1, 52))
  const keep = T(b2, ex2, 1, [], [], { health: { flags: [], date: S2 }, log: false })
  ok('why sheet: maintenance, then the cut or the surplus, ends on the headline (review UX-02)', lastKcal(cut) === cut.kcal && cut.why.includes('Maintenance: about 3,150 kcal a day holds your weight.') && cut.why.includes('Your cut: 250 kcal less a day, so about 2,900 kcal.') && lastKcal(gain) === gain.kcal && gain.why.some((l) => l.startsWith('Your gain: ')) && lastKcal(keep) === keep.kcal, [cut.why, gain.why, keep.why])
  // UX-05: the card keeps line 2 and the protein rate; line 1 and "This is a starting estimate" are in the why sheet
  ok('card: line 2 and the protein rate only (review UX-05)', JSON.stringify(cut.card) === JSON.stringify([cut.lines[1], '2.2 g of protein per kg of body weight.']) && T(b3, ex3, 0, [], [], ready(S1, 105)).card[1] === '2.2 g of protein per kg of a 95 kg reference weight.', cut.card)
  ok('why sheet: the starting-estimate sentence when there is no cut', keep.why[keep.why.length - 1] === 'This is a starting estimate: it updates each Monday with your plan.' && keep.card.length === 2, keep.why)
  const hidden = T(b1, ex1, 0, [], [], { ...st, showKcal: false })
  const asRate = (t: NutritionTarget, rate: string) => t.lines.map((l) => (/ g of protein a day \(/.test(l) ? rate : l))
  ok('card with the number hidden: the same lines, the protein line as a rate (the headline holds the grams)', hidden.proteinG != null && JSON.stringify(hidden.card) === JSON.stringify(asRate(hidden, '2.2 g of protein per kg of body weight.')) && !hidden.card.some((l) => /\d kcal/.test(l)), hidden.card)
  const teenCard = T({ ...b1, age: 17 }, ex1, 0, [], [], st).card
  ok('card under 18: "still growing", then the protein rate, no starting-estimate sentence', JSON.stringify(teenCard) === JSON.stringify(["You're still growing, so your plan fuels training and growth.", '1.8 g of protein per kg of body weight.']), teenCard)
  ok('card without a number (pregnant): the same lines as before', JSON.stringify(preg0().card) === JSON.stringify(preg0().lines))
  function preg0() { return T({ ...b2, goalKg: undefined }, ex1, 0, [], [], { health: { flags: ['pregnant'], date: S1 } }) }
}
// 16. Copy rules on every line built above

// Dec 17, 2026: the goal screens' estimate at the pace she really gets (docs/coaching/08-nutrition.md gaps 7 and 8)
{
  const e = goalEstimate(ex1, 88, 82, S1, NEW_MEMBER_FEEDBACK)!
  const full = goalEstimate(ex1, 88, 82, S1, Infinity)!
  const none = goalEstimate(ex1, 88, 82, S1, 0)!
  ok('new member, loss: 250 kcal (0.2 kg) for 3 weeks, then 0.5% capped (0.44 kg)', near(e.first, NO_FEEDBACK_DEFICIT / 1100, 0.001) && near(e.full, 0.44, 0.001) && e.mode === 'lose', e)
  ok('new member, loss: longer than the full pace, shorter than no weigh-ins at all', e.weeks! > full.weeks! && e.weeks! < none.weeks!, [e.weeks, full.weeks, none.weeks])
  ok('new member, loss: about 3 weeks at 250 then the full pace (88 to 82 kg: 15 to 17 weeks)', e.weeks! >= 15 && e.weeks! <= 17, e.weeks)
  ok('the line: both paces, in her unit', goalEstimateLine(ex1, e, NEW_MEMBER_FEEDBACK) === `About ${e.weeks} weeks: 0.2 kg a week for 3 weeks, then 0.4 kg.`, goalEstimateLine(ex1, e, NEW_MEMBER_FEEDBACK))
  ok('the line, lb', goalEstimateLine({ ...ex1, units: { height: 'cm', weight: 'lb' } }, e, NEW_MEMBER_FEEDBACK).includes('0.5 lb a week for 3 weeks, then 1 lb.'), goalEstimateLine({ ...ex1, units: { height: 'cm', weight: 'lb' } }, e, NEW_MEMBER_FEEDBACK))
  ok('weigh-ins off: one pace, and how to go faster', goalEstimateLine(ex1, none, 0) === `About ${none.weeks} weeks at 0.2 kg a week. Daily weigh-ins allow up to 0.4 kg.`, goalEstimateLine(ex1, none, 0))
  ok('weigh-ins counting: one pace', goalEstimateLine(ex1, full, Infinity) === `About ${full.weeks} weeks at 0.4 kg a week.`, goalEstimateLine(ex1, full, Infinity))
  const g1 = goalEstimate({ ...ex1, experience: 'beginner' }, 70, 76, S1)!, g3 = goalEstimate({ ...ex1, experience: 'advanced' }, 70, 76, S1)!
  ok('gain: the pace of her level (0.5% beginner, 0.25% advanced), no 3-week wait', near(g1.full, 0.35, 0.001) && near(g3.full, 0.175, 0.001) && g1.first === g1.full && g3.weeks! > g1.weeks!, [g1, g3])
  ok('inside the 2% band: no estimate (maintenance)', goalEstimate(ex1, 88, 87, S1) === null)
  // Dec 18, 2026: big days have no cut, so the goal date, the milestone and the plan line lose only on the other days
  const five = cutShareOf([{}, {}])
  ok('cut share: 2 big days leave 5 of 7 days with the cut', near(five, 5 / 7, 1e-9) && cutShareOf() === 1 && cutShareOf([]) === 1, five)
  const wAll = weeksTo(ex1, 'lose', 88, 0, 82, Infinity)!, wFive = weeksTo(ex1, 'lose', 88, 0, 82, Infinity, null, undefined, five)!
  ok('goal date with 2 big days: about 7/5 as long (88 to 82 kg)', wFive > wAll && near(wFive / wAll, 7 / 5, 0.12), [wAll, wFive])
  const kAll = projectKg(ex1, 'lose', 88, 0, 4, 0, Infinity), kFive = projectKg(ex1, 'lose', 88, 0, 4, 0, Infinity, null, undefined, five)
  ok('4-week projection with 2 big days: 5/7 of the loss', near((88 - kFive) / (88 - kAll), 5 / 7, 0.01), [kAll, kFive])
  ok('a gain ignores big days (no cut to skip)', weeksTo(ex1, 'gain', 70, 0, 76, Infinity) === weeksTo(ex1, 'gain', 70, 0, 76, Infinity, null, undefined, five))
  // The target's own feedback weeks: off, the 21-day wait, then counting
  const fbOf = (wi: WeighIn[], st: NutritionState) => T(b1, ex1, 2, [], wi, { ...ready(S1, 88), today: day(S1, 14), feedbackSpan: true, ...st }).feedbackWeeks
  ok('target feedback weeks: weigh-ins off, none', fbOf([], { log: false }) === 0)
  const wait = fbOf([{ date: day(S1, 7), kg: 87.8 }, { date: day(S1, 14), kg: 87.6 }], { log: true })
  ok('target feedback weeks: the 21-day wait, then every week', typeof wait === 'object' && wait.after >= 1 && wait.after <= 3, wait)
  ok('target feedback weeks: weigh-ins over 3 weeks, every week', fbOf(daily(day(S1, -14), 88.6, -0.3, 29), { log: true }) === Infinity)
}
// Dec 17, 2026: the fueling tips still ahead this week, for the Fuel tab
{
  const t = { tips: ['Tuesday run', 'Saturday run', 'race carbs'], training: { heavyDays: [{ day: 1, min: 95 }, { day: 5, min: 100 }] } } as unknown as NutritionTarget
  ok('tipsAhead: heavy days from today on, race tips always', tipsAhead(t, 3).join() === 'Saturday run,race carbs' && tipsAhead(t, 0).length === 3 && tipsAhead(t, 6).join() === 'race carbs')
}

{
  const txt = all.flatMap((t) => [...t.lines, ...t.card, ...t.why, ...t.tips, t.rangeLine ?? ''])
  ok(`copy: no em dash, every sentence under 30 words (${txt.length} lines)`, txt.every((x) => !/\u2014/.test(x) && x.split(/[.:] /).every((s) => s.split(' ').length < 30)), txt.filter((x) => /\u2014/.test(x) || x.split(/[.:] /).some((s) => s.split(' ').length >= 30)))
  ok('copy: no "calories burned", no streaks', !txt.some((x) => /burned|streak/i.test(x)))
}
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
