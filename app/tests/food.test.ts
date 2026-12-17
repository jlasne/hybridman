// Tests for the food journal and the weekly weigh-ins (src/engine/food.ts, src/engine/weight.ts, fuel.ts weigh-in patches).
// Run: npm run test:nutrition (builds and runs tests/nutrition.test.ts, tests/fuel.test.ts, then this file)
import { readFileSync } from 'node:fs'
import { applyFuel, checkInPatch, healthPatch, deleteWeighInPatch, fuelState, fuelTarget, logPatch, startNutrition, tunePatch, weighDayOf, weighInPatch } from '../src/engine/fuel'
import {
  addFoodPatch, careCard, dayTotals, entriesOn, entryFrom, favoriteFoods, foodGate, foodMode, journalPatch, loggedDays, lowIntake, parseFoods, parseOff, pausePatch,
  journalPaused, portionsOf, qtyLabel, recentFoods, searchFoods, usualNow, validBarcode, weekLine, withQty, type FoodTemplate,
} from '../src/engine/food'
import { barsHeader, lastWeight, weekBars, weightSummary } from '../src/engine/weight'
import { redsQuestions } from '../src/engine/nutrition'
import { addDays, iso, parseIso } from '../src/engine/dates'
import type { AppState, BodyStats, NutritionData, Profile } from '../src/engine/types'

let pass = 0, fail = 0
const ok = (name: string, cond: boolean, info: unknown = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + JSON.stringify(info)}`) }
const day = (d0: string, n: number) => iso(addDays(parseIso(d0), n))

const S = '2026-11-30' // sign-up, Monday
const MON = '2026-12-07'
const p1: Profile = { name: 'A', mode: 'hybrid', priority: 'balanced', days: [0, 1, 3, 5], experience: 'intermediate', setup: 'gym', fiveK: 1500, baselines: {}, startDate: S, firstDay: null, swaps: {} }
const b1: BodyStats = { sex: 'male', age: 30, heightCm: 180, weightKg: 88, goalKg: 82 }
const app = (profile: Profile | null, nutrition?: NutritionData): AppState => ({ version: 1, profile, logs: [], weeks: {}, skipped: {}, ...(nutrition ? { nutrition } : {}) })
const started = (b: BodyStats, extra: NutritionData = {}): NutritionData => ({ ...startNutrition(b, [], S)!, ...extra })
/** A man in a cut: health "None of these", one check-in with every answer no. */
const cut = (b: BodyStats = b1, extra: NutritionData = {}): AppState => {
  const s0 = app({ ...p1, body: b }, started(b, extra))
  const answers = Object.fromEntries(redsQuestions(b.sex).map((q) => [q.id, 'no' as const]))
  return applyFuel(s0, checkInPatch(s0, { answers, kg: b.weightKg }, S))
}
const egg: FoodTemplate = { source: 'fndds', ref: '31105005', name: 'Egg, scrambled', portion: '1 large egg', grams: 61, qty: 1, kcal: 91, proteinG: 6.1 }
const oats: FoodTemplate = { source: 'fndds', ref: '56205000', name: 'Oatmeal', portion: '1 cup', grams: 234, qty: 1, kcal: 166, proteinG: 5.9 }
const shake: FoodTemplate = { source: 'quick', ref: 'Shake', name: 'Shake', portion: '1 serving', qty: 1, kcal: 120, proteinG: 25 }
const add = (s: AppState, items: FoodTemplate[], at: string) => applyFuel(s, addFoodPatch(s, items, at))

// 1. The gate: journal and weigh-ins hidden for under 18, eating disorder, pregnancy, targets off, health not answered
{
  const s = cut()
  ok('a member in a cut: ok, both numbers', foodGate(s, MON) === 'ok' && foodMode(fuelTarget(s, MON)!.target) === 'both')
  ok('under 18: closed', foodGate(cut({ ...b1, age: 16 }), MON) === 'under-18')
  ok('health screen not answered: closed', foodGate(app({ ...p1, body: b1 }, { goalSet: S, goalStartKg: 88, weightDate: S }), MON) === 'health-screen')
  ok('eating disorder: closed', foodGate(app({ ...p1, body: b1 }, started(b1, { health: { flags: ['eating-disorder'], date: S } })), MON) === 'eating-disorder')
  const w: BodyStats = { sex: 'female', age: 31, heightCm: 168, weightKg: 70, goalKg: 64 }
  ok('pregnant: closed', foodGate(app({ ...p1, body: w }, started(w, { health: { flags: ['pregnant'], date: S } })), MON) === 'pregnant')
  ok('targets off: closed', foodGate(app({ ...p1, body: b1 }, { ...started(b1), off: true }), MON) === 'off')
  ok('no body numbers: closed', foodGate(app(p1), MON) === 'no-data')
  ok('no profile: closed', foodGate(app(null), MON) === 'off')
  const pOnly = cut(b1, { showKcal: false })
  ok('calorie number off: protein only', foodGate(pOnly, MON) === 'ok' && foodMode(fuelTarget(pOnly, MON)!.target) === 'protein', fuelTarget(pOnly, MON)!.target.kcalHidden)
}
// 2. The offline food list: real file, search, portions
{
  const raw = JSON.parse(readFileSync('public/data/foods.json', 'utf8')) as { v: number; n: number; f: never[] }
  const foods = parseFoods(raw.f)
  ok('foods.json: version 1, 5,000+ foods, size under 1 MB', raw.v === 1 && foods.length === raw.n && foods.length > 5000 && readFileSync('public/data/foods.json').length < 1_000_000, foods.length)
  ok('every food has kcal (pure fat is about 900) and protein in range and a portion', foods.every((f) => f.kcal >= 0 && f.kcal <= 910 && f.protein >= 0 && f.protein <= 100 && f.portions.length >= 1))
  const ch = searchFoods(foods, 'chicken breast')
  ok('search "chicken breast": the short name first', ch.length > 0 && ch[0].name.startsWith('Chicken breast'), ch.slice(0, 3).map((f) => f.name))
  const eggs = searchFoods(foods, 'eggs')
  ok('search "eggs": plural matches egg', eggs.length > 0 && /^egg/i.test(eggs[0].name), eggs.slice(0, 3).map((f) => f.name))
  ok('search "gree yog": prefixes of each word', searchFoods(foods, 'gree yog').some((f) => /greek yogurt/i.test(f.name)))
  ok('empty search: nothing', searchFoods(foods, '  ').length === 0)
  const ps = portionsOf({ portions: [['1 cup', 244]] })
  ok('portions: household first, then 100 g and 1 oz', ps.map((x) => x.label).join('|') === '1 cup|100 g|1 oz')
  const e = entryFrom({ code: 1, name: 'Milk', kcal: 61, protein: 3.3, carbs: 4.6, fat: 3.2 }, 'fndds', ps[0], 2)
  ok('entry: per 100 g x grams x qty', e.kcal === 298 && e.proteinG === 16.1 && e.ref === '1' && e.qty === 2, e)
  ok('withQty scales from the remembered portion', withQty(e, 1).kcal === 149 && withQty(e, 1).proteinG === 8.1)
  ok('qtyLabel: 2 cups, 2 large breasts, 1.5 x 100 g', qtyLabel({ portion: '1 cup', qty: 2 }) === '2 cups' && qtyLabel({ portion: '1 large breast', qty: 2 }) === '2 large breasts' && qtyLabel({ portion: '100 g', qty: 1.5 }) === '1.5 x 100 g' && qtyLabel({ portion: '1 slice', qty: 1 }) === '1 slice' && qtyLabel({ portion: '1 cup', qty: 1.5 }) === '1.5 cups' && qtyLabel({ portion: '1 oz', qty: 2 }) === '2 oz' && qtyLabel({ portion: '1 bottle (1 liter)', qty: 2 }) === '2 bottles (1 liter)' && qtyLabel({ portion: '1 cup', qty: 0.5 }) === '0.5 cup')
}
// 3. Logging, totals, Usual now, recents, favorites
{
  let s = applyFuel(cut(), journalPatch(cut(), true, S))
  for (let k = 1; k <= 4; k++) s = add(s, [egg, oats], `${day(MON, -k)}T08:00`)
  s = add(s, [shake], `${day(MON, -1)}T17:30`)
  const today = entriesOn(s.nutrition, day(MON, -1))
  ok('entries of a day, in time order, totals', today.length === 3 && dayTotals(today).kcal === 377 && Math.round(dayTotals(today).protein * 10) === 370)
  ok('a target snapshot per logged day', (s.nutrition!.foodDays ?? []).length === 4 && s.nutrition!.foodDays![0].kcal != null)
  const u = usualNow(s.nutrition, `${MON}T08:30`)
  ok('Usual now at 8:30 am: the breakfast foods, the band label', u.label === '5 to 10 AM' && u.foods.map((x) => x.t.name).sort().join() === 'Egg, scrambled,Oatmeal', u)
  ok('the repeat row: Same as yesterday morning, 2 foods', u.repeat?.label === 'Same as yesterday morning' && u.repeat.items.length === 2, u.repeat)
  s = add(s, [egg], `${MON}T08:10`)
  const u2 = usualNow(s.nutrition, `${MON}T08:30`)
  ok('a food logged in this band today leaves Usual now', !u2.foods.some((x) => x.t.name === 'Egg, scrambled'))
  ok('recents: one row per food, newest first', recentFoods(s.nutrition).map((x) => x.t.name).join() === 'Egg, scrambled,Shake,Oatmeal')
  ok('no favorites yet', favoriteFoods(s.nutrition).length === 0)
  const fresh = usualNow(undefined, `${MON}T08:30`)
  ok('no history: empty Usual now, no repeat', fresh.foods.length === 0 && fresh.repeat === null)
  const p = applyFuel(s, pausePatch(s, 2, MON))
  ok('pause 2 weeks: paused, entries kept; resume clears it', journalPaused(p.nutrition, MON) && !journalPaused(p.nutrition, day(MON, 14)) && p.nutrition!.foodLog!.length === s.nutrition!.foodLog!.length && !journalPaused(applyFuel(p, pausePatch(p, null, MON)).nutrition, MON))
}
// 4. The weekly line: Mon to Wed, last week on Monday, null under 2 days
{
  const s0 = applyFuel(cut(), journalPatch(cut(), true, S))
  let s = s0
  for (const k of [0, 1, 2]) s = add(s, [{ ...oats, kcal: 2000 + k * 100 }], `${day(MON, k)}T12:00`)
  const thu = weekLine(s.nutrition, day(MON, 3), null)
  ok('Thursday: Mon to Wed, 3 days, the average', thu?.label === 'Mon to Wed' && thu.days === 3 && thu.avg === 2100 && thu.target != null, thu)
  ok('Monday with no logs last week: null', weekLine(s.nutrition, day(MON, 7), null)?.label === 'Last week' && weekLine(s0.nutrition, MON, null) === null)
  ok('one logged day: no line', weekLine(add(s0, [oats], `${MON}T12:00`).nutrition, day(MON, 1), null) === null)
}
// 5. The low-intake card (04c): about 600 under the target both weeks, 4+ logged days each
{
  const s0 = applyFuel(cut(), journalPatch(cut(), true, S))
  const T = '2026-12-21'
  let low = s0
  for (const k of [1, 2, 3, 4, 8, 9, 10, 11]) low = add(low, [{ ...oats, kcal: 900 }], `${day(T, -k)}T12:00`)
  const card = lowIntake(low, T)
  ok('logs about 900 a day for 2 weeks: the card, rounded to 50', card != null && card.avg === 900 && card.gap >= 600, card)
  let three = s0
  for (const k of [1, 2, 3, 8, 9, 10, 11]) three = add(three, [{ ...oats, kcal: 900 }], `${day(T, -k)}T12:00`)
  ok('3 logged days in a week: no card', lowIntake(three, T) === null)
  const off = applyFuel(low, journalPatch(low, false, T))
  ok('journal off: no card', lowIntake(off, T) === null)
  const pOnly = applyFuel(low, { nutrition: { showKcal: false } })
  ok('protein only: no card', lowIntake(pOnly, T) === null)
  // Review L5: protein-only quick adds store kcal 0 and never count as logged calorie days
  const pq: FoodTemplate = { source: 'quick', ref: 'bar', name: 'Bar', portion: '1 serving', qty: 1, kcal: 0, proteinG: 20 }
  let pqs = three
  pqs = add(pqs, [pq], `${day(T, -4)}T12:00`)
  ok('L5: a protein-only quick add does not make the 4th low day', lowIntake(pqs, T) === null)
  ok('L5: dayTotals counts it for protein, not for calories', (() => { const t = dayTotals(entriesOn(pqs.nutrition, day(T, -4))); return t.n === 1 && t.kcalN === 0 && t.protein === 20 })())
  ok('L5: the weekly line skips a protein-only day', weekLine(add(add(s0, [pq], `${day(T, -2)}T12:00`), [{ ...oats, kcal: 2000 }], `${day(T, -1)}T12:00`).nutrition, T, null) === null)
  // A mixed day (listed food plus a protein-only quick add) misses the quick add's calories: not a calorie day either
  const mixed = add(add(three, [{ ...oats, kcal: 900 }], `${day(T, -4)}T08:00`), [pq], `${day(T, -4)}T13:00`)
  ok('L5: a mixed day with a protein-only quick add does not make the 4th low day', lowIntake(mixed, T) === null)
  ok('L5: loggedDays drops a mixed day for calories, keeps it for protein', (() => { const d = day(T, -4); return !loggedDays(mixed.nutrition, d, d).length && loggedDays(mixed.nutrition, d, d, 'protein')[0]?.protein === 20 + (oats.proteinG ?? 0) })())
  ok('L5: a quick add with calories still counts', dayTotals([{ ...pq, kcal: 250, id: 'x', at: `${T}T12:00` }]).kcalN === 1)
  // Dec 17, 2026: the same card on the Fuel tab (careCard), with the check-in button
  const cc = careCard(low, T)
  ok('careCard: low intake, its copy and the check-in button', cc?.kind === 'low-intake' && cc.title === `Your logs: about ${card!.avg} kcal a day` && /^Answer \d quick questions$/.test(cc.act ?? ''), cc)
  ok('careCard: nothing without the low logs', careCard(three, T) === null && careCard(s0, T) === null)
  const edS = applyFuel(low, healthPatch(low, ['eating-disorder'], T))
  ok('careCard: never with an eating disorder (gate closed)', careCard(edS, T) === null)
}
// 6. Weekly weigh-ins: opt-in, one per day, the check
{
  const s0 = cut()
  ok('the log is off until the first weigh-in', fuelState(s0.nutrition, MON).log === false && weighDayOf(s0.nutrition) === 2)
  const r1 = weighInPatch(s0, 87.64, MON)
  const s1 = applyFuel(s0, r1.patch)
  ok('first weigh-in: stored at 0.01 (lb round-trips), log on, body weight and date set, plan saved', s1.nutrition!.log === true && s1.nutrition!.weighIns!.length === 1 && s1.nutrition!.weighIns![0].kg === 87.64 && s1.nutrition!.weighIns![0].plan != null && s1.profile!.body!.weightKg === 87.64 && s1.nutrition!.weightDate === MON, s1.nutrition)
  const s1b = applyFuel(s1, weighInPatch(s1, 87.2, MON).patch)
  ok('same day again: replaced, not added', s1b.nutrition!.weighIns!.length === 1 && s1b.nutrition!.weighIns![0].kg === 87.2)
  // A fast loss: 88 -> 85.5 in a week (about 2.8%) during the cut
  const fast = applyFuel(s1, weighInPatch(s1, 85.3, day(MON, 7)).patch)
  const rf = weighInPatch(fast, 84.0, day(MON, 14))
  ok('losing more than 1% a week in a cut: paused at once, no question', rf.check?.pause === true && rf.patch.nutrition?.paused === day(MON, 14) && rf.check.needsYes === false, rf.check)
  const tp = tunePatch({ ...rf.check!, correction: 120 }, true, MON)
  ok('tune yes: correction stored, question waits', tp.nutrition?.correction?.kcal === 120 && tp.nutrition.tuneAsked === MON && tunePatch(rf.check!, false, MON).nutrition?.correction === undefined)
  // Dec 10: a weight going up during a cut lowers the target on its own at a weigh-in, no question, at most every 14 days
  let flat = s1, tunedAt: string | null = null, tunedBy = 0
  for (let wk = 1; wk <= 8 && !tunedAt; wk++) {
    const r = weighInPatch(flat, 87.6 + wk * 0.2, day(MON, wk * 7))
    flat = applyFuel(flat, r.patch)
    if (r.check?.tuned) { tunedAt = day(MON, wk * 7); tunedBy = r.check.tuned }
  }
  ok('weight going up in a cut: the target drops on its own, no question', tunedAt != null && tunedBy < 0 && flat.nutrition!.correction?.date === tunedAt && flat.nutrition!.correction!.kcal === tunedBy, { tunedAt, tunedBy, c: flat.nutrition!.correction })
  const again = weighInPatch(flat, 89.4, day(tunedAt ?? MON, 7))
  ok('a week later: no second step (14-day spacing)', !again.check?.tuned && again.check?.needsYes === false, again.check)
  const offLog = applyFuel(s1, logPatch(false))
  ok('weigh-ins off: weigh-ins kept, log false, no correction used', offLog.nutrition!.weighIns!.length === 1 && fuelState(offLog.nutrition, MON).log === false)
  const sum = weightSummary(fast, day(MON, 7))
  ok('summary: 2 points, change down, goal 82, plan line up to today', sum.points.length === 2 && (sum.change ?? 0) < 0 && sum.goalKg === 82 && sum.plan.length >= 1 && sum.plan[sum.plan.length - 1].date === day(MON, 7) && sum.dir === 'lose', sum)
  const bars = weekBars(fast, day(MON, 7))
  ok('bars: from the scale, a deficit above the axis', bars.length >= 1 && (bars[bars.length - 1].scale ?? 0) > 0, bars)
  ok('bars header: 7+ days of weigh-ins', barsHeader(fast, day(MON, 7)) != null && barsHeader(s1, MON) === null)
  ok('last weight: last week, else the profile', lastWeight(fast, day(MON, 8))?.kg === 85.3 && lastWeight(s0, MON)?.kg === 88)
}
// 6b. Review L1: the fast-loss override outside a cut never stacks; L11: deleting the latest weigh-in restores the weight
{
  const bm: BodyStats = { ...b1, goalKg: undefined }
  const m0 = app({ ...p1, body: bm }, started(bm))
  const m1 = applyFuel(m0, weighInPatch(m0, 88, S).patch)
  const r2 = weighInPatch(m1, 85, day(S, 21))
  const m2 = applyFuel(m1, r2.patch)
  ok('fast loss at maintenance: plus 150 once', r2.check?.card === 'fast-loss' && m2.nutrition!.correction?.kcal === 150, r2.check)
  const m3 = applyFuel(m2, weighInPatch(m2, 84.9, day(S, 21)).patch)
  const m4 = applyFuel(m3, weighInPatch(m3, 84.8, day(S, 21)).patch)
  ok('2 more saves the same day: still plus 150, not 300 or 450', m3.nutrition!.correction?.kcal === 150 && m4.nutrition!.correction?.kcal === 150, m4.nutrition!.correction)
  const m5 = applyFuel(m4, weighInPatch(m4, 87.9, day(S, 21)).patch)
  ok('a same-day typo fixed back to no fast loss: the override is undone', m5.nutrition!.correction === undefined, m5.nutrition!.correction)
  const m6 = applyFuel(m4, weighInPatch(m4, 84.5, day(S, 22)).patch)
  ok('next day, within 14 days: no new step', m6.nutrition!.correction?.kcal === 150 && m6.nutrition!.correction?.date === day(S, 21), m6.nutrition!.correction)
  const del = applyFuel(m6, deleteWeighInPatch(m6, day(S, 22)))
  ok('deleting the latest weigh-in: body weight and date go back to the one before', del.profile!.body!.weightKg === 84.8 && del.nutrition!.weightDate === day(S, 21) && del.nutrition!.weighIns!.length === 2, del.nutrition)
}
// 7. Old saves keep loading: a v1.7 save has none of the new fields
{
  const v17 = JSON.parse(JSON.stringify(cut())) as AppState
  ok('v1.7 save: gate ok, nothing logged, no weigh-ins, no bars, no card', foodGate(v17, MON) === 'ok' && entriesOn(v17.nutrition, MON).length === 0 && weightSummary(v17, MON).points.length === 0 && weekBars(v17, MON).length === 0 && lowIntake(v17, MON) === null && usualNow(v17.nutrition, `${MON}T09:00`).foods.length === 0)
  ok('a v1.7 save with no nutrition at all', foodGate(app({ ...p1, body: b1 }), MON) !== 'ok' && weekBars(app(p1), MON).length === 0)
}
// 8. Open Food Facts answers
{
  const good = parseOff('3017620422003', { status: 1, product: { product_name: 'Hazelnut spread', brands: 'Brand, Other', nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 }, serving_size: '15 g', serving_quantity: 15 } })
  ok('a product: per 100 g, brand, serving', good.ok && good.p.kcal === 539 && good.p.brand === 'Brand' && good.p.serving?.[1] === 15, good)
  ok('not found', (() => { const r = parseOff('1', { status: 0 }); return !r.ok && r.why === 'not-found' })())
  ok('kcal over 900: missing, the name kept for Quick add', (() => { const r = parseOff('1', { status: 1, product: { product_name: 'Odd', nutriments: { 'energy-kcal_100g': 1200, proteins_100g: 5 } } }); return !r.ok && r.why === 'missing' && r.name === 'Odd' })())
  ok('barcodes: 8, 12 or 13 digits', validBarcode('12345678') && validBarcode('3017620422003') && !validBarcode('12345') && !validBarcode('abc12345'))
}

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
