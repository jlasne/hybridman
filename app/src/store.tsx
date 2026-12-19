import { createContext, useContext, useEffect, useReducer, type ReactNode } from 'react'
import { ageAt, iso, mondayOf, todayLocal, addDays, dateOf, weekIndexOf } from './engine/dates'
import { block4From, weekPlan } from './engine/plan'
import { suggest } from './engine/progress'
import { zones } from './engine/hr'
import { applyFuel, fuelTarget, migrateFuel, startNutrition, type FuelPatch } from './engine/fuel'
import { entryFrom, type FoodEntry } from './engine/food'
import { applySched, formedFlag, localStamp, onRestore, recordDeliveries, recordOpen, recordSessionStart, recordTap, toScheduled, type Nudge } from './engine/nudge'
import { dropDraft, putDraft, removeLog, type SessionDraft } from './engine/draft'
import { keepUnitsNote, migrateUnits } from './engine/units'
import { migrateMetricLabels } from './engine/metrics'
import { syncCare } from './engine/coach'
import type { AppState, Log, Profile, WeekOverride, SessionId, ExerciseLog, TrackedMetric, MetricEntry, NutritionData } from './engine/types'

const KEY = 'hybridman.v1'

// Old saves may still hold `connections` (Health Connect, Garmin, Strava toggles from v1). Nothing reads it now; it
// stays optional in AppState so those saves and backups load unchanged.
const EMPTY: AppState = { version: 1, profile: null, logs: [], weeks: {}, skipped: {} }

export type Action =
  | { t: 'profile'; p: Profile; n?: NutritionData } // a new member: everything else starts empty. n: startNutrition() (engine/fuel.ts)
  | { t: 'patch'; p: Partial<Profile> }
  | { t: 'log'; log: Log }
  | { t: 'week'; w: number; ov: WeekOverride }
  | { t: 'seen'; w: number }
  | { t: 'skip'; key: string }
  | { t: 'replace'; s: AppState }
  | { t: 'metrics'; m: TrackedMetric[] }
  | { t: 'entry'; e: MetricEntry }
  | { t: 'entryDel'; id: string }
  | { t: 'dismiss'; key: string }
  | { t: 'set'; patch: Partial<Pick<AppState, 'reminders' | 'lastBackup' | 'paywall' | 'sessionView'>> }
  | { t: 'fuel'; patch: FuelPatch } // body and nutrition: every patch helper of engine/fuel.ts returns one
  | { t: 'reset' }
  // Coach messages (engine/nudge.ts): the local usage log. Nothing leaves the phone.
  | { t: 'opened'; at: string; nowMs: number; shown: number[] } // launch or resume: deliveries first, then the open
  | { t: 'delivered'; nowMs: number; shown: number[] } // each rebuild
  | { t: 'tap'; id: number; nowMs: number } // a coach message was tapped
  | { t: 'nudgeSched'; list: Nudge[]; nowMs: number } // what the rebuild handed to Android
  | { t: 'sessionStart'; at: string } // the start tap of a session
  // v1.8 beta 6 (engine/draft.ts): a session left half done, a done session reopened or removed, the starting-point note
  | { t: 'draft'; dr: SessionDraft }
  | { t: 'draftDrop'; key: string }
  | { t: 'logDel'; key: string } // the plan, the loads and the coach messages recompute from the logs left
  | { t: 'startSeen'; id: string }

// Founder, Dec 18, 2026 (SEC-09): the health screen's pregnancy and breastfeeding answers reach the plan through
// Profile.care, kept in step after every action. Local only: nothing here is sent anywhere.
const reducer = (s: AppState, a: Action): AppState => syncCare(reduce(s, a))

function reduce(s: AppState, a: Action): AppState {
  switch (a.t) {
    // the sign-up visit is the first habit sample (coach messages, spec 2.1)
    case 'profile': return { ...EMPTY, profile: { ...a.p, block4: a.p.block4 ?? 0 }, ...(a.n ? { nutrition: a.n } : {}), nudge: recordOpen(undefined, localStamp(new Date())) }
    // Dec 19, 2026: a new 5K time dates itself (fiveKAt): the interval paces learned from training restart from it
    case 'patch': return s.profile ? { ...s, profile: { ...s.profile, ...a.p, ...('fiveK' in a.p && a.p.fiveK !== s.profile.fiveK ? { fiveKAt: iso(todayLocal()) } : {}) } } : s
    case 'log': return dropDraft({ ...s, logs: [...s.logs.filter((l) => l.key !== a.log.key), a.log] }, a.log.key) // a logged session leaves no draft
    case 'week': return { ...s, weeks: { ...s.weeks, [a.w]: a.ov } }
    case 'seen': return s.weeks[a.w] ? { ...s, weeks: { ...s.weeks, [a.w]: { ...s.weeks[a.w], seen: true } } } : s
    case 'skip': return { ...s, skipped: { ...s.skipped, [a.key]: true } }
    // a restored backup or the demo: nothing of the old schedule counts, so no comeback message fires (nudge.ts onRestore)
    // an old backup gets the same one-time upgrades as an old save (units, race names)
    // a units notice she already closed stays closed after an older backup
    case 'replace': return keepUnitsNote(s, upgrade({ ...a.s, nudge: onRestore(a.s.nudge, localStamp(new Date())) }))
    case 'metrics': return { ...s, metrics: a.m }
    case 'entry': return { ...s, entries: [...(s.entries ?? []), a.e] }
    case 'entryDel': return { ...s, entries: (s.entries ?? []).filter((e) => e.id !== a.id) }
    case 'dismiss': return { ...s, dismissed: { ...(s.dismissed ?? {}), [a.key]: true } }
    case 'set': return { ...s, ...a.patch }
    case 'fuel': return applyFuel(s, a.patch)
    case 'reset': return EMPTY // body and nutrition go with everything else, coach messages too
    case 'opened': return { ...s, nudge: recordOpen(recordDeliveries(s.nudge, a.nowMs, a.shown), a.at) }
    case 'delivered': return { ...s, nudge: recordDeliveries(s.nudge, a.nowMs, a.shown) }
    case 'tap': return { ...s, nudge: recordTap(s.nudge, a.id, a.nowMs) }
    case 'nudgeSched': return { ...s, nudge: applySched(s.nudge, a.list.map(toScheduled), a.nowMs, formedFlag(s, new Date(a.nowMs))) }
    case 'sessionStart': return { ...s, nudge: recordSessionStart(s.nudge, a.at) }
    case 'draft': return putDraft(s, a.dr)
    case 'draftDrop': return dropDraft(s, a.key)
    case 'logDel': return removeLog(s, a.key)
    case 'startSeen': return (s.startSeen ?? []).includes(a.id) ? s : { ...s, startSeen: [...(s.startSeen ?? []), a.id] }
  }
}

/** 4-week blocks (letters: every 4th week is the easy week): a profile from before them keeps its 5-week block until
 *  the next one starts (plan.ts blockPos). Idempotent: a profile that has block4 keeps it. */
export const migrateBlocks = (s: AppState, today = todayLocal()): AppState =>
  s.profile && s.profile.block4 == null ? { ...s, profile: { ...s.profile, block4: block4From(weekIndexOf(s.profile.startDate, today)) } } : s

/** v1.8 beta 10, on every load and restored backup, idempotent: an old save gets the load and distance units of its body
 *  units (engine/units.ts migrateUnits), the race names ("5 km time" -> "5K time", engine/metrics.ts) and its block
 *  switch week (migrateBlocks). */
/** The age follows the birth date (founder 2026-12-12): body numbers and heart-rate zones read it fresh at each launch. */
export function migrateAge(s: AppState, today = iso(todayLocal())): AppState {
  const p = s.profile, b = p?.body
  if (!p || !b?.birth) return s
  const age = ageAt(b.birth, today)
  if (b.age === age && (p.hr?.age == null || p.hr.age === age)) return s
  return { ...s, profile: { ...p, body: { ...b, age }, ...(p.hr ? { hr: { ...p.hr, age } } : {}) } }
}
export const upgrade = (s: AppState): AppState => syncCare(migrateAge(migrateBlocks(migrateMetricLabels(migrateUnits(s)))))

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY)
    // the preview's demo replaces a save with no member yet (a browser that opened onboarding before)
    if (raw && !(import.meta.env.VITE_DEMO === '1' && !JSON.parse(raw).profile)) return upgrade(migrateFuel({ ...EMPTY, ...JSON.parse(raw) }, iso(todayLocal()))) // dates a v1.7 preview goal (engine/fuel.ts)
  } catch { /* first launch */ }
  // The web preview (built with VITE_DEMO=1): no onboarding, a demo member with 9 weeks of training, dated from today
  if (import.meta.env.VITE_DEMO === '1') return buildDemo(DEMO_PROFILE())
  return EMPTY
}

const Ctx = createContext<{ s: AppState; d: (a: Action) => void } | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, d] = useReducer(reducer, undefined, load)
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* storage full */ }
  }, [s])
  return <Ctx.Provider value={{ s, d }}>{children}</Ctx.Provider>
}

export function useStore() {
  const c = useContext(Ctx)
  if (!c) throw new Error('StoreProvider missing')
  return c
}

export function currentWeek(p: Profile): number {
  return Math.max(0, weekIndexOf(p.startDate, todayLocal()))
}

export function newProfileStart(): string {
  return iso(mondayOf(todayLocal()))
}

/** Dev mode shows tools for demos and screenshots (the demo history loader in Profile).
 *  On in `npm run dev` (import.meta.env.DEV), or on any build after running
 *  `localStorage.setItem('hybridman.dev', '1')` in the web inspector; remove the key to turn it off. */
export function devMode(): boolean {
  if (import.meta.env.DEV) return true
  try { return localStorage.getItem('hybridman.dev') === '1' } catch { return false }
}

// ---------- Demo history: 3 weeks of realistic training, built with the real engine ----------
let seed = 7
const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }

const DEFAULT_W: Record<string, number> = {
  'back-squat': 80, 'leg-press': 140, 'goblet-squat': 24, deadlift: 110, rdl: 70, 'db-rdl': 22, 'leg-curl': 35,
  'sandbag-lunge': 20, 'db-lunge': 14, bulgarian: 14, bench: 65, 'db-bench': 24, ohp: 42.5, 'db-press': 18,
  'barbell-row': 60, 'cable-row': 55, 'db-row': 26, 'lat-pulldown': 55, 'db-pullover': 18,
  'hack-squat': 100, 'trap-bar-deadlift': 120, 'leg-extension': 45, 'hip-thrust': 100, 'calf-raise': 60, 'machine-shoulder-press': 40,
  'incline-db-press': 24, 'chest-press-machine': 60, 'incline-machine-press': 50, 'machine-row': 55, 'machine-pulldown': 55, 'single-arm-pulldown': 25,
  'pec-deck': 45, 'cable-fly': 12.5, 'lateral-raise': 8, 'cable-lateral-raise': 7.5, 'machine-lateral-raise': 30, 'rear-delt-fly': 30,
  'db-curl': 12, 'incline-db-curl': 10, 'hammer-curl': 14, 'preacher-curl': 30, 'triceps-pushdown': 25, 'skull-crusher': 25, 'db-kickback': 8, 'overhead-extension': 18,
}

/** The demo member of the web preview (VITE_DEMO=1): hybrid, 4 days, full gym, numbers guide done. */
const DEMO_PROFILE = (): Profile => ({
  name: 'Alex', mode: 'hybrid', days: [0, 1, 3, 5], experience: 'intermediate', setup: 'gym', fiveK: 1500,
  baselines: { squat: 120, bench: 90, deadlift: 150 }, startDate: newProfileStart(), firstDay: null, swaps: {},
  hr: { age: 30 }, runBase: true, units: { height: 'cm', weight: 'kg', load: 'kg', distance: 'km' }, guided: iso(todayLocal()),
})

export const DEMO_WEEKS = 9
export function buildDemo(p: Profile): AppState {
  seed = 7
  const today = todayLocal()
  // 9 weeks back: 2 full blocks and the 3rd under way, so Progress shows blocks, trends and gains (not "Learning you")
  const start = iso(addDays(mondayOf(today), -7 * DEMO_WEEKS))
  const profile: Profile = { ...p, startDate: start, firstDay: null, block4: 0, firstOn: undefined, planFrom: undefined, retarget: undefined }
  let logs: Log[] = []
  const zs = zones(profile.hr)
  const todayW = weekIndexOf(start, today)
  const trueMax: Record<string, number> = {}
  for (let w = 0; w <= todayW; w++) {
    const plan = weekPlan(profile, w, undefined, logs)
    for (const s of plan) {
      if (s.day == null) continue
      const date = dateOf(start, w, s.day)
      if (date >= today) continue
      if (w === 1 && s.id === 'easy') continue // one honest miss
      const dIso = iso(date)
      if (s.kind === 'run' && s.run) {
        logs = [...logs, { type: 'run', key: s.key, week: w, sessionId: s.id as SessionId, date: dIso, durationSec: Math.round(s.run.totalMin * 60 * (0.97 + rnd() * 0.06)), distanceKm: Math.round(s.run.distanceKm * (0.96 + rnd() * 0.08) * 10) / 10, rpe: s.run.type === 'intervals' ? 8 : 5, ...(s.id === 'intervals' && s.run.type !== 'intervals' ? { easy: true as const } : {}), ...(zs ? { avgHr: s.run.type === 'intervals' ? zs[3].lo + 2 : Math.round((zs[1].lo + zs[1].hi) / 2 + (rnd() * 6 - 3)) } : {}) }]
      } else {
        const exercises: ExerciseLog[] = s.exercises.map((pe) => {
          const sg = suggest(profile, logs, pe, w)
          const weight = sg.weight ?? DEFAULT_W[pe.exId] ?? 0
          const sets = Array.from({ length: pe.sets }, (_, i) => {
            const target = sg.weight == null ? pe.repMax - 1 : sg.reps
            // A steady member: the top of the range most sessions, a last-set miss now and then
            const r = Math.max(pe.repMin - 1, Math.min(pe.repMax, target + (rnd() > 0.3 ? 1 : 0) - (i === pe.sets - 1 && rnd() > 0.85 ? 1 : 0)))
            return { w: weight, r, done: true }
          })
          // Reps left follow a true max that grows 0.5% a week: a lighter block restart leaves more reps in the tank
          // (Forge shape, engine/forge.ts: reps + RIR = 30 x (max / load - 1) / the fatigue of the sets before)
          const r0 = sets[sets.length - 1].r, F = 1 + (0.03 + r0 / 100) * (Math.min(sets.length, 6) - 1)
          if (weight > 0 && trueMax[pe.exId] == null) trueMax[pe.exId] = weight * (1 + ((r0 + 2.5) * F) / 30)
          const T = (trueMax[pe.exId] ?? 0) * (1 + 0.005 * w)
          const rir = weight > 0 ? Math.max(0, Math.min(5, Math.round((30 * (T / weight - 1)) / F - r0 + (rnd() - 0.5)))) : 2
          return { exId: pe.exId, sets, rpe: 10 - rir }
        })
        logs = [...logs, { type: 'strength', key: s.key, week: w, sessionId: s.id as SessionId, date: dIso, durationSec: s.durationMin * 60 + Math.round(rnd() * 300), exercises }]
      }
    }
  }
  // Two 5 km results, 9 weeks apart, so the race metric shows a line
  const entries = profile.mode === 'hybrid' && profile.fiveK
    ? [{ id: 'd1', metricId: 'race-5', date: start, value: profile.fiveK + 45 }, { id: 'd2', metricId: 'race-5', date: iso(addDays(today, -2)), value: profile.fiveK }]
    : []
  // The calorie card on the demo: her own body numbers, or a 30-year-old man of 180 cm and 82 kg, the health screen
  // answered "None of these" on the first day. A loss goal still waits for its check-in, as for a real member.
  if (profile.body) {
    const nutrition = startNutrition(profile.body, [], start)
    return { ...EMPTY, profile, logs, entries, ...(nutrition ? { nutrition } : {}) }
  }
  return { ...EMPTY, ...demoFuel({ ...EMPTY, profile, logs, entries }, start, today) }
}

// The preview's Fuel tab (v1.9): a loss goal from 82.4 to 78 kg started with the program, its check-in answered no,
// a weigh-in most mornings (not yet today) and 2 weeks of meals around the target. Quick entries: no food list needed.
const DEMO_MEALS: [string, string, number][][] = [
  [['07:30', 'Skyr, granola and berries', 0.22], ['12:45', 'Chicken wrap and an apple', 0.33], ['19:30', 'Salmon, rice and greens', 0.45]],
  [['08:00', 'Eggs on toast, coffee', 0.25], ['13:00', 'Pasta with tuna', 0.38], ['16:30', 'Whey shake and a banana', 0.1], ['20:00', 'Steak, potatoes, salad', 0.27]],
  [['07:45', 'Oats with banana and a whey shake', 0.27], ['12:30', 'Burrito bowl', 0.38], ['19:45', 'Chicken curry with rice', 0.35]],
  [['09:00', 'Bagel with cream cheese', 0.2], ['13:15', 'Sandwich and nuts', 0.32], ['20:30', 'Pizza with friends', 0.48]],
]
function demoFuel(s0: AppState, start: string, today: Date): Pick<AppState, 'profile' | 'logs' | 'entries' | 'nutrition'> {
  const t = iso(today)
  const body0 = { sex: 'male' as const, age: 30, heightCm: 180, weightKg: 82.4, goalKg: 78 }
  const n0 = startNutrition(body0, [], start) ?? {}
  const weighIns: { date: string; kg: number }[] = []
  for (let d = start, i = 0; d < t; d = iso(addDays(new Date(d + 'T12:00'), 1)), i++) {
    if (i > 0 && rnd() < 0.2) continue
    weighIns.push({ date: d, kg: Math.round((82.4 - 0.075 * i + (rnd() - 0.5) * 0.9) * 100) / 100 })
  }
  const last = weighIns[weighIns.length - 1]
  const body = { ...body0, weightKg: last.kg }
  const nutrition = { ...n0, checkIns: [{ date: start, kg: 82.4, yes: false }], log: true, weighIns, weightDate: last.date, journal: { on: true, since: start } }
  const st: AppState = { ...s0, profile: { ...s0.profile!, body }, nutrition }
  const tg = fuelTarget(st, t)?.target
  const kcal = tg?.kcal ?? 2400, prot = tg?.proteinG ?? 150
  const foodLog: FoodEntry[] = []
  const meal = (date: string, [hm, name, share]: [string, string, number], dayK: number, dayP: number) => {
    const k = Math.round((dayK * share) / 10) * 10, p = Math.round(dayP * share), f = Math.round((k * (0.25 + rnd() * 0.1)) / 9)
    foodLog.push({ id: `demo-${date}-${hm}`, at: `${date}T${hm}`, source: 'quick', ref: name, name, portion: '1 meal', qty: 1, kcal: k, proteinG: p, fatG: f, carbsG: Math.max(0, Math.round((k - p * 4 - f * 9) / 4)), fiberG: Math.round(k / 90) })
  }
  for (let i = 13; i >= 1; i--) {
    const date = iso(addDays(today, -i))
    if (date < start) continue
    const dayK = kcal * (i === 4 ? 1.3 : 0.88 + rnd() * 0.18), dayP = prot * (0.75 + rnd() * 0.3)
    for (const m of DEMO_MEALS[i % DEMO_MEALS.length]) meal(date, m, dayK, dayP)
  }
  // Today: weighed foods (per 100 g, USDA), so Edit's - and + work on them
  const gram = (hm: string, xs: [string, number, number, number, number, number, number][]) => xs.forEach(([name, g, k, p, c, f, fiber], j) =>
    foodLog.push({ id: `demo-${t}-${hm}-${j}`, at: `${t}T${hm}`, ...entryFrom({ name, kcal: k, protein: p, carbs: c, fat: f, fiber }, 'fndds', { label: `${g} g`, grams: g }, 1) }))
  const h = new Date().getHours()
  if (h >= 8) gram('07:40', [['Oats, dry', 60, 379, 13, 68, 6.5, 10], ['Milk, semi-skimmed', 250, 50, 3.4, 4.8, 1.8, 0], ['Banana', 120, 89, 1.1, 22.8, 0.3, 2.6], ['Peanut butter', 16, 588, 25, 20, 50, 6]])
  if (h >= 13) gram('12:30', [['Chicken breast, grilled', 180, 165, 31, 0, 3.6, 0], ['Rice, white, cooked', 150, 130, 2.7, 28, 0.3, 0.4], ['Broccoli, steamed', 100, 35, 2.4, 7.2, 0.4, 3.3]])
  return { profile: st.profile, logs: s0.logs, entries: s0.entries, nutrition: { ...nutrition, foodLog } }
}
