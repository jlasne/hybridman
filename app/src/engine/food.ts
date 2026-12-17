// Food journal (v1.8, samples 02 and 03): an optional log that leads with protein, works offline and logs a usual food in
// 2 taps. Pure: no React, no storage, no clock (dates and times come in as arguments). Everything is saved in
// AppState.nutrition through the store's 'fuel' action, so "Delete my body data" removes it with the rest.
// Rules (docs/nutrition.md "Food journal"): opt-in, hidden under 18, with an eating disorder, in pregnancy, with the
// targets off and until the health question is answered. Protein is the daily number. Calories compare only as a weekly
// average. Never "left", "over", "remaining", "budget" or a streak. The journal never changes the target.
// Food data: public/data/foods.json (USDA FNDDS 2021-2023, built by src/data/food/build.py), fetched on the first search.
import { addDays, DAY_SHORT, iso, mondayOf, parseIso, weekday } from './dates'
import { asksContraception, fuelState, fuelTarget, fuelWeek, weighInsOf, type FuelPatch } from './fuel'
import { redsQuestions, weighInCheck, type NutritionTarget, type WeighIn } from './nutrition'
import type { AppState, NutritionData } from './types'

// ---------- Types (stored in AppState.nutrition, see types.ts NutritionData) ----------
export type FoodSource = 'fndds' | 'off' | 'quick'
/** One logged food. kcal and protein are for the whole entry (portion x qty). No meal slot: the time says it. */
export interface FoodEntry {
  id: string
  at: string // local "YYYY-MM-DDTHH:mm"
  source: FoodSource
  ref?: string // FNDDS food code, barcode, or the quick-add name
  name: string
  portion: string // "1 large breast", "100 g", "1 scoop"
  grams?: number // grams of one portion
  qty: number // half steps
  kcal: number
  proteinG: number
  carbsG?: number
  fatG?: number
  fiberG?: number // v1.9: from the food list's fiber per 100 g
}
/** What one tap re-adds: the entry without its id and time. */
export type FoodTemplate = Omit<FoodEntry, 'id' | 'at'>
/** Per food (key: foodKey): the last portion logged and the favorite star. */
export interface FoodMemory { t: FoodTemplate; fav?: true; last: string }
/** Saved once per logged day, updated with each entry: the target that day. Past targets cannot be rebuilt later. */
export interface JournalDay { date: string; kcal: number | null; maint: number | null; protein: number | null; plan?: number }
export interface JournalSettings { on: boolean; pausedUntil?: string; since?: string }
/** A typed weigh-in, with the plan of that day saved beside it for the weekly bars (deficit or surplus, kcal a day). */
export interface StoredWeighIn extends WeighIn { plan?: number; maint?: number }
/** An Open Food Facts product, per 100 g, cached by barcode on the phone. */
export interface OffProduct { code: string; name: string; brand?: string; kcal: number; protein: number; carbs?: number; fat?: number; serving?: [string, number] }

/** One food of the offline list (public/data/foods.json). Per 100 g. rank: position in the file, most reported first. */
export interface FoodItem { code: number; name: string; words: string; kcal: number; protein: number; carbs: number; fat: number; portions: [string, number][]; rank: number; fiber?: number }

// ---------- Small helpers ----------
const r1 = (x: number) => Math.round(x * 10) / 10
export const fmtN = (n: number) => Math.round(n).toLocaleString('en-US')
/** "about 2,610": calories always carry "about", rounded to 10. */
export const about10 = (n: number) => fmtN(Math.round(n / 10) * 10)
const dateOfAt = (at: string) => at.slice(0, 10)
const hourOf = (at: string) => Number(at.slice(11, 13)) + Number(at.slice(14, 16)) / 60
/** Local "YYYY-MM-DDTHH:mm" of a Date. */
export function stamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${iso(d)}T${p(d.getHours())}:${p(d.getMinutes())}`
}
/** "4:30 pm" */
export function fmtTime(at: string): string {
  const h = Number(at.slice(11, 13)), m = at.slice(14, 16)
  return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`
}
/** The key that groups entries of the same food: source and reference (a quick add is keyed by its name). */
export const foodKey = (t: Pick<FoodTemplate, 'source' | 'ref' | 'name'>) => `${t.source}:${(t.ref ?? t.name).toLowerCase()}`

// ---------- Who sees the journal and the weigh-ins ----------
/** ok, or why the journal and the weigh-ins are hidden. The engine's own gates (nutrition.ts) hold the target too. */
export type FoodGate = 'ok' | 'off' | 'no-data' | 'under-18' | 'health-screen' | 'pregnant' | 'eating-disorder' | 'no-number'
/** What the journal counts: both numbers, protein only ("Show my calorie number" off), or kcal only (kidney disease). */
export type FoodMode = 'both' | 'protein' | 'kcal'

export function foodGate(s: AppState, today: string): FoodGate {
  const p = s.profile
  const fuel = fuelTarget(s, today)
  if (!p || !fuel) return 'off'
  const b = p.body
  if (!b || fuel.target.excluded === 'no-data') return 'no-data'
  if (b.age < 18) return 'under-18'
  const h = s.nutrition?.health
  if (!h) return 'health-screen'
  if (h.flags.includes('eating-disorder')) return 'eating-disorder'
  if (b.sex !== 'male' && h.flags.includes('pregnant')) return 'pregnant'
  if (foodMode(fuel.target) == null) return 'no-number'
  return 'ok'
}
/** The weigh-ins share the journal's gate (spec 3, rule 1). */
export const weighGate = foodGate

export function foodMode(t: NutritionTarget): FoodMode | null {
  const kcal = !t.kcalHidden && t.kcal != null
  const protein = t.proteinG != null
  return kcal && protein ? 'both' : protein ? 'protein' : kcal ? 'kcal' : null
}

export const journalOn = (n?: NutritionData) => !!n?.journal?.on
export const journalPaused = (n: NutritionData | undefined, today: string) => !!n?.journal?.pausedUntil && n.journal.pausedUntil > today

// ---------- Day totals and the weekly line ----------
export const entriesOn = (n: NutritionData | undefined, date: string) => (n?.foodLog ?? []).filter((e) => dateOfAt(e.at) === date).sort((a, b) => a.at.localeCompare(b.at))
/** Does an entry count for calories? A protein-only quick add (calorie number off, or calories left empty) stores kcal 0
 *  with its protein: it never counts as a logged calorie day, so it cannot pull the weekly line or the low-intake card
 *  down (review L5). Food with protein always has calories, so kcal 0 with protein can only mean "not typed". */
export const countsKcal = (e: Pick<FoodEntry, 'source' | 'kcal' | 'proteinG'>) => !(e.source === 'quick' && e.kcal === 0 && e.proteinG > 0)
/** kcalN: the entries that count for calories (countsKcal). */
export function dayTotals(entries: FoodEntry[]): { kcal: number; protein: number; n: number; kcalN: number } {
  return { kcal: entries.reduce((a, e) => a + e.kcal, 0), protein: entries.reduce((a, e) => a + e.proteinG, 0), n: entries.length, kcalN: entries.filter(countsKcal).length }
}
/** Logged kcal per day, for the days whose calories are complete: at least one entry, and no protein-only quick add that
 *  day (countsKcal). A day with a protein-only quick add misses that food's calories, so it never counts as a logged
 *  calorie day, even next to listed food (review L5). what 'protein': every day with an entry (the protein-only views). */
export function loggedDays(n: NutritionData | undefined, from: string, to: string, what: 'kcal' | 'protein' = 'kcal'): { date: string; kcal: number; protein: number }[] {
  const by = new Map<string, { kcal: number; protein: number; gap: boolean }>()
  for (const e of n?.foodLog ?? []) {
    const d = dateOfAt(e.at)
    if (d < from || d > to) continue
    const x = by.get(d) ?? { kcal: 0, protein: 0, gap: false }
    x.kcal += e.kcal; x.protein += e.proteinG; if (!countsKcal(e)) x.gap = true
    by.set(d, x)
  }
  return [...by.entries()].filter(([, x]) => what === 'protein' || !x.gap).sort(([a], [b]) => a.localeCompare(b)).map(([date, x]) => ({ date, kcal: x.kcal, protein: x.protein }))
}
const dayTarget = (n: NutritionData | undefined, date: string) => (n?.foodDays ?? []).find((x) => x.date === date)

/** The weekly line (spec rule 4): the average of the logged days this week before today, against the average target of
 *  those days. On Monday, or with fewer than 2 logged days this week, last week. null with fewer than 2 logged days.
 *  label: "Mon to Wed" or "Last week". target: kcal (kidney: the maintenance). */
export function weekLine(n: NutritionData | undefined, today: string, fallbackTarget: number | null): { label: string; days: number; span: number; avg: number; target: number | null } | null {
  const t = parseIso(today)
  const mon = mondayOf(t)
  const yest = iso(addDays(t, -1))
  const pick = (from: string, to: string, label: string, span: number) => {
    const days = loggedDays(n, from, to)
    if (days.length < 2) return null
    const avg = days.reduce((a, x) => a + x.kcal, 0) / days.length
    const ts = days.map((x) => dayTarget(n, x.date)?.kcal).filter((x): x is number => x != null)
    const target = ts.length ? ts.reduce((a, x) => a + x, 0) / ts.length : fallbackTarget
    return { label, days: days.length, span, avg, target }
  }
  const wd = weekday(t)
  const thisWeek = wd >= 2 ? pick(iso(mon), yest, `Mon to ${DAY_SHORT[wd - 1]}`, wd) : null
  return thisWeek ?? pick(iso(addDays(mon, -7)), iso(addDays(mon, -1)), 'Last week', 7)
}

// ---------- Usual now, recents, favorites ----------
/** Time bands for "Usual now" (hours, local). The last one runs past midnight. */
export const BANDS: { from: number; to: number; label: string; word: string }[] = [
  { from: 5, to: 10, label: '5 to 10 AM', word: 'morning' },
  { from: 10, to: 14, label: '10 AM to 2 PM', word: 'midday' },
  { from: 14, to: 18, label: '2 to 6 PM', word: 'afternoon' },
  { from: 18, to: 21, label: '6 to 9 PM', word: 'evening' },
  { from: 21, to: 29, label: '9 PM to 5 AM', word: 'night' },
]
export function bandOf(hour: number): number {
  const h = hour < 5 ? hour + 24 : hour
  return BANDS.findIndex((b) => h >= b.from && h < b.to)
}
/** The day an entry belongs to for its band: before 5 am counts with the evening before. */
const bandDay = (at: string) => (hourOf(at) < 5 ? iso(addDays(parseIso(dateOfAt(at)), -1)) : dateOfAt(at))
const templateOf = (e: FoodEntry): FoodTemplate => { const { id: _i, at: _a, ...t } = e; return t }

export interface UsualRow { key: string; t: FoodTemplate }
export interface Usual { band: number; label: string; repeat: { label: string; items: FoodTemplate[] } | null; foods: UsualRow[] }
/** "Usual now" (spec 2): foods logged in this time band over the last 28 days, most often first, each with its last
 *  portion. Foods already logged in this band today are left out. A repeat row ("Same as Wed evening") when a day of the
 *  last week had 2 or more foods in this band. With no history in the band: the most logged foods of the last 28 days. */
export function usualNow(n: NutritionData | undefined, now: string, limit = 3): Usual {
  const band = bandOf(hourOf(now))
  const today = bandDay(now)
  const from = iso(addDays(parseIso(today), -28))
  const log = (n?.foodLog ?? []).filter((e) => e.at.slice(0, 10) >= from && e.at <= now)
  const inBand = (e: FoodEntry) => bandOf(hourOf(e.at)) === band
  const doneToday = new Set(log.filter((e) => bandDay(e.at) === today && inBand(e)).map(foodKey))
  const rank = (xs: FoodEntry[]) => {
    const m = new Map<string, { n: number; last: string; e: FoodEntry }>()
    for (const e of xs) {
      const k = foodKey(e)
      const x = m.get(k)
      if (!x) m.set(k, { n: 1, last: e.at, e })
      else { x.n++; if (e.at > x.last) { x.last = e.at; x.e = e } }
    }
    return [...m.entries()].filter(([k]) => !doneToday.has(k)).sort(([, a], [, b]) => b.n - a.n || b.last.localeCompare(a.last))
  }
  const past = log.filter((e) => bandDay(e.at) < today)
  let ranked = rank(past.filter(inBand))
  if (!ranked.length) ranked = rank(past)
  const mem = n?.foodMem ?? {}
  const foods = ranked.slice(0, limit).map(([k, x]) => ({ key: k, t: mem[k]?.t ?? templateOf(x.e) }))
  // The repeat row: the most recent earlier day (7 days back at most) with 2+ foods in this band
  let repeat: Usual['repeat'] = null
  for (let k = 1; k <= 7 && !repeat; k++) {
    const d = iso(addDays(parseIso(today), -k))
    const xs = past.filter((e) => bandDay(e.at) === d && inBand(e)).sort((a, b) => a.at.localeCompare(b.at))
    // Left out when every food of that day is already logged in this band today
    if (xs.length >= 2 && !xs.every((e) => doneToday.has(foodKey(e)))) repeat = { label: `Same as ${k === 1 ? 'yesterday' : DAY_SHORT[weekday(parseIso(d))]} ${BANDS[band].word}`, items: xs.map(templateOf) }
  }
  return { band, label: BANDS[band].label, repeat, foods }
}
/** Recent foods, most recent first, one row per food, with the last portion. */
export function recentFoods(n: NutritionData | undefined, limit = 30): UsualRow[] {
  const seen = new Set<string>()
  const out: UsualRow[] = []
  for (const e of [...(n?.foodLog ?? [])].sort((a, b) => b.at.localeCompare(a.at))) {
    const k = foodKey(e)
    if (seen.has(k)) continue
    seen.add(k)
    out.push({ key: k, t: n?.foodMem?.[k]?.t ?? templateOf(e) })
    if (out.length >= limit) break
  }
  return out
}
export const favoriteFoods = (n: NutritionData | undefined): UsualRow[] =>
  Object.entries(n?.foodMem ?? {}).filter(([, m]) => m.fav).sort(([, a], [, b]) => b.last.localeCompare(a.last)).map(([key, m]) => ({ key, t: m.t }))
export const isFavorite = (n: NutritionData | undefined, key: string) => !!n?.foodMem?.[key]?.fav

// ---------- The offline food list ----------
type RawFood = [number, string, string, number, number, number, number, [string, number][], number?]
let foodsPromise: Promise<FoodItem[]> | null = null
/** The food list, fetched once on the first search (never at launch). Offline: it ships inside the app. */
export function loadFoods(base = '/'): Promise<FoodItem[]> {
  if (!foodsPromise) {
    foodsPromise = fetch(`${base}data/foods.json`)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<{ f: RawFood[] }> })
      .then((j) => parseFoods(j.f))
      .catch((e) => { foodsPromise = null; throw e })
  }
  return foodsPromise
}
export const parseFoods = (rows: RawFood[]): FoodItem[] => rows.map((r, i) => ({ code: r[0], name: r[1], words: r[2], kcal: r[3], protein: r[4], carbs: r[5], fat: r[6], portions: r[7], rank: i, fiber: r[8] ?? 0 }))

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9%]+/g, ' ').trim()
/** "eggs" finds "egg", "berries" finds "berry": a light plural fold, on both sides. */
const stem = (w: string) => (w.length > 4 && w.endsWith('ies') ? `${w.slice(0, -3)}y` : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)
const index = new WeakMap<FoodItem, { name: string[]; all: string[] }>()
function wordsOf(f: FoodItem) {
  let x = index.get(f)
  if (!x) { x = { name: norm(f.name).split(' ').map(stem), all: norm(`${f.name} ${f.words}`).split(' ').map(stem) }; index.set(f, x) }
  return x
}
/** Search as you type: every typed word must start a word of the food (short name, extra words or USDA description).
 *  Order: the short name starts with the query, then all words in the short name, then the rest; inside each group the
 *  most reported food first. */
export function searchFoods(items: FoodItem[], q: string, limit = 40): FoodItem[] {
  const qs = norm(q).split(' ').filter(Boolean).map(stem)
  if (!qs.length) return []
  const scored: { f: FoodItem; s: number }[] = []
  for (const f of items) {
    const w = wordsOf(f)
    if (!qs.every((t) => w.all.some((x) => x.startsWith(t)))) continue
    const inName = qs.every((t) => w.name.some((x) => x.startsWith(t)))
    const s = inName && w.name[0]?.startsWith(qs[0]) ? 0 : inName ? 1 : 2
    scored.push({ f, s })
  }
  return scored.sort((a, b) => a.s - b.s || a.f.rank - b.f.rank).slice(0, limit).map((x) => x.f)
}

// ---------- Portions ----------
export interface Portion { label: string; grams: number }
export const OZ = 28.35
/** Household portions first (USDA), then 100 g and 1 oz. */
export function portionsOf(f: Pick<FoodItem, 'portions'>): Portion[] {
  const out: Portion[] = f.portions.map(([label, grams]) => ({ label, grams }))
  if (!out.some((x) => x.grams === 100)) out.push({ label: '100 g', grams: 100 })
  out.push({ label: '1 oz', grams: OZ })
  return out
}
/** A portion chip: "1 large breast, 135 g"; a portion already in grams stays as it is. */
export const portionChip = (x: Portion) => (/\d\s?g\b/.test(x.label) ? x.label : `${x.label}, ${Math.round(x.grams) || 'under 1'} g`)
/** One entry's numbers: per 100 g x grams x qty. kcal whole, grams to 0.1. */
export function entryFrom(f: Pick<FoodItem, 'name' | 'kcal' | 'protein' | 'carbs' | 'fat'> & { code?: number | string; fiber?: number }, source: FoodSource, portion: Portion, qty: number): FoodTemplate {
  const k = (portion.grams / 100) * qty
  return {
    source, ...(f.code != null ? { ref: String(f.code) } : {}), name: f.name, portion: portion.label, grams: r1(portion.grams), qty,
    kcal: Math.round(f.kcal * k), proteinG: r1(f.protein * k), carbsG: r1(f.carbs * k), fatG: r1(f.fat * k), ...(f.fiber != null ? { fiberG: r1(f.fiber * k) } : {}),
  }
}
/** The same food at another quantity: numbers scale from the remembered portion. */
export function withQty(t: FoodTemplate, qty: number): FoodTemplate {
  const k = qty / (t.qty || 1)
  return { ...t, qty, kcal: Math.round(t.kcal * k), proteinG: r1(t.proteinG * k), ...(t.carbsG != null ? { carbsG: r1(t.carbsG * k) } : {}), ...(t.fatG != null ? { fatG: r1(t.fatG * k) } : {}), ...(t.fiberG != null ? { fiberG: r1(t.fiberG * k) } : {}) }
}
/** "1 fillet", "2 cups", "1.5 x 100 g": the portion with its quantity, for a row. */
export function qtyLabel(t: Pick<FoodTemplate, 'portion' | 'qty'>): string {
  if (t.qty === 1) return t.portion
  const m = /^1 (.+)$/.exec(t.portion)
  if (m) {
    // "2 cups", "1.5 cups", "0.5 cup"
    const [head, ...rest] = m[1].split(',')
    const cut = head.indexOf(' (')
    const word = cut < 0 ? head : head.slice(0, cut), tail = cut < 0 ? '' : head.slice(cut) // "bottle" + " (1 liter)"
    const plural = t.qty <= 1 || /\b(oz|g|ml|lb|kg)$/.test(word) ? word
      : /(ch|sh|s|x)$/.test(word) ? `${word}es` : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : `${word}s`
    return [`${t.qty} ${plural}${tail}`, ...rest].join(',')
  }
  return `${t.qty} x ${t.portion}`
}

// ---------- Open Food Facts (scan) ----------
/** The scan's URL. Only the barcode leaves the phone (and the IP address, like any web request). */
export const offUrl = (code: string) => `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}?fields=product_name,brands,nutriments,serving_size,serving_quantity`
export const offPage = (code: string) => `https://world.openfoodfacts.org/product/${encodeURIComponent(code)}`
export const OFF_CREDIT = 'Product data: Open Food Facts (ODbL)'
export const validBarcode = (code: string) => /^\d{8}$|^\d{12,13}$/.test(code)
/** The answer of an Open Food Facts lookup: a product, or why Quick add opens instead (with the name when there is one).
 *  Values out of range (kcal outside 0 to 900 or protein outside 0 to 100 per 100 g) count as missing (spec rule 10). */
export function parseOff(code: string, json: unknown): { ok: true; p: OffProduct } | { ok: false; why: 'not-found' | 'missing'; name?: string } {
  const j = json as { status?: number; product?: { product_name?: string; brands?: string; nutriments?: Record<string, unknown>; serving_size?: string; serving_quantity?: number | string } }
  if (!j || j.status === 0 || !j.product) return { ok: false, why: 'not-found' }
  const pr = j.product
  const name = (pr.product_name ?? '').trim()
  const num = (k: string) => { const v = Number(pr.nutriments?.[k]); return Number.isFinite(v) ? v : null }
  const kcal = num('energy-kcal_100g'), protein = num('proteins_100g')
  if (!name || kcal == null || protein == null || kcal < 0 || kcal > 900 || protein < 0 || protein > 100) return { ok: false, why: 'missing', ...(name ? { name } : {}) }
  const sq = Number(pr.serving_quantity)
  const brand = pr.brands?.split(',')[0]?.trim()
  return {
    ok: true,
    p: {
      code, name, ...(brand ? { brand } : {}), kcal, protein,
      ...(num('carbohydrates_100g') != null ? { carbs: num('carbohydrates_100g')! } : {}), ...(num('fat_100g') != null ? { fat: num('fat_100g')! } : {}),
      ...(Number.isFinite(sq) && sq > 0 && sq < 2000 ? { serving: [`1 serving${pr.serving_size ? ` (${pr.serving_size.trim()})` : ''}`, sq] as [string, number] } : {}),
    },
  }
}
export const offPortions = (p: OffProduct): Portion[] => [...(p.serving ? [{ label: p.serving[0], grams: p.serving[1] }] : []), { label: '100 g', grams: 100 }]
export const offFood = (p: OffProduct) => ({ code: p.code, name: p.name, kcal: p.kcal, protein: p.protein, carbs: p.carbs ?? 0, fat: p.fat ?? 0 })

// ---------- Patches: d({ t: 'fuel', patch }) ----------
let seq = 0
const newId = (at: string) => `${at.replace(/\D/g, '')}${(++seq).toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** The day's target snapshot (JournalDay), from the target the member sees today. */
export function dayRow(t: NutritionTarget, date: string): JournalDay {
  const plan = t.direction === 'lose' ? t.deficit : t.direction === 'gain' ? t.surplus : 0
  return { date, kcal: t.kcalHidden ? null : t.kcal, maint: t.kcalHidden ? null : t.maintenance || null, protein: t.proteinG, plan }
}
/** Adds one or more foods at `at`: the entries, the last portion of each food, the day's target. */
export function addFoodPatch(s: AppState, items: FoodTemplate[], at: string): FuelPatch {
  const n = s.nutrition ?? {}
  const date = at.slice(0, 10)
  const entries = items.map((t) => ({ ...t, id: newId(at), at }))
  const mem = { ...(n.foodMem ?? {}) }
  for (const e of entries) { const k = foodKey(e); mem[k] = { ...mem[k], t: templateOf(e), last: at } }
  const fuel = fuelTarget(s, date)
  const days = (n.foodDays ?? []).filter((x) => x.date !== date)
  return {
    nutrition: {
      foodLog: [...(n.foodLog ?? []), ...entries].sort((a, b) => a.at.localeCompare(b.at)),
      foodMem: mem,
      ...(fuel ? { foodDays: [...days, dayRow(fuel.target, date)].sort((a, b) => a.date.localeCompare(b.date)) } : {}),
    },
  }
}
export const deleteFoodPatch = (s: AppState, id: string): FuelPatch => ({ nutrition: { foodLog: (s.nutrition?.foodLog ?? []).filter((e) => e.id !== id) } })
export function favoritePatch(s: AppState, t: FoodTemplate, on: boolean, at: string): FuelPatch {
  const k = foodKey(t)
  const mem = { ...(s.nutrition?.foodMem ?? {}) }
  const x = mem[k]
  mem[k] = { t: x?.t ?? t, last: x?.last ?? at, ...(on ? { fav: true as const } : {}) }
  return { nutrition: { foodMem: mem } }
}
/** Turns the journal on (or off: entries are kept). */
export const journalPatch = (s: AppState, on: boolean, today: string): FuelPatch => ({ nutrition: { journal: { on, since: s.nutrition?.journal?.since ?? today } } })
/** Pause for 1, 2 or 4 weeks; null resumes. Nothing is lost. */
export function pausePatch(s: AppState, weeks: number | null, today: string): FuelPatch {
  const j = s.nutrition?.journal ?? { on: true }
  const { pausedUntil: _p, ...rest } = j
  return { nutrition: { journal: weeks ? { ...rest, on: true, pausedUntil: iso(addDays(parseIso(today), weeks * 7)) } : { ...rest, on: true } } }
}
export const scanOkPatch = (today: string): FuelPatch => ({ nutrition: { scanOk: today } })
export const offCachePatch = (s: AppState, p: OffProduct): FuelPatch => ({ nutrition: { offCache: { ...(s.nutrition?.offCache ?? {}), [p.code]: p } } })

// ---------- The low-intake card (sample 04c) ----------
export const LOW_GAP = 600 // kcal a day under the target, each of the last 2 weeks (founder question 3, our suggestion for Diogo)
export const LOW_MIN_DAYS = 4 // logged days needed in each week
/** Logs about 600 kcal a day under the target in each of the last 2 weeks (7 days each, ending yesterday), with 4+ logged
 *  days in each week. Never when the gate is closed (eating disorder included) or the calorie number is hidden. */
export function lowIntake(s: AppState, today: string): { avg: number; gap: number } | null {
  if (foodGate(s, today) !== 'ok' || !journalOn(s.nutrition)) return null
  const fuel = fuelTarget(s, today)
  if (!fuel || foodMode(fuel.target) !== 'both') return null
  const n = s.nutrition
  const weeks = [1, 8].map((k) => loggedDays(n, iso(addDays(parseIso(today), -(k + 6))), iso(addDays(parseIso(today), -k))))
  if (weeks.some((w) => w.length < LOW_MIN_DAYS)) return null
  const all = weeks.flat()
  const gaps = weeks.map((w) => w.reduce((a, x) => a + ((dayTarget(n, x.date)?.kcal ?? fuel.target.kcal ?? 0) - x.kcal), 0) / w.length)
  if (gaps.some((g) => g < LOW_GAP)) return null
  const avg = all.reduce((a, x) => a + x.kcal, 0) / all.length
  const gap = gaps.reduce((a, g) => a + g, 0) / gaps.length
  return { avg: Math.round(avg / 50) * 50, gap: Math.round(gap / 50) * 50 }
}

/** The care card (Weight screen slot, and on Fuel since Dec 17, 2026): a weight rising while the target sits at its floor
 *  (weighInCheck card), else low intake (lowIntake). One at a time; the cut paused line comes from the target itself.
 *  act: the check-in button of the low-intake card, "Answer 4 quick questions" (the questions she is asked, the birth
 *  control question when it is still unknown, and her weight). Never when the gate is closed. */
export interface CareCard { kind: 'rising-at-floor' | 'low-intake'; title: string; text: string; act?: string }
export function careCard(s: AppState, today: string): CareCard | null {
  const p = s.profile, body = p?.body
  if (!p || !body || foodGate(s, today) !== 'ok') return null
  const check = s.nutrition?.log ? weighInCheck(body, p, fuelWeek(p, today), s.logs, weighInsOf(s.nutrition), fuelState(s.nutrition, today)) : null
  if (check?.card === 'rising-at-floor') return { kind: 'rising-at-floor', title: 'Your weight rises at a low target', text: 'Your target is already at its floor. Check with a dietitian or doctor before eating less.' }
  const low = lowIntake(s, today)
  if (!low) return null
  const nq = redsQuestions(body.sex, s.nutrition?.contraception).length + (asksContraception(body.sex, s.nutrition?.contraception) ? 1 : 0) + 1
  return { kind: 'low-intake', title: `Your logs: about ${fmtN(low.avg)} kcal a day`, text: `${fmtN(low.gap)} under your target for 2 weeks. Your training needs that fuel. Ate more than you logged? Ignore this.`, act: `Answer ${nq} quick questions` }
}

/** Logged average against the target, for the "Did you eat close to your target?" question: the last 14 days, 6+ days. */
/** The last 2 weeks of logs against the target: 6 logged days or more, else null. */
export function recentLogs(s: AppState, today: string): { avg: number; target: number; days: number } | null {
  const n = s.nutrition
  if (!journalOn(n)) return null
  const days = loggedDays(n, iso(addDays(parseIso(today), -14)), iso(addDays(parseIso(today), -1)))
  if (days.length < 6) return null
  const ts = days.map((x) => dayTarget(n, x.date)?.kcal).filter((x): x is number => x != null)
  if (!ts.length) return null
  return { avg: days.reduce((a, x) => a + x.kcal, 0) / days.length, target: ts.reduce((a, x) => a + x, 0) / ts.length, days: days.length }
}
export function recentLogLine(s: AppState, today: string): string | null {
  const r = recentLogs(s, today)
  return r ? `Your logs, last 2 weeks: about ${about10(r.avg)} kcal a day on ${r.days} days. Target: about ${about10(r.target)}.` : null
}
