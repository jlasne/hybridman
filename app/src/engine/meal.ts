// Fuel tab (v1.9, prototype v24 "Fuel today"): a meal typed in plain words becomes logged foods, the day's macros sit
// against their goals, and the last 14 days show as stacked bars. Pure: no React, no storage, no clock.
// Food data: the offline list (public/data/foods.json, engine/food.ts). Approximate on purpose: the trend matters, not
// each calorie. Rules stay the journal's (engine/food.ts): the gates, protein first, calories as "about".
import { addDays, iso, parseIso } from './dates'
import { entryFrom, portionsOf, searchFoods, type FoodItem, type FoodTemplate } from './food'
import type { NutritionTarget } from './nutrition'
import type { NutritionData } from './types'

// ---------- Typed meal ----------
const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5, couple: 2 }
const FILL = new Set(['of', 'the', 'my', 'some', 'little', 'bit', 'piece', 'pieces', 'plate', 'bowl', 'glass', 'cup', 'big', 'small', 'large', 'side', 'on', 'in', 'for', 'at'])
const UNIT: Record<string, number> = { g: 1, gr: 1, gram: 1, grams: 1, ml: 1, kg: 1000, oz: 28.35 }

/** One part of a typed meal: the words, and the food found for them (null: nothing matched). */
export interface MealPart { text: string; t: FoodTemplate | null }
export interface Meal { parts: MealPart[]; items: FoodTemplate[]; kcal: number; protein: number; carbs: number; fat: number }

/** Splits "Oats with banana and a whey shake" into its foods. */
export const mealChunks = (q: string): string[] =>
  q.toLowerCase().split(/,|;|\n|\+|&|\band\b|\bwith\b|\bplus\b|\bon\b/).map((x) => x.trim()).filter((x) => x.length > 1)

// A plain word means the plain food: "chicken" is not nuggets, "potato" is not chips. These words in a food's name cost
// it its place unless she typed them.
const SIDE = /\b(fast food|frozen|nuggets?|sauce|dressing|chips|juice|soup|taco|jerky|tube|cake|bites?|school|baby|sandwich|sub|mix|substitute|flavored|powder mix|rolls)\b/
/** The best food for a few words: the longest run of words that the list knows; among its first 12 results, the first
 *  whose name adds no side word (SIDE), else the first (most reported). */
function bestFood(items: FoodItem[], words: string[]): FoodItem | null {
  for (let k = words.length; k >= 1; k--) {
    for (let i = 0; i + k <= words.length; i++) {
      const q = words.slice(i, i + k).join(' ')
      const r = searchFoods(items, q, 12)
      if (!r.length) continue
      return r.find((f) => { const m = SIDE.exec(f.name.toLowerCase()); return !m || q.includes(m[1].split(' ')[0]) }) ?? r[0]
    }
  }
  return null
}
// The portion a plain count means: a regular one, never a crumb ("1 nugget", "1 cubic inch") nor a spoon
const GOOD = /\b(regular|medium|cup|item|egg|banana|scoop|fillet|container|potato, any size|breast|bottle|packet)\b/
const BAD = /\b(miniature|nugget|bite|cubic|chip|fry|shoestring|straight cut|tablespoon|teaspoon|thin|small|fl oz|kids|value|dollar|crust|slice, crust)\b/
export function usualPortion(f: Pick<FoodItem, 'portions'>) {
  const ps = portionsOf(f)
  return ps.find((p) => GOOD.test(p.label) && !/miniature|kids|small (?!\/)/.test(p.label)) ?? ps.find((p) => !BAD.test(p.label)) ?? ps[0]
}

/** One chunk: "200 g rice", "2 eggs", "a banana", "chicken". Grams typed: that weight. A count: the first household
 *  portion of the food times the count. Nothing typed: one portion. */
export function parsePart(items: FoodItem[], text: string): MealPart {
  let words = text.replace(/(\d)([a-z])/g, '$1 $2').split(/\s+/).filter(Boolean)
  let qty = 1, grams: number | null = null
  const n = words.length ? Number(words[0].replace(',', '.')) : NaN
  if (Number.isFinite(n) && n > 0) {
    words = words.slice(1)
    if (words.length && UNIT[words[0]] != null) { grams = n * UNIT[words[0]]; words = words.slice(1) } else qty = n
  } else if (words.length && NUM[words[0]] != null) { qty = NUM[words[0]]; words = words.slice(1) }
  words = words.filter((w) => !FILL.has(w))
  if (!words.length) return { text, t: null }
  const f = bestFood(items, words)
  if (!f) return { text, t: null }
  const t = grams != null
    ? entryFrom(f, 'fndds', { label: `${Math.round(grams)} g`, grams }, 1)
    : entryFrom(f, 'fndds', usualPortion(f), Math.min(20, Math.round(qty * 2) / 2 || 1))
  return { text, t }
}

/** A typed meal: its parts, the foods found and their sum. null under 3 letters or when nothing matched. */
export function parseMeal(items: FoodItem[], q: string): Meal | null {
  if (q.trim().length < 3) return null
  const parts = mealChunks(q).map((c) => parsePart(items, c))
  const found = parts.map((p) => p.t).filter((t): t is FoodTemplate => !!t)
  if (!found.length) return null
  const sum = (k: 'kcal' | 'proteinG' | 'carbsG' | 'fatG') => found.reduce((a, t) => a + (t[k] ?? 0), 0)
  return { parts, items: found, kcal: sum('kcal'), protein: sum('proteinG'), carbs: sum('carbsG'), fat: sum('fatG') }
}

// ---------- Macro goals ----------
export interface MacroGoals { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null }
/** Protein from the target. Fat about 28% of calories, carbs the rest (prototype v24). Calories hidden: protein only. */
export function macroGoals(t: NutritionTarget): MacroGoals {
  if (t.kcalHidden || !t.kcal) return { kcal: null, protein: t.proteinG, carbs: null, fat: null }
  const fat = Math.round((t.kcal * 0.28) / 9)
  return { kcal: t.kcal, protein: t.proteinG, fat, carbs: Math.max(0, Math.round((t.kcal - (t.proteinG ?? 0) * 4 - fat * 9) / 4)) }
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
