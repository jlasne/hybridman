// App glue for the calorie and protein target (engine/nutrition.ts). It builds the engine's NutritionState from the saved
// app state (AppState.nutrition + Profile.body) and the small patches the screens send with the store's 'fuel' action:
//   d({ t: 'fuel', patch: healthPatch(s, flags, today) })
// Pure: no React, no storage, no clock (today comes in as an argument). Rules and wiring: docs/nutrition.md, "App wiring".
// Body and nutrition data stay on the phone: nothing here logs, and support metadata (support.ts) never reads it.
import { addDays, fmtDay, iso, parseIso, weekIndexOf } from './dates'
import {
  CHECKIN_DAYS, GRACE_DAYS, SPACING_DAYS, nutritionTarget, redsQuestions, weekLoads, weighInCheck,
  type FormulaSex, type HealthFlag, type Need, type NutritionState, type NutritionTarget, type RedsQuestion, type WeighIn, type WeighInCheck,
} from './nutrition'
import type { AppState, BodyStats, NutritionData, Profile } from './types'

/** The weigh-in log ships in v1.8 (screens/Weight.tsx). It is opt-in: a member has weigh-in feedback only once she turns
 *  weekly weigh-ins on (NutritionData.log, set by her first saved weigh-in). Until then the engine keeps any cut at 250 kcal
 *  a day ('no-feedback', NO_FEEDBACK_DEFICIT) and no weigh-in correction applies. The engine's own safety checks run as
 *  before: under 18 never, the fast-loss pause (weighInCheck), the floors. false turns every member back to no feedback. */
export const WEIGH_IN_LOG = true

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

/** Weekly weigh-ins on: the flag ships and she turned them on (opt-in, never the engine's age default). */
export const logOn = (n: NutritionData | undefined) => WEIGH_IN_LOG && n?.log === true
/** Her typed weigh-ins, oldest first. None while weekly weigh-ins are off: the engine then runs without feedback. */
export const weighInsOf = (n: NutritionData | undefined): WeighIn[] => (logOn(n) ? [...(n?.weighIns ?? [])].sort((a, b) => a.date.localeCompare(b.date)).map(({ date, kg }) => ({ date, kg })) : [])

/** The engine's state from the save: today's real date, weekly weigh-ins as she set them (off until she opts in), and the
 *  weigh-in correction only while they are on (a correction from weigh-ins she stopped would go stale). */
export function fuelState(n: NutritionData | undefined, today: Date | string): NutritionState {
  const x = n ?? {}
  return clean({
    today: isoOf(today), log: logOn(n), feedbackSpan: true, correction: logOn(n) ? x.correction : undefined,
    goalSet: x.goalSet, goalStartKg: x.goalStartKg, weightDate: x.weightDate, activity: x.activity, bodyFatPct: x.bodyFatPct,
    health: x.health, doctorOk: x.doctorOk, contraception: x.contraception, checkIns: x.checkIns, paused: x.paused,
    frozen: x.frozen, showKcal: x.showKcal, makeWeight: x.makeWeight,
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
  return { target: nutritionTarget(p.body, p, week, s.logs, weighInsOf(s.nutrition), st), st, week, today: t }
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

/** What the Fuel tab says above the food when a safety rule holds the target (Dec 17, 2026: the lines the v1.8 Dashboard
 *  card showed, docs/coaching/08-nutrition.md gap 1). lines: the engine's exclusion line (paused, goal refused, check-in
 *  missed, health question asked again...), and the 4-week check-in due date while the cut still runs. acts: one button
 *  per thing the target needs, then "Change my goal" for a refused goal. Nothing when nothing holds the target. */
export type NoticeAct = Need | 'goal'
export const NOTICE_ACT: Record<NoticeAct, string> = {
  'health-screen': 'Answer the health question', 'check-in': 'Start the check-in', 'doctor-ok': 'My doctor said OK', weight: 'Add my body numbers', goal: 'Change my goal',
}
export function fuelNotice(s: AppState, t: NutritionTarget): { lines: string[]; acts: NoticeAct[] } {
  const lines = t.excluded && t.exclusionLine ? [t.exclusionLine] : []
  // Due: the cut runs 7 more days, then she eats at maintenance until she answers (R14)
  const due = checkInStatus(t) === 'due' ? checkInDueDate(s) : null
  if (due) lines.push(`Your 4-week check-in is due. Answer it by ${fmtDay(addDays(parseIso(due), GRACE_DAYS))} to keep your current target.`)
  const acts: NoticeAct[] = [...t.needs]
  if (t.goalRefused && !acts.length) acts.push('goal')
  return { lines, acts }
}

export type Cell = { k: string; lbl: string; v: string; u: string; range: boolean; pre?: string }
/** The headline: kcal (never when hidden; the maintenance range only for an eating disorder opted in) and protein.
 *  The calorie cell is labelled "Calories" and its number reads "about 2,850 kcal". */
export function cellsOf(t: NutritionTarget): Cell[] {
  const fmt = (n: number) => n.toLocaleString('en-US')
  const out: Cell[] = []
  if (!t.kcalHidden && t.kcal != null) out.push({ k: 'kcal', lbl: 'Calories', pre: 'about', v: fmt(t.kcal), u: 'kcal', range: false })
  else if (!t.kcalHidden && t.kcalRange) out.push({ k: 'kcal', lbl: 'Calories', pre: 'about', v: `${fmt(t.kcalRange[0])}–${fmt(t.kcalRange[1])}`, u: 'kcal', range: true })
  if (t.proteinG != null) out.push({ k: 'p', lbl: 'Protein', v: String(t.proteinG), u: 'g', range: false })
  else if (t.proteinRange) out.push({ k: 'p', lbl: 'Protein', v: `${t.proteinRange[0]}–${t.proteinRange[1]}`, u: 'g', range: true })
  return out
}

/** Did any answer say yes? Only the questions this member is asked count (redsQuestions); a skip never counts. */
export function checkInYes(sex: FormulaSex, contraception: boolean | undefined, answers: CheckInAnswers): boolean {
  return redsQuestions(sex, contraception).some((q) => answers[q.id] === 'yes')
}

// ---------- Patches: d({ t: 'fuel', patch }) ----------

/** The profile fields a member (or the numbers guide) sets that shape the week's sessions. When this key changes, the app
 *  shell forces a new freeze (App.tsx), so a plan change from any screen (Profile, the guide, the race date, Programs)
 *  counts at once. Dec 17, 2026: "Build your own" (custom), the extra runs she said yes to, "Edit" > "All next ones"
 *  (edits), "This week is different" (away), her weekly km, a moved first session and a goal change's ramp count too.
 *  "Just this session" edits (WeekOverride.edits) never reach the Monday number: weekLoads reads no week override, as a
 *  moved or dropped session never lowers it (review S12). Engine-driven changes (deloads brought forward) and fields
 *  that never move a session (name, body, signup, heart rate, maxes) are left out, so they never unpin the Monday number. */
const PLAN_FIELDS = ['mode', 'days', 'experience', 'setup', 'fiveK', 'fiveKSkip', 'priority', 'runBase', 'run', 'race', 'plannedRace', 'target', 'focus', 'swaps', 'startDate', 'firstDay',
  'custom', 'extraRuns', 'edits', 'away', 'runWeek', 'firstOn', 'planFrom', 'retarget'] as const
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

/** "Make weight for my meet" (R15): the goal weight paces to the dated strength meet in Profile.race. Off: the usual pace.
 *  The engine ignores it without a dated powerlifting or streetlifting meet ahead, without a goal, or with an eating
 *  disorder (nutrition.ts meetOf). */
export const makeWeightPatch = (on: boolean): FuelPatch => ({ nutrition: { makeWeight: on ? true : undefined } })

/** A goal weight set or changed: goalSet = today (a new goal is a manual restart: the health screen and the check-in are
 *  asked again for a loss, a fast-loss pause ends), goalStartKg = today's weight. Removing the goal clears both. */
export function goalPatch(body: BodyStats, today: Date | string): FuelPatch {
  return {
    nutrition: body.goalKg != null && body.goalKg > 0
      ? { goalSet: isoOf(today), goalStartKg: body.weightKg, paused: undefined }
      : { goalSet: undefined, goalStartKg: undefined, makeWeight: undefined }, // no goal, no weight class (R15)
  }
}

/** A weight typed in Profile: its date, so the engine knows how fresh it is (R13 predicted weight after 14 days). */
export const weightPatch = (today: Date | string): FuelPatch => ({ nutrition: { weightDate: isoOf(today) } })

/** The fast-loss override (weighInCheck, R13): more than 1% of body weight a week between 2 typed weights at least 3 weeks
 *  apart, while a cut runs. Read on the save as it will be after the patch (n merged over AppState.nutrition). */
function fastLoss(s: AppState, body: BodyStats, n: Partial<NutritionData>, t: string): boolean {
  const p = s.profile
  if (!p) return false
  const next = { ...(s.nutrition ?? {}), ...n }
  return weighInCheck(body, p, fuelWeek(p, t), s.logs, weighInsOf(next), fuelState(next, t)).pause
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

// ---------- Weekly weigh-ins (v1.8, screens/Weight.tsx) ----------

/** The weigh-in day of the v1.8 weekly weigh-ins, 0 = Monday. Default Wednesday: weight peaks on Sunday and Monday
 *  (Orsama 2014). Since the Fuel tab (v1.9) the weigh-in is asked each morning and no mounted screen reads this day: only
 *  the unmounted Weight screen does. Kept so older saves load unchanged (docs/nutrition.md section 9). */
export const weighDayOf = (n: NutritionData | undefined) => n?.weighDay ?? 2

/** "Save weigh-in" (spec 3, rule 7): one save does all. The weigh-in (one per day, the latest typed wins) with today's plan
 *  saved beside it for the weekly bars, the body weight and its date, weekly weigh-ins on, then the engine's weigh-in check
 *  on the saved state:
 *  - losing more than 1% of body weight a week during a cut pauses the cut at once (paused = today, no question asked);
 *  - the same fast loss outside a cut raises the target by 150 kcal at once (the engine's override);
 *  - a normal fine-tune applies on its own (Dec 10: everything guided, no question). At most one every 14 days
 *    (SPACING_DAYS). The check comes back with needsYes false and tuned = the kcal step applied, for the toast.
 *    tunePatch stays for older callers.
 *  check: null when there is no target (no body, targets off). kg: kilograms, rounded to 0.01 (a typed 180.0 lb comes back
 *  as 180.0 lb). The fast-loss override never stacks: a second save on the same day replaces today's override (it is
 *  worked out from the correction stored before it, kept in correction.prev), and no override runs within 14 days of the
 *  last correction (SPACING_DAYS). */
export function weighInPatch(s: AppState, kg: number, today: Date | string): { patch: FuelPatch; check: (WeighInCheck & { tuned?: number }) | null } {
  const t = isoOf(today)
  const p = s.profile
  const n = s.nutrition ?? {}
  const w = Math.round(kg * 100) / 100
  // Today's own override is replaced, never added to: the check runs on the correction from before it
  const todays = n.correction?.date === t && n.correction.prev !== undefined
  const prior = todays ? (n.correction!.prev ?? undefined) : n.correction
  const fuel = fuelTarget(s, t)
  const tg = fuel?.target
  const plan = tg ? (tg.direction === 'lose' ? tg.deficit : tg.direction === 'gain' ? tg.surplus : 0) : undefined
  const entry = clean({ date: t, kg: w, plan: tg && !tg.kcalHidden ? plan : undefined, maint: tg && !tg.kcalHidden ? tg.maintenance || undefined : undefined })
  const weighIns = [...(n.weighIns ?? []).filter((x) => x.date !== t), entry].sort((a, b) => a.date.localeCompare(b.date))
  const nutrition: Partial<NutritionData> = { weighIns, log: true, weightDate: t, ...(n.paused === t ? { paused: undefined } : {}) }
  const body = p?.body ? { ...p.body, weightKg: w } : undefined
  if (!p || !body) return { patch: { nutrition }, check: null }
  const next = applyFuel(s, { body, nutrition: { ...nutrition, correction: prior } })
  const check = weighInCheck(body, p, fuelWeek(p, t), s.logs, weighInsOf(next.nutrition), fuelState(next.nutrition, t))
  const spaced = !prior || daysBetweenIso(prior.date, t) >= SPACING_DAYS
  if (todays) nutrition.correction = prior ? { kcal: prior.kcal, date: prior.date } : undefined
  if (check.pause) nutrition.paused = t
  else if (check.card === 'fast-loss' && check.step > 0 && !check.needsYes && spaced) nutrition.correction = { kcal: check.correction, date: t, prev: prior ? { kcal: prior.kcal, date: prior.date } : null }
  else if (check.needsYes && check.step !== 0 && spaced) {
    nutrition.correction = { kcal: check.correction, date: t, prev: prior ? { kcal: prior.kcal, date: prior.date } : null }
    return { patch: { body, nutrition }, check: { ...check, needsYes: false, tuned: check.step } }
  }
  return { patch: { body, nutrition }, check: { ...check, needsYes: false } }
}

/** The answer to "Did you eat close to your target most days?". Yes stores the engine's new correction; no keeps it.
 *  Either way the question waits 14 days. */
export function tunePatch(check: WeighInCheck, yes: boolean, today: Date | string): FuelPatch {
  const t = isoOf(today)
  return { nutrition: { tuneAsked: t, ...(yes ? { correction: { kcal: check.correction, date: t } } : {}) } }
}

/** Weekly weigh-ins on or off. Off keeps every weigh-in; the target goes back to no feedback (and no correction). */
export const logPatch = (on: boolean): FuelPatch => ({ nutrition: { log: on } })
export const weighDayPatch = (day: number): FuelPatch => ({ nutrition: { weighDay: day } })
/** Deletes one weigh-in (a typo). When it was the latest one, the body weight and its date go back to the weigh-in before. */
export function deleteWeighInPatch(s: AppState, date: string): FuelPatch {
  const all = s.nutrition?.weighIns ?? []
  const weighIns = all.filter((x) => x.date !== date)
  const latest = all.length > 0 && all[all.length - 1].date === date
  const before = weighIns[weighIns.length - 1]
  const body = s.profile?.body
  if (!latest || !before || !body) return { nutrition: { weighIns } }
  return { body: { ...body, weightKg: before.kg }, nutrition: { weighIns, weightDate: before.date } }
}

const daysBetweenIso = (a: string, b: string) => Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86_400_000)

/** The store reducer's 'fuel' case: applies a FuelPatch to the state. */
/** Profile.pregnant follows the health screen (founder, Dec 18, 2026: no jump primer in pregnancy, plan.ts primerOn):
 *  set while 'pregnant' is ticked and the sex answer offers it (not 'male', as nutritionTarget reads it), gone otherwise.
 *  The same state comes back when nothing changes. */
export function syncPregnant(s: AppState): AppState {
  const p = s.profile
  if (!p) return s
  const on = p.body?.sex !== 'male' && !!s.nutrition?.health?.flags.includes('pregnant')
  if (!!p.pregnant === on) return s
  const { pregnant: _p, ...rest } = p
  return { ...s, profile: on ? { ...p, pregnant: true } : rest }
}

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
