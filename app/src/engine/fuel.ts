// App glue for the calorie and protein target (engine/nutrition.ts). It builds the engine's NutritionState from the saved
// app state (AppState.nutrition + Profile.body) and the small patches the screens send with the store's 'fuel' action:
//   d({ t: 'fuel', patch: healthPatch(s, flags, today) })
// Pure: no React, no storage, no clock (today comes in as an argument). Rules and wiring: docs/nutrition.md, "App wiring".
// Body and nutrition data stay on the phone: nothing here logs, and support metadata (support.ts) never reads it.
import { addDays, iso, parseIso, weekIndexOf } from './dates'
import {
  CHECKIN_DAYS, nutritionTarget, redsQuestions, weekLoads, weighInCheck,
  type FormulaSex, type HealthFlag, type NutritionState, type NutritionTarget, type RedsQuestion,
} from './nutrition'
import type { AppState, BodyStats, NutritionData, Profile } from './types'

/** The weigh-in log ships in v1.8. Until then nobody has weigh-in feedback, so the engine keeps any cut at 250 kcal a day
 *  ('no-feedback', NO_FEEDBACK_DEFICIT) and the weigh-in correction never runs. Switch on only together with the log screen. */
export const WEIGH_IN_LOG = false

/** What a screen dispatches: d({ t: 'fuel', patch }). body: null deletes Profile.body. nutrition: merged into
 *  AppState.nutrition (a key set to undefined is removed); null deletes AppState.nutrition. */
export interface FuelPatch { body?: BodyStats | null; nutrition?: Partial<NutritionData> | null }

/** fuelTarget's result: the target, the state it was built from, the plan week and the ISO date it is for. */
export interface Fuel { target: NutritionTarget; st: NutritionState; week: number; today: string }

/** One check-in answer. 'skip' is the "Not for me" or "I don't get periods for another reason" answer: never a yes. */
export type CheckInAnswer = 'yes' | 'no' | 'skip'
export type CheckInAnswers = Partial<Record<RedsQuestion['id'], CheckInAnswer>>
/** What CheckInForm hands back. contraception: only when the birth control question was asked this time. */
export interface CheckInResult { answers: CheckInAnswers; kg: number; contraception?: boolean }

/** Where the check-in stands: needed before the first cut, due after 28 days (the cut runs 7 more days), missed after 35. */
export type CheckInStatus = 'needed' | 'due' | 'missed' | 'none'

// ---------- Health screen: the options, in order ----------
export const HEALTH_ORDER: HealthFlag[] = ['pregnant', 'breastfeeding', 'eating-disorder', 'kidney', 'diabetes', 'doctor']
export const HEALTH_LABEL: Record<HealthFlag, string> = {
  pregnant: 'Pregnant',
  breastfeeding: 'Breastfeeding',
  'eating-disorder': 'Eating disorder, now or in the past',
  kidney: 'Kidney disease',
  diabetes: 'Diabetes on insulin or tablets',
  doctor: 'Weight or diet managed by a doctor',
}
/** A short second line, only where the label alone can mislead (docs/nutrition.md section 3). */
export const HEALTH_SUB: Partial<Record<HealthFlag, string>> = { doctor: 'Weight-loss medication included' }
export const HEALTH_NONE = 'None of these'
/** Pregnancy and breastfeeding go to the female formula and "Show me both" only. */
export const healthOptions = (sex: FormulaSex): HealthFlag[] => HEALTH_ORDER.filter((f) => sex !== 'male' || (f !== 'pregnant' && f !== 'breastfeeding'))

/** The health screen's answer while she picks: null = nothing picked yet, [] = "None of these". */
export type HealthPick = HealthFlag[] | null
/** One tap on the health screen. "None of these" is exclusive: it clears the others, and any other answer clears it.
 *  Untapping the last answer goes back to nothing picked (never to "None of these"). */
export function toggleHealth(v: HealthPick, k: HealthFlag | 'none'): HealthPick {
  if (k === 'none') return v != null && v.length === 0 ? null : []
  const base = v ?? []
  const next = base.includes(k) ? base.filter((f) => f !== k) : HEALTH_ORDER.filter((f) => f === k || base.includes(f))
  return next.length ? next : null
}
/** A stored answer shown again (Profile, Dashboard): only the options this member sees. Hidden answers alone: nothing picked. */
export function healthStart(v: HealthFlag[] | null | undefined, sex: FormulaSex): HealthPick {
  if (v == null) return null
  const shown = v.filter((f) => healthOptions(sex).includes(f))
  return v.length && !shown.length ? null : shown
}

/** The birth control question of the check-in: asked once, to the female formula and "Show me both", while unknown. */
export const asksContraception = (sex: FormulaSex, contraception?: boolean) => sex !== 'male' && contraception == null
export const CONTRACEPTION_Q = 'Do you use hormonal birth control?'
export const CONTRACEPTION_SUB = 'The pill, patch, ring, implant or hormonal coil.'

// ---------- Small helpers ----------
const isoOf = (d: Date | string) => (typeof d === 'string' ? d : iso(d))
/** Drops undefined keys, so the save stays tidy. */
const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
/** The plan week of a date: the Dashboard's week (store.ts currentWeek) on that day. */
export const fuelWeek = (p: Profile, today: Date | string) => Math.max(0, weekIndexOf(p.startDate, parseIso(isoOf(today))))

/** The engine's state from the save: today's real date, the weigh-in log off until v1.8, no weigh-ins, no correction. */
export function fuelState(n: NutritionData | undefined, today: Date | string): NutritionState {
  const x = n ?? {}
  return clean({
    today: isoOf(today), log: WEIGH_IN_LOG,
    goalSet: x.goalSet, goalStartKg: x.goalStartKg, weightDate: x.weightDate, activity: x.activity, bodyFatPct: x.bodyFatPct,
    health: x.health, doctorOk: x.doctorOk, contraception: x.contraception, checkIns: x.checkIns, paused: x.paused,
    frozen: x.frozen, showKcal: x.showKcal,
  })
}

/** Today's calorie and protein target. null: no profile yet, or the targets are switched off. A save with no body numbers
 *  (every v1.6 save) gets the 'no-data' target: excluded 'no-data', needs ['weight'], one line asking for them. */
export function fuelTarget(s: AppState, today: Date | string): Fuel | null {
  const p = s.profile
  if (!p || s.nutrition?.off) return null
  const t = isoOf(today)
  const week = fuelWeek(p, t)
  const st = fuelState(s.nutrition, t)
  return { target: nutritionTarget(p.body, p, week, s.logs, [], st), st, week, today: t }
}

/** Where the check-in stands, read from the target. */
export function checkInStatus(t: NutritionTarget): CheckInStatus {
  if (t.excluded === 'check-in-missed') return 'missed'
  if (t.excluded === 'check-in-needed') return 'needed'
  return t.checkInDue ? 'due' : 'none'
}

/** The ISO date the next 4-week check-in falls due: 28 days after the last one since the goal. null without one. */
export function checkInDueDate(s: AppState): string | null {
  const n = s.nutrition
  const since = (n?.checkIns ?? []).filter((c) => !n?.goalSet || c.date >= n.goalSet).map((c) => c.date).sort()
  return since.length ? iso(addDays(parseIso(since[since.length - 1]), CHECKIN_DAYS)) : null
}

/** Did any answer say yes? Only the questions this member is asked count (redsQuestions); a skip never counts. */
export function checkInYes(sex: FormulaSex, contraception: boolean | undefined, answers: CheckInAnswers): boolean {
  return redsQuestions(sex, contraception).some((q) => answers[q.id] === 'yes')
}

// ---------- Patches: d({ t: 'fuel', patch }) ----------

/** The profile fields a member (or the numbers guide) sets that shape the week's sessions. When this key changes, the app
 *  shell forces a new freeze (App.tsx), so a plan change from any screen (Profile, the guide, the Dashboard's race date)
 *  counts at once. Engine-driven changes (deloads brought forward) and fields that never move a session (name, body,
 *  signup, heart rate, maxes) are left out, so they never unpin the Monday number. */
const PLAN_FIELDS = ['mode', 'days', 'experience', 'setup', 'fiveK', 'fiveKSkip', 'priority', 'runBase', 'run', 'race', 'plannedRace', 'target', 'focus', 'swaps', 'startDate', 'firstDay'] as const
export const planKey = (p: Profile | null | undefined): string => (p ? JSON.stringify(PLAN_FIELDS.map((k) => p[k] ?? null)) : '')

/** Monday freeze (R4): stores this week's planned sessions the first time the week is seen, so a dropped or moved session
 *  never lowers the number. null when nothing to store (no body, targets off, or this week already frozen).
 *  force: re-read after the member changes her training (days, mode, experience, race): her new plan counts at once. */
export function freezePatch(s: AppState, today: Date | string, force = false): FuelPatch | null {
  const p = s.profile
  if (!p?.body || s.nutrition?.off) return null
  const w = fuelWeek(p, today)
  const f = s.nutrition?.frozen
  if (f && f.week === w && !force) return null
  const loads = weekLoads(p, w, s.logs)
  if (f && JSON.stringify(f) === JSON.stringify(loads)) return null
  return { nutrition: { frozen: loads } }
}

/** A goal weight set or changed: goalSet = today (a new goal is a manual restart: the health screen and the check-in are
 *  asked again for a loss, a fast-loss pause ends), goalStartKg = today's weight. Removing the goal clears both. */
export function goalPatch(body: BodyStats, today: Date | string): FuelPatch {
  return {
    nutrition: body.goalKg != null && body.goalKg > 0
      ? { goalSet: isoOf(today), goalStartKg: body.weightKg, paused: undefined }
      : { goalSet: undefined, goalStartKg: undefined },
  }
}

/** A weight typed in Profile: its date, so the engine knows how fresh it is (R13 predicted weight after 14 days). */
export const weightPatch = (today: Date | string): FuelPatch => ({ nutrition: { weightDate: isoOf(today) } })

/** The fast-loss override (weighInCheck, R13): more than 1% of body weight a week between 2 typed weights at least 3 weeks
 *  apart, while a cut runs. Read on the save as it will be after the patch (n merged over AppState.nutrition). */
function fastLoss(s: AppState, body: BodyStats, n: Partial<NutritionData>, t: string): boolean {
  const p = s.profile
  if (!p) return false
  return weighInCheck(body, p, fuelWeek(p, t), s.logs, [], fuelState({ ...(s.nutrition ?? {}), ...n }, t)).pause
}

/** "No goal" with an eating disorder or a pregnancy (docs/nutrition.md section 3): the goal weight is not kept. */
const NO_GOAL_FLAGS: HealthFlag[] = ['eating-disorder', 'pregnant']
const noGoalBody = ({ goalKg: _g, ...rest }: BodyStats): BodyStats => rest

/** The one call for the Profile body editor (and any screen that saves body numbers): saves the body, dates a new weight,
 *  and restarts the goal when the goal weight was added, changed or removed.
 *  - A new weight during a cut runs the fast-loss override, as a check-in weight does (R13): paused = today. The same day,
 *    the latest weight decides, so a stepper that overshoots and comes back does not leave a pause behind.
 *  - A change to 'male' drops a pregnancy or breastfeeding answer the male formula never offers. If nothing else was
 *    ticked, the health screen is asked again (never read as "None of these"). */
export function bodyPatch(s: AppState, next: BodyStats, today: Date | string): FuelPatch {
  const t = isoOf(today)
  const prev = s.profile?.body
  const clear: BodyStats = next.goalKg != null && next.goalKg > 0 ? next : noGoalBody(next)
  let n: Partial<NutritionData> = {}
  const goalChanged = !prev || (prev.goalKg ?? null) !== (clear.goalKg ?? null)
  if (!prev || prev.weightKg !== clear.weightKg) n = { ...n, ...weightPatch(t).nutrition }
  if (goalChanged) n = { ...n, ...goalPatch(clear, t).nutrition }
  else if (prev.weightKg !== clear.weightKg && s.profile) {
    if (fastLoss(s, clear, { ...n, paused: undefined }, t)) n.paused = t
    else if (s.nutrition?.paused === t) n.paused = undefined
  }
  const health = s.nutrition?.health
  if (clear.sex === 'male' && health && health.flags.some((f) => !healthOptions('male').includes(f))) {
    const kept = healthStart(health.flags, 'male')
    n.health = kept == null ? undefined : { flags: kept, date: health.date }
  }
  return { body: clear, ...(Object.keys(n).length ? { nutrition: n } : {}) }
}

/** The health screen's answer. [] = "None of these", tapped on purpose. A newly added diabetes or doctor answer clears an
 *  old "My doctor said OK"; a newly added eating disorder resets "Show my calorie number" to its default (hidden).
 *  An eating disorder or a pregnancy means no goal: a goal weight in Profile.body goes, with its goal date. */
export function healthPatch(s: AppState, flags: HealthFlag[], today: Date | string): FuelPatch {
  const before = s.nutrition?.health?.flags ?? []
  const added = (f: HealthFlag) => flags.includes(f) && !before.includes(f)
  const list = HEALTH_ORDER.filter((f) => flags.includes(f))
  const body = s.profile?.body
  const dropGoal = !!body && body.goalKg != null && list.some((f) => NO_GOAL_FLAGS.includes(f) && healthOptions(body.sex).includes(f))
  return {
    ...(dropGoal ? { body: noGoalBody(body) } : {}),
    nutrition: {
      health: { flags: list, date: isoOf(today) },
      ...(added('diabetes') || added('doctor') ? { doctorOk: undefined } : {}),
      ...(added('eating-disorder') ? { showKcal: undefined } : {}),
      ...(dropGoal ? goalPatch(noGoalBody(body), today).nutrition : {}),
    },
  }
}

/** The check-in's answer: one CheckIn (yes = any yes among the questions asked), the weight saved as today's body weight,
 *  and the birth control answer when it was asked. Losing more than 1% of body weight a week between 2 weights at least
 *  3 weeks apart pauses a running cut at once (weighInCheck's override, R13): paused = today. */
export function checkInPatch(s: AppState, r: CheckInResult, today: Date | string): FuelPatch {
  const t = isoOf(today)
  const p = s.profile
  const n = s.nutrition ?? {}
  const body = p?.body
  const contraception = r.contraception ?? n.contraception
  const yes = body ? checkInYes(body.sex, contraception, r.answers) : Object.values(r.answers).includes('yes')
  const kg = Math.round(r.kg * 10) / 10
  const checkIns = [...(n.checkIns ?? []).filter((c) => c.date !== t), { date: t, kg, yes }].sort((a, c) => a.date.localeCompare(c.date))
  const nutrition: Partial<NutritionData> = { checkIns, weightDate: t, ...(r.contraception != null ? { contraception: r.contraception } : {}) }
  const nextBody = body ? { ...body, weightKg: kg } : undefined
  if (p && nextBody && !yes && fastLoss(s, nextBody, nutrition, t)) nutrition.paused = t
  return { ...(nextBody ? { body: nextBody } : {}), nutrition }
}

/** "My doctor said OK": lifts the doctor wait (diabetes, doctor-managed diet) and allows a restart after a check-in yes. */
export const doctorOkPatch = (today: Date | string): FuelPatch => ({ nutrition: { doctorOk: isoOf(today) } })

/** "Delete my body data": Profile.body and every nutrition answer go. The targets show the no-data line again, unless the
 *  member had switched them off: the switch stays off (targets off shows nothing at all). */
export function deleteBodyPatch(s?: AppState): FuelPatch {
  const n = s?.nutrition
  if (!n?.off) return { body: null, nutrition: null }
  const gone = Object.fromEntries(Object.keys(n).filter((k) => k !== 'off').map((k) => [k, undefined])) as Partial<NutritionData>
  return { body: null, nutrition: { ...gone, off: true } }
}

/** One-time repair of a save made before the goal and weight dates existed (the v1.7 preview: Profile.body with a goal
 *  weight, no AppState.nutrition). Without goalSet the engine reads the current weight as the start weight, so the cut
 *  would end early as check-ins lower it. The goal and the weight are dated today. Run on load and on restore. */
export function migrateFuel(s: AppState, today: Date | string): AppState {
  const b = s.profile?.body
  if (!b) return s
  const n = s.nutrition ?? {}
  const add: Partial<NutritionData> = {}
  if (!n.weightDate) add.weightDate = isoOf(today)
  if (b.goalKg != null && b.goalKg > 0 && !n.goalSet) { add.goalSet = isoOf(today); add.goalStartKg = b.weightKg }
  return Object.keys(add).length ? applyFuel(s, { nutrition: add }) : s
}

/** The nutrition memory of a new member, for the onboarding's d({ t: 'profile', p, n }): the weight dated today, the goal
 *  started today, and the health answer when the health screen was answered (null or undefined: not answered). */
export function startNutrition(body: BodyStats | undefined, flags: HealthFlag[] | null | undefined, today: Date | string): NutritionData | undefined {
  if (!body && flags == null) return undefined
  const empty: AppState = { version: 1, profile: null, logs: [], weeks: {}, skipped: {} }
  return clean({
    ...(body ? { ...weightPatch(today).nutrition, ...goalPatch(body, today).nutrition } : {}),
    ...(flags != null ? healthPatch(empty, flags, today).nutrition : {}),
  })
}

/** The store reducer's 'fuel' case: applies a FuelPatch to the state. */
export function applyFuel(s: AppState, f: FuelPatch): AppState {
  let out = s
  if (f.body !== undefined && s.profile) {
    const { body: _b, ...rest } = s.profile
    out = { ...out, profile: f.body === null ? rest : { ...s.profile, body: f.body } }
  }
  if (f.nutrition === null) {
    const { nutrition: _n, ...rest } = out
    out = rest
  } else if (f.nutrition !== undefined) {
    out = { ...out, nutrition: clean({ ...(out.nutrition ?? {}), ...f.nutrition }) }
  }
  return out
}
