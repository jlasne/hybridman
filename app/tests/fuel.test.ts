// Tests for the app glue of the calorie and protein target (src/engine/fuel.ts), on fixed dates.
// Run: npm run test:nutrition (builds and runs tests/nutrition.test.ts, then this file)
import {
  WEIGH_IN_LOG, applyFuel, bodyPatch, checkInDueDate, checkInPatch, checkInStatus, checkInYes, deleteBodyPatch, doctorOkPatch,
  freezePatch, fuelState, fuelTarget, fuelWeek, goalPatch, healthOptions, healthPatch, makeWeightPatch, startNutrition, weightPatch, asksContraception,
  toggleHealth, healthStart, migrateFuel, planKey, fuelNotice, cellsOf, NOTICE_ACT, HEALTH_LABEL, HEALTH_NONE, HEALTH_SUB, CONTRACEPTION_Q, CONTRACEPTION_SUB, type FuelPatch,
} from '../src/engine/fuel'
import { runAnswer } from '../src/engine/guide'
import { DEFICIT_MAX, DEFICIT_MIN, MEET_ARRIVE_DAYS, MEET_MIN_SURPLUS, NO_FEEDBACK_DEFICIT, NUTRITION_DISCLAIMER, SURPLUS_MAX, meetPreview, meetRace, nutritionTarget, projectKg, redsQuestions, tenHaaf, weekLoads } from '../src/engine/nutrition'
import { addDays, iso, parseIso } from '../src/engine/dates'
import type { AppState, BodyStats, NutritionData, Profile } from '../src/engine/types'

let pass = 0, fail = 0
const ok = (name: string, cond: boolean, info: unknown = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + JSON.stringify(info)}`) }
const day = (d0: string, n: number) => iso(addDays(parseIso(d0), n))

// Example 1 of docs/nutrition.md: man, 30 y, 180 cm, 88 kg, goal 82, balanced, Mon Tue Thu Sat, signed up Monday 30 Nov 2026
const S = '2026-11-30'
const p1: Profile = { name: 'A', mode: 'hybrid', priority: 'balanced', days: [0, 1, 3, 5], experience: 'intermediate', setup: 'gym', fiveK: 1500, baselines: {}, startDate: S, firstDay: null, swaps: {} }
const b1: BodyStats = { sex: 'male', age: 30, heightCm: 180, weightKg: 88, goalKg: 82 }
const app = (profile: Profile | null, nutrition?: NutritionData): AppState => ({ version: 1, profile, logs: [], weeks: {}, skipped: {}, ...(nutrition ? { nutrition } : {}) })
/** Body + goal + health "None of these" on the sign-up day (what onboarding stores), plus extra fields. */
const started = (b: BodyStats, extra: NutritionData = {}): NutritionData => ({ ...startNutrition(b, [], S)!, ...extra })
const MON = '2026-12-07' // week 1, Monday

// 1. The weigh-in log ships in v1.8 and is opt-in: log = false until the member turns weekly weigh-ins on
{
  ok('WEIGH_IN_LOG is on (v1.8)', WEIGH_IN_LOG === true)
  ok('fuelState: today and log false, no correction, no weigh-ins', (() => { const st = fuelState({ goalSet: S }, MON); return st.today === MON && st.log === false && st.correction === undefined && st.goalSet === S })())
  ok('fuelState: log true once opted in, the correction only then', (() => { const on = fuelState({ goalSet: S, log: true, correction: { kcal: -100, date: S } }, MON); const off = fuelState({ goalSet: S, log: false, correction: { kcal: -100, date: S } }, MON); return on.log === true && on.correction?.kcal === -100 && off.log === false && off.correction === undefined })())
  ok('fuelWeek: the plan week of the date, never under 0', fuelWeek(p1, MON) === 1 && fuelWeek(p1, '2026-11-29') === 0 && fuelWeek(p1, parseIso('2026-12-13')) === 1)
}
// 2. Saves without body numbers, targets off
{
  ok('no profile: null', fuelTarget(app(null), MON) === null)
  const v16 = JSON.parse(JSON.stringify({ version: 1, profile: p1, logs: [], weeks: {}, skipped: {}, connections: { health: false, garmin: false, strava: false } })) as AppState
  const f = fuelTarget(v16, MON)!
  ok('a v1.6 save (no body, no nutrition): the no-data target, asks for the weight', f.target.excluded === 'no-data' && f.target.needs.join() === 'weight' && f.target.kcal === null && f.target.lines[0].startsWith('Add your weight'), f.target)
  ok('targets switched off: null', fuelTarget(app({ ...p1, body: b1 }, { ...started(b1), off: true }), MON) === null)
  ok('no body: nothing to freeze', freezePatch(app(p1), MON) === null)
}
// 3. Safety screens before any cut
{
  const noHealth = fuelTarget(app({ ...p1, body: b1 }, { goalSet: S, goalStartKg: 88, weightDate: S }), MON)!.target
  ok('loss goal, health screen not answered: maintenance, no protein, needs the health screen', noHealth.direction === 'maintain' && noHealth.excluded === 'health-screen' && noHealth.needs.includes('health-screen') && noHealth.proteinG === null && noHealth.kcal === noHealth.maintenance, noHealth)
  const noCheck = fuelTarget(app({ ...p1, body: b1 }, started(b1)), MON)!.target
  ok('health "None of these", no check-in yet: maintenance, check-in needed', noCheck.excluded === 'check-in-needed' && noCheck.direction === 'maintain' && checkInStatus(noCheck) === 'needed' && noCheck.needs.includes('check-in'), noCheck)
}
// 4. After a check-in with every answer no: the 250 kcal cut, because there is no weigh-in log
{
  const s0 = app({ ...p1, body: b1 }, started(b1))
  const answers = Object.fromEntries(redsQuestions('male').map((q) => [q.id, 'no' as const]))
  const s1 = applyFuel(s0, checkInPatch(s0, { answers, kg: 88 }, MON))
  const f = fuelTarget(s1, MON)!
  ok('check-in saved: one CheckIn, no yes, weight dated today', s1.nutrition!.checkIns!.length === 1 && s1.nutrition!.checkIns![0].yes === false && s1.nutrition!.weightDate === MON && s1.profile!.body!.weightKg === 88, s1.nutrition)
  ok('the cut runs at 250 kcal a day ("no-feedback")', f.target.direction === 'lose' && f.target.raw!.deficit === NO_FEEDBACK_DEFICIT && f.target.raw!.why === 'no-feedback' && f.target.deficit === 250, f.target.raw)
  ok('no-feedback copy: small cut, update the weight at each check-in', f.target.lines[1] === 'Eating 250 kcal less a day takes off about 0.2 kg a week. Without regular weigh-ins, we keep the cut small.' && f.target.lines[2].includes('4-week check-in') && !f.target.logOn, f.target.lines)
  const withLog = nutritionTarget(s1.profile!.body, p1, 1, [], [], { ...f.st, log: undefined, feedbackSpan: undefined })
  ok('the same member with the log on by default (30 y) would cut 484: the constant is what keeps it at 250', Math.round(withLog.raw!.deficit) === 484 && withLog.raw!.why === 'pace', withLog.raw)
  // Review L4: in the app, weigh-ins lift the cap only once weights span 21 days (the fast-loss check can then fire)
  const fresh1 = nutritionTarget(s1.profile!.body, p1, 1, [], [{ date: MON, kg: 88 }], { ...f.st, log: true })
  ok('app: the first weigh-in keeps the 250 cap, with its own line', fresh1.raw!.deficit === 250 && fresh1.raw!.why === 'no-feedback' && fresh1.lines[1].endsWith('until your weigh-ins cover 3 weeks.'), fresh1.lines)
  // 21-day rule (founder 2026-12-05): feedback once the weekly path is eligible or a weight sits 21+ days before the latest
  const viaApp = (wi: { date: string; kg: number }[], today: string, extra: NutritionData = {}) => {
    const s = applyFuel(s1, { nutrition: { log: true, weighIns: wi, weightDate: wi[wi.length - 1].date, ...extra }, body: { ...b1, weightKg: wi[wi.length - 1].kg } })
    return fuelTarget(s, today)!.target
  }
  const first = viaApp([{ date: MON, kg: 88 }], MON)
  ok('21-day rule: the first weigh-in keeps the 250 cap', first.raw!.deficit === 250 && first.raw!.why === 'no-feedback' && first.lines[1].endsWith('until your weigh-ins cover 3 weeks.'), first.raw)
  const d20 = viaApp([{ date: MON, kg: 88 }, { date: day(MON, 20), kg: 87.7 }], day(MON, 20))
  ok('21-day rule: weights 20 days apart still keep the cap', d20.raw!.deficit === 250 && d20.raw!.why === 'no-feedback', d20.raw)
  const d21 = viaApp([{ date: MON, kg: 88 }, { date: day(MON, 21), kg: 87.6 }], day(MON, 21))
  ok('21-day rule: a weight 21 days before the latest lifts the cap (up to 500)', d21.raw!.deficit > 250 && d21.raw!.deficit <= 500 && d21.raw!.why === 'pace', d21.raw)
  const wk6 = [0, 7, 14, 21, 28, 35].map((k) => ({ date: day(MON, k), kg: Math.round((88 - 0.06 * k) * 100) / 100 }))
  const six = viaApp(wk6, day(MON, 35), { checkIns: [{ date: MON, kg: 88, yes: false }, { date: day(MON, 28), kg: wk6[4].kg, yes: false }] })
  ok('21-day rule: 6 weekly weigh-ins lift the cap (the weekly path always spans 29+ days)', six.raw!.deficit > 250 && six.raw!.why === 'pace', six.raw)
  // A stale single weigh-in: the predicted weight assumes the 250 cut, never the lifted one (review finding, 21-day rule)
  const stale = viaApp([{ date: MON, kg: 88 }], day(MON, 21))
  const staleDrop = 88 - stale.raw!.kg
  ok('21-day rule: a stale first weigh-in predicts the weight at the 250 cut', stale.raw!.predicted && Math.abs(staleDrop - (3 * 250 * 7) / 7700) < 0.05, { kg: stale.raw!.kg, drop: staleDrop })
  ok('status: no check-in due', checkInStatus(f.target) === 'none' && checkInDueDate(s1) === '2027-01-04')
}
// 5. The 4-week check-in: due after 28 days, missed after 35
{
  const s = app({ ...p1, body: b1 }, started(b1, { checkIns: [{ date: S, kg: 88, yes: false }] }))
  const due = fuelTarget(s, day(S, 30))!.target
  ok('30 days after the check-in: due, the cut still runs', checkInStatus(due) === 'due' && due.direction === 'lose' && due.raw!.deficit === 250, [checkInStatus(due), due.direction])
  const missed = fuelTarget(s, day(S, 36))!.target
  ok('36 days after: missed, maintenance', checkInStatus(missed) === 'missed' && missed.direction === 'maintain' && missed.excluded === 'check-in-missed', missed.excluded)
  ok('due date: 28 days after the last check-in since the goal', checkInDueDate(s) === day(S, 28) && checkInDueDate(app(p1)) === null)
  const yesAns = { bone: 'yes' as const, 'libido-erections': 'no' as const }
  const sy = applyFuel(s, checkInPatch(s, { answers: yesAns, kg: 87 }, day(S, 28)))
  const ty = fuelTarget(sy, day(S, 28))!.target
  ok('any yes: maintenance and the doctor line', ty.excluded === 'reds' && ty.direction === 'maintain' && ty.lines[1].includes('doctor'), ty.lines)
  const restart = applyFuel(applyFuel(sy, goalPatch({ ...b1, weightKg: 87 }, day(S, 42))), healthPatch(sy, [], day(S, 42)))
  ok('a new goal within 12 weeks of the yes: needs "My doctor said OK"', fuelTarget(restart, day(S, 42))!.target.needs.includes('doctor-ok'))
  const okd = applyFuel(applyFuel(restart, doctorOkPatch(day(S, 42))), checkInPatch(restart, { answers: { bone: 'no', 'libido-erections': 'no' }, kg: 87 }, day(S, 42)))
  ok('doctor OK and a new check-in: the cut runs again', fuelTarget(okd, day(S, 42))!.target.direction === 'lose')
}
// 6. Eating disorder, under 18
{
  const ed = fuelTarget(app({ ...p1, body: b1 }, started(b1, { health: { flags: ['eating-disorder'], date: S } })), MON)!.target
  ok('eating disorder: number hidden by default, helpline, no cut, protein range', ed.kcalHidden && ed.kcal === null && ed.helpline && ed.direction === 'maintain' && ed.proteinRange != null, ed)
  const teen = fuelTarget(app({ ...p1, body: { ...b1, age: 17 } }, started({ ...b1, age: 17 })), MON)!.target
  ok('under 18: the growing line, no number, no goal', teen.excluded === 'under-18' && teen.lines[0] === "You're still growing, so your plan fuels training and growth." && teen.kcal === null && teen.goalMode === 'maintain', teen.lines)
}
// 7. "Show me both"
{
  const bb: BodyStats = { sex: 'both', age: 30, heightCm: 172, weightKg: 70 }
  const s = app({ ...p1, body: bb }, started(bb))
  const t = fuelTarget(s, MON)!.target
  ok('"both": a number and protein at maintenance, resting burn the average of both formulas', t.kcal != null && t.proteinG === 125 && Math.abs(t.raw!.rmr - (tenHaaf(70, 172, 30, 1) + tenHaaf(70, 172, 30, 0)) / 2) < 0.01, [t.kcal, t.proteinG])
  ok('"both": pregnancy and breastfeeding are offered, as for the female formula; not for male', healthOptions('both').length === 6 && healthOptions('female').length === 6 && healthOptions('male').join() === 'eating-disorder,kidney,diabetes,doctor')
  ok('"both": the birth control question is asked once, not for male', asksContraception('both') && asksContraception('female') && !asksContraception('female', false) && !asksContraception('male'))
  const qs = redsQuestions('both')
  const skipAll = Object.fromEntries(qs.map((q) => [q.id, q.skip ? 'skip' as const : 'no' as const]))
  ok('"both": "Not for me" on every question never counts as yes', !checkInYes('both', undefined, skipAll) && checkInYes('both', undefined, { ...skipAll, 'cycle-long': 'yes' }))
  const loss = applyFuel(s, bodyPatch(s, { ...bb, goalKg: 66 }, MON))
  ok('"both": a loss goal set a week after the health screen asks it again', fuelTarget(loss, MON)!.target.excluded === 'health-screen')
  const screened = applyFuel(loss, healthPatch(loss, [], MON))
  ok('"both": then the check-in', checkInStatus(fuelTarget(screened, MON)!.target) === 'needed')
  const done = applyFuel(screened, checkInPatch(screened, { answers: skipAll, kg: 70, contraception: false }, MON))
  const tl = fuelTarget(done, MON)!.target
  ok('"both" end to end: goal, health, check-in with skips, contraception saved, the 250 cut, the 1,500 floor', done.nutrition!.contraception === false && tl.direction === 'lose' && tl.raw!.deficit === 250 && tl.raw!.absFloor === 1500, [done.nutrition, tl.raw])
}
// 8. Patches
{
  const s = app({ ...p1, body: b1 }, started(b1, { checkIns: [{ date: S, kg: 88, yes: false }] }))
  const w = bodyPatch(s, { ...b1, weightKg: 87 }, MON)
  ok('weight edit: body saved, weight dated, the goal untouched', w.body!.weightKg === 87 && w.nutrition!.weightDate === MON && !('goalSet' in w.nutrition!), w)
  const g = bodyPatch(s, { ...b1, goalKg: 80 }, MON)
  ok('goal edit: goalSet today, start weight today, pause cleared', g.nutrition!.goalSet === MON && g.nutrition!.goalStartKg === 88 && 'paused' in g.nutrition! && !('weightDate' in g.nutrition!), g)
  const none = bodyPatch(s, { ...b1 }, MON)
  ok('same numbers: body only, no nutrition change', none.body != null && none.nutrition === undefined, none)
  const rm = applyFuel(s, bodyPatch(s, { ...b1, goalKg: undefined }, MON))
  ok('goal removed: goalKg gone from body, goalSet and goalStartKg cleared', !('goalKg' in rm.profile!.body!) && rm.nutrition!.goalSet === undefined && !('goalStartKg' in rm.nutrition!), rm)
  ok('goal removed: maintenance, no check-in asked', fuelTarget(rm, MON)!.target.goalMode === 'maintain' && fuelTarget(rm, MON)!.target.excluded === null)
  ok('goalPatch and weightPatch on their own', goalPatch(b1, MON).nutrition!.goalSet === MON && goalPatch({ ...b1, goalKg: undefined }, MON).nutrition!.goalSet === undefined && weightPatch(parseIso(MON)).nutrition!.weightDate === MON)
  const newLoss = applyFuel(s, bodyPatch(s, { ...b1, goalKg: 80 }, MON))
  ok('a new loss goal on a later day: the health screen is asked again', fuelTarget(newLoss, MON)!.target.needs.includes('health-screen'))
  const h = healthPatch(app(p1, { doctorOk: S, showKcal: true, health: { flags: [], date: S } }), ['doctor', 'eating-disorder', 'kidney'], MON)
  ok('health: flags in screen order, dated; a new doctor answer clears the old OK, a new eating disorder resets the number toggle', h.nutrition!.health!.flags.join() === 'eating-disorder,kidney,doctor' && h.nutrition!.health!.date === MON && 'doctorOk' in h.nutrition! && h.nutrition!.doctorOk === undefined && 'showKcal' in h.nutrition!, h)
  const same = healthPatch(app(p1, { doctorOk: S, health: { flags: ['diabetes'], date: S } }), ['diabetes'], MON)
  ok('health asked again with the same diabetes answer: the doctor OK stays', !('doctorOk' in same.nutrition!), same)
  ok('health "None of these" = []', healthPatch(app(p1), [], MON).nutrition!.health!.flags.length === 0)
  const fem: BodyStats = { sex: 'female', age: 28, heightCm: 165, weightKg: 62, goalKg: 59 }
  const sf = app({ ...p1, body: fem }, started(fem))
  const c = checkInPatch(sf, { answers: { 'periods-stopped': 'yes', bone: 'no', libido: 'no' }, kg: 61.84, contraception: true }, MON)
  ok('check-in: only the questions asked count (birth control drops the period questions), weight rounded to 0.1 kg', c.nutrition!.checkIns![0].yes === false && c.nutrition!.contraception === true && c.body!.weightKg === 61.8, c)
  const twice = applyFuel(applyFuel(sf, c), checkInPatch(applyFuel(sf, c), { answers: { bone: 'no', libido: 'no' }, kg: 61.5 }, MON))
  ok('a second check-in the same day replaces the first; contraception kept', twice.nutrition!.checkIns!.length === 1 && twice.nutrition!.checkIns![0].kg === 61.5 && twice.nutrition!.contraception === true, twice.nutrition)
  ok('"My doctor said OK" is dated', doctorOkPatch(MON).nutrition!.doctorOk === MON)
  const del = applyFuel(s, deleteBodyPatch())
  ok('delete body data: Profile.body and AppState.nutrition both gone, the no-data line again', !('body' in del.profile!) && !('nutrition' in del) && fuelTarget(del, MON)!.target.excluded === 'no-data', del)
  const st = startNutrition(b1, null, S)!
  ok('startNutrition: weight dated, goal started, health left unanswered when skipped', st.weightDate === S && st.goalSet === S && st.goalStartKg === 88 && st.health === undefined, st)
  ok('startNutrition: nothing to store without body or health', startNutrition(undefined, undefined, S) === undefined && startNutrition(undefined, [], S)!.health!.flags.length === 0)
  const tidy = applyFuel(app(p1, { showKcal: true, paused: S }), { nutrition: { paused: undefined } } as FuelPatch)
  ok('applyFuel: a key set to undefined is removed from the save', !('paused' in tidy.nutrition!) && tidy.nutrition!.showKcal === true && JSON.stringify(tidy.nutrition) === '{"showKcal":true}', tidy.nutrition)
}
// 9. Monday freeze: the week's planned sessions as first read; dropped sessions never lower the number
{
  const s = app({ ...p1, body: b1 }, started(b1))
  const f1 = freezePatch(s, MON)!
  ok('first look this week: stores weekLoads of week 1', f1.nutrition!.frozen!.week === 1 && JSON.stringify(f1.nutrition!.frozen) === JSON.stringify(weekLoads(p1, 1)), f1)
  const s1 = applyFuel(s, f1)
  ok('same week: nothing to store', freezePatch(s1, day(MON, 3)) === null)
  const kcal = fuelTarget(s1, day(MON, 3))!.target.maintenance
  const fewer = { ...s1, profile: { ...s1.profile!, days: [0, 3] } }
  ok('days dropped mid-week: the frozen Monday number holds', fuelTarget(fewer, day(MON, 3))!.target.maintenance === kcal && fuelTarget({ ...fewer, nutrition: { ...fewer.nutrition!, frozen: undefined } }, day(MON, 3))!.target.maintenance < kcal)
  const forced = freezePatch(fewer, day(MON, 3), true)!
  ok('force (the member changed her training): her new plan counts at once', forced.nutrition!.frozen!.items.length === 2, forced)
  ok('force with the same plan: nothing to store', freezePatch(s1, day(MON, 3), true) === null)
  const next = freezePatch(s1, day(MON, 7))!
  ok('next Monday: a new freeze for week 2', next.nutrition!.frozen!.week === 2)
  ok('targets off: nothing frozen', freezePatch({ ...s, nutrition: { off: true } }, MON) === null)
}
// 10. Fast loss between 2 check-in weights pauses the cut at once (R13 override)
{
  const b: BodyStats = { sex: 'male', age: 30, heightCm: 180, weightKg: 88, goalKg: 78 }
  const s = app({ ...p1, body: b }, started(b, { checkIns: [{ date: S, kg: 88, yes: false }] }))
  const fast = checkInPatch(s, { answers: { bone: 'no', 'libido-erections': 'no' }, kg: 84, contraception: undefined }, day(S, 28))
  ok('4 kg in 4 weeks (over 1% a week): paused today', fast.nutrition!.paused === day(S, 28), fast.nutrition)
  ok('paused: maintenance and the pause line', fuelTarget(applyFuel(s, fast), day(S, 28))!.target.excluded === 'paused')
  const slow = checkInPatch(s, { answers: { bone: 'no', 'libido-erections': 'no' }, kg: 87 }, day(S, 28))
  ok('1 kg in 4 weeks: no pause', slow.nutrition!.paused === undefined, slow.nutrition)
}
// 11. The health screen's taps
{
  ok('nothing picked at first; a tap picks', toggleHealth(null, 'kidney')!.join() === 'kidney')
  ok('answers keep the screen order', toggleHealth(['kidney'], 'pregnant')!.join() === 'pregnant,kidney')
  ok('"None of these" clears the others, any other answer clears it', toggleHealth(['kidney', 'doctor'], 'none')!.length === 0 && toggleHealth([], 'diabetes')!.join() === 'diabetes')
  ok('untapping the last answer goes back to nothing picked, never to "None of these"', toggleHealth(['kidney'], 'kidney') === null && toggleHealth([], 'none') === null)
  ok('a stored answer shown again: only the options this member sees', healthStart(['pregnant', 'kidney'], 'male')!.join() === 'kidney' && healthStart(['pregnant'], 'male') === null && healthStart([], 'male')!.length === 0 && healthStart(undefined, 'female') === null)
}
// 12. Review fixes (Dec 2026)
{
  const fem: BodyStats = { sex: 'female', age: 28, heightCm: 166, weightKg: 64, goalKg: 60 }
  // S4: an eating disorder or a pregnancy means no goal: healthPatch drops the goal weight and its date
  const sg = app({ ...p1, body: fem }, started(fem))
  const edp = applyFuel(sg, healthPatch(sg, ['eating-disorder'], MON))
  ok('eating disorder answered: the goal weight goes, with its goal date (review S4)', !('goalKg' in edp.profile!.body!) && edp.nutrition!.goalSet === undefined && edp.nutrition!.goalStartKg === undefined, [edp.profile!.body, edp.nutrition])
  const pr = applyFuel(sg, healthPatch(sg, ['pregnant'], MON))
  ok('pregnant answered: no goal either; kidney keeps the goal', !('goalKg' in pr.profile!.body!) && applyFuel(sg, healthPatch(sg, ['kidney'], MON)).profile!.body!.goalKg === 60)
  // S8: a weight typed in Profile during a cut runs the fast-loss override, as a check-in weight does
  const bc: BodyStats = { sex: 'male', age: 30, heightCm: 180, weightKg: 88, goalKg: 78 }
  const cutting = app({ ...p1, body: bc }, started(bc, { checkIns: [{ date: S, kg: 88, yes: false }] }))
  const typed = applyFuel(cutting, bodyPatch(cutting, { ...bc, weightKg: 84 }, day(S, 21)))
  ok('Profile weight 4 kg lower 3 weeks after the check-in: the cut pauses today (review S8)', typed.nutrition!.paused === day(S, 21) && fuelTarget(typed, day(S, 21))!.target.excluded === 'paused', typed.nutrition)
  const back = applyFuel(typed, bodyPatch(typed, { ...bc, weightKg: 87.5 }, day(S, 21)))
  ok('the same day, the weight set back (a stepper overshoot): the pause goes', back.nutrition!.paused === undefined && fuelTarget(back, day(S, 21))!.target.direction === 'lose', back.nutrition)
  const slowTyped = bodyPatch(cutting, { ...bc, weightKg: 87.5 }, day(S, 21))
  ok('a normal weight change: no pause', slowTyped.nutrition!.paused === undefined && !('paused' in slowTyped.nutrition!), slowTyped.nutrition)
  const old = applyFuel(cutting, { nutrition: { paused: day(S, 7) } })
  ok('a pause from an earlier day stays when a weight is typed', bodyPatch(old, { ...bc, weightKg: 87.5 }, day(S, 21)).nutrition!.paused === undefined && !('paused' in bodyPatch(old, { ...bc, weightKg: 87.5 }, day(S, 21)).nutrition!))
  // L5: a change to 'male' drops a pregnancy or breastfeeding answer
  const fp = app({ ...p1, body: fem }, startNutrition(fem, ['pregnant'], S))
  const toMale = applyFuel(fp, bodyPatch(fp, { ...fem, sex: 'male' }, MON))
  ok('sex changed to male with only "pregnant": the health screen is asked again, never "None of these" (review L5)', toMale.nutrition!.health === undefined && fuelTarget(toMale, MON)!.target.needs.includes('health-screen'), toMale.nutrition)
  const fk = app({ ...p1, body: fem }, startNutrition(fem, ['breastfeeding', 'kidney'], S))
  const toMale2 = applyFuel(fk, bodyPatch(fk, { ...fem, sex: 'male' }, MON))
  ok('sex changed to male with breastfeeding and kidney: kidney stays, with its date', toMale2.nutrition!.health!.flags.join() === 'kidney' && toMale2.nutrition!.health!.date === S, toMale2.nutrition)
  // L2: "Delete my body data" keeps the targets switched off
  const offS = app({ ...p1, body: b1 }, { ...started(b1), off: true, showKcal: true })
  const delOff = applyFuel(offS, deleteBodyPatch(offS))
  ok('targets off, then delete: still off, nothing else kept, no card (review L2)', JSON.stringify(delOff.nutrition) === '{"off":true}' && !('body' in delOff.profile!) && fuelTarget(delOff, MON) === null, delOff.nutrition)
  // L6: a v1.7 preview save (body with a goal, no nutrition) gets its goal dated once
  const preview = app({ ...p1, body: b1 })
  const mig = migrateFuel(preview, MON)
  ok('preview save: goal dated today, start weight today, weight dated (review L6)', mig.nutrition!.goalSet === MON && mig.nutrition!.goalStartKg === 88 && mig.nutrition!.weightDate === MON && migrateFuel(mig, day(MON, 7)) === mig, mig.nutrition)
  ok('a v1.7 onboarding save and a save without body: unchanged', migrateFuel(app({ ...p1, body: b1 }, started(b1)), MON).nutrition!.goalSet === S && migrateFuel(app(p1), MON).nutrition === undefined)
  const kgLater = applyFuel(applyFuel(mig, { nutrition: { health: { flags: [], date: MON } } }), checkInPatch(applyFuel(mig, { nutrition: { health: { flags: [], date: MON } } }), { answers: { bone: 'no', 'libido-erections': 'no' }, kg: 86.5 }, day(MON, 28)))
  ok('after the repair, a lower check-in weight keeps the cut (start weight held at 88)', fuelTarget(kgLater, day(MON, 28))!.target.goalMode === 'lose', fuelTarget(kgLater, day(MON, 28))!.target.goalMode)
}
// 13. The freeze where the app really changes the week (review L3, L4, L7)
{
  const s = app({ ...p1, body: b1 }, started(b1))
  const s1 = applyFuel(s, freezePatch(s, MON)!)
  const kcal = fuelTarget(s1, day(MON, 2))!.target.maintenance
  // "Can't train today?": a week override drops a session. weekLoads never reads overrides, frozen or not
  const dropped: AppState = { ...s1, weeks: { 1: { assign: { lower: null }, note: '', seen: true } } }
  ok('a session dropped with a week override: the number holds, frozen or not', fuelTarget(dropped, day(MON, 2))!.target.maintenance === kcal && fuelTarget({ ...dropped, nutrition: { ...dropped.nutrition!, frozen: undefined } }, day(MON, 2))!.target.maintenance === kcal)
  // The numbers guide's run answer and the Dashboard's race date change the plan key, so the app forces a new freeze
  const guided = { ...s1, profile: { ...s1.profile!, ...runAnswer('under10') } }
  ok('guide answer "under 10 min": the plan key moves', planKey(guided.profile) !== planKey(s1.profile) && planKey({ ...s1.profile!, name: 'Z', body: { ...b1, weightKg: 80 } }) === planKey(s1.profile))
  const g = freezePatch(guided, day(MON, 2), true)!
  ok('forced after the guide: the run-walk sessions replace the Monday runs', g != null && JSON.stringify(g.nutrition!.frozen!.items) !== JSON.stringify(s1.nutrition!.frozen!.items) && g.nutrition!.frozen!.items.some((x) => (x.walkKm ?? 0) > 0), g)
  ok('not forced after the guide: the old Monday plan would stay (why the app forces it)', freezePatch(guided, day(MON, 2)) === null)
  const raced = { ...s1, profile: { ...s1.profile!, race: { kind: 'marathon' as const, date: day(MON, 5) }, plannedRace: undefined } }
  ok('a race date added in race week: the plan key moves', planKey(raced.profile) !== planKey(s1.profile))
  const rf = applyFuel(raced, freezePatch(raced, day(MON, 2), true)!)
  ok('forced after the race date: the race is in the frozen week and the why sheet', rf.nutrition!.frozen!.race === 'marathon' && rf.nutrition!.frozen!.items.some((x) => x.id === 'race') && fuelTarget(rf, day(MON, 2))!.target.why.some((l) => l.includes('and your race')), rf.nutrition!.frozen)
}
// 14. Copy constants used by the forms
{
  const txt = [...Object.values(HEALTH_LABEL), ...Object.values(HEALTH_SUB), HEALTH_NONE, CONTRACEPTION_Q, CONTRACEPTION_SUB, NUTRITION_DISCLAIMER]
  ok('form copy: no em dash, short', txt.every((x) => !x.includes(String.fromCharCode(0x2014)) && x.split(' ').length < 30), txt)
}
// 15. Weight class for a meet (R15): the goal weight paces to a dated strength meet, inside every safety cap
{
  // Strength only, man 30 y, 180 cm, 88 kg, a streetlifting meet; health "None of these", a check-in, weekly weigh-ins
  const ps: Profile = { name: 'M', mode: 'strength', days: [0, 2, 4], experience: 'intermediate', setup: 'gym', fiveK: null, baselines: {}, startDate: S, firstDay: null, swaps: {} }
  const meetOn = (date: string): Profile => ({ ...ps, race: { kind: 'streetlifting', date } })
  const bl: BodyStats = { sex: 'male', age: 30, heightCm: 180, weightKg: 88, goalKg: 83 }
  const bg: BodyStats = { ...bl, goalKg: 92 }
  const st = (extra: object = {}) => ({ today: MON, goalSet: S, goalStartKg: 88, weightDate: S, health: { flags: [], date: S }, checkIns: [{ date: S, kg: 88, yes: false }], log: true, makeWeight: true, ...extra })
  const at = (p: Profile, b: BodyStats, x: object = {}, w = 1, ins: { date: string; kg: number }[] = []) => nutritionTarget(b, p, w, [], ins, st(x))
  const free = at(ps, bl, { makeWeight: undefined })

  // Safe: 20 weeks out, 5 kg to lose. The pace slows to land on 83 kg a week before the meet
  const far = at(meetOn('2027-05-01'), bl)
  const arriveFar = day('2027-05-01', -MEET_ARRIVE_DAYS)
  const needFar = (5 / ((parseIso(arriveFar).getTime() - parseIso(MON).getTime()) / 86_400_000 / 7)) * 1100
  ok('meet far away: a slower cut paced to the meet ("meet-pace"), at least 250', far.raw!.why === 'meet-pace' && Math.abs(far.raw!.deficit - needFar) < 1 && far.raw!.deficit >= DEFICIT_MIN && far.raw!.deficit < free.raw!.deficit, { far: far.raw, free: free.raw })
  ok('meet far away: the plan reaches 83 kg by the arrival date', far.meet != null && far.meet.ok && Math.abs(far.meet.reachKg - 83) < 0.05 && far.meet.arrive === arriveFar && far.meet.mode === 'lose', far.meet)
  ok('meet far away: the line names the class weight, the arrival date, and goes on the card', far.meetLine === 'Your plan reaches 83 kg by Sat, Apr 24, a week before your meet.' && far.card.includes(far.meetLine!) && far.lines[1].endsWith('paced to your meet.'), { l: far.meetLine, c: far.card })
  // Week by week, the paced plan lands on the class weight by the arrival date
  const wArr = Math.floor((parseIso(arriveFar).getTime() - parseIso(S).getTime()) / 86_400_000 / 7)
  const kgArr = projectKg(meetOn('2027-05-01'), 'lose', 88, 1, wArr - 1, 83, Infinity, far.meet, MON)
  ok('projectKg with the meet: at class weight by the arrival week', kgArr <= 83.3, kgArr)
  // 12 weeks out: the pace needed (about 0.43 kg a week) is under the safe pace, still paced
  const mid = at(meetOn('2027-03-06'), bl)
  ok('12 weeks out: paced cut under the 0.5% pace, reaches 83 kg', mid.raw!.why === 'meet-pace' && mid.raw!.deficit <= free.raw!.deficit && mid.meet!.ok, mid.raw)

  // Unsafe: 6 weeks out. The cut stays at the safe pace (0.5% a week, 500 kcal cap) and the app says so plainly
  const near = at(meetOn('2027-01-16'), bl)
  ok('meet too soon: the cut stays at the safe pace, never above 500', near.raw!.deficit === free.raw!.deficit && near.raw!.deficit <= DEFICIT_MAX && near.raw!.why === free.raw!.why, near.raw)
  ok('meet too soon: flagged, about 85.8 kg by the meet', near.meet != null && !near.meet.ok && near.meet.reachKg > 85 && near.meet.reachKg < 86.5 && near.meet.later != null && near.meet.later > '2027-01-16', near.meet)
  ok('meet too soon: plain line with a heavier class or a later meet', /^At a safe pace you reach about 8\d\.\d kg by your meet on Sat, Jan 16\. Aim for a heavier class, or a meet from [A-Z][a-z]{2} \d{1,2}\.$/.test(near.meetLine ?? ''), near.meetLine)
  // The 500 cap holds for a big member too (example 3: 105 kg would pace 578)
  const big = at(meetOn('2027-01-16'), { ...bl, weightKg: 105, goalKg: 93 }, { goalStartKg: 105, checkIns: [{ date: S, kg: 105, yes: false }] })
  ok('105 kg, 12 kg to lose in 6 weeks: deficit capped at 500, flagged', big.raw!.deficit === DEFICIT_MAX && big.raw!.why === 'cap' && big.meet!.ok === false, big.raw)
  // The 21-day rule: before weigh-ins span 3 weeks, the cut stays at 250 even for a meet
  const wait = at(meetOn('2027-01-16'), bl, { feedbackSpan: true }, 1, [{ date: MON, kg: 88 }])
  ok('21-day rule: first weigh-in, the cut stays at 250 for a meet', wait.raw!.deficit === NO_FEEDBACK_DEFICIT && wait.raw!.why === 'no-feedback' && !wait.meet!.ok, wait.raw)
  // The wait comes first: 3 weeks at 250, then the full cut. 14 weeks out, that still reaches 83 kg (review finding:
  // the check used to model the weeks with feedback first, then without, and flagged this member as out of reach)
  const wait14 = at(meetOn('2027-03-21'), bl, { feedbackSpan: true }, 1, [{ date: MON, kg: 88 }])
  ok('21-day rule: 14 weeks out, 250 now, still on track for the class weight', wait14.raw!.deficit === NO_FEEDBACK_DEFICIT && wait14.meet!.ok && (wait14.meetLine ?? '').startsWith('Your plan reaches 83 kg'), { r: wait14.raw, m: wait14.meet, l: wait14.meetLine })
  // 4 weeks out with the wait: mostly at 250, so out of reach, and the later meet is after the meet date
  const wait4 = at(meetOn(day(MON, 33)), bl, { feedbackSpan: true }, 1, [{ date: MON, kg: 88 }])
  ok('21-day rule: 4 weeks out, flagged, reach about the 250 pace', !wait4.meet!.ok && wait4.meet!.reachKg > 86.5 && wait4.meet!.later != null && wait4.meet!.later > day(MON, 33), wait4.meet)
  // Weekly weigh-ins off: the 250 cap stays; the line says weigh-ins allow a faster safe pace when that would make it
  const off = at(meetOn('2027-03-06'), bl, { log: false })
  ok('weigh-ins off: cut 250, flagged, weigh-ins named as the safe way faster', off.raw!.deficit === NO_FEEDBACK_DEFICIT && off.meet!.ok === false && (off.meetLine ?? '').endsWith('Weekly weigh-ins allow a faster safe pace.'), { r: off.raw, l: off.meetLine })
  // The meet week: maintenance, no water cut
  const wk = at(meetOn(day(MON, 5)), bl)
  ok('meet week: maintenance and plain words, drink as usual', wk.raw!.deficit === 0 && wk.raw!.why === 'meet-week' && wk.direction === 'maintain' && wk.lines.some((l) => l.includes('drink as usual')), { r: wk.raw, l: wk.lines })

  // Gain: up a class. Paced when there is time, the 480 cap otherwise
  const gFar = at(meetOn('2027-09-04'), bg, { checkIns: [] })
  const gFree = at(ps, bg, { checkIns: [], makeWeight: undefined })
  ok('gain, meet far away: smaller surplus paced to the meet, reaches 92 kg', gFar.raw!.why === 'meet-pace' && gFar.raw!.surplus < gFree.raw!.surplus && gFar.raw!.surplus >= MEET_MIN_SURPLUS && gFar.meet!.ok && gFar.lines[1].endsWith('paced to your meet.'), { a: gFar.raw, b: gFree.raw })
  const gNear = at(meetOn('2027-01-16'), bg, { checkIns: [] })
  ok('gain, meet too soon: surplus at the safe pace (480 cap), lighter class suggested', gNear.raw!.surplus === gFree.raw!.surplus && gNear.raw!.surplus <= SURPLUS_MAX && !gNear.meet!.ok && (gNear.meetLine ?? '').includes('a lighter class'), { r: gNear.raw, l: gNear.meetLine })

  // Helpline members (eating disorder): none of this. No goal, no meet, no line
  const ed = at(meetOn('2027-03-06'), bl, { health: { flags: ['eating-disorder'], date: S } })
  ok('eating disorder: no meet, no line, no cut, helpline', ed.meet === null && ed.meetLine === null && ed.raw!.deficit === 0 && ed.helpline && !ed.card.some((l) => l.includes('meet')), ed)
  const sEd = app({ ...meetOn('2027-03-06'), body: bl }, started(bl, { makeWeight: true }))
  const edP = healthPatch(sEd, ['eating-disorder'], MON)
  ok('eating disorder answer: the goal and "Make weight" both go', edP.body!.goalKg === undefined && 'makeWeight' in edP.nutrition! && edP.nutrition!.makeWeight === undefined, edP)
  ok('under 18: no goal, no meet', at(meetOn('2027-03-06'), { ...bl, age: 16 }).meet === null)
  ok('kidney disease: loss blocked, no meet line', at(meetOn('2027-03-06'), bl, { health: { flags: ['kidney'], date: S } }).meetLine === null)

  // No meet: the behavior is unchanged
  const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b)
  ok('no meet (makeWeight on, no race): the same target', same(at(ps, bl), free))
  ok('makeWeight off with a meet: the same target as no meet', same(at(meetOn('2027-03-06'), bl, { makeWeight: undefined }), at(meetOn('2027-03-06'), bl, { makeWeight: undefined })) && at(meetOn('2027-03-06'), bl, { makeWeight: undefined }).raw!.deficit === free.raw!.deficit && at(meetOn('2027-03-06'), bl, { makeWeight: undefined }).meet === null)
  ok('a running race is not a weigh-in meet: unchanged', same(at({ ...ps, race: { kind: '10k', date: '2027-03-06' } }, bl), at({ ...ps, race: { kind: '10k', date: '2027-03-06' } }, bl, { makeWeight: undefined })))
  ok('a meet already past: unchanged', at(meetOn('2026-12-01'), bl).meet === null && at(meetOn('2026-12-01'), bl).raw!.deficit === free.raw!.deficit)
  ok('meetRace: only dated powerlifting and streetlifting meets ahead', meetRace(meetOn('2027-03-06'), MON)?.kind === 'streetlifting' && meetRace({ ...ps, race: { kind: 'powerlifting', date: '2027-03-06' } }, MON) != null && meetRace({ ...ps, race: { kind: 'physique', date: '2027-03-06' } }, MON) === null && meetRace(ps, MON) === null)

  // Glue: the save carries the switch; removing the goal removes it
  ok('fuelState passes makeWeight', fuelState({ makeWeight: true }, MON).makeWeight === true && fuelState({}, MON).makeWeight === undefined)
  ok('makeWeightPatch on and off', makeWeightPatch(true).nutrition!.makeWeight === true && 'makeWeight' in makeWeightPatch(false).nutrition! && makeWeightPatch(false).nutrition!.makeWeight === undefined)
  const { goalKg: _g, ...noGoalB } = bl
  ok('goal removed: makeWeight cleared', 'makeWeight' in goalPatch(noGoalB, MON).nutrition! && goalPatch(noGoalB, MON).nutrition!.makeWeight === undefined)
  const sOn = app({ ...meetOn('2027-03-06'), body: bl }, started(bl, { makeWeight: true }))
  const f = fuelTarget(sOn, MON)!.target
  ok('fuelTarget: the meet reaches the app target (after the check-in)', f.excluded === 'check-in-needed' || f.meet != null, f.excluded)
  // The goal screens' preview assumes weekly weigh-ins, like the goal pace line
  const pv = meetPreview({ ...meetOn('2027-03-06'), body: bl }, 88, 83, MON)
  ok('meetPreview: 12 weeks out reaches 83 kg; 6 weeks out does not', pv != null && pv.ok && meetPreview({ ...meetOn('2027-01-16'), body: bl }, 88, 83, MON)!.ok === false && meetPreview({ ...ps, body: bl }, 88, 83, MON) === null, pv)
  // Copy: no em dash, short
  const lines = [far.meetLine!, near.meetLine!, off.meetLine!, ...wk.lines, ...gNear.card]
  ok('meet copy: no em dash, sentences under 30 words', lines.every((x) => !x.includes(String.fromCharCode(0x2014)) && x.split(/[.!?] /).every((y) => y.split(' ').length < 30)), lines)
}

// Dec 17, 2026: what the Fuel tab shows when a safety rule holds the target (docs/coaching/08-nutrition.md gaps 1, 2, 7)
{
  const s = app({ ...p1, body: b1 }, started(b1, { checkIns: [{ date: S, kg: 88, yes: false }] }))
  const ft = (st: AppState, d: string) => fuelTarget(st, d)!.target
  const run = fuelNotice(s, ft(s, day(S, 10)))
  ok('notice: a running cut says nothing', run.lines.length === 0 && run.acts.length === 0, run)
  // Weigh-ins off (no log): the 4-week check-in is still offered, with its date, and the missed one says the cut is paused
  const due = fuelNotice(s, ft(s, day(S, 30)))
  ok('notice, weigh-ins off: the 4-week check-in is due, answer by its 35th day', s.nutrition!.log !== true && due.lines.length === 1 && due.lines[0].startsWith('Your 4-week check-in is due. Answer it by') && due.lines[0].includes('Jan 4') && due.acts.join() === 'check-in', due)
  const missed = fuelNotice(s, ft(s, day(S, 36)))
  ok('notice: missed check-in, one line, the cut is paused until she answers', missed.lines.join() === 'Your 4-week check-in is waiting. Your cut is paused until you answer it.' && missed.acts.join() === 'check-in', missed)
  const fresh = app({ ...p1, body: b1 }, started(b1))
  const need = fuelNotice(fresh, ft(fresh, MON))
  ok('notice: a new cut waits for the quick check-in, the lime button', need.lines[0].startsWith('Answer a few quick health questions') && need.acts.join() === 'check-in' && NOTICE_ACT['check-in'] === 'Start the check-in', need)
  const paused = applyFuel(s, { nutrition: { paused: day(S, 20) } })
  const pz = fuelNotice(paused, ft(paused, day(S, 21)))
  ok('notice: a paused cut names it, no button', pz.lines[0].includes('your cut is paused') && pz.acts.length === 0, pz)
  const low: BodyStats = { ...b1, goalKg: 60 } // BMI 18.5 at 180 cm: under the floor
  const refused = app({ ...p1, body: low }, started(low))
  const rf = fuelNotice(refused, ft(refused, MON))
  ok('notice: a goal under the BMI floor is refused, "Change my goal"', rf.lines[0].startsWith('That goal is below the range we support') && rf.acts.join() === 'goal' && NOTICE_ACT.goal === 'Change my goal', rf)
  const unscreened = app({ ...p1, body: b1 }, { ...startNutrition(b1, null, S) })
  const us = fuelNotice(unscreened, ft(unscreened, MON))
  ok('notice: the health question unanswered asks it (gap 9), never "add your body numbers"', us.acts.join() === 'health-screen' && us.lines[0].includes('Answer the health question') && !us.lines[0].includes('body numbers'), us)
  const ed = app({ ...p1, body: b1 }, startNutrition(b1, ['eating-disorder'], S))
  const et = ft(ed, MON)
  ok('eating disorder: the support card, the protein range, no calorie cell', et.helpline && cellsOf(et).map((c) => c.k).join() === 'p' && cellsOf(et)[0].range, cellsOf(et))
  ok('eating disorder: the line names the support, no calorie figure', fuelNotice(ed, et).lines.length === 1 && !/\d kcal/.test(fuelNotice(ed, et).lines[0]))
  const nd = app(p1)
  ok('no body numbers: "Add my body numbers"', fuelNotice(nd, ft(nd, MON)).acts.join() === 'weight')
  const kid: BodyStats = { ...b1, age: 16 }
  const teen = app({ ...p1, body: kid }, startNutrition(kid, [], S))
  ok('under 18: protein only, no calorie cell', cellsOf(ft(teen, MON)).map((c) => c.k).join() === 'p')
}
// Dec 17, 2026 (gap 10): the plan key holds every plan change she makes, so the Monday number re-reads the week
{
  const s = app({ ...p1, body: b1 }, started(b1))
  const k0 = planKey(s.profile)
  const moved = (x: Partial<Profile>) => planKey({ ...s.profile!, ...x }) !== k0
  ok('plan key: Build your own (custom) moves it', moved({ custom: { sessions: ['full_a'] } as never }))
  ok('plan key: an extra run she said yes to moves it', moved({ extraRuns: { n: 1, from: 2 } }))
  ok('plan key: "Edit" > "All next ones" moves it', moved({ edits: { full_a: { from: 1, moves: {} } } as never }))
  ok('plan key: "This week is different" moves it', moved({ away: [{ kind: 'off', from: day(MON, 2), to: day(MON, 6) }] }))
  ok('plan key: her weekly km moves it', moved({ runWeek: 20 }))
  ok('plan key: maxes, name, body and deloads still leave it', !moved({ name: 'Z', maxes: { squat: { w: 100, r: 5, date: MON } }, deloads: [{ w: 3, why: 'fatigue' }], body: { ...b1, weightKg: 80 } }))
  const off: AppState = { ...s, profile: { ...s.profile!, away: [{ kind: 'off', from: MON, to: day(MON, 6) }] } }
  const s1 = applyFuel(s, freezePatch(s, MON)!)
  const f = freezePatch({ ...off, nutrition: s1.nutrition }, day(MON, 1), true)
  ok('a week off set mid-week: the forced freeze re-reads it (no sessions left)', f != null && f.nutrition!.frozen!.items.length < s1.nutrition!.frozen!.items.length, f?.nutrition?.frozen?.items.length)
}
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
