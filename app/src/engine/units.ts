// Units (v1.8, imperial pass). Four dimensions: height (cm or ft in), body weight (kg or lb), lifting loads (kg or lb),
// distance and pace (km or mi). Storage stays metric everywhere (BodyStats cm and kg, logged sets kg, runs km, paces
// seconds per km); only the screens and the engine copy convert, through this module.
// Body numbers: a whole inch stored as whole cm reads back as the same inch, a whole lb stored as kg to 0.1 reads back
// as the same lb. Lifting loads keep the EXACT kg of a lb load (225 lb = 102.058... kg), so 225 lb always reads back 225
// and the progression math (in kg) never drifts off the lb plates.
import type { Exercise } from '../data/exercises'
import type { Profile, Units } from './types'

export const LB_PER_KG = 2.20462
export const CM_PER_IN = 2.54
export const KM_PER_MI = 1.609344

export type LoadUnit = 'kg' | 'lb'
export type DistUnit = 'km' | 'mi'
/** Units with every dimension resolved (unitsOf). */
export type AllUnits = Required<Units>

export const METRIC: AllUnits = { height: 'cm', weight: 'kg', load: 'kg', distance: 'km' }
export const IMPERIAL: AllUnits = { height: 'ftin', weight: 'lb', load: 'lb', distance: 'mi' }

/** kg -> whole lb (body weight). */
export const kgToLb = (kg: number) => Math.round(kg * LB_PER_KG)
/** lb -> kg to 0.1 (body weight). */
export const lbToKg = (lb: number) => Math.round((lb / LB_PER_KG) * 10) / 10
/** cm -> whole inches. */
export const cmToIn = (cm: number) => Math.round(cm / CM_PER_IN)
/** inches -> whole cm. */
export const inToCm = (inches: number) => Math.round(inches * CM_PER_IN)

/** Regions that use feet, pounds and miles. */
const IMPERIAL_REGIONS = ['US', 'LR', 'MM']

/** The phone's region decides the first units: United States -> imperial, everywhere else -> metric. */
export function defaultUnits(lang?: string): AllUnits {
  const tags: string[] = []
  if (lang != null) tags.push(lang)
  else {
    // The first tag that names a region: the phone's language list, then the date locale ("en" alone says nothing).
    try { tags.push(...(navigator.languages ?? []), navigator.language) } catch { /* no navigator */ }
    try { tags.push(Intl.DateTimeFormat().resolvedOptions().locale) } catch { /* no Intl */ }
  }
  const regionOf = (t: string) => {
    const parts = (t ?? '').split(/[-_]/).slice(1)
    return parts.find((x) => /^[A-Za-z]{2}$|^\d{3}$/.test(x))?.toUpperCase() ?? ''
  }
  const region = tags.map(regionOf).find((r) => r) ?? ''
  return { ...(IMPERIAL_REGIONS.includes(region) ? IMPERIAL : METRIC) }
}

/** The units a member picked, every dimension filled. Body: a save from before v1.8 with body numbers keeps cm and kg
 *  (v1.7 asked them first); the region default is only for a member with no units and no body yet. Loads and distance:
 *  a saved profile with body units but no load or distance (every save from before the imperial pass) follows her body
 *  weight (inferUnits): lb body weight reads lb loads and miles, kg reads kg and km. store.tsx writes the result once
 *  (migrateUnits) so it never flips. New sign-ups write all 4 (onboarding). No profile at all: the region. */
export const unitsOf = (p: Pick<Profile, 'units' | 'body'> | null | undefined): AllUnits => {
  if (!p) return defaultUnits()
  const u = p.units && typeof p.units === 'object' ? p.units : null
  const body = u ?? (p.body ? METRIC : defaultUnits())
  // Only the known values pass (a restored backup can hold anything): an unknown value falls back to metric.
  const height = body.height === 'ftin' ? 'ftin' : 'cm'
  const weight = body.weight === 'lb' ? 'lb' : 'kg'
  const guess = u ? inferUnits({ height, weight }) : { load: 'kg' as const, distance: 'km' as const }
  return {
    height, weight,
    load: u?.load === 'lb' ? 'lb' : u?.load === 'kg' ? 'kg' : guess.load,
    distance: u?.distance === 'mi' ? 'mi' : u?.distance === 'km' ? 'km' : guess.distance,
  }
}
/** The load and distance units of a save from before the imperial pass, from the body units she picked then. Body
 *  weight is the signal: lb body weight (the US habit) gives lb loads and miles. Feet and inches alone (with kg) stay kg
 *  and km: that mix is the UK and Irish habit, where gyms load kg and parkrun is 5 km. */
export const inferUnits = (b: Pick<Units, 'height' | 'weight'>): { load: LoadUnit; distance: DistUnit } =>
  b.weight === 'lb' ? { load: 'lb', distance: 'mi' } : { load: 'kg', distance: 'km' }

/** The one-time notice key (AppState.dismissed) of the units an old save was given. */
export const UNITS_NOTE = 'units-note'
/** On load and on a restored backup: a profile with body units but no load or distance gets them, once, from its body
 *  units (inferUnits), so the app speaks one system and the units never flip again. Storage stays kg and km: nothing
 *  else moves. unitsNote: set only when something non-metric was filled, for the one-time notice on Today. Idempotent. */
export function migrateUnits<S extends { profile: Profile | null; unitsNote?: true }>(s: S): S {
  const p = s.profile
  const u = p?.units && typeof p.units === 'object' ? p.units : null
  if (!p || !u || (u.load != null && u.distance != null)) return s
  const all = unitsOf(p)
  const load = u.load ?? all.load, distance = u.distance ?? all.distance
  const note = (u.load == null && load === 'lb') || (u.distance == null && distance === 'mi')
  return { ...s, profile: { ...p, units: { ...u, load, distance } }, ...(note ? { unitsNote: true as const } : {}) }
}
/** A restored backup keeps the units notice closed when she closed it already (the backup's own dismissed may predate it). */
export function keepUnitsNote<S extends { dismissed?: Record<string, true> }>(cur: S, next: S): S {
  return cur.dismissed?.[UNITS_NOTE] && !next.dismissed?.[UNITS_NOTE] ? { ...next, dismissed: { ...(next.dismissed ?? {}), [UNITS_NOTE]: true } } : next
}
/** The notice title for the units an old save was given (one line on Today): "Loads in lb, runs in miles". A
 *  strength-only member (no runs in her plan) hears about loads only. */
export function unitsNoteText(u: AllUnits, mode?: Profile['mode']): string | null {
  const lb = u.load === 'lb', mi = u.distance === 'mi' && mode !== 'strength'
  return lb && mi ? 'Loads in lb, runs in miles' : lb ? 'Loads in lb' : mi ? 'Runs in miles' : null
}
/** 'metric' or 'imperial' when all 4 agree, else 'mixed'. */
export const systemOf = (u: AllUnits): 'metric' | 'imperial' | 'mixed' => {
  const same = (x: AllUnits) => x.height === u.height && x.weight === u.weight && x.load === u.load && x.distance === u.distance
  return same(METRIC) ? 'metric' : same(IMPERIAL) ? 'imperial' : 'mixed'
}
/** One dimension of the units (v1.8 beta 11): each one changes on its own, from onboarding, Profile or a unit chip. */
export type UnitDim = keyof AllUnits
/** The two values of each dimension, metric first. */
export const UNIT_PAIRS: { [K in UnitDim]: [AllUnits[K], AllUnits[K]] } = { height: ['cm', 'ftin'], weight: ['kg', 'lb'], load: ['kg', 'lb'], distance: ['km', 'mi'] }
/** The short label of a unit value: "cm", "ft in", "kg", "lb", "km", "mi". */
export const unitText = (v: string) => (v === 'ftin' ? 'ft in' : v)
/** The units with one dimension set, the 3 others kept exactly (a chip or a dial never flips the others). */
export const withUnit = <K extends UnitDim>(u: AllUnits, dim: K, v: AllUnits[K]): AllUnits => ({ ...u, [dim]: v })
/** The units with one dimension switched to its other value. */
export const flipUnit = (u: AllUnits, dim: UnitDim): AllUnits => {
  const [a, b] = UNIT_PAIRS[dim]
  return withUnit(u, dim, (u[dim] === a ? b : a) as AllUnits[typeof dim])
}
/** The preset of a system choice (Metric or Imperial): all 4 at once. */
export const presetUnits = (sys: 'metric' | 'imperial'): AllUnits => ({ ...(sys === 'imperial' ? IMPERIAL : METRIC) })
export const loadUnitOf = (p: Pick<Profile, 'units' | 'body'> | null | undefined): LoadUnit => unitsOf(p).load

// ---------- Body ----------
/** "5 ft 10 in". */
export const fmtFtIn = (inches: number) => `${Math.floor(inches / 12)} ft ${inches % 12} in`
/** A height for display: "178 cm" or "5 ft 10 in". */
export const fmtHeight = (cm: number, u: Units) => (u.height === 'ftin' ? fmtFtIn(cmToIn(cm)) : `${Math.round(cm)} cm`)
/** A body weight for display: "80.5 kg" or "177 lb". */
export const fmtWeight = (kg: number, u: Units) => (u.weight === 'lb' ? `${kgToLb(kg)} lb` : `${+kg.toFixed(1)} kg`)

// ---------- Lifting loads ----------
/** lb -> exact kg (a load: no rounding, so it reads back as the same lb). */
export const lbToKgExact = (lb: number) => lb / LB_PER_KG
/** A load in her unit: kg to 0.01 (as before), lb to the half pound. */
export const loadIn = (kg: number, u: LoadUnit) => (u === 'lb' ? Math.round(kg * LB_PER_KG * 2) / 2 : +kg.toFixed(2))
/** A number she entered in her unit -> kg for storage. */
export const loadFrom = (v: number, u: LoadUnit) => (u === 'lb' ? lbToKgExact(v) : v)
/** A typed load moved to a new unit on its step (v1.8 beta 11, a unit chip): 225 lb reads 102.5 kg, not 102.06, and
 *  goes back to 225 lb. Values in and out are kg. */
export const loadOnStep = (kg: number, u: LoadUnit, step: number) => loadFrom(Math.max(step, Math.round(loadIn(kg, u) / step) * step), u)
/** "100 kg", "102.5 kg", "225 lb". */
export const fmtLoad = (kg: number, u: LoadUnit) => (u === 'lb' ? `${loadIn(kg, 'lb')} lb` : `${+kg.toFixed(1)} kg`)
/** An estimated max (a computed number, not a typed set): whole lb, or kg to 0.1 as before. */
export const fmtMax = (kg: number, u: LoadUnit) => (u === 'lb' ? `${Math.round(kg * LB_PER_KG)} lb` : fmtLoad(kg, 'kg'))
/** The number alone of an estimated max: whole lb, kg to 0.1. */
export const maxNum = (kg: number, u: LoadUnit) => (u === 'lb' ? Math.round(kg * LB_PER_KG) : +kg.toFixed(1))
/** True for a kg value that is not a typed kg (to 0.01): the exact kg of a lb load, logged before a switch to kg. */
export const offKg = (kg: number) => Math.abs(kg * 100 - Math.round(kg * 100)) > 1e-6
/** The number alone, for a Qty next to a unit label: "102.5" or "225". */
export const loadNum = (kg: number, u: LoadUnit) => (u === 'lb' ? loadIn(kg, 'lb') : +kg.toFixed(1))
/** The unit label of a load column: "kg", "kg / hand", "lb / hand". */
export const loadLabel = (u: LoadUnit, perHand = false) => (perHand ? `${u} / hand` : u)

/** The step of a load in lb, from the kg step of the move: barbell lower body 5 kg -> 10 lb, upper body 2.5 kg -> 5 lb,
 *  dumbbells 2 kg -> 5 lb, small dumbbells and fine cables 1 kg -> 2.5 lb, leg press 10 kg -> 20 lb. */
export const lbStepOf = (kgStep: number) => (kgStep >= 10 ? 20 : kgStep >= 5 ? 10 : kgStep >= 2 ? 5 : 2.5)
/** The step of a move's load in her unit (ex.increment is kg). */
export const loadStep = (ex: Pick<Exercise, 'increment'>, u: LoadUnit) => (u === 'lb' ? lbStepOf(ex.increment) : ex.increment)

/** The loads of the light start, by unit: the empty bar, a light deadlift, light dumbbells, a light machine setting. */
export const START_LOADS: Record<LoadUnit, { bar: number; deadlift: number; legPress: number; machine: number; machineSmall: number; sandbag: number; goblet: number; db: number; dbSmall: number; other: number }> = {
  kg: { bar: 20, deadlift: 40, legPress: 40, machine: 20, machineSmall: 10, sandbag: 20, goblet: 10, db: 8, dbSmall: 4, other: 10 },
  lb: { bar: 45, deadlift: 95, legPress: 90, machine: 40, machineSmall: 20, sandbag: 45, goblet: 20, db: 15, dbSmall: 10, other: 20 },
}
/** The empty bar: 20 kg or 45 lb. */
export const BAR: Record<LoadUnit, number> = { kg: 20, lb: 45 }
/** One side of the bar, heaviest first. */
export const PLATES: Record<LoadUnit, number[]> = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] }
/** The smallest step of a load on a belt (pull-ups, dips): a 2.5 kg plate or a 5 lb plate. */
export const ADDED_STEP_OF: Record<LoadUnit, number> = { kg: 2.5, lb: 5 }

/** The plates on each side for a bar load, in her unit. short: what the plates cannot make (her unit, 0 when exact).
 *  null: at or under the empty bar. */
export function platesFor(kg: number, u: LoadUnit): { side: number[]; short: number; bar: number } | null {
  const total = loadIn(kg, u)
  const bar = BAR[u]
  if (total <= bar) return null
  let left = Math.round(((total - bar) / 2) * 1000) / 1000
  const side: number[] = []
  for (const pl of PLATES[u]) while (left >= pl - 1e-9) { side.push(pl); left = Math.round((left - pl) * 1000) / 1000 }
  return { side, short: Math.round(left * 2 * 100) / 100, bar }
}

/** Rounding of a move's load on her unit's grid. Values in and out are kg (storage); a lb grid is exact lb in kg.
 *  kg keeps the original math exactly (the coach tests pin it). */
export interface LoadGrid {
  u: LoadUnit
  step: number // in her unit
  inc: number // the step in kg
  round: (kg: number) => number // kg: to the nearest step, one step at least. lb: to the nearest 5 lb (2.5 on small moves)
  floor: (kg: number) => number // down the same way
  add: (kg: number) => number // one step up, on the grid
  down: (kg: number) => number // one step down, on the grid
  snap: (kg: number) => number // the same load on her plates: a load logged in the other unit moves to the nearest plate
  fmt: (kg: number) => string
  stepText: string // "+2.5 kg", "+5 lb"
  upText: (kg: number) => string // the step add() takes from this load: stepText, or "+2.5 lb" from 12.5 lb on a dumbbell
  say?: (kg: number) => string // the load named in the coach's copy when not fmt(snap(kg)): a lb dumbbell logged off the rack
}

/** Dumbbells in lb (v1.8 beta 10): US racks go 2.5 lb at a time up to 15 lb (5, 7.5, 10, 12.5, 15), then 5 lb at a time
 *  (20, 25, 30...). Every move held in dumbbells (goblet squat, curls, raises, presses) loads on that rack. */
export const DB_FINE_MAX = 15
export const isDumbbellMove = (ex: Partial<Pick<Exercise, 'equipment'>>) => !!ex.equipment?.includes('dumbbell') && !ex.equipment.includes('barbell')
const E = 1e-6
/** A lb number onto the dumbbell rack: to the nearest ('round') or the one under ('floor'). */
export function dbRack(lb: number, mode: 'round' | 'floor' = 'round'): number {
  const to = (st: number) => (mode === 'round' ? Math.round(lb / st) : Math.floor(lb / st + E)) * st
  const fine = to(2.5)
  return fine <= DB_FINE_MAX + E ? Math.max(2.5, fine) : Math.max(DB_FINE_MAX, to(5))
}
/** The next dumbbell up the rack (lb): 12.5 -> 15, 15 -> 20, 20 -> 25. */
export const dbNext = (lb: number) => (lb < DB_FINE_MAX - E ? (Math.floor(lb / 2.5 + E) + 1) * 2.5 : (Math.floor(lb / 5 + E) + 1) * 5)
/** The next dumbbell down the rack (lb), 2.5 at least: 20 -> 15, 15 -> 12.5. */
export const dbPrev = (lb: number) => Math.max(2.5, lb <= DB_FINE_MAX + E ? (Math.ceil(lb / 2.5 - E) - 1) * 2.5 : Math.max(DB_FINE_MAX, (Math.ceil(lb / 5 - E) - 1) * 5))

/** One tap of the load stepper, in her unit (Workout, Edit): + or - one step; dumbbells in lb move along the rack. */
export function bumpLoad(ex: Pick<Exercise, 'increment'> & Partial<Pick<Exercise, 'equipment'>>, u: LoadUnit, v: number | null, dir: 1 | -1): number {
  const cur = v ?? 0
  if (u === 'lb' && isDumbbellMove(ex)) return dir > 0 ? dbNext(cur) : cur <= 2.5 + E ? 0 : dbPrev(cur)
  return Math.max(0, +(cur + dir * loadStep(ex, u)).toFixed(2))
}

export function gridOf(ex: Pick<Exercise, 'increment'> & Partial<Pick<Exercise, 'equipment'>>, u: LoadUnit): LoadGrid {
  if (u === 'kg') {
    const inc = ex.increment
    const pl = Math.min(inc, 2.5) // the kg plates make 2.5 kg steps (1.25 each side)
    const snapKg = (x: number) => Math.max(pl, Math.round(x / pl) * pl)
    const add = (x: number) => (offKg(x) ? snapKg(x + inc) : x + inc)
    return {
      u, step: inc, inc,
      round: (x) => Math.max(inc, Math.round(x / inc) * inc),
      floor: (x) => Math.max(inc, Math.floor(x / inc) * inc),
      // A load logged in lb (exact kg) snaps onto the kg plates; a typed kg load keeps the old +inc exactly.
      add,
      down: (x) => Math.max(inc, +(x - inc).toFixed(2)),
      snap: (x) => (offKg(x) ? snapKg(x) : x),
      fmt: (x) => fmtLoad(x, 'kg'),
      stepText: `+${inc} kg`,
      upText: () => `+${inc} kg`,
    }
  }
  const step = lbStepOf(ex.increment)
  const inLb = (x: number) => x * LB_PER_KG
  const fmt = (x: number) => fmtLoad(x, 'lb')
  if (isDumbbellMove(ex)) {
    // Dumbbells on the US rack: the step (5 lb, 2.5 lb on the small moves) lands on the rack, one dumbbell up at least, so
    // 12.5 goes to 15 (never 17.5) and a 15 lb curl goes to 20 (there is no 17.5 lb dumbbell).
    // A logged load off the rack (kg history read in lb, or a typed 17.5) never rounds up into a bigger jump:
    // - snap (hold, chase reps): a whole 2.5 lb load is kept (she owns that dumbbell); else the rack weight at or under
    //   it, 1 lb over at most (20 kg = 44.1 lb reads 45, 15 kg = 33.1 lb reads 30, 8 kg = 17.6 lb reads 15).
    // - add (up): the first rack weight more than 1 lb over what she lifted, or a full step when the rack has it: 33.1 -> 35,
    //   17.6 -> 20, 44.1 -> 50, 17.5 -> 20, 12.5 -> 15.
    // - say: the load named in the copy, the rack weight when within 1 lb, else what she logged ("33 lb").
    const round = (x: number) => lbToKgExact(dbRack(inLb(x)))
    const grid25 = (lb: number) => Math.abs(lb / 2.5 - Math.round(lb / 2.5)) < 1e-4
    const snapLb = (lb: number) => (grid25(lb) ? Math.max(2.5, Math.round(lb / 2.5) * 2.5) : dbRack(lb + 1, 'floor'))
    const addLb = (lb: number) => { let n = dbNext(lb + 1); const cap = dbRack(lb + step, 'floor'); if (cap > n) n = cap; return n }
    const sayLb = (lb: number) => { const r = dbRack(lb); return Math.abs(r - lb) <= 1 + E ? r : Math.round(lb * 2) / 2 }
    const add = (x: number) => lbToKgExact(addLb(inLb(x)))
    return {
      u, step, inc: lbToKgExact(step),
      round,
      floor: (x) => lbToKgExact(dbRack(inLb(x), 'floor')),
      add,
      down: (x) => lbToKgExact(dbPrev(snapLb(inLb(x)))),
      snap: (x) => lbToKgExact(snapLb(inLb(x))),
      fmt,
      say: (x) => `${sayLb(inLb(x))} lb`,
      stepText: `+${step} lb`,
      upText: (x) => `+${+(addLb(inLb(x)) - sayLb(inLb(x))).toFixed(1)} lb`,
    }
  }
  // lb: the progression step (10 lb lower body, 5 lb upper body), and the rounding (real plates: 5 lb, a 2.5 lb plate
  // each side; 2.5 lb on the small moves), so a 95 lb start goes to 105, never forced onto a 10 lb grid.
  const res = Math.min(step, 5)
  const round = (x: number) => lbToKgExact(Math.max(res, Math.round(inLb(x) / res) * res))
  return {
    u, step, inc: lbToKgExact(step),
    round,
    floor: (x) => lbToKgExact(Math.max(res, Math.floor(inLb(x) / res + 1e-6) * res)),
    add: (x) => round(x + lbToKgExact(step)),
    down: (x) => round(x - lbToKgExact(step)),
    snap: round,
    fmt,
    stepText: `+${step} lb`,
    upText: () => `+${step} lb`,
  }
}
/** A load from the light-start table in kg. */
export const startLoadKg = (key: keyof (typeof START_LOADS)['kg'], u: LoadUnit) => loadFrom(START_LOADS[u][key], u)

/** Total lifted (sum of load x reps) for display: "850 kg", "3.4 t", "1,880 lb", "12.5k lb". */
export function fmtVolume(kg: number, u: LoadUnit): { v: string; u: string } {
  if (u === 'lb') {
    const lb = kg * LB_PER_KG
    return lb >= 10000 ? { v: `${+(lb / 1000).toFixed(1)}k`, u: 'lb' } : { v: Math.round(lb).toLocaleString('en-US'), u: 'lb' }
  }
  return kg >= 1000 ? { v: `${+(kg / 1000).toFixed(1)}`, u: 't' } : { v: `${Math.round(kg)}`, u: 'kg' }
}

// ---------- Distance and pace ----------
// Storage stays km and seconds per km. Distances show to 0.1 of her unit. Paces to the second, except a prescribed pace
// (the plan's target, the 5K pace preview) in miles, which rounds to 5 s: "8:50 /mi" reads as a target, "8:51" as noise.
// Interval reps stay in meters in both systems (400 m, 800 m: the track standard, US tracks included). Race names stay
// ("5K", "10K", "Half marathon", "Marathon").
export const distUnitOf = (p: Pick<Profile, 'units' | 'body'> | null | undefined): DistUnit => unitsOf(p).distance
/** km -> her unit (km or mi). */
export const distIn = (km: number, u: DistUnit) => (u === 'mi' ? km / KM_PER_MI : km)
/** Her unit -> km for storage. */
export const distFrom = (v: number, u: DistUnit) => (u === 'mi' ? v * KM_PER_MI : v)
/** The number alone, to 0.1 of her unit (or `decimals`): 5 -> 5 (km) or 3.1 (mi). */
export const distNum = (km: number, u: DistUnit, decimals = 1) => +distIn(km, u).toFixed(decimals)
/** "5.2 km", "3.2 mi". */
export const fmtDist = (km: number, u: DistUnit, decimals = 1) => `${distNum(km, u, decimals)} ${u}`
/** The pace unit label: "/km" or "/mi". */
export const paceLabel = (u: DistUnit) => `/${u}`
/** In a sentence: "per km" or "per mile". */
export const perDist = (u: DistUnit) => (u === 'mi' ? 'per mile' : 'per km')
/** Seconds per km -> seconds per unit. */
export const paceIn = (secPerKm: number, u: DistUnit) => (u === 'mi' ? secPerKm * KM_PER_MI : secPerKm)
/** A pace in her unit, rounded: to the second, or to 5 s for a target in miles. */
export const paceSec = (secPerKm: number, u: DistUnit, target = false) => {
  const s = paceIn(secPerKm, u)
  return target && u === 'mi' ? Math.round(s / 5) * 5 : Math.round(s)
}
/** The pace number alone: "5:30" (km) or "8:50" (mi). target: a prescribed pace (5 s steps in miles). */
export const paceNum = (secPerKm: number, u: DistUnit, target = false) => {
  const s = paceSec(secPerKm, u, target)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
/** "5:30 /km", "8:51 /mi". */
export const fmtPaceU = (secPerKm: number, u: DistUnit, target = false) => `${paceNum(secPerKm, u, target)} /${u}`
/** In a sentence: "5:30 per km", "8:50 per mile". */
export const pacePer = (secPerKm: number, u: DistUnit, target = false) => `${paceNum(secPerKm, u, target)} ${perDist(u)}`
/** v1.8 beta 11: the paces named in a sentence built in one unit ("5:30 per km"), read in another ("8:50 per mile"). A run's
 *  coach copy is written once, when the session opens; a unit chip tapped on the run screen reads it in the new unit.
 *  Convert from the original text each time (a mile target is rounded to 5 s). */
export const repaceText = (text: string, from: DistUnit, to: DistUnit) => {
  if (from === to) return text
  return text.replace(new RegExp(`(\\d+):(\\d{2}) ${perDist(from)}`, 'g'), (_, m: string, sec: string) => {
    const perFrom = +m * 60 + +sec
    return pacePer(from === 'mi' ? perFrom / KM_PER_MI : perFrom, to, true)
  })
}
/** A pace delta (seconds per km, positive) in her unit: "0:12" per km is "0:19" per mile. */
export const paceDelta = (secPerKm: number, u: DistUnit) => paceNum(secPerKm, u)

/** The distance buckets of the run bests, in km: metric 3 km to marathon; imperial 1 mi to marathon (US road races). */
export const DIST_BUCKETS: Record<DistUnit, { km: number; label: string }[]> = {
  km: [
    { km: 3, label: '3 km' }, { km: 5, label: '5K' }, { km: 8, label: '8 km' }, { km: 10, label: '10K' }, { km: 15, label: '15 km' },
    { km: 21.1, label: 'Half marathon' }, { km: 30, label: '30 km' }, { km: 42.2, label: 'Marathon' },
  ],
  mi: [
    { km: KM_PER_MI, label: '1 mi' }, { km: 2 * KM_PER_MI, label: '2 mi' }, { km: 5, label: '5K' }, { km: 5 * KM_PER_MI, label: '5 mi' },
    { km: 10, label: '10K' }, { km: 10 * KM_PER_MI, label: '10 mi' }, { km: 21.1, label: 'Half marathon' }, { km: 42.2, label: 'Marathon' },
  ],
}
