// Nutrition engine: one daily calorie target and one protein target. Meal logging (engine/food.ts, meal.ts) never moves them.
// Pure functions: no React, no storage, no clock (the date comes in as an argument).
// Every number is our suggestion for Diogo to validate. Rules R1 to R14, formulas and sources: docs/nutrition.md
import { daysBetween, raceDay, weeksToRace } from './coach'
import { addDays, DAY_LONG, dateOf, fmtDay, fmtDur, fmtShort, iso, parseIso, weekIndexOf } from './dates'
import { weekPlan } from './plan'
import type { BodyStats, Experience, Log, PlannedSession, Priority, Profile, RaceKind, SessionId } from './types'

export type { BodyStats } from './types'

// ---------- Types ----------
/** The sex answer picks the equation constant. 'both' averages the male and female results (R2). */
export type FormulaSex = 'male' | 'female' | 'both'
/** BodyStats (types.ts) with the 'Show me both' answer. A BodyStats is a valid NutritionBody. */
export interface NutritionBody extends Omit<BodyStats, 'sex'> { sex: FormulaSex }
export type Direction = 'lose' | 'maintain' | 'gain'
/** Settings: "Outside training, I'm mostly" sitting (default), on my feet part of the day, on my feet most of the day (R3). */
export type Activity = 'sitting' | 'part' | 'most'
/** The health screen (multi-select). An empty list = "None of these", tapped on purpose. */
export type HealthFlag = 'pregnant' | 'breastfeeding' | 'eating-disorder' | 'kidney' | 'diabetes' | 'doctor'
export interface WeighIn { date: string; kg: number }
/** The 4-week check-in (R14): the under-fueling questions and one current weight. yes = any answer was yes. */
export interface CheckIn { date: string; kg: number; yes: boolean }
export type RmrFormula = 'ten-haaf' | 'mifflin'
export type Need = 'weight' | 'health-screen' | 'check-in' | 'doctor-ok'
/** Why the full target is not shown. First match wins; the effects of several health answers add up. */
export type Exclusion = 'no-data' | 'under-18' | 'health-screen' | 'pregnant' | 'eating-disorder' | 'kidney' | 'breastfeeding'
  | 'doctor' | 'low-bmi' | 'goal-too-low' | 'reds' | 'reds-restart' | 'paused' | 'check-in-needed' | 'check-in-missed'
/** What set this week's deficit or surplus (line 2 of the card). */
export type RateWhy = 'pace' | 'cap' | 'race-block' | 'race-block-long' | 'taper' | 'race' | 'after' | 'no-feedback' | 'floor' | 'floor-zero'
  | 'meet-pace' | 'meet-week' // R15: a slower pace that lands on the class weight by the meet; the meet week at maintenance

/** What the app remembers between weeks. All optional: a missing field takes the safe default. */
export interface NutritionState {
  today?: string // ISO date the target is for. Default: Monday of week w
  goalSet?: string // ISO date the current goal was entered. A new date = a manual restart
  goalStartKg?: number // weight when the goal was entered: picks lose, maintain or gain, holds it until the goal is crossed (R7)
  weightDate?: string // date of BodyStats.weightKg. Default: goalSet
  log?: boolean // weigh-in log on. Default: on from 25, off under 25, never under 18 (R13)
  activity?: Activity // default 'sitting'
  bodyFatPct?: number // optional "Body fat %, if you know it": can only raise fat-free mass (R10)
  health?: { flags: HealthFlag[]; date: string } // undefined = not answered yet
  doctorOk?: string // date the member tapped "My doctor said OK"
  contraception?: boolean // hormonal birth control (R14 questions)
  checkIns?: CheckIn[]
  paused?: string // date a fast-loss override paused the deficit. A new goal restarts it
  correction?: { kcal: number; date: string; prev?: { kcal: number; date: string } | null } // prev: only on a fast-loss override, the correction before it (fuel.ts weighInPatch). R13: correction C and the date of its last change. Present once R13 has run
  feedbackSpan?: boolean // app rule (review L4): weigh-in feedback lifts the 250 kcal cap only once weights span 21 days
  frozen?: WeekLoads // the week's sessions as first read on Monday: dropped sessions never lower the number
  showKcal?: boolean // Settings "Show my calorie number". Default on, off with an eating disorder
  makeWeight?: boolean // R15: the goal weight is a weight class for the dated strength meet (Profile.race): pace to it
}

/** One session's load, read from the plan: minutes plus a MET (strength) or km run and walked. */
export interface SessionLoad { id: SessionId | 'race'; day: number | null; min: number; met?: number; runKm?: number; walkKm?: number; runMin?: number; stationH?: number }
export interface WeekLoads { week: number; planWeek: number; items: SessionLoad[]; race: RaceKind | null }
export interface SessionKcal { id: SessionId | 'race'; day: number | null; min: number; addOn: number; gross: number }
export interface TrainingKcal {
  week: number; planWeek: number
  n: number // planned sessions this week (the race not counted)
  addOnWeek: number; grossWeek: number
  perDay: number // add-on spread over 7 days (R6)
  grossPerDay: number // full session cost spread over 7 days (energy-availability floor, R10)
  sessions: SessionKcal[]
  race: RaceKind | null
  rough: boolean // hybrid race day: a proxy estimate
  heavyDays: { day: number; min: number; n: number }[] // big days, one per day: min = its planned run minutes, n = its sessions (fueling tips, no cut that day)
  loads: WeekLoads // store as NutritionState.frozen to keep the number fixed until next Monday
}

export interface NutritionRaw {
  kg: number; predicted: boolean; bmi: number; rmr: number; formula: RmrFormula; pal: number
  base: number; training: number; m0: number; c: number; m: number
  deficit: number; surplus: number; t: number
  floor: number; eaFloor: number; fuelFloor: number; absFloor: number; ffm: number
  refKg: number; protein: number; expectedKgPerWeek: number; why: RateWhy | null
}

export interface NutritionTarget {
  kcal: number | null // headline, rounded to 50. null = no single number
  kcalHidden: boolean // Settings toggle off or eating-disorder default: show protein and tips only
  kcalRange: [number, number] | null // maintain and gain, while a starting estimate
  kcalUpTo: number | null // lose: top of the likely range. Nothing under the headline is ever shown
  proteinG: number | null
  proteinRange: [number, number] | null // eating disorder: protein as a range
  direction: Direction // what the target does this week
  goalMode: Direction // what the goal asks for, before safety rules and race weeks
  maintenance: number // shown: daily life + training + weigh-in correction
  base: number // daily life, shown
  exerciseKcalPerDay: number // training, shown
  correction: number // weigh-in correction, shown
  deficit: number // shown: maintenance shown minus target shown
  surplus: number
  weeklyKg: number // expected change shown, kg a week (negative = loss), from the shown deficit
  lines: string[] // the full copy of docs section 4: up to 3 lines (line 1 maintenance, line 2 the situation, line 3 protein)
  card: string[] // what the card shows: line 2 and the protein rate. Line 1 and "This is a starting estimate" live in the why sheet
  rangeLine: string | null // under the headline
  why: string[] // the "why" sheet: the split with the member's own numbers
  tips: string[] // fueling tips: never change the number
  excluded: Exclusion | null
  exclusionLine: string | null
  goalRefused: boolean // a goal below the supported range: no minimum is offered (type a new one)
  milestoneKg: number | null; milestoneWeeks: number | null
  goalWeeks: number | null; goalMonth: string | null // "March 2027"
  feedbackWeeks: FeedbackWeeks // weeks with weigh-in feedback in the goal projection: the pace she really gets (goalEstimate)
  meet: MeetPlan | null // R15: the weight class plan for a dated strength meet, while it runs
  meetLine: string | null // R15: one short line for the card, the Weight screen and the goal editor
  needs: Need[]
  checkInDue: boolean
  logOn: boolean
  calibrated: boolean // R13 has run: no range, "based on your weigh-ins"
  helpline: boolean
  rough: boolean
  sessions: number
  training: TrainingKcal | null
  raw: NutritionRaw | null
}

// ---------- Constants (every one is listed with its source in docs/nutrition.md) ----------
export const ADULT_AGE = 18 // R1
export const LOG_DEFAULT_AGE = 25 // R13, UNSOURCED cut-off
export const BMI_FLOOR = 20 // R1 after review: GLIM 2019 low BMI, under 70 years
export const BMI_FLOOR_70 = 22 // GLIM 2019 low BMI, 70 years and older
export const PROTEIN_BMI_CAP = 30 // R11, Weijs 2024
export const PAL_TEN_HAAF = 1.4 // R3, derived calibration to NASEM 2023 "inactive"
export const PAL_MIFFLIN = 1.5
export const ACTIVITY_ADD: Record<Activity, number> = { sitting: 0, part: 0.15, most: 0.3 } // R3 after review, inside FAO 2001 bands
/** R4: Compendium 2024 METs by session type. Leg and full-body sessions 5.0 (02052), upper body 3.5 (02054). */
export const MET: Partial<Record<SessionId, number>> = { lower: 5, lower_b: 5, full_a: 5, full_b: 5, upper: 3.5, upper_b: 3.5 }
export const RUN_KCAL_KG_KM = 1.0 // R4, ACSM running equation
export const WALK_KCAL_KG_KM = 0.6 // R4, Compendium walking (derived)
export const RUN_WALK_PACE = 450 // s/km of the run-walk jog: the engine's own split (plan.ts walkPlan)
export const WALK_PACE = 750 // s/km of the walking parts
export const DEFAULT_PACE = 390 // s/km without a 5 km time (plan.ts DEFAULT_PACE)
export const EASY_FACTOR = 1.27 // easy pace = 5 km pace x 1.27 (plan.ts easyPlan)
/** R5: running km of each race. HYROX 8 km (Brandt 2025). DEKA FIT 10 x 500 m, MILE 10 x 160 m, STRONG none (Spartan). ATHX: HYROX proxy, UNSOURCED. */
export const RACE_KM: Record<RaceKind, number> = {
  '5k': 5, '10k': 10, half: 21.1, marathon: 42.2, hyrox: 8, athx: 8, 'deka-fit': 5, 'deka-mile': 1.6, 'deka-strong': 0,
  powerlifting: 0, streetlifting: 0, physique: 0,
}
export const HYBRID_RACES: RaceKind[] = ['hyrox', 'athx', 'deka-fit', 'deka-mile', 'deka-strong']
export const LONG_RACES: RaceKind[] = ['half', 'marathon'] // no deficit in their race block (review S13)
export const STATION_MET = 7.5 // R5 proxy: Compendium 02040, vigorous kettlebell circuit
export const STATION_H = 0.55 // R5: 32.8 min of HYROX stations (Brandt 2025)
export const KCAL_PER_KG_WEEK = 1100 // 7,700 kcal per kg / 7 days: kcal a day per kg a week
/** R15: meets with weight classes. A goal weight can pace to one of these when it has a date. */
export const WEIGH_IN_KINDS: RaceKind[] = ['powerlifting', 'streetlifting']
export const MEET_ARRIVE_DAYS = 7 // R15: at class weight a week before the meet, then maintenance. UNSOURCED, to validate with Diogo
export const MEET_MIN_SURPLUS = 100 // R15: the smallest paced surplus, kcal a day. UNSOURCED
export const LOSS_RATE = 0.005 // R8: 0.5% of body weight a week
export const DEFICIT_MIN = 250, DEFICIT_MAX = 500 // R8: ACSM/AND/DC 2016
export const RACE_BLOCK_DEFICIT = 250 // R8, UNSOURCED
export const NO_FEEDBACK_DEFICIT = 250 // review S1: no weigh-in feedback, smallest cut (ACSM/AND/DC 2016 lower bound)
export const GAIN_RATE: Record<Experience, number> = { beginner: 0.005, intermediate: 0.0035, advanced: 0.0025 } // R9, Iraki 2019
export const SURPLUS_MAX = 480 // R9, Slater 2019
export const MODE_BAND = 0.02 // R7: dead band, 2% of body weight, UNSOURCED
export const EA_FLOOR = 30 // R10: kcal per kg fat-free mass, IOC REDs 2023
export const ABS_FLOOR_FEMALE = 1200, ABS_FLOOR_MALE = 1500 // R10: AHA/ACC/TOS 2013
export const CARB_FLOOR = 3 // g/kg, R10: ACSM/AND/DC 2016 light training
export const FAT_SHARE = 0.2 // R10: fat under 20% of energy discouraged
export const DEURENBERG_SE = 4.1 // R10: standard error, % fat
export const FLOOR_SE = 2 // review S14: 2 standard errors off the body-fat estimate for the floor
export const PROTEIN_DEFICIT = 2.2, PROTEIN_BASE = 1.8 // g/kg, R11
export const PROTEIN_RANGE_DEFICIT: [number, number] = [1.8, 2.4]
export const PROTEIN_RANGE: [number, number] = [1.6, 2.2]
export const RANGE = 0.15 // R12 after review: likely range +/- 15%
export const HEAVY_RUN_MIN = 90 // R6 big day: fueling tip and no cut that day (founder, Dec 18, 2026), UNSOURCED
// R13 weigh-in loop
export const TREND_KEEP = 0.9 // smoothing: a = 1 - 0.9^days (Hacker's Diet, 10% a day)
export const FRESH_DAYS = 14 // a weigh-in in the last 14 days: use the trend, else the predicted weight
export const WINDOW = 28, WEEKLY_WINDOW = 42
export const MIN_DAILY = 16, MIN_PER_WEEK = 4, MIN_WEEKLY = 6
export const SETTLE_DAYS = 7, BIG_CHANGE = 200
export const DEAD_BAND = 0.15, BIG_GAP = 0.25, STEP_SMALL = 100, STEP_BIG = 150
export const SPACING_DAYS = 14, START_DAYS = 28
export const FAST_LOSS = 0.01 // 1% of body weight a week (ACSM/AND/DC 2016)
// R14 check-in
export const CHECKIN_DAYS = 28, GRACE_DAYS = 7, RESTART_DOCTOR_DAYS = 84

export const NUTRITION_DISCLAIMER = 'Not medical advice. If you have a health condition, talk to a doctor or dietitian before changing how you eat.'
/** Eating-disorder card. US members first (founder, 2026-12-05). ANAD number and hours checked on 2026-12-05 on
 *  anad.org/get-support/eating-disorders-helpline (closed weekends and US holidays, calls back messages left after
 *  hours); 988 on 988lifeline.org (24/7). The French line stays second (findahelpline.com, Dec 2026). Check all of them
 *  again before each release. */
export const HELPLINE = {
  us: { name: 'ANAD Eating Disorders Helpline', phone: '1-888-375-7767', hours: 'Monday to Friday, 9 AM to 9 PM CT' },
  france: { name: 'Anorexie Boulimie Info Ecoute', phone: '09 69 325 900', hours: 'Monday, Tuesday, Thursday and Friday, 4 to 6 PM' },
  other: 'findahelpline.com',
  emergency: 'Crisis line, 24/7: call or text 988. Emergency: 911 in the US, 112 in Europe.',
  calls: ['988', '911', '112'],
}

// ---------- Small helpers ----------
const r50 = (x: number) => Math.round(x / 50) * 50
const c50 = (x: number) => Math.ceil(x / 50) * 50
const r5 = (x: number) => Math.round(x / 5) * 5
const r1 = (x: number) => Math.round(x * 10) / 10
const fmt = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
const kgTxt = (x: number) => String(r1(x))
const LB = 2.20462
/** A body-weight change in the member's unit (Profile.units, v1.8): "0.2 kg" or "0.5 lb". Saves without units stay kg. */
const wTxt = (p: Profile, x: number) => (p.units?.weight === 'lb' ? `${Math.round(x * LB * 10) / 10} lb` : `${kgTxt(x)} kg`)
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const monthOf = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
const priorityOf = (p: Profile): Priority => (p.mode === 'hybrid' ? p.priority ?? 'balanced' : 'strength')
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

/** Age in whole years from a birth month (1 to 12) and year, on an ISO date. Store the birth month, not the age (review S9).
 *  Without the day, the birthday counts once the birth month is over: the under-18 gate errs on the safe side. */
export function ageAt(birthYear: number, birthMonth: number, today: string): number {
  const d = parseIso(today)
  return d.getFullYear() - birthYear - (d.getMonth() + 1 <= birthMonth ? 1 : 0)
}

export const bmiOf = (kg: number, heightCm: number) => kg / (heightCm / 100) ** 2
/** The lowest BMI a deficit may reach: 20 under 70 years, 22 from 70 (GLIM 2019). */
export const bmiFloor = (age: number) => (age >= 70 ? BMI_FLOOR_70 : BMI_FLOOR)

/** Is a typed goal weight allowed? Only a loss goal can be refused. No minimum is ever offered as a choice (review S7). */
export function goalAllowed(b: NutritionBody, goalKg: number): 'ok' | 'too-low' {
  const floorKg = bmiFloor(b.age) * (b.heightCm / 100) ** 2
  return goalKg < b.weightKg && (goalKg < floorKg || b.weightKg < floorKg) ? 'too-low' : 'ok'
}

// ---------- R2 resting burn, R3 daily life ----------
export const tenHaaf = (kg: number, cm: number, age: number, male: number) => 11.936 * kg + 587.7 * (cm / 100) - 8.129 * age + 191.027 * male + 29.279
export const mifflin = (kg: number, cm: number, age: number, male: number) => 10 * kg + 6.25 * cm - 5 * age + (male * 5 + (1 - male) * -161)
export const formulaFor = (exp: Experience): RmrFormula => (exp === 'beginner' ? 'mifflin' : 'ten-haaf')
const maleOf = (s: FormulaSex) => (s === 'male' ? 1 : s === 'female' ? 0 : 0.5) // 'both' = the average of both results

/** Resting burn (RMR), kcal a day. Intermediate and advanced: ten Haaf (athletes). Beginners: Mifflin-St Jeor. */
export function bmr(b: NutritionBody, experience: Experience, kg = b.weightKg): { kcal: number; formula: RmrFormula } {
  const formula = formulaFor(experience)
  const f = formula === 'ten-haaf' ? tenHaaf : mifflin
  return { kcal: f(kg, b.heightCm, b.age, maleOf(b.sex)), formula }
}

/** Daily-life activity factor: 1.4 with ten Haaf, 1.5 with Mifflin, plus the Settings choice. */
export const palBase = (formula: RmrFormula, activity: Activity = 'sitting') => (formula === 'ten-haaf' ? PAL_TEN_HAAF : PAL_MIFFLIN) + ACTIVITY_ADD[activity]

// ---------- R4, R5 training add-on ----------
export const easyPace = (p: Profile) => (p.fiveK ? (p.fiveK / 5) * EASY_FACTOR : DEFAULT_PACE)

function sessionLoad(s: PlannedSession): SessionLoad {
  if (s.kind === 'strength') return { id: s.id, day: s.day, min: s.durationMin, met: MET[s.id] ?? MET.upper }
  const r = s.run
  if (!r) return { id: s.id, day: s.day, min: s.durationMin, runKm: 0, walkKm: 0 }
  if (r.walk != null) {
    // Run-walk: the engine's own split, jogs at 7:30 per km, walking at 12:30 per km
    const sec = (run: boolean) => r.steps.filter((x) => (x.kind === 'run') === run).reduce((a, x) => a + (x.durationSec ?? 0), 0)
    return { id: s.id, day: s.day, min: r.totalMin, runKm: sec(true) / RUN_WALK_PACE, walkKm: sec(false) / WALK_PACE }
  }
  return { id: s.id, day: s.day, min: r.totalMin, runKm: r.distanceKm, walkKm: 0 }
}

function raceLoad(p: Profile, kind: RaceKind): SessionLoad {
  const km = RACE_KM[kind]
  const runMin = (km * easyPace(p)) / 60 // race time at easy pace: UNSOURCED (review: R5 baseline)
  const stationH = HYBRID_RACES.includes(kind) ? STATION_H : 0
  return { id: 'race', day: raceDay(p), min: runMin + stationH * 60, runKm: km, walkKm: 0, runMin, stationH }
}

/** The week's sessions as planned on Monday: no override (dropped or moved sessions), no log of the week itself (review S12).
 *  The sign-up week (week 0) reads week 1's sessions (R6). Race week adds the race. */
export function weekLoads(p: Profile, w: number, logs: Log[] = []): WeekLoads {
  const planWeek = w < 1 ? 1 : w
  const plan = weekPlan(p, planWeek, undefined, logs.filter((l) => l.week < planWeek))
  const items = plan.filter((s) => s.day != null).map(sessionLoad)
  const race = weeksToRace(p, w) === 0 && p.race ? p.race.kind : null
  if (race) items.push(raceLoad(p, race))
  return { week: w, planWeek, items, race }
}

/** kcal of one session: add-on above the daily-life rate for the same time, and gross cost. */
export function loadKcal(l: SessionLoad, kg: number, pal: number): { addOn: number; gross: number } {
  if (l.met != null) {
    const addOn = Math.max(0, l.met - pal) * kg * (l.min / 60)
    return { addOn, gross: addOn + pal * kg * (l.min / 60) }
  }
  const runMin = l.runMin ?? l.min
  const st = l.stationH ?? 0
  const addOn = Math.max(0, kg * (RUN_KCAL_KG_KM * (l.runKm ?? 0) + WALK_KCAL_KG_KM * (l.walkKm ?? 0)) - (pal - 1) * kg * (runMin / 60) + Math.max(0, STATION_MET - pal) * kg * st)
  return { addOn, gross: addOn + pal * kg * (runMin / 60 + st) }
}

/** Training add-on per day: the week's planned sessions above daily life, spread over 7 days (R4, R5, R6). */
export function exerciseKcalPerDay(p: Profile, w: number, kg: number, pal = PAL_TEN_HAAF, logs: Log[] = [], frozen?: WeekLoads): TrainingKcal {
  const loads = frozen && frozen.week === w ? frozen : weekLoads(p, w, logs)
  const sessions: SessionKcal[] = loads.items.map((l) => ({ id: l.id, day: l.day, min: l.min, ...loadKcal(l, kg, pal) }))
  const addOnWeek = sessions.reduce((a, s) => a + s.addOn, 0)
  const grossWeek = sessions.reduce((a, s) => a + s.gross, 0)
  // Big days (R6, founder Dec 18, 2026): 90 min or more of planned running, or 2 sessions, on one day. One entry per day,
  // read from the week as frozen on Monday, so a moved or missed session never changes them. The race is not counted.
  const byDay = new Map<number, { min: number; n: number }>()
  for (const l of loads.items) {
    if (l.day == null || l.id === 'race') continue
    const d = byDay.get(l.day) ?? { min: 0, n: 0 }
    byDay.set(l.day, { min: d.min + (l.met == null ? l.min : 0), n: d.n + 1 })
  }
  const heavyDays = [...byDay.entries()].sort((a, b) => a[0] - b[0])
    .filter(([, d]) => d.min >= HEAVY_RUN_MIN || d.n >= 2)
    .map(([day, d]) => ({ day, min: Math.round(d.min), n: d.n }))
  return {
    week: w, planWeek: loads.planWeek, n: loads.items.filter((l) => l.id !== 'race').length,
    addOnWeek, grossWeek, perDay: addOnWeek / 7, grossPerDay: grossWeek / 7, sessions,
    race: loads.race, rough: loads.race != null && HYBRID_RACES.includes(loads.race), heavyDays, loads,
  }
}

// ---------- R7 to R9 direction and pace ----------
/** Lose, maintain or gain, picked from the weight when the goal was entered, with a 2% dead band (R7). */
export function pickMode(goalKg: number | null | undefined, startKg: number): Direction {
  if (goalKg == null || Math.abs(goalKg - startKg) <= MODE_BAND * startKg) return 'maintain'
  return goalKg < startKg ? 'lose' : 'gain'
}

/** Deficit before floors: 0.5% a week kept between 250 and 500, race windows, and the cap without weigh-in feedback (R8). */
export function deficitPlan(p: Profile, kg: number, w: number, feedback: boolean): { kcal: number; why: RateWhy } {
  const pace = LOSS_RATE * kg * KCAL_PER_KG_WEEK
  let kcal = Math.min(DEFICIT_MAX, Math.max(DEFICIT_MIN, pace))
  let why: RateWhy = pace > DEFICIT_MAX ? 'cap' : 'pace'
  const wtr = weeksToRace(p, w)
  if (wtr != null && wtr >= -1 && wtr <= 1) return { kcal: 0, why: wtr === 1 ? 'taper' : wtr === 0 ? 'race' : 'after' }
  if (wtr != null && wtr >= 2 && wtr <= 8 && priorityOf(p) !== 'strength') {
    if (p.race && LONG_RACES.includes(p.race.kind)) return { kcal: 0, why: 'race-block-long' }
    kcal = RACE_BLOCK_DEFICIT; why = 'race-block'
  }
  if (!feedback && kcal > NO_FEEDBACK_DEFICIT) { kcal = NO_FEEDBACK_DEFICIT; why = 'no-feedback' }
  return { kcal, why }
}

/** Surplus: pace by experience, capped at 480. None in the taper, race week and the week after (R9). */
export function surplusPlan(p: Profile, kg: number, w: number): { kcal: number; why: RateWhy } {
  const wtr = weeksToRace(p, w)
  if (wtr != null && wtr >= -1 && wtr <= 1) return { kcal: 0, why: wtr === 1 ? 'taper' : wtr === 0 ? 'race' : 'after' }
  const pace = GAIN_RATE[p.experience] * kg * KCAL_PER_KG_WEEK
  return { kcal: Math.min(SURPLUS_MAX, pace), why: pace > SURPLUS_MAX ? 'cap' : 'pace' }
}

/** Weeks with weigh-in feedback in a projection: a number n means weeks 0 to n-1 have it (Infinity: every week, 0: none);
 *  { after: n } means the first n weeks go without it, then every week has it (the 21-day wait before the full cut). */
export type FeedbackWeeks = number | { after: number }
const hasFb = (fb: FeedbackWeeks, k: number) => (typeof fb === 'number' ? k < fb : k >= fb.after)

const crossed = (mode: Direction, kg: number, stopKg: number) => (mode === 'lose' ? kg <= stopKg : mode === 'gain' ? kg >= stopKg : true)

/** Share of the week's days that keep the cut: big days have none (R6, founder Dec 18, 2026), so 2 big days give 5/7. */
export const cutShareOf = (heavyDays: readonly unknown[] = []) => (7 - Math.min(7, heavyDays.length)) / 7

/** A week's weight change at a planned rate, kg: a cut only runs on cutShare of the days (big days have none). */
const weekKg = (rate: number, cutShare: number) => (rate < 0 ? rate * cutShare : rate) / KCAL_PER_KG_WEEK

/** Weight after `weeks` weeks at the planned pace, recomputed weekly, stopping at stopKg. Floors are left out,
 *  so the prediction runs ahead of a floor-limited cut: the deficit stops early, the safe direction. cutShare: the share
 *  of days with the cut (cutShareOf), this week's big days carried forward. */
export function projectKg(p: Profile, mode: Direction, kg0: number, w0: number, weeks: number, stopKg: number, feedbackWeeks: FeedbackWeeks, meet: Meet | null = null, from?: string, cutShare = 1): number {
  let kg = kg0
  for (let k = 0; k < weeks && !crossed(mode, kg, stopKg); k++) {
    const rate = planRate(p, mode, kg, w0 + k, hasFb(feedbackWeeks, k), meet, from ? iso(addDays(parseIso(from), 7 * k)) : iso(dateOf(p.startDate, w0 + k, 0)))
    kg += weekKg(rate, cutShare)
    if (crossed(mode, kg, stopKg)) kg = stopKg
  }
  return kg
}

/** The pace a goal weight starts at, kg a week: the cut with weekly weigh-ins (0.5% a week, 250 to 500 kcal), or the
 *  surplus for her experience (R8, R9). For the onboarding goal screen: "About 18 weeks at 1 lb a week". */
export function goalPace(p: Profile, kg: number, dir: 'lose' | 'gain'): number {
  const kcal = dir === 'lose' ? Math.min(DEFICIT_MAX, Math.max(DEFICIT_MIN, LOSS_RATE * kg * KCAL_PER_KG_WEEK)) : Math.min(SURPLUS_MAX, GAIN_RATE[p.experience] * kg * KCAL_PER_KG_WEEK)
  return kcal / KCAL_PER_KG_WEEK
}

/** Weeks to reach targetKg at the planned pace (goal date, milestone). null after 3 years. cutShare as in projectKg. */
export function weeksTo(p: Profile, mode: Direction, kg0: number, w0: number, targetKg: number, feedbackWeeks: FeedbackWeeks, meet: Meet | null = null, from?: string, cutShare = 1): number | null {
  if (mode === 'maintain') return null
  let kg = kg0
  for (let k = 0; k <= 156; k++) {
    if (crossed(mode, kg, targetKg)) return k
    const rate = planRate(p, mode, kg, w0 + k, hasFb(feedbackWeeks, k), meet, from ? iso(addDays(parseIso(from), 7 * k)) : iso(dateOf(p.startDate, w0 + k, 0)))
    kg += weekKg(rate, cutShare)
  }
  return null
}

/** Weeks with weigh-in feedback for a new member: the first 3 weeks at the 250 kcal cap, then the full cut, assuming she
 *  turns weigh-ins on and keeps weighing in (the 21-day rule, R8). */
export const NEW_MEMBER_FEEDBACK: FeedbackWeeks = { after: 3 }

/** The goal screens' estimate (onboarding, Profile and Fuel goal editors): weeks to goalKg at the pace she really gets,
 *  stepped week by week with weeksTo (race windows included, floors left out). first: kg a week in week 1, full: kg a week
 *  once weigh-ins count (goalPace). fb: weigh-in feedback weeks, NEW_MEMBER_FEEDBACK for a new member, else the target's
 *  own (NutritionTarget.feedbackWeeks). null inside the 2% band (maintenance). */
export function goalEstimate(p: Profile, kg: number, goalKg: number, today: string, fb: FeedbackWeeks = NEW_MEMBER_FEEDBACK): { mode: 'lose' | 'gain'; weeks: number | null; first: number; full: number } | null {
  const mode = pickMode(goalKg, kg)
  if (mode === 'maintain') return null
  const w = Math.max(0, weekIndexOf(p.startDate, parseIso(today)))
  // A cut skips this week's big days (R6), so the weeks and the kg a week both use the share of cut days
  const share = mode === 'lose' ? weekCutShare(p, w, kg) : 1
  const full = goalPace(p, kg, mode) * share
  const first = mode === 'lose' && !hasFb(fb, 0) ? Math.min(full, (NO_FEEDBACK_DEFICIT * share) / KCAL_PER_KG_WEEK) : full
  return { mode, weeks: weeksTo(p, mode, kg, w, goalKg, fb, null, today, share), first, full }
}

/** This week's share of cut days from the planned sessions (cutShareOf). 1 when the plan cannot be read yet. */
export function weekCutShare(p: Profile, w: number, kg: number): number {
  try { return cutShareOf(exerciseKcalPerDay(p, w, kg).heavyDays) } catch { return 1 }
}

/** The estimate in one line, in her unit: "About 22 weeks: 0.2 kg a week for 3 weeks, then 0.4 kg." A pace that never
 *  speeds up: "About 22 weeks at 0.2 kg a week." No feedback at all ahead (weigh-ins off): the line adds how to go faster. */
export function goalEstimateLine(p: Profile, e: { weeks: number | null; first: number; full: number }, fb: FeedbackWeeks): string {
  const wk = e.weeks == null ? 'Over 3 years' : `About ${plural(Math.max(1, e.weeks), 'week')}`
  const after = typeof fb === 'number' ? null : fb.after
  if (e.first < e.full - 0.05 && after != null && (e.weeks == null || e.weeks > after)) return `${wk}: ${wTxt(p, e.first)} a week for ${plural(after, 'week')}, then ${wTxt(p, e.full)}.`
  if (e.first < e.full - 0.05 && after == null) return `${wk} at ${wTxt(p, e.first)} a week. Daily weigh-ins allow up to ${wTxt(p, e.full)}.`
  return `${wk} at ${wTxt(p, e.first)} a week.`
}

// ---------- R15 weight class for a meet ----------
/** A goal weight paced to a dated strength meet: arrive at the class weight `kg` by `arrive`, a week before `date`. */
export interface Meet { date: string; arrive: string; kg: number }
/** Where that pace lands. ok: the class weight is reached by `arrive` at a safe pace. reachKg: the weight on `arrive` at
 *  the fastest safe pace (the R8 or R9 plan). later: when not ok, the first meet date the safe pace reaches (ISO). */
export interface MeetPlan extends Meet { mode: 'lose' | 'gain'; reachKg: number; ok: boolean; later: string | null }

/** The dated weigh-in meet of a profile (powerlifting, streetlifting) still ahead of today, else null. */
export function meetRace(p: Profile, today: string): { kind: RaceKind; date: string } | null {
  const r = p.race
  return r?.date && WEIGH_IN_KINDS.includes(r.kind) && r.date >= today ? { kind: r.kind, date: r.date } : null
}

/** The meet a goal weight paces to: "Make weight for my meet" on (st.makeWeight), a dated weigh-in meet ahead, a goal. */
export function meetOf(p: Profile, st: NutritionState, goalKg: number | null | undefined, today: string): Meet | null {
  const r = meetRace(p, today)
  if (!st.makeWeight || !r || goalKg == null || goalKg <= 0) return null
  return { date: r.date, arrive: iso(addDays(parseIso(r.date), -MEET_ARRIVE_DAYS)), kg: goalKg }
}

/** R15 pacing: the kcal a day that lands on the class weight by the arrival date, from kg on date `on`. Never more than the
 *  safe plan (`safe`, R8 or R9: every cap, race window and the 250 kcal cap without feedback stay), never a cut under 250
 *  (R8 minimum: it then arrives early and holds at maintenance). From the arrival date to the meet: maintenance. */
export function meetPace(mode: Direction, safe: { kcal: number; why: RateWhy }, kg: number, meet: Meet, on: string): { kcal: number; why: RateWhy } {
  if (mode === 'maintain' || safe.kcal <= 0 || on > meet.date) return safe // after the meet: the usual pace
  const left = daysBetween(on, meet.arrive)
  if (left <= 0) return { kcal: 0, why: 'meet-week' }
  const need = (Math.abs(kg - meet.kg) / Math.max(1, left / 7)) * KCAL_PER_KG_WEEK
  if (need >= safe.kcal) return safe
  return { kcal: Math.min(safe.kcal, Math.max(mode === 'lose' ? DEFICIT_MIN : MEET_MIN_SURPLUS, need)), why: 'meet-pace' }
}

/** The plan's rate of week w, kcal a day (negative = loss): R8 or R9, then the R15 meet pace when a meet is set. */
function planRate(p: Profile, mode: Direction, kg: number, w: number, feedback: boolean, meet: Meet | null, on: string): number {
  if (mode === 'maintain') return 0
  const safe = mode === 'lose' ? deficitPlan(p, kg, w, feedback) : surplusPlan(p, kg, w)
  const r = meet ? meetPace(mode, safe, kg, meet, on) : safe
  return mode === 'lose' ? -r.kcal : r.kcal
}

/** Where the safe pace stands on the arrival date, day by day in weekly steps (the last step may be shorter). Floors are
 *  left out, as in projectKg. feedbackWeeks: weeks with weigh-in feedback (R8 cap lifted). */
function meetReach(p: Profile, mode: 'lose' | 'gain', kg0: number, w: number, today: string, meet: Meet, feedbackWeeks: FeedbackWeeks, stopKg: number, cutShare: number): number {
  let kg = kg0, on = today
  for (let k = 0; on < meet.arrive && !crossed(mode, kg, stopKg) && k < 160; k++) {
    const step = Math.min(7, daysBetween(on, meet.arrive))
    kg += weekKg(planRate(p, mode, kg, w + k, hasFb(feedbackWeeks, k), null, on), cutShare) * (step / 7)
    if (crossed(mode, kg, stopKg)) kg = stopKg
    on = iso(addDays(parseIso(on), step))
  }
  return kg
}

/** R15 check: can the safe pace bring kg to the class weight by the meet? Pure, for the engine and the goal screens'
 *  preview (onboarding, Profile), which assume weekly weigh-ins as the goal pace line does (goalPace). */
export function meetPlan(p: Profile, kg: number, meet: Meet, w: number, today: string, feedbackWeeks: FeedbackWeeks = Infinity, floorKg = 0, dir?: 'lose' | 'gain', cutShare = 1): MeetPlan | null {
  const mode = dir ?? pickMode(meet.kg, kg)
  if (mode === 'maintain') return null
  const stop = mode === 'lose' ? Math.max(meet.kg, floorKg) : meet.kg
  const reachKg = meetReach(p, mode, kg, w, today, meet, feedbackWeeks, stop, cutShare)
  const ok = mode === 'lose' ? reachKg <= meet.kg + 0.05 : reachKg >= meet.kg - 0.05
  let later: string | null = null
  if (!ok) {
    const wk = weeksTo(p, mode, kg, w, stop, feedbackWeeks, null, undefined, cutShare)
    later = wk != null ? iso(addDays(parseIso(today), wk * 7 + MEET_ARRIVE_DAYS)) : null
  }
  return { ...meet, mode, reachKg, ok, later }
}

/** The goal screens' preview: the meet ahead in p.race with `goalKg` as its class weight, from today's weight. null without
 *  a dated weigh-in meet. Assumes weekly weigh-ins (feedback), like the "About 18 weeks at 1 lb a week" line. */
export function meetPreview(p: Profile, kg: number, goalKg: number, today: string): MeetPlan | null {
  const meet = meetOf(p, { makeWeight: true }, goalKg, today)
  if (!meet || !p.body) return null
  return meetPlan(p, kg, meet, Math.max(0, weekIndexOf(p.startDate, parseIso(today))), today, Infinity, bmiFloor(p.body.age) * (p.body.heightCm / 100) ** 2)
}

/** The meet's one short line. "Your plan reaches 83 kg by Sat, Feb 27, a week before your meet." or, when the safe pace
 *  falls short: "At a safe pace you reach about 84.6 kg by your meet on Sat, Mar 6. Aim for a heavier class, or a meet
 *  from Apr 17." Never a water cut or a faster pace. */
export function meetLineOf(p: Profile, m: MeetPlan): string {
  if (m.ok) return `Your plan reaches ${wTxt(p, m.kg)} by ${fmtDay(m.arrive)}, a week before your meet.`
  const other = m.mode === 'lose' ? 'a heavier class' : 'a lighter class'
  return `At a safe pace you reach about ${wTxt(p, m.reachKg)} by your meet on ${fmtDay(m.date)}. Aim for ${other}${m.later ? `, or a meet from ${fmtShort(m.later)}` : ''}.`
}

// ---------- R10 floors, R11 protein ----------
/** Body fat %, Deurenberg 1991 (BMI, age, sex). 'both' takes the male term: higher fat-free mass, higher floor. */
export const deurenberg = (bmi: number, age: number, sex: FormulaSex) => 1.2 * bmi + 0.23 * age - 10.8 * (sex === 'female' ? 0 : 1) - 5.4

/** Fat-free mass for the floor: the estimate minus 2 standard errors (at least 5% fat). A known body fat % can only raise it. */
export function ffmFor(kg: number, heightCm: number, age: number, sex: FormulaSex, bodyFatPct?: number): number {
  const est = kg * (1 - Math.max(5, deurenberg(bmiOf(kg, heightCm), age, sex) - FLOOR_SE * DEURENBERG_SE) / 100)
  const own = bodyFatPct != null && bodyFatPct > 0 && bodyFatPct < 70 ? kg * (1 - bodyFatPct / 100) : 0
  return Math.max(est, own)
}

/** Protein reference weight: fat above BMI 30 left out (R11). */
export const refKgOf = (kg: number, heightCm: number) => Math.min(kg, PROTEIN_BMI_CAP * (heightCm / 100) ** 2)

// ---------- R13 weigh-in trend ----------
export interface TrendPoint { date: string; kg: number; trend: number }
/** Smoothed trend: T = T + a x (W - T), a = 1 - 0.9^(days since the last weigh-in), seeded with the first. Same-day entries are averaged. */
export function weightTrend(weighIns: WeighIn[]): TrendPoint[] {
  const byDate = new Map<string, number[]>()
  for (const e of weighIns) {
    if (!Number.isFinite(e.kg) || e.kg <= 0) continue
    const xs = byDate.get(e.date) ?? []
    xs.push(e.kg); byDate.set(e.date, xs)
  }
  const out: TrendPoint[] = []
  for (const date of [...byDate.keys()].sort()) {
    const xs = byDate.get(date)!
    const kg = xs.reduce((a, x) => a + x, 0) / xs.length
    const prev = out[out.length - 1]
    const trend = prev ? prev.trend + (1 - TREND_KEEP ** daysBetween(prev.date, date)) * (kg - prev.trend) : kg
    out.push({ date, kg, trend })
  }
  return out
}

/** Least-squares slope of raw weigh-ins, kg a week, with its standard error from the residuals (review A2). */
export function weightSlope(weighIns: WeighIn[], from: string, to: string): { slope: number; se: number; n: number } | null {
  const pts = weighIns.filter((e) => e.date >= from && e.date <= to).map((e) => ({ x: daysBetween(from, e.date), y: e.kg }))
  const n = pts.length
  if (n < 3) return null
  const mx = pts.reduce((a, q) => a + q.x, 0) / n, my = pts.reduce((a, q) => a + q.y, 0) / n
  const sxx = pts.reduce((a, q) => a + (q.x - mx) ** 2, 0)
  if (sxx === 0) return null
  const b = pts.reduce((a, q) => a + (q.x - mx) * (q.y - my), 0) / sxx
  const res = pts.reduce((a, q) => a + (q.y - (my + b * (q.x - mx))) ** 2, 0)
  return { slope: b * 7, se: Math.sqrt(res / (n - 2) / sxx) * 7, n }
}

/** Every weight the member typed: weigh-ins, check-in weights and the profile weight. */
function weightEntries(b: NutritionBody, weighIns: WeighIn[], st: NutritionState, today: string): WeighIn[] {
  const xs: WeighIn[] = [...weighIns, ...(st.checkIns ?? []).filter((c) => c.kg > 0).map((c) => ({ date: c.date, kg: c.kg }))]
  const bodyDate = st.weightDate ?? st.goalSet ?? (xs.length ? [...xs].sort((a, c) => a.date.localeCompare(c.date))[0].date : today)
  if (!xs.some((x) => x.date === bodyDate)) xs.push({ date: bodyDate, kg: b.weightKg })
  const past = xs.filter((x) => x.date <= today).sort((a, c) => a.date.localeCompare(c.date))
  return past.length ? past : [{ date: today, kg: b.weightKg }]
}

// ---------- R14 check-in questions ----------
export interface RedsQuestion { id: 'periods-stopped' | 'cycle-long' | 'bone' | 'libido' | 'libido-erections'; text: string; skip?: string }
const NO_PERIODS = "I don't get periods for another reason (contraception, menopause, pregnancy)"
/** The under-fueling check-in, asked before the first deficit and every 4 weeks while it runs. A skip never counts as yes. */
export function redsQuestions(sex: FormulaSex, contraception?: boolean): RedsQuestion[] {
  const bone: RedsQuestion = { id: 'bone', text: 'In the last 2 years, have you had a stress fracture or a bone stress injury?' }
  const periods: RedsQuestion[] = [
    { id: 'periods-stopped', text: 'Have you missed 3 or more periods in a row lately?', skip: sex === 'both' ? 'Not for me' : NO_PERIODS },
    { id: 'cycle-long', text: 'Are your periods usually more than 35 days apart?', skip: sex === 'both' ? 'Not for me' : NO_PERIODS },
  ]
  const libido: RedsQuestion = { id: 'libido', text: 'Lately, have you noticed a lower sex drive?' }
  const male: RedsQuestion = { id: 'libido-erections', text: 'Lately, have you noticed a lower sex drive or fewer morning erections?', skip: sex === 'both' ? 'Not for me' : undefined }
  if (sex === 'male') return [bone, male]
  if (sex === 'female') return contraception ? [bone, libido] : [...periods, bone]
  return contraception ? [bone, male] : [...periods, bone, male]
}

// ---------- The target ----------
const validBody = (b: NutritionBody | null | undefined): b is NutritionBody => !!b
  && Number.isFinite(b.age) && b.age >= 10 && b.age <= 100
  && Number.isFinite(b.heightCm) && b.heightCm >= 120 && b.heightCm <= 230
  && Number.isFinite(b.weightKg) && b.weightKg >= 30 && b.weightKg <= 300

function noTarget(excluded: Exclusion, needs: Need[], line: string): NutritionTarget {
  return {
    kcal: null, kcalHidden: true, kcalRange: null, kcalUpTo: null, proteinG: null, proteinRange: null,
    direction: 'maintain', goalMode: 'maintain', maintenance: 0, base: 0, exerciseKcalPerDay: 0, correction: 0,
    deficit: 0, surplus: 0, weeklyKg: 0, lines: [line], card: [line], rangeLine: null, why: [], tips: [], excluded, exclusionLine: line,
    goalRefused: false, milestoneKg: null, milestoneWeeks: null, goalWeeks: null, goalMonth: null, feedbackWeeks: 0, meet: null, meetLine: null, needs, checkInDue: false,
    logOn: false, calibrated: false, helpline: false, rough: false, sessions: 0, training: null, raw: null,
  }
}

const COPY = {
  noData: 'Add your weight, height and age in Profile to see your calorie and protein targets.',
  growing: "You're still growing, so your plan fuels training and growth.",
  pregnant: 'Your midwife or doctor sets your nutrition during pregnancy.',
  screen: 'You eat at maintenance for now. Answer the health question to unlock your goal and protein target.',
  screenAgain: 'New goal: answer the health question again to start your cut. You eat at maintenance until then.', // asked again: protein already shows
  ed: 'Your plan fuels your training: no cut and no goal weight. Support is one tap away.',
  kidney: 'With kidney disease, no cut: you eat at maintenance. Your doctor or dietitian sets your protein.',
  breastfeeding: 'Breastfeeding raises your needs by about 330 kcal a day (first 6 months) or 400 (months 6 to 12): add them to this number.',
  breastfeedingHidden: 'Breastfeeding raises your needs, so there is no cut: you eat at maintenance.',
  doctor: "You eat at maintenance until your doctor says a change is OK. Tap 'My doctor said OK' once you have checked.",
  reds: 'Some answers can mean under-fueling: your body gets less energy than training needs. You eat at maintenance now. Please see a doctor.',
  redsRestart: "A recent check-in pointed to under-fueling. Tap 'My doctor said OK' once a doctor has checked, then your cut restarts.",
  paused: 'You lost weight faster than 1% a week, so your cut is paused and you eat at maintenance. Set your goal again to restart.',
  checkInNeeded: 'Answer a few quick health questions to start your cut. Until then, you eat at maintenance.',
  checkInMissed: 'Your 4-week check-in is waiting. Your cut is paused until you answer it.',
  maintain: 'You eat at maintenance: your weight holds while lifts and run times improve.',
  maintainStrength: 'You eat at maintenance: your weight holds while your lifts improve.', // strength only: no run copy
  reached: 'You reached your goal: you eat at maintenance to hold it.',
}

/** Daily calorie and protein target for week w. Recompute every Monday and whenever weight, goal or plan changes.
 *  body: Profile.body (BodyStats, or 'both' for the sex answer). weighIns: every weight the member typed. */
export function nutritionTarget(body: NutritionBody | null | undefined, p: Profile, w: number, logs: Log[] = [], weighIns: WeighIn[] = [], st: NutritionState = {}): NutritionTarget {
  const today = st.today ?? iso(dateOf(p.startDate, Math.max(0, w), 0))
  if (!validBody(body)) return noTarget('no-data', ['weight'], COPY.noData)
  const b = body
  const h2 = (b.heightCm / 100) ** 2
  const adult = b.age >= ADULT_AGE
  const logOn = adult && (st.log ?? b.age >= LOG_DEFAULT_AGE)
  const screened = st.health != null
  // Pregnancy and breastfeeding are offered to the female formula and "Show me both" only: a stale answer from before a
  // change to 'male' never applies (fuel.ts bodyPatch also drops it from the save)
  const flags = (st.health?.flags ?? []).filter((f) => b.sex !== 'male' || (f !== 'pregnant' && f !== 'breastfeeding'))
  const has = (f: HealthFlag) => flags.includes(f)
  const ed = has('eating-disorder'), pregnant = has('pregnant'), kidney = has('kidney'), feeding = has('breastfeeding')
  const doctorWait = (has('diabetes') || has('doctor')) && !st.doctorOk
  const needs: Need[] = []

  // ----- R1 gates and R7 goal direction -----
  const formula = formulaFor(p.experience)
  const pal = palBase(formula, st.activity)
  const entries = weightEntries(b, weighIns, st, today)
  const trend = weightTrend(entries)
  const last = trend[trend.length - 1]
  const sinceLast = daysBetween(last.date, today)
  const fresh = sinceLast <= FRESH_DAYS
  // st.feedbackSpan (the app sets it, fuel.ts fuelState): feedback counts only once the fast-loss check can fire, meaning
  // the weekly path is eligible (6 weekly weigh-ins, 1 or more in each of the last 6 weeks) or a weight at least 21 days
  // before the latest one, within the last 56 days (weighInCheck's fallback path). Until then the cut stays at 250 kcal,
  // so the first weigh-in never lifts the cap at once (review L4, founder 2026-12-05). One test covers both: the weekly
  // path needs a weigh-in 35 to 41 days back and one in the last 7 days, so it always holds weights 29+ days apart.
  // spanAt(ref): the check as it stood on date ref (today for the cap, the last weigh-in for the weight projection).
  const lastE = entries[entries.length - 1]
  const spanAt = (ref: string) => entries.some((e) => e.date <= ref && daysBetween(e.date, lastE.date) >= 21 && daysBetween(e.date, ref) <= 56)
  const gated = st.feedbackSpan === true
  const waiting = logOn && fresh && gated && !spanAt(today)
  const feedback = logOn && fresh && !waiting
  const feedbackAtLast = logOn && (!gated || spanAt(lastE.date))
  const startKg = st.goalStartKg ?? (st.goalSet ? entries.find((e) => e.date >= st.goalSet!)?.kg : undefined) ?? b.weightKg
  const goal = adult && !pregnant && !ed && b.goalKg != null && b.goalKg > 0 ? b.goalKg : null
  const goalMode = pickMode(goal, startKg)
  const floorKg = bmiFloor(b.age) * h2
  const stopKg = goalMode === 'lose' ? Math.max(goal!, floorKg) : goal ?? startKg
  // R15: a goal weight paced to a dated strength meet. Never with an eating disorder or under 18 (no goal there anyway)
  const meet = adult && !ed && goalMode !== 'maintain' ? meetOf(p, st, goal, today) : null

  // Exclusions, in order of precedence (the first one names the case). Loss and gain are blocked separately.
  const exs: Exclusion[] = []
  let blockLoss = false, blockGain = false, goalRefused = false
  if (!adult) { exs.push('under-18'); blockLoss = blockGain = true }
  if (!screened) { exs.push('health-screen'); needs.push('health-screen'); blockLoss = blockGain = true }
  // Asked again on a new loss goal, unless the goal is refused anyway (under the BMI floor): the refusal shows at once
  else if (goalMode === 'lose' && st.goalSet && st.health!.date < st.goalSet && !(last.trend < floorKg || goal! < floorKg)) { exs.push('health-screen'); needs.push('health-screen'); blockLoss = true }
  if (pregnant) { exs.push('pregnant'); blockLoss = blockGain = true }
  if (ed) { exs.push('eating-disorder'); blockLoss = blockGain = true }
  if (kidney) { exs.push('kidney'); blockLoss = true }
  if (feeding) { exs.push('breastfeeding'); blockLoss = blockGain = true } // maintenance plus the 330/400 kcal note: no cut, no surplus (section 3)
  if (doctorWait) { exs.push('doctor'); needs.push('doctor-ok'); blockLoss = blockGain = true }
  if (goalMode === 'lose' && !blockLoss) {
    if (last.trend < floorKg) { exs.push('low-bmi'); blockLoss = true; goalRefused = true }
    else if (goal! < floorKg) { exs.push('goal-too-low'); blockLoss = true; goalRefused = true }
  }
  // R14 and the fast-loss override: a 'yes' or a pause holds maintenance until a new goal; a restart within 12 weeks of a 'yes' needs a doctor
  const checkIns = (st.checkIns ?? []).filter((c) => c.date <= today).sort((a, c) => a.date.localeCompare(c.date))
  const lastYes = [...checkIns].reverse().find((c) => c.yes)
  if (goalMode === 'lose' && !blockLoss) {
    if (lastYes && (!st.goalSet || lastYes.date >= st.goalSet)) { exs.push('reds'); blockLoss = true }
    else if (lastYes && daysBetween(lastYes.date, st.goalSet!) < RESTART_DOCTOR_DAYS && !(st.doctorOk && st.doctorOk >= lastYes.date)) { exs.push('reds-restart'); needs.push('doctor-ok'); blockLoss = true }
    else if (st.paused && (!st.goalSet || st.paused >= st.goalSet)) { exs.push('paused'); blockLoss = true }
  }
  const sinceGoal = checkIns.filter((c) => !st.goalSet || c.date >= st.goalSet)
  const lastCheckIn = sinceGoal[sinceGoal.length - 1]
  const checkInAge = lastCheckIn ? daysBetween(lastCheckIn.date, today) : Infinity

  // ----- Current weight: trend with a weigh-in in the last 14 days, else predicted from the last one (review A1, S1) -----
  const modeNow: Direction = (goalMode === 'lose' && blockLoss) || (goalMode === 'gain' && blockGain) ? 'maintain' : goalMode
  const projMode: Direction = modeNow === 'lose' && !lastCheckIn ? 'maintain' : modeNow // no check-in yet: the cut has not started
  const elapsed = Math.floor(sinceLast / 7)
  const predicted = !fresh && projMode !== 'maintain'
  const kg = predicted ? projectKg(p, projMode, last.trend, weekIndexOf(p.startDate, parseIso(last.date)), elapsed, stopKg, feedbackAtLast ? 2 : 0, meet, last.date) : last.trend
  const reached = modeNow !== 'maintain' && crossed(modeNow, kg, stopKg)
  const direction0: Direction = reached ? 'maintain' : modeNow

  // ----- R2 to R6 maintenance -----
  const bmi = kg / h2
  const rmr = bmr(b, p.experience, kg)
  const base = rmr.kcal * pal
  const training = exerciseKcalPerDay(p, w, kg, pal, logs, st.frozen)
  const m0 = base + training.perDay
  const c = st.correction?.kcal ?? 0
  const m = m0 + c

  // ----- R10 floors and R11 protein -----
  const refKg = refKgOf(kg, b.heightCm)
  const ffm = ffmFor(kg, b.heightCm, b.age, b.sex, st.bodyFatPct)
  const absFloor = b.sex === 'female' ? ABS_FLOOR_FEMALE : ABS_FLOOR_MALE
  const eaFloor = EA_FLOOR * ffm + training.grossPerDay
  const floorWith = (protein: number) => Math.max(absFloor, eaFloor, (4 * protein + 4 * CARB_FLOOR * refKg) / (1 - FAT_SHARE))

  // ----- R8, R9 deficit or surplus -----
  let deficit = 0, surplus = 0, why: RateWhy | null = null
  let checkInDue = false
  if (direction0 === 'lose') {
    const plan0 = deficitPlan(p, kg, w, feedback)
    const plan = meet ? meetPace('lose', plan0, kg, meet, today) : plan0
    deficit = plan.kcal; why = plan.why
    const f = floorWith(PROTEIN_DEFICIT * refKg)
    if (deficit > 0 && deficit > m - f) {
      deficit = Math.max(0, m - f); why = 'floor'
      if (deficit < DEFICIT_MIN) { deficit = 0; why = 'floor-zero' }
    }
    if (deficit > 0) {
      if (!lastCheckIn) { exs.push('check-in-needed'); needs.push('check-in'); deficit = 0; why = null }
      else if (checkInAge > CHECKIN_DAYS + GRACE_DAYS) { exs.push('check-in-missed'); needs.push('check-in'); deficit = 0; why = null }
      else if (checkInAge > CHECKIN_DAYS) { checkInDue = true; needs.push('check-in') }
    }
  } else if (direction0 === 'gain') {
    const plan0 = surplusPlan(p, kg, w)
    const plan = meet ? meetPace('gain', plan0, kg, meet, today) : plan0
    surplus = plan.kcal; why = plan.why
  } else if (!exs.length) {
    const wtr = weeksToRace(p, w)
    if (wtr != null && wtr >= -1 && wtr <= 1) why = wtr === 1 ? 'taper' : wtr === 0 ? 'race' : 'after'
  }
  const excluded: Exclusion | null = exs[0] ?? null
  const direction: Direction = deficit > 0 ? 'lose' : surplus > 0 ? 'gain' : 'maintain'
  const protein = (deficit > 0 ? PROTEIN_DEFICIT : PROTEIN_BASE) * refKg
  const floor = floorWith(protein)
  // Founder, Dec 18, 2026 (reverses the flat target): a big day (90 min or more of planned running, or 2 sessions) has no
  // cut: that day's target is maintenance, as computed today. The other days keep their cut, nothing is moved onto them,
  // so the week loses a little less. The screen still shows one number: today's. Big days come from the Monday freeze.
  const dayIdx = daysBetween(iso(dateOf(p.startDate, Math.max(0, w), 0)), today)
  const bigToday = deficit > 0 && training.heavyDays.some((d) => d.day === dayIdx)
  const cutDays = 7 - training.heavyDays.length
  let t = m - (bigToday ? 0 : deficit) + surplus
  if (c < 0) t = Math.max(t, floor) // a negative weigh-in correction never crosses the floor (review A10)
  const tCut = c < 0 ? Math.max(m - deficit + surplus, floor) : m - deficit + surplus // a day with the cut
  const expectedKgPerWeek = (surplus - (deficit * cutDays) / 7) / KCAL_PER_KG_WEEK

  // ----- R12 rounding and display -----
  const baseShown = r50(base), m0Shown = r50(m0), cShown = r50(c)
  const mShown = m0Shown + cShown
  const trainingShown = m0Shown - baseShown
  let tShown = direction === 'maintain' || bigToday ? mShown : r50(t)
  if (deficit > 0 || c < 0) tShown = Math.max(tShown, c50(floor))
  const deficitShown = direction === 'lose' ? Math.max(0, mShown - tShown) : 0 // today's: 0 on a big day
  const surplusShown = direction === 'gain' ? Math.max(0, tShown - mShown) : 0
  const tCutShown = direction === 'lose' ? Math.max(r50(tCut), c50(floor)) : tShown
  const cutShown = direction === 'lose' ? Math.max(0, mShown - tCutShown) : 0 // the cut of the days that have one
  const weeklyKg = r1((surplusShown - (cutShown * cutDays) / 7) / KCAL_PER_KG_WEEK)
  const calibrated = st.correction != null
  const kcalRange: [number, number] | null = calibrated || direction === 'lose' ? null : [r50((1 - RANGE) * t), r50((1 + RANGE) * t)]
  const kcalUpTo = !calibrated && direction === 'lose' ? r50((1 + RANGE) * t) : null
  const n = training.n

  // Protein: hidden with kidney disease, pregnancy or no health screen; a range with an eating disorder
  const proteinOk = screened && !kidney && !pregnant
  const proteinG = proteinOk && !ed ? r5(protein) : null
  const pr = deficit > 0 ? PROTEIN_RANGE_DEFICIT : PROTEIN_RANGE
  const proteinRange: [number, number] | null = proteinOk && ed ? [r5(pr[0] * refKg), r5(pr[1] * refKg)] : null

  // ----- Copy -----
  const wtr = weeksToRace(p, w)
  const raceLine = (what: string) => (wtr === 0 ? `Race this week: ${what}` : `Race in ${plural(wtr ?? 0, 'week')}: ${what}`)
  const noNumber = !adult || pregnant
  // Settings "Show my calorie number" off, or the eating-disorder default: protein and tips only, no calorie figure anywhere (R12)
  const kcalHidden = noNumber || (st.showKcal ?? !ed) === false
  let line2: string
  if (excluded === 'under-18') line2 = COPY.growing
  else if (excluded === 'pregnant') line2 = COPY.pregnant
  else if (excluded === 'health-screen') line2 = screened ? COPY.screenAgain : COPY.screen
  else if (excluded === 'eating-disorder') line2 = COPY.ed
  else if (excluded === 'doctor') line2 = COPY.doctor
  else if (excluded === 'low-bmi' || excluded === 'goal-too-low') line2 = `That goal is below the range we support for your height. ${kcalHidden ? 'You eat at maintenance to fuel your training.' : `Your plan fuels your training at about ${fmt(tShown)} kcal.`}`
  else if (excluded === 'reds') line2 = COPY.reds
  else if (excluded === 'reds-restart') line2 = COPY.redsRestart
  else if (excluded === 'paused') line2 = COPY.paused
  else if (excluded === 'check-in-needed') line2 = COPY.checkInNeeded
  else if (excluded === 'check-in-missed') line2 = COPY.checkInMissed
  else if (excluded === 'kidney' && direction !== 'gain') line2 = COPY.kidney
  else if (excluded === 'breastfeeding') line2 = kcalHidden ? COPY.breastfeedingHidden : COPY.breastfeeding
  else if (why === 'taper') line2 = raceLine('you eat at maintenance to arrive fueled.')
  else if (why === 'race') line2 = raceLine('you eat at maintenance to arrive fueled.')
  else if (why === 'after') line2 = 'Week after your race: you eat at maintenance while your body recovers.'
  else if (why === 'meet-week' && meet) line2 = `Meet on ${fmtDay(meet.date)}: you eat at maintenance and drink as usual, to arrive fueled.`
  else if (why === 'race-block-long') line2 = raceLine('you eat at maintenance while your long run grows.')
  else if (bigToday) line2 = 'Big training day: no cut today, you eat at maintenance to fuel it.'
  else if (why === 'race-block') line2 = raceLine(`you eat ${fmt(deficitShown)} kcal less a day, a smaller cut while your training peaks.`)
  else if (why === 'floor') line2 = `Your target stays at ${fmt(tShown)} to fuel your ${plural(n, 'session')}. Your pace is now ${wTxt(p, -weeklyKg)} a week.`
  else if (why === 'floor-zero') line2 = `Your training needs all of it: you eat at maintenance to fuel your ${plural(n, 'session')}.`
  else if (why === 'no-feedback') line2 = `Eating ${fmt(deficitShown)} kcal less a day takes off about ${wTxt(p, -weeklyKg)} a week. ${waiting ? 'We keep the cut small until your weigh-ins cover 3 weeks.' : 'Without regular weigh-ins, we keep the cut small.'}`
  else if (direction === 'lose') line2 = `Eating ${fmt(deficitShown)} kcal less a day takes off about ${wTxt(p, -weeklyKg)} a week, ${why === 'meet-pace' ? 'paced to your meet' : 'a pace that protects muscle'}.`
  else if (direction === 'gain') line2 = `Eating ${fmt(surplusShown)} kcal more a day adds about ${wTxt(p, weeklyKg)} a week, ${why === 'meet-pace' ? 'paced to your meet' : 'a pace that limits fat gain'}.`
  else if (reached) line2 = COPY.reached
  else line2 = p.mode === 'hybrid' ? COPY.maintain : COPY.maintainStrength
  // Kidney disease with a gain goal: the surplus line, then why there is no protein number
  if (excluded === 'kidney' && direction === 'gain') line2 = `${line2} Your doctor or dietitian sets your protein.`

  const starting = calibrated ? 'Your number is based on your weigh-ins.'
    : logOn ? 'This is a starting estimate: your weekly weigh-ins fine-tune it from week 6.' // 6 weekly weigh-ins in 42 days (R13 weekly path)
    : deficit > 0 ? 'This is a starting estimate: update your weight at each 4-week check-in to fine-tune it.'
    : 'This is a starting estimate: it updates each Monday with your plan.'
  const refTxt = String(Math.round(refKg))
  const an = /^(8\d{0,2}|11|18)$/.test(refTxt) // "an 89 kg", "a 95 kg": eight, eighty, eight hundred, eleven, eighteen
  // A lb member reads her protein rate per lb: 2.2 g per kg is 1 g per lb
  const lbU = p.units?.weight === 'lb'
  const refU = lbU ? `${Math.round(refKg * LB)} lb` : `${refTxt} kg`
  const anU = lbU ? /^(8\d{0,2}|11|18)$/.test(refU.split(' ')[0]) : an
  const gPer = deficit > 0 ? PROTEIN_DEFICIT : PROTEIN_BASE
  const gShown = lbU ? Math.round((gPer / LB) * 10) / 10 : gPer
  const perKg = refKg < kg - 0.5 ? ` per ${lbU ? 'lb' : 'kg'} of ${anU ? 'an' : 'a'} ${refU} reference weight` : ` per ${lbU ? 'lb' : 'kg'}`
  const line3 = proteinG != null ? `${proteinG} g of protein a day (${gShown} g${perKg}). ${starting}`
    : proteinRange ? `${proteinRange[0]} to ${proteinRange[1]} g of protein a day, a range your training can draw on.`
    : !screened && !adult ? 'Answer the health question to see your protein target.' : ''
  const line1 = `Your body needs about ${fmt(mShown)} kcal a day, your training${cShown ? ' and weigh-ins' : ''} included.`
  // Number hidden, or an eating disorder (the maintenance range only, on opt-in): no line carries a calorie figure
  const figure = /\d kcal|stays at \d/
  const lines = (noNumber ? [line2, line3] : kcalHidden || ed ? [line2, line3].filter((l) => !figure.test(l)) : [line1, line2, line3]).filter(Boolean)
  // The card stays short (founder: very little text): line 1 repeats the headline or the why sheet's maintenance, and line 3
  // repeats the protein headline. With a number on screen the card keeps line 2 and the protein rate only. With the number
  // hidden or no number (under 18), the protein headline still shows: line 3 becomes the same rate.
  const refShort = refKg < kg - 0.5 ? `of ${anU ? 'an' : 'a'} ${refU} reference weight` : 'of body weight'
  const rate = proteinG != null ? `${gShown} g of protein per ${lbU ? 'lb' : 'kg'} ${refShort}.` : null
  const card = ed ? lines
    : noNumber || kcalHidden ? lines.map((l) => (l === line3 && rate ? rate : l))
    : [line2, rate ?? line3].filter(Boolean)
  const rangeLine = noNumber || kcalHidden ? null
    : calibrated ? 'Based on your weigh-ins.'
    : kcalUpTo ? `Your real need may be up to ${fmt(kcalUpTo)}: eat more on hungry or heavy days.`
    : kcalRange ? `Likely range: ${fmt(kcalRange[0])} to ${fmt(kcalRange[1])} kcal.${logOn ? ' Your weigh-ins narrow it.' : ''}` : null

  const whyLines = noNumber || ed || kcalHidden ? [] : [
    `Resting burn: about ${fmt(r50(rmr.kcal))} kcal a day, from your sex, age, height and weight (${rmr.formula === 'ten-haaf' ? 'an equation built on athletes' : 'the standard adult equation'}).`,
    `Daily life: about ${fmt(baseShown)} kcal a day. That is your resting burn times ${r1(pal * 100) / 100} for ${st.activity === 'most' ? 'a day mostly on your feet' : st.activity === 'part' ? 'a day partly on your feet' : 'a mostly seated day'}.`,
    `Training: about ${fmt(trainingShown)} kcal a day, this week's ${plural(n, 'session')}${training.race ? ' and your race' : ''} spread over 7 days.`,
    ...(cShown ? [`Weigh-ins: ${cShown < 0 ? 'minus' : 'plus'} ${fmt(Math.abs(cShown))} kcal a day, from your weight trend.`] : []),
    // The sheet ends on the card's number: maintenance, then the cut or the surplus that takes it to the headline
    ...(bigToday ? [`Maintenance: about ${fmt(mShown)} kcal a day holds your weight.`, `Today is a big training day: no cut. Other days: ${fmt(cutShown)} kcal less, so about ${fmt(tCutShown)} kcal.`]
      : deficitShown > 0 ? [`Maintenance: about ${fmt(mShown)} kcal a day holds your weight.`, `Your cut: ${fmt(deficitShown)} kcal less a day, so about ${fmt(tShown)} kcal.`]
      : surplusShown > 0 ? [`Maintenance: about ${fmt(mShown)} kcal a day holds your weight.`, `Your gain: ${fmt(surplusShown)} kcal more a day, so about ${fmt(tShown)} kcal.`]
      : [`Total: about ${fmt(mShown)} kcal a day holds your weight.`]),
    ...(training.rough ? ['Race day is a rough estimate: no study has measured the energy cost of this race yet.'] : []),
    ...(deficit > 0 ? [`Formulas miss real needs by about 11% on average, so ${logOn ? 'your weigh-ins and check-ins correct it' : 'the weight from each check-in updates it'}.`] : [starting]),
  ]

  // Goal date and first milestone (R8)
  const live = !excluded || excluded === 'kidney' || excluded === 'breastfeeding'
  const goalMove: Direction = live && !reached ? projMode : 'maintain'
  // Weigh-in feedback as the cut has it now (Dec 17, 2026: the goal date too, not only the meet check). During the 21-day
  // wait the first weeks go without it (250 kcal), then the full cut: { after: weeks left of the wait }, assuming she
  // keeps weighing in. Weigh-ins off or stale: no feedback, the 250 kcal cap all the way.
  const waitFrom = entries.filter((e) => daysBetween(e.date, today) <= 56)[0]
  const waitLeft = waiting ? Math.max(1, Math.ceil((21 - (waitFrom ? daysBetween(waitFrom.date, today) : 0)) / 7)) : 0
  const fbWeeks: FeedbackWeeks = feedback ? Infinity : waiting ? { after: waitLeft } : 0
  // Big days carry no cut, so the goal date and milestone use this week's share of cut days (Dec 18, 2026)
  const share = cutShareOf(training.heavyDays)
  const goalWeeks = goalMove !== 'maintain' ? weeksTo(p, goalMove, kg, w, stopKg, fbWeeks, meet, today, share) : null
  // R15: can the safe pace make the class weight by the meet? Said plainly when it cannot, with a heavier (or lighter)
  // class or a later meet.
  const meetP = meet && goalMove !== 'maintain' ? meetPlan(p, kg, meet, w, today, fbWeeks, floorKg, goalMove, share) : null
  let meetLine = meetP ? meetLineOf(p, meetP) : null
  if (meetP && !meetP.ok && !logOn && meetPlan(p, kg, meet!, w, today, Infinity, floorKg, meetP.mode, share)?.ok) meetLine = `${meetLine} Weekly weigh-ins allow a faster safe pace.`
  const goalMonth = goalWeeks != null ? monthOf(addDays(parseIso(today), goalWeeks * 7)) : null
  const mile = goalMove === 'lose' && goal! < 0.9 * startKg && kg > 0.9 * startKg ? r1(0.9 * startKg) : null
  const milestoneWeeks = mile != null ? weeksTo(p, 'lose', kg, w, mile, fbWeeks, null, undefined, share) : null

  // Fueling tips (R6 and race week): they never change the number. None without a number (under 18: the plan fuels growth;
  // pregnancy: the midwife or doctor sets nutrition) and none with an eating disorder (no gram targets for food). With the
  // number hidden by the Settings toggle, the tips stay but never mention "your number".
  const tips: string[] = []
  if (!noNumber && !ed) {
    // Founder, Dec 18, 2026: in a cut, a big day has no cut, and the tip says so
    const after = kcalHidden ? '' : cutShown > 0 ? ' No cut that day: you eat at maintenance.' : ' Your daily number stays the same.'
    for (const d of training.heavyDays) tips.push(`${DAY_LONG[d.day]}, ${d.min >= HEAVY_RUN_MIN ? `${fmtDur(d.min)} run` : `${d.n} sessions`}: eat a carb-rich snack before and refuel after.${after}`)
    if (wtr === 0 && p.race && LONG_RACES.includes(p.race.kind)) {
      tips.push(`For the 2 days before your race, eat about ${fmt(r50(10 * refKg))} to ${fmt(r50(12 * refKg))} g of carbs a day.${kcalHidden ? '' : ' Eating above your number on these days is planned.'}`)
      tips.push('During the race: 30 to 60 g of carbs an hour, up to 90 g if you run longer than 2h30.')
    }
  }

  return {
    kcal: noNumber || ed ? null : tShown, kcalHidden, kcalRange: noNumber ? null : kcalRange, kcalUpTo: noNumber ? null : kcalUpTo,
    proteinG, proteinRange, direction, goalMode, maintenance: mShown, base: baseShown, exerciseKcalPerDay: trainingShown, correction: cShown,
    deficit: deficitShown, surplus: surplusShown, weeklyKg, lines, card: meetLine ? [...card, meetLine] : card, rangeLine, why: whyLines, tips,
    excluded, exclusionLine: excluded ? line2 : null, goalRefused,
    milestoneKg: mile, milestoneWeeks, goalWeeks, goalMonth, feedbackWeeks: fbWeeks, meet: meetP, meetLine, needs: [...new Set(needs)], checkInDue, logOn, calibrated,
    helpline: ed, rough: training.rough, sessions: n, training,
    raw: {
      kg, predicted, bmi, rmr: rmr.kcal, formula: rmr.formula, pal, base, training: training.perDay, m0, c, m,
      deficit, surplus, t, floor, eaFloor, fuelFloor: (4 * protein + 4 * CARB_FLOOR * refKg) / (1 - FAT_SHARE), absFloor, ffm,
      refKg, protein, expectedKgPerWeek, why,
    },
  }
}

/** The fueling tips still ahead this week, for the Fuel tab: a heavy day from today's weekday on (0 = Monday), and the
 *  race tips in race week. tips holds the heavy days first, in the order of training.heavyDays, then the race tips. */
export function tipsAhead(t: NutritionTarget, weekday: number): string[] {
  const hd = t.training?.heavyDays ?? []
  return t.tips.filter((_, i) => i >= hd.length || hd[i].day >= weekday)
}

// ---------- R13 weigh-in loop ----------
export interface WeighInCheck {
  eligible: boolean // enough data and time for a normal step
  path: 'daily' | 'weekly' | 'check-ins' | null
  why: string
  slope: number | null; se: number | null // kg a week
  expected: number // kg a week the target aims for
  gap: number | null
  step: number // change to the correction C, kcal a day (+ raises the target)
  correction: number // C after the step
  needsYes: boolean // ask "Did you eat close to your target most days?" first; a 'no' keeps C
  pause: boolean // fast loss in a cut: store NutritionState.paused = today, no 'yes' needed
  card: 'fast-loss' | 'rising-at-floor' | null
}

/** Weekly weigh-in check. Never changes anything itself: the app stores the new correction after a 'yes' (or at once for an override). */
export function weighInCheck(body: NutritionBody | null | undefined, p: Profile, w: number, logs: Log[] = [], weighIns: WeighIn[] = [], st: NutritionState = {}): WeighInCheck {
  const c = st.correction?.kcal ?? 0
  const none = (why: string, extra: Partial<WeighInCheck> = {}): WeighInCheck => ({ eligible: false, path: null, why, slope: null, se: null, expected: 0, gap: null, step: 0, correction: c, needsYes: false, pause: false, card: null, ...extra })
  const t = nutritionTarget(body, p, w, logs, weighIns, st)
  if (!validBody(body) || !t.raw || body.age < ADULT_AGE) return none('No weigh-in check without a calorie target.')
  const today = st.today ?? iso(dateOf(p.startDate, Math.max(0, w), 0))
  const kg = t.raw.kg
  const expected = t.raw.expectedKgPerWeek
  const entries = weightEntries(body, weighIns, st, today)

  // Settle windows: no weigh-in from the first 7 days after a new goal, a pause, or a planned change of 200 kcal or more
  const settle: string[] = [st.goalSet, st.paused].filter((d): d is string => !!d)
  for (let k = 0; k < 6; k++) {
    const wk = w - k
    if (wk < 1) break
    const a = plannedRate(p, kg, wk, t.goalMode), b = plannedRate(p, kg, wk - 1, t.goalMode)
    if (Math.abs(a - b) >= BIG_CHANGE) settle.push(iso(dateOf(p.startDate, wk, 0)))
  }
  const settled = (d: string) => !settle.some((s) => d >= s && daysBetween(s, d) < SETTLE_DAYS)
  const usable = entries.filter((e) => settled(e.date))
  const from = (n: number) => iso(addDays(parseIso(today), -(n - 1)))
  const inWin = (n: number) => usable.filter((e) => e.date >= from(n))
  // Weigh-ins per 7-day bin, counting back from today
  const bins = (weeks: number) => Array.from({ length: weeks }, (_, k) => usable.filter((e) => { const d = daysBetween(e.date, today); return d >= 7 * k && d < 7 * (k + 1) }).length)
  const daily = t.logOn && inWin(WINDOW).length >= MIN_DAILY && bins(3).every((x) => x >= MIN_PER_WEEK)
  const weekly = !daily && t.logOn && inWin(WEEKLY_WINDOW).length >= MIN_WEEKLY && bins(6).every((x) => x >= 1)
  const path: WeighInCheck['path'] = daily ? 'daily' : weekly ? 'weekly' : null
  const fit = path ? weightSlope(usable, from(path === 'daily' ? WINDOW : WEEKLY_WINDOW), today) : null

  // Safety override: losing faster than 1% a week. Outside the 14-day spacing, no 'yes' needed (review S5).
  // Without a weigh-in log, 2 weights at least 3 weeks apart (check-ins) can fire it too.
  let rate = fit?.slope ?? null
  let ratePath: WeighInCheck['path'] = path
  if (rate == null) {
    const recent = entries.filter((e) => daysBetween(e.date, today) <= 56)
    const lastE = recent[recent.length - 1]
    const prevE = lastE ? [...recent].reverse().find((e) => daysBetween(e.date, lastE.date) >= 21) : undefined
    if (lastE && prevE) { rate = ((lastE.kg - prevE.kg) / daysBetween(prevE.date, lastE.date)) * 7; ratePath = 'check-ins' }
  }
  if (rate != null && rate < -FAST_LOSS * kg) {
    const why = `You lost about ${wTxt(p, -rate)} a week, more than 1% of your weight.`
    if (t.direction === 'lose') return none(`${why} Your cut pauses now: you eat at maintenance.`, { eligible: true, path: ratePath, slope: rate, se: fit?.se ?? null, expected, gap: rate - expected, pause: true, card: 'fast-loss' })
    return none(`${why} Your target rises by ${STEP_BIG} kcal.`, { eligible: true, path: ratePath, slope: rate, se: fit?.se ?? null, expected, gap: rate - expected, step: STEP_BIG, correction: c + STEP_BIG, card: 'fast-loss' })
  }

  if (!t.logOn) return none('The weigh-in log is off.')
  if (t.kcal == null) return none('No calorie number to fine-tune.')
  const start = st.goalSet ?? entries[0].date
  if (daysBetween(start, today) < START_DAYS) return none(`Your weigh-ins start fine-tuning after ${START_DAYS} days.`)
  if (st.correction && daysBetween(st.correction.date, today) < SPACING_DAYS) return none(`Your target changed less than ${SPACING_DAYS} days ago.`)
  if (!fit) return none('Not enough weigh-ins yet: 4 a week for 3 weeks, or 1 a week for 6 weeks.')

  const gap = fit.slope - expected
  const threshold = Math.max(DEAD_BAND, 2 * fit.se)
  const base = { eligible: true, path, slope: fit.slope, se: fit.se, expected, gap }
  if (Math.abs(gap) <= threshold) return none('Your weight follows the plan: no change.', base)
  const size = Math.abs(gap) > BIG_GAP ? STEP_BIG : STEP_SMALL
  const step = gap > 0 ? -size : size
  // A negative step never takes maintenance to the floor or under it (review A10)
  if (step < 0 && t.raw.m0 + c + step <= t.raw.floor) return none('Your weight rises at a target this low: check with a dietitian or doctor.', { ...base, card: 'rising-at-floor' })
  // Plain words (review U20): what the weight does against the plan, then what the step would do
  const g = wTxt(p, Math.abs(gap))
  const what = t.direction === 'lose' ? `You lose ${g} a week ${gap > 0 ? 'less' : 'more'} than planned.`
    : t.direction === 'gain' ? `You gain ${g} a week ${gap > 0 ? 'more' : 'less'} than planned.`
    : `Your weight ${gap > 0 ? 'rises' : 'drops'} ${g} a week.`
  return { ...base, why: `${what} Your target would go ${step > 0 ? 'up' : 'down'} ${size} kcal a day.`, step, correction: c + step, needsYes: true, pause: false, card: null }
}

/** Planned deficit (negative) or surplus of week w, kcal a day, for the settle windows. */
function plannedRate(p: Profile, kg: number, w: number, mode: Direction): number {
  return mode === 'lose' ? -deficitPlan(p, kg, w, true).kcal : mode === 'gain' ? surplusPlan(p, kg, w).kcal : 0
}
