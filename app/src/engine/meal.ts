// Fuel tab (v1.9, prototype v24 "Fuel today"): a meal typed in plain words becomes logged foods, the day's macros sit
// against their goals, and the last 14 days show as stacked bars. Pure: no React, no storage, no clock.
// Food data: the offline list (public/data/foods.json, engine/food.ts). Approximate on purpose: the trend matters, not
// each calorie. Rules stay the journal's (engine/food.ts): the gates, protein first, calories as "about".
import { addDays, iso, parseIso } from './dates'
import { entryFrom, portionsOf, searchFoods, type FoodItem, type FoodTemplate } from './food'
import type { NutritionTarget } from './nutrition'
import type { NutritionData } from './types'

// ---------- Typed meal ----------
// Every word keeps its place in the sentence, so the composer can light up the food words (lime), the amounts (cyan)
// and what it could not read (amber), as in prototype "Fuel today" (Dec 9).
const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5, couple: 2 }
const SIZE: Record<string, number> = { small: 0.75, big: 1.35, large: 1.35 }
const FILL = new Set(['of', 'the', 'my', 'some', 'little', 'bit', 'piece', 'pieces', 'plate', 'bowl', 'glass', 'side', 'in', 'for', 'at', 'had', 'ate', 'i', 'just', 'x'])
const UNIT: Record<string, number> = { g: 1, gr: 1, gram: 1, grams: 1, ml: 1, cl: 10, l: 1000, kg: 1000, oz: 28.35 }
/** Household words: a portion of the food whose label holds the word ("2 slices of toast" = 2 x its slice). */
const HOUSE_LABEL: Record<string, string> = { tbsp: 'tablespoon', tsp: 'teaspoon' }
const HOUSE = new Set(['slice', 'scoop', 'cup', 'tbsp', 'tablespoon', 'tsp', 'teaspoon', 'fillet', 'breast', 'can', 'bar', 'serving', 'handful'])
const SEP = /[,;+\n&]|\b(?:and|with|plus|on|then)\b/g

/** One part of a typed meal. seg: its place in the sentence; food: the food words; qty: the amount words.
 *  t: the food found (null: nothing matched). pending: the last part while she is still typing it. */
export interface MealPart {
  key: string; text: string; seg: [number, number]; food: [number, number] | null; qty: [number, number][]
  t: FoodTemplate | null; f: FoodItem | null; pending?: boolean
}
export interface Meal { parts: MealPart[]; items: FoodTemplate[]; kcal: number; protein: number; carbs: number; fat: number }

/** Splits "Oats with banana and a whey shake" into its foods. */
export const mealChunks = (q: string): string[] =>
  q.toLowerCase().split(SEP).map((x) => x.trim()).filter((x) => x.length > 1)

// A plain word means the plain food: "chicken" is not nuggets, "potato" is not chips. These words in a food's name cost
// it its place unless she typed them.
const SIDE = /\b(fast food|frozen|nuggets?|sauce|dressing|chips|juice|soup|taco|jerky|tube|cake|bites?|school|baby|sandwich|sub|mix|substitute|flavored|powder mix|rolls)\b/
/** The best food for a few words: the longest run of words that the list knows; among its first 12 results, the first
 *  whose name adds no side word (SIDE), else the first (most reported). i, k: the run of words it matched. */
function bestFood(items: FoodItem[], words: string[]): { f: FoodItem; i: number; k: number } | null {
  for (let k = words.length; k >= 1; k--) {
    for (let i = 0; i + k <= words.length; i++) {
      const q = words.slice(i, i + k).join(' ')
      const r = searchFoods(items, q, 12)
      if (!r.length) continue
      const f = r.find((x) => { const m = SIDE.exec(x.name.toLowerCase()); return !m || q.includes(m[1].split(' ')[0]) }) ?? r[0]
      return { f, i, k }
    }
  }
  return null
}
// The portion a plain count means: a regular one, never a crumb ("1 nugget", "1 cubic inch") nor a spoon
const GOOD = /\b(regular|medium|cup|item|egg|banana|scoop|fillet|container|potato, any size|breast|bottle|packet)\b/
const BAD = /\b(miniature|nugget|bite|cubic|chip|fry|shoestring|straight cut|tablespoon|teaspoon|thin|small|fl oz|kids|value|dollar|crust|slice, crust)\b/
// Spread and drizzle foods: a plain mention means a spoon, never a cup ("toast with butter")
const SPOON = /^(butter|margarine|oil|olive oil|.* oil|honey|jam|jelly|mayonnaise|peanut butter|almond butter|sugar|syrup|maple syrup|cream cheese|ketchup|mustard|pesto|nutella|hazelnut spread)\b/i
export function usualPortion(f: Pick<FoodItem, 'portions'> & { name?: string }) {
  const ps = portionsOf(f)
  if (f.name && SPOON.test(f.name)) { const sp = ps.find((p) => /tablespoon|\bpat\b/.test(p.label)); if (sp) return sp }
  return ps.find((p) => GOOD.test(p.label) && !/miniature|kids|small (?!\/)/.test(p.label)) ?? ps.find((p) => !BAD.test(p.label)) ?? ps[0]
}
/** A food at a weight in grams (a typed weight, or the composer's - and + steps). */
export const atGrams = (f: FoodItem, g: number): FoodTemplate => entryFrom(f, 'fndds', { label: `${Math.round(g)} g`, grams: g }, 1)
/** Grams of a template: one portion x its quantity. */
export const gramsOf = (t: Pick<FoodTemplate, 'grams' | 'qty'>) => Math.round((t.grams ?? 0) * (t.qty || 1))

/** One part, from its place [a, b) in the lower-case sentence. */
function readPart(items: FoodItem[], low: string, text: string, a: number, b: number): Omit<MealPart, 'key'> {
  const toks = [...low.slice(a, b).matchAll(/\S+/g)].map((m) => ({ w: m[0].replace(/[.!?]+$/, ''), s: a + m.index!, e: a + m.index! + m[0].length }))
  const qty: [number, number][] = []
  let n = 1, grams: number | null = null, house: string | null = null, size = 1
  let i = 0
  for (; i < toks.length; i++) {
    const { w, s, e } = toks[i]
    const num = /^(\d+(?:[.,]\d+)?)([a-z]+)?$/.exec(w)
    if (num) {
      const v = Number(num[1].replace(',', '.'))
      if (num[2] && UNIT[num[2]] != null) { grams = v * UNIT[num[2]]; qty.push([s, e]); continue }
      if (!num[2] && toks[i + 1] && UNIT[toks[i + 1].w] != null) { grams = v * UNIT[toks[i + 1].w]; qty.push([s, toks[i + 1].e]); i++; continue }
      if (!num[2]) { n = v; qty.push([s, e]); continue }
      break
    }
    if (NUM[w] != null) { n = NUM[w]; qty.push([s, e]); continue }
    if (SIZE[w] != null) { size *= SIZE[w]; qty.push([s, e]); continue }
    const one = [w, w.replace(/s$/, ''), w.replace(/es$/, '')].find((x) => HOUSE.has(x))
    if (one) { house = HOUSE_LABEL[one] ?? one; qty.push([s, e]); continue }
    if (FILL.has(w)) continue
    break
  }
  // Food words: the rest, without filler; an amount after the food ("chicken 180g") still counts
  const rest = toks.slice(i).filter((x) => !FILL.has(x.w))
  const words: typeof rest = []
  for (const x of rest) {
    const m = /^(\d+(?:[.,]\d+)?)([a-z]+)?$/.exec(x.w)
    if (m && m[2] && UNIT[m[2]] != null && grams == null) { grams = Number(m[1].replace(',', '.')) * UNIT[m[2]]; qty.push([x.s, x.e]); continue }
    if (m) continue
    words.push(x)
  }
  const seg: [number, number] = [a, b]
  const raw = text.slice(a, b)
  if (!words.length) return { text: raw, seg, food: null, qty, t: null, f: null }
  const hit = bestFood(items, words.map((x) => x.w))
  if (!hit) return { text: raw, seg, food: null, qty, t: null, f: null }
  const f = hit.f
  const food: [number, number] = [words[hit.i].s, words[hit.i + hit.k - 1].e]
  let t: FoodTemplate
  if (grams != null) t = atGrams(f, grams)
  else {
    const p = (house && portionsOf(f).find((x) => x.label.includes(house!))) || usualPortion(f)
    const q = Math.min(20, Math.max(0.5, Math.round(n * size * 2) / 2))
    t = size !== 1 && !house ? atGrams(f, p.grams * n * size) : entryFrom(f, 'fndds', p, q)
  }
  return { text: raw, seg, food, qty, t, f }
}

/** Every part of a typed meal, in order, with its place. pendingLast: the last part is still being typed (the cursor
 *  sits at the end), so an unknown word there is not marked yet. */
export function parseParts(items: FoodItem[], text: string, pendingLast = false): MealPart[] {
  const low = text.toLowerCase()
  const cuts = [0]
  for (const m of low.matchAll(SEP)) cuts.push(m.index!, m.index! + m[0].length)
  cuts.push(low.length)
  const out: MealPart[] = [], count: Record<string, number> = {}
  for (let c = 0; c < cuts.length; c += 2) {
    let a = cuts[c], b = cuts[c + 1]
    while (a < b && /\s/.test(low[a])) a++
    while (b > a && /\s/.test(low[b - 1])) b--
    if (b - a < 2) continue
    const last = c + 2 >= cuts.length
    const p = readPart(items, low, text, a, b)
    if (!p.t && !/[a-z]{3}/.test(low.slice(a, b))) continue
    const name = p.f?.name ?? `?${low.slice(a, b)}`
    count[name] = (count[name] ?? 0) + 1
    out.push({ ...p, key: `${name}#${count[name]}`, ...(last && pendingLast && !p.t ? { pending: true } : {}) })
  }
  return out
}

/** The sum of some foods. */
export function mealOf(parts: MealPart[], items = parts.map((p) => p.t).filter((t): t is FoodTemplate => !!t)): Meal {
  const sum = (k: 'kcal' | 'proteinG' | 'carbsG' | 'fatG') => items.reduce((a, t) => a + (t[k] ?? 0), 0)
  return { parts, items, kcal: sum('kcal'), protein: sum('proteinG'), carbs: sum('carbsG'), fat: sum('fatG') }
}

/** A typed meal: its parts, the foods found and their sum. null under 3 letters or when nothing matched. */
export function parseMeal(items: FoodItem[], q: string): Meal | null {
  if (q.trim().length < 3) return null
  const parts = parseParts(items, q)
  const m = mealOf(parts)
  return m.items.length ? m : null
}

// ---------- The day's goals ----------
/** The 2 numbers of the target that the Fuel tab measures against: calories (null when hidden) and protein. Fat and carbs
 *  come from zonesOf (fat 0.8 to 1.2 g per kg, carbs the rest): one rule, the one on screen (Dec 17, 2026: the old 28%
 *  fat split had no visible effect and is gone). */
export interface DayGoals { kcal: number | null; protein: number | null }
export function dayGoals(t: NutritionTarget): DayGoals {
  return { kcal: t.kcalHidden || !t.kcal ? null : t.kcal, protein: t.proteinG }
}

// ---------- The last days ----------
export interface DayMacros { date: string; kcal: number; protein: number; carbs: number; fat: number; n: number }
/** The last `count` days up to today, oldest first. A day with nothing logged has n 0. */
export function daySeries(n: NutritionData | undefined, today: string, count = 14): DayMacros[] {
  const t = parseIso(today)
  const out: DayMacros[] = []
  for (let i = count - 1; i >= 0; i--) out.push({ date: iso(addDays(t, -i)), kcal: 0, protein: 0, carbs: 0, fat: 0, n: 0 })
  const by = new Map(out.map((x) => [x.date, x]))
  for (const e of n?.foodLog ?? []) {
    const x = by.get(e.at.slice(0, 10))
    if (!x) continue
    x.kcal += e.kcal; x.protein += e.proteinG; x.carbs += e.carbsG ?? 0; x.fat += e.fatG ?? 0; x.n++
  }
  return out
}

/** A macro of a day against its goal: within 10% is on target. Today is not over, so under is "open". */
export function hitOf(v: number, goal: number | null, today: boolean): 'ok' | 'over' | 'under' | 'open' {
  if (!goal) return 'ok'
  const r = v / goal
  return r > 1.1 ? 'over' : r >= 0.9 ? 'ok' : today ? 'open' : 'under'
}

// ---------- Weight words ----------
export type PaceWord = 'ok' | 'slow' | 'fast' | 'drift' | 'reached'
/** The trend's pace over the last 2 weeks, kg a week (negative = down). null with less than 10 days of weigh-ins. */
export function weeklyRate(points: { date: string; trend: number }[]): number | null {
  const last = points[points.length - 1]
  if (!last) return null
  const back = [...points].reverse().find((p) => dayGap(p.date, last.date) >= 14) ?? points.find((p) => dayGap(p.date, last.date) >= 10)
  if (!back) return null
  return (last.trend - back.trend) / (dayGap(back.date, last.date) / 7)
}
const dayGap = (a: string, b: string) => Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86_400_000)

/** One word on the pace, as a share of body weight a week (prototype v24): a loss slower than 0.25% or faster than 0.9%,
 *  a gain under 0.1% or over 0.5%, a weight that holds drifting over 0.25%. */
export function paceWord(dir: 'lose' | 'gain' | 'maintain', trend: number, rate: number | null, goalKg: number | null): PaceWord {
  if (goalKg != null && (dir === 'lose' ? trend <= goalKg : dir === 'gain' ? trend >= goalKg : false)) return 'reached'
  if (rate == null) return 'ok'
  const pct = rate / trend
  if (dir === 'lose') return pct > -0.0025 ? 'slow' : pct < -0.009 ? 'fast' : 'ok'
  if (dir === 'gain') return pct < 0.001 ? 'slow' : pct > 0.005 ? 'fast' : 'ok'
  return Math.abs(pct) > 0.0025 ? 'drift' : 'ok'
}

// ---------- Fuel v2 (prototype "Fuel today", Dec 9): the verdict, today's zones ----------
export type Stage = 'off' | 'start' | 'learn' | 'early' | 'paused' | 'full'
export interface Verdict {
  stage: Stage; dir: 'lose' | 'gain' | 'maintain'; kind: 'good' | 'warn' | 'wait'; title: string; word: PaceWord
  rate: number | null // kg a week (negative = down)
  zone: [number, number] | null // the right pace, kg a week, as sizes (lose 0.25 to 0.9% of body weight, gain 0.1 to 0.5%)
  trend: number | null; startKg: number | null; goalKg: number | null; lastDate: string | null
}
const TITLE: Record<string, string> = {
  'lose:ok': 'Losing at the right pace', 'lose:slow': 'Losing slowly', 'lose:fast': 'Losing too fast',
  'gain:ok': 'Gaining at the right pace', 'gain:slow': 'Gaining slowly', 'gain:fast': 'Gaining too fast',
  'maintain:ok': 'Holding steady', 'maintain:drift': 'Drifting', reached: 'Goal reached',
}
/** Where the weight trend stands. logOn: weigh-ins on. points: the trend (engine/weight.ts weightSummary). */
export function verdictOf(o: { logOn: boolean; points: { date: string; trend: number }[]; dir: 'lose' | 'gain' | 'maintain'; goalKg: number | null; goalStartKg: number | null; today: string }): Verdict {
  const { points, dir, goalKg, today } = o
  const last = points[points.length - 1] ?? null
  const rate = weeklyRate(points)
  const trend = last?.trend ?? null
  const word = trend != null ? paceWord(dir, trend, rate, goalKg) : 'ok'
  const zone: [number, number] | null = trend == null || dir === 'maintain' ? null : dir === 'lose' ? [0.0025 * trend, 0.009 * trend] : [0.001 * trend, 0.005 * trend]
  const base = { dir, word, rate, zone, trend, startKg: o.goalStartKg ?? points[0]?.trend ?? null, goalKg, lastDate: last?.date ?? null }
  if (!o.logOn) return { ...base, stage: 'off', kind: 'wait', title: 'Off' }
  if (!last) return { ...base, stage: 'start', kind: 'wait', title: 'Start your trend' }
  if (dayGap(last.date, today) > 6) return { ...base, stage: 'paused', kind: 'wait', title: 'Trend paused' }
  if (rate == null || points.length < 4) return { ...base, stage: 'learn', kind: 'wait', title: 'Learning you' }
  const stage: Stage = dayGap(points[0].date, today) < 21 ? 'early' : 'full'
  const title = word === 'reached' ? TITLE.reached : word === 'drift' ? (rate > 0 ? 'Drifting up' : 'Drifting down') : TITLE[`${dir}:${word}`] ?? TITLE['maintain:ok']
  return { ...base, stage, kind: word === 'ok' || word === 'reached' ? 'good' : 'warn', title }
}
/** The dot on the slow / right / too fast track, in % (prototype pacePos). */
export function pacePos(rate: number, [lo, hi]: [number, number]): number {
  const a = Math.abs(rate), seg = [0, 1 / 3.3, 2.3 / 3.3, 1], top = hi * 1.6
  if (a <= lo) return (seg[1] * a / lo) * 100
  if (a <= hi) return (seg[1] + ((seg[2] - seg[1]) * (a - lo)) / (hi - lo)) * 100
  return Math.min(97, (seg[2] + ((seg[3] - seg[2]) * (a - hi)) / (top - hi)) * 100)
}
/** The two tiles: fat and muscle, read from the pace (the scale cannot split them; the pace says which way it leans). */
export function bodyTiles(v: Verdict): { fat: [string, 'ok' | 'hi']; muscle: [string, 'ok' | 'hi'] } {
  const up = (v.rate ?? 0) > 0
  if (v.dir === 'lose') return { fat: ['Going down', 'ok'], muscle: v.word === 'fast' ? ['At risk', 'hi'] : ['Protected', 'ok'] }
  if (v.dir === 'gain') return { fat: v.word === 'fast' ? ['Going up', 'hi'] : ['Stable', 'ok'], muscle: ['Growing', 'ok'] }
  return { fat: v.word === 'drift' && up ? ['Going up', 'hi'] : ['Stable', 'ok'], muscle: ['Stable', 'ok'] }
}
/** This week's one line. The target itself moves only through the engine (weigh-in checks), never from here. */
export function actionOf(v: Verdict): string | null {
  if (v.word === 'ok' || v.word === 'reached') return v.word === 'reached' ? 'Goal reached. Set a new one, or hold it.' : 'Keep going. Nothing to change this week.'
  // Dec 10: the target adjusts itself at the weigh-ins (fuel.ts weighInPatch), nothing to apply
  if (v.dir === 'lose') return v.word === 'fast' ? 'Your target goes up at your next weigh-in. Nothing to do.' : 'Your target adjusts itself at your next weigh-ins. Nothing to do.'
  if (v.dir === 'gain') return v.word === 'fast' ? 'Your target goes down at your next weigh-in. Nothing to do.' : 'Your target adjusts itself at your next weigh-ins. Nothing to do.'
  return 'Your target adjusts itself at your next weigh-ins. Nothing to do.'
}
export const weeksTxt = (w: number) => (w > 52 ? 'over a year' : w < 1.5 ? '1 week' : `${Math.round(w)} weeks`)

// Today's zones: protein 90 to 115% of the target, fat 0.8 to 1.2 g per kg, carbs the rest of the calories after
// protein and mid fat, 85 to 115% of it (prototype zones, Dec 9). The only fat and carb rule in the app (Fuel guide included).
export type ZoneKey = 'p' | 'c' | 'f' | 'fib'
export interface Zone { name: string; color: string; z: [number, number]; max: number }
export function zonesOf(t: DayGoals, kg: number): Partial<Record<ZoneKey, Zone>> & { k: Zone | null } {
  const out: Partial<Record<ZoneKey, Zone>> & { k: Zone | null } = { k: null }
  if (t.protein) out.p = { name: 'Protein', color: 'var(--cyan)', z: [Math.round(t.protein * 0.9), Math.round(t.protein * 1.15)], max: t.protein * 1.5 }
  if (t.kcal) {
    out.k = { name: 'Energy', color: 'var(--lime)', z: [t.kcal * 0.95, t.kcal * 1.05], max: t.kcal * 1.2 }
    const f0 = Math.round(0.8 * kg), f1 = Math.round(1.2 * kg)
    const cMid = Math.max(100, (t.kcal - (t.protein ?? 0) * 4 - ((f0 + f1) / 2) * 9) / 4)
    out.c = { name: 'Carbs', color: 'var(--amber)', z: [Math.round(cMid * 0.85), Math.round(cMid * 1.15)], max: cMid * 1.5 }
    out.f = { name: 'Fat', color: '#C9A7FF', z: [f0, f1], max: f1 * 1.4 }
  }
  // Fiber 30 to 40 g a day (Reynolds, Lancet 2019; ACSM 2016)
  out.fib = { name: 'Fiber', color: 'var(--blue)', z: [30, 40], max: 50 }
  return out
}
export type ZoneWord = [string, 'go' | 'ok' | 'hi']
export const zoneStatus = (v: number, z: [number, number]): ZoneWord => (v < z[0] ? ['To eat', 'go'] : v <= z[1] ? ['In the zone', 'ok'] : ['High today', 'hi'])
export const energyStatus = (left: number): ZoneWord => (left > 300 ? ['Room left', 'go'] : left >= -150 ? ['On target', 'ok'] : ['A bit over', 'hi'])

// One meal that fits what is left (prototype mealIdea). Values per 100 g (USDA), so the idea needs no food list.
// Not shown on any screen yet (Dec 17, 2026): kept for a later card.
const IDEA_FOOD = {
  chicken: { k: 165, p: 31, c: 0, f: 3.6, b: 0 }, rice: { k: 130, p: 2.7, c: 28, f: 0.3, b: 0.4 }, broccoli: { k: 35, p: 2.4, c: 7.2, f: 0.4, b: 3.3 },
  oil: { k: 884, p: 0, c: 0, f: 100, b: 0 }, skyr: { k: 63, p: 11, c: 4, f: 0.2, b: 0 }, banana: { k: 89, p: 1.1, c: 22.8, f: 0.3, b: 2.6 },
  ricecake: { k: 387, p: 8, c: 82, f: 3, b: 4.2 }, honey: { k: 304, p: 0.3, c: 82, f: 0, b: 0.2 },
}
type IdeaKey = keyof typeof IDEA_FOOD
export const SLOTS: [string, number, number][] = [['Breakfast', 7.5, 0.25], ['Lunch', 12.5, 0.35], ['Snack', 16.5, 0.1], ['Dinner', 20, 0.3]]
export interface Macros { k: number; p: number; c: number; f: number; fib: number }
export interface MealIdea { name: string; h: number; kind: 'snack' | 'meal'; list: string[]; t: Macros; why: string }
const r10 = (x: number) => Math.max(0, Math.round(x / 10) * 10)
export function mealIdea(o: { eaten: Macros; zones: ReturnType<typeof zonesOf>; kcal: number; hour: number; size: 'snack' | 'meal' | null; trainToday: boolean }): MealIdea | null {
  const { eaten, zones: Z, kcal, hour } = o
  const kLeft = kcal - eaten.k
  if (kLeft < 150 || !Z.p || !Z.c || !Z.f) return null
  let i = SLOTS.findIndex(([, h]) => h >= hour - 0.5)
  if (i < 0) i = SLOTS.length - 1
  const [name, h, share] = SLOTS[i]
  const rest = SLOTS.slice(i).reduce((a, x) => a + x[2], 0)
  const kind = o.size ?? (name === 'Snack' ? 'snack' : 'meal')
  const last = i === SLOTS.length - 1
  const frac = kind === 'snack' ? Math.min(0.3, Math.max(0.12, share / rest)) : last ? 1 : Math.min(1, (share / rest) * 1.1)
  const budget = kLeft * frac
  const sum = (ps: [IdeaKey, number, string][]): Macros => ps.reduce((a, [k, g]) => { const d = IDEA_FOOD[k]; return { k: a.k + (d.k * g) / 100, p: a.p + (d.p * g) / 100, c: a.c + (d.c * g) / 100, f: a.f + (d.f * g) / 100, fib: a.fib + (d.b * g) / 100 } }, { k: 0, p: 0, c: 0, f: 0, fib: 0 })
  let parts: [IdeaKey, number, string][]
  let why = ''
  if (kind === 'snack') {
    if (o.trainToday && hour < 17) {
      const n = Math.max(1, Math.min(4, Math.round((budget - 107 - 64) / 35)))
      parts = [['banana', 120, '1 banana'], ['ricecake', 9 * n, `${n} rice cake${n > 1 ? 's' : ''}`], ['honey', 21, '1 tbsp honey']]
      why = 'You train today: easy carbs, little fat and fiber.'
    } else {
      parts = [['skyr', 200, '200 g skyr'], ['banana', 120, '1 banana']]
      why = 'Protein and a bit of carbs until your next meal.'
    }
  } else {
    const need = (z: Zone, v: number) => [Math.max(0, z.z[0] - v), Math.max(0, z.z[1] - v)]
    const [p0, p1] = need(Z.p, eaten.p), [c0, c1] = need(Z.c, eaten.c), [f0] = need(Z.f, eaten.f)
    const C = IDEA_FOOD.rice, P = IDEA_FOOD.chicken, V = IDEA_FOOD.broccoli
    const vg = Z.fib && eaten.fib < Z.fib.z[0] - 3 ? 150 : 100
    let cg = Math.min(400, r10(((((c0 + c1) / 2) * frac - (vg * V.c) / 100) / C.c) * 100))
    const pT = last ? (p0 + p1) / 2 : Math.min(p1, Math.max(31, Math.min(40, ((p0 + p1) / 2) * frac)))
    const pg = p1 > 0 ? Math.min(250, r10((Math.max(0, pT - (cg * C.p) / 100 - (vg * V.p) / 100) / P.p) * 100)) : 0
    const fLeft = f0 * frac - (pg * P.f) / 100, og = fLeft > 18 ? 26 : fLeft > 6 ? 13 : 0
    const build = (): [IdeaKey, number, string][] => ([['chicken', pg, `${pg} g chicken breast`], ['rice', cg, `${cg} g cooked rice`], ['broccoli', vg, `${vg} g broccoli`], ['oil', og, `${og / 13} tbsp olive oil`]] as [IdeaKey, number, string][]).filter(([, g]) => g > 0)
    parts = build()
    const k0 = sum(parts).k
    if (k0 > budget * 1.08) { cg = r10(Math.max(0, cg - ((k0 - budget) / C.k) * 100)); parts = build() }
  }
  return { name, h, kind, list: parts.map((x) => x[2]), t: sum(parts), why }
}

// ---------- Fuel calendar (founder 2026-12-10) ----------
/** A past day against its targets. on: protein at 90% of its target or more, and energy within 10% (hitOf). The two
 *  numbers that drive results. Protein-only members are judged on protein, kidney members on energy. Each day uses the
 *  target saved that day (foodDays), else today's. Today is 'today': not over, never judged. 'none': nothing logged. */
export type DayMark = 'on' | 'off' | 'none' | 'today' | 'future'
export interface CalDay { date: string; mark: DayMark; kcal: number; protein: number; tk: number | null; tp: number | null; n: number }
export function dayMark(x: { kcal: number; protein: number; n: number }, tk: number | null, tp: number | null, mode: 'both' | 'protein' | 'kcal'): 'on' | 'off' | 'none' {
  if (!x.n) return 'none'
  const pOk = mode === 'kcal' || !tp || x.protein >= tp * 0.9
  const kOk = mode === 'protein' || !tk || hitOf(x.kcal, tk, false) === 'ok'
  return pOk && kOk ? 'on' : 'off'
}
/** Every day of a month ("2026-12"), with its mark. */
export function monthDays(n: NutritionData | undefined, month: string, today: string, goals: { kcal: number | null; protein: number | null }, mode: 'both' | 'protein' | 'kcal'): CalDay[] {
  const first = parseIso(`${month}-01`)
  const len = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const by = new Map<string, { kcal: number; protein: number; n: number }>()
  for (const e of n?.foodLog ?? []) {
    const d = e.at.slice(0, 10)
    if (!d.startsWith(month)) continue
    const x = by.get(d) ?? { kcal: 0, protein: 0, n: 0 }
    x.kcal += e.kcal; x.protein += e.proteinG; x.n++
    by.set(d, x)
  }
  const saved = new Map((n?.foodDays ?? []).map((x) => [x.date, x]))
  const out: CalDay[] = []
  for (let i = 0; i < len; i++) {
    const date = iso(addDays(first, i))
    const x = by.get(date) ?? { kcal: 0, protein: 0, n: 0 }
    const sv = saved.get(date)
    const tk = sv?.kcal ?? goals.kcal, tp = sv?.protein ?? goals.protein
    const mark: DayMark = date > today ? 'future' : date === today ? 'today' : dayMark(x, tk, tp, mode)
    out.push({ date, mark, ...x, tk, tp })
  }
  return out
}
/** How steady the fuel was over the 28 days before today: on-target days out of logged days. 80% or more is steady
 *  (the 80/20 rule of thumb used by sport dietitians; UNSOURCED as a cut-off). Under 7 logged days: still learning. */
export const STEADY = 0.8
export function steadiness(n: NutritionData | undefined, today: string, goals: { kcal: number | null; protein: number | null }, mode: 'both' | 'protein' | 'kcal'): { on: number; logged: number; pct: number; level: 'learning' | 'steady' | 'uneven' } {
  const t = parseIso(today)
  const months = [...new Set(Array.from({ length: 28 }, (_, i) => iso(addDays(t, -1 - i)).slice(0, 7)))]
  const from = iso(addDays(t, -28))
  const days = months.flatMap((m) => monthDays(n, m, today, goals, mode)).filter((x) => x.date >= from && x.date < today && x.mark !== 'none')
  const on = days.filter((x) => x.mark === 'on').length, logged = days.length
  const pct = logged ? on / logged : 0
  return { on, logged, pct, level: logged < 7 ? 'learning' : pct >= STEADY ? 'steady' : 'uneven' }
}
