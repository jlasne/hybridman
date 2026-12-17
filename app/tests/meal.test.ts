// Tests for the Fuel tab's engine (src/engine/meal.ts): a typed meal, macro goals, the 14 days, the weight words.
// Run: npm run test:nutrition (this file runs last)
import { readFileSync } from 'node:fs'
import { parseFoods } from '../src/engine/food'
import { dayMark, daySeries, hitOf, monthDays, steadiness, dayGoals, zonesOf, mealChunks, paceWord, parseMeal, usualPortion, weeklyRate } from '../src/engine/meal'
import type { NutritionTarget } from '../src/engine/nutrition'
import type { NutritionData } from '../src/engine/types'

let pass = 0, fail = 0
const ok = (name: string, cond: boolean, info: unknown = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + JSON.stringify(info)}`) }
const foods = parseFoods((JSON.parse(readFileSync('public/data/foods.json', 'utf8')) as { f: never[] }).f)
const meal = (q: string) => parseMeal(foods, q)
const names = (q: string) => meal(q)?.items.map((t) => t.name) ?? []

// ---------- Typed meals ----------
ok('chunks: and, with, commas, on', JSON.stringify(mealChunks('Oats with banana and a whey shake, 2 eggs on toast')) === '["oats","banana","a whey shake","2 eggs","toast"]', mealChunks('Oats with banana and a whey shake, 2 eggs on toast'))
ok('under 3 letters: nothing', meal('ab') === null)
ok('nothing known: null', meal('zzzz qqqq') === null)
{
  const m = meal('200g rice and 150 g chicken breast')!
  ok('grams typed: that weight', m.items.length === 2 && m.items[0].portion === '200 g' && m.items[1].portion === '150 g', m.items.map((t) => t.portion))
  ok('grams typed: 200 g rice and 150 g chicken is 450 to 600 kcal', m.kcal >= 450 && m.kcal <= 600, m.kcal)
  ok('grams typed: about 50 g protein', m.protein >= 40 && m.protein <= 60, m.protein)
}
{
  const m = meal('2 eggs on toast')!
  ok('a count: 2 eggs', m.items[0].qty === 2 && /egg/i.test(m.items[0].name), m.items[0])
  ok('"on" splits: toast is its own food', /toast/i.test(m.items[1]?.name ?? ''), names('2 eggs on toast'))
}
ok('a plain word means the plain food: chicken is not nuggets', !/nugget/i.test(names('chicken')[0]), names('chicken'))
ok('a plain word means the plain food: pizza is not pizza rolls', !/rolls/i.test(names('pizza')[0]), names('pizza'))
ok('a side word she typed stays: chicken nuggets', /nugget/i.test(names('chicken nuggets')[0]), names('chicken nuggets'))
ok('fries are fries, not fry sauce', /french fries/i.test(names('steak and fries')[1] ?? ''), names('steak and fries'))
{
  const m = meal('Oats with banana and a whey shake')!
  ok('a usual breakfast: 300 to 500 kcal', m.kcal >= 300 && m.kcal <= 500, m.kcal)
  ok('sum: macros add up to the items', Math.abs(m.protein - m.items.reduce((a, t) => a + t.proteinG, 0)) < 0.01)
}
ok('an unknown part is listed, the rest still counts', (() => { const m = meal('rice and zzqx')!; return m.items.length === 1 && m.parts.some((p) => !p.t && p.text === 'zzqx') })())
{
  const steak = foods.find((f) => f.name === 'Steak')
  ok('usual portion: a regular one, never the smallest', !!steak && /regular/.test(usualPortion(steak).label), steak && usualPortion(steak))
  const fries = foods.find((f) => /^French fries, fast food/.test(f.name))
  ok('usual portion: never one fry', !!fries && !/\bfry\b/.test(usualPortion(fries).label), fries && usualPortion(fries))
}

// ---------- Macro goals ----------
const tg = (kcal: number | null, proteinG: number | null, kcalHidden = false) => ({ kcal, proteinG, kcalHidden }) as NutritionTarget
{
  // One fat and carb rule (Dec 17, 2026): zonesOf, the one on screen. The day's goals carry calories and protein only
  ok('dayGoals: calories and protein, nothing else', JSON.stringify(dayGoals(tg(2500, 150))) === '{"kcal":2500,"protein":150}', dayGoals(tg(2500, 150)))
  ok('dayGoals: calories hidden: protein only', JSON.stringify(dayGoals(tg(2500, 150, true))) === '{"kcal":null,"protein":150}')
  const z = zonesOf(dayGoals(tg(3150, 160)), 88)
  ok('zonesOf: fat 0.8 to 1.2 g per kg (70 to 106 g at 88 kg)', z.f!.z[0] === 70 && z.f!.z[1] === 106, z.f)
  ok('zonesOf: carbs the rest after protein and mid fat, 85 to 115% (365 to 494 g)', z.c!.z[0] === 365 && z.c!.z[1] === 494, z.c)
  ok('zonesOf: protein 90 to 115% of the target', z.p!.z[0] === 144 && z.p!.z[1] === 184, z.p)
  ok('zonesOf: carbs never under 100 g', zonesOf(dayGoals(tg(1200, 250)), 88).c!.z[0] >= 85)
  ok('zonesOf: calories hidden: no energy, fat or carb zone', (() => { const h = zonesOf(dayGoals(tg(2500, 150, true)), 80); return h.k === null && !h.c && !h.f && !!h.p })())
}

// ---------- The last 14 days ----------
{
  const n: NutritionData = { foodLog: [
    { id: '1', at: '2026-12-10T08:00', source: 'quick', name: 'a', portion: '', qty: 1, kcal: 500, proteinG: 30, carbsG: 60, fatG: 15 },
    { id: '2', at: '2026-12-10T12:00', source: 'quick', name: 'b', portion: '', qty: 1, kcal: 700, proteinG: 40, fatG: 20 },
    { id: '3', at: '2026-11-20T12:00', source: 'quick', name: 'old', portion: '', qty: 1, kcal: 900, proteinG: 40 },
  ] }
  const xs = daySeries(n, '2026-12-10', 14)
  ok('14 days, oldest first, today last', xs.length === 14 && xs[0].date === '2026-11-27' && xs[13].date === '2026-12-10')
  ok('today sums its entries (missing carbs count 0)', xs[13].kcal === 1200 && xs[13].protein === 70 && xs[13].carbs === 60 && xs[13].fat === 35 && xs[13].n === 2, xs[13])
  ok('older entries stay out', xs.every((x) => x.kcal !== 900))
  ok('an empty day has n 0', xs[0].n === 0)
}
ok('hit: within 10% is ok', hitOf(95, 100, false) === 'ok' && hitOf(110, 100, false) === 'ok')
ok('hit: over 10% is over', hitOf(111, 100, false) === 'over')
ok('hit: under a past day is under, today is open', hitOf(50, 100, false) === 'under' && hitOf(50, 100, true) === 'open')

// ---------- Weight words ----------
const pts = (start: number, perDay: number, n: number) => Array.from({ length: n }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, trend: start + perDay * i }))
ok('rate: kg a week over the last 2 weeks', Math.abs((weeklyRate(pts(80, -0.1, 20)) ?? 0) + 0.7) < 0.01, weeklyRate(pts(80, -0.1, 20)))
ok('rate: under 10 days of trend, none', weeklyRate(pts(80, -0.1, 8)) === null)
ok('pace: 0.5% a week down is ok', paceWord('lose', 80, -0.4, 75) === 'ok')
ok('pace: 0.1% a week down is slow', paceWord('lose', 80, -0.08, 75) === 'slow')
ok('pace: 1.2% a week down is too fast', paceWord('lose', 80, -1, 75) === 'fast')
ok('pace: at the goal, reached', paceWord('lose', 74.9, -0.4, 75) === 'reached')
ok('pace: holding, 0.5% a week is drift', paceWord('maintain', 80, 0.4, null) === 'drift')
ok('pace: gain 0.3% a week is ok', paceWord('gain', 80, 0.24, 85) === 'ok')

// ---------- Fuel calendar and steadiness ----------
{
  const g = { kcal: 2500, protein: 150 }
  ok('a day at 92% protein and 104% energy is on target', dayMark({ kcal: 2600, protein: 138, n: 3 }, 2500, 150, 'both') === 'on')
  ok('energy 15% over is off target', dayMark({ kcal: 2875, protein: 160, n: 3 }, 2500, 150, 'both') === 'off')
  ok('protein at 80% is off target', dayMark({ kcal: 2500, protein: 120, n: 3 }, 2500, 150, 'both') === 'off')
  ok('protein-only members are judged on protein alone', dayMark({ kcal: 4000, protein: 150, n: 2 }, 2500, 150, 'protein') === 'on')
  ok('a day with nothing logged is none', dayMark({ kcal: 0, protein: 0, n: 0 }, 2500, 150, 'both') === 'none')
  const log = (date: string, kcal: number, p: number) => ({ id: date, at: `${date}T12:00`, source: 'quick' as const, name: 'x', portion: '1', qty: 1, kcal, proteinG: p })
  const days: string[] = []
  for (let i = 1; i <= 20; i++) days.push(`2026-11-${String(i + 10).padStart(2, '0')}`)
  const n = { foodLog: days.map((d, i) => (i < 15 ? log(d, 2500, 150) : log(d, 1500, 80))) }
  const st = steadiness(n as never, '2026-12-01', g, 'both')
  ok('steadiness counts on-target days over logged days', st.on === 15 && st.logged === 20 && st.level === 'uneven', JSON.stringify(st))
  const n2 = { foodLog: days.map((d, i) => (i < 17 ? log(d, 2500, 150) : log(d, 1500, 80))) }
  ok('85% is steady', steadiness(n2 as never, '2026-12-01', g, 'both').level === 'steady')
  ok('under 7 logged days is learning', steadiness({ foodLog: days.slice(0, 5).map((d) => log(d, 2500, 150)) } as never, '2026-12-01', g, 'both').level === 'learning')
  const m = monthDays(n as never, '2026-11', '2026-11-25', g, 'both')
  ok('the month has 30 days, today unjudged, later days future', m.length === 30 && m[24].mark === 'today' && m[25].mark === 'future' && m[0].mark === 'none')
  const saved = { ...n, foodDays: [{ date: '2026-11-11', kcal: 3000, maint: null, protein: 150 }] }
  ok('a day uses the target saved that day', monthDays(saved as never, '2026-11', '2026-12-01', g, 'both')[10].mark === 'off')
}

console.log(`\nmeal: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
