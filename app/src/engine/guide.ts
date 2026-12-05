// The numbers guide (v1.7): after the reveal, before session 1. One question per screen, each with "I don't know".
// Asked once, never again. Answers land on the fields the engine already reads: maxes and maxSkip (progress.ts knownMax
// and the light start), runBase and fiveK (run-walk and paces). They never reshape the week she saw on the reveal:
// lifts only refine the graph's rate (onboarding.ts rateLevel). Spec: v1.7 section 5. Rules: docs/coaching-engine.md.
import { byId, isPerHand, type EquipmentSetup } from '../data/exercises'
import { iso, todayLocal, weekIndexOf, weekday } from './dates'
import { weekPlan } from './plan'
import { BASE_MAP, history, knownMax, suggest, type Suggestion } from './progress'
import type { AppState, LiftKey, Log, MaxEntry, PlannedSession, Profile, RunAnswer } from './types'

/** The lift the guide asks for each family, by setup. Other lifts of the family start from it through BASE_MAP
 *  (overhead press 0.62 × bench, RDL 0.7 × deadlift...): they are never asked. Dumbbells: the weight per hand
 *  (the goblet squat: the one dumbbell). */
export const GUIDE_LIFT: Record<EquipmentSetup, Record<LiftKey, string>> = {
  gym: { squat: 'back-squat', bench: 'bench', deadlift: 'deadlift' },
  home: { squat: 'back-squat', bench: 'bench', deadlift: 'deadlift' },
  dumbbells: { squat: 'goblet-squat', bench: 'db-bench', deadlift: 'db-rdl' },
}
const KEYS: LiftKey[] = ['squat', 'bench', 'deadlift']

/** One guide screen.
 *  lift: "Your best squat set?" exId is the lift asked (GUIDE_LIFT, or the main lift itself when no family maps to it:
 *  key null). covers: the main lifts of her week this answer starts. perHand: dumbbells, kg per hand.
 *  run: "How long can you run non-stop?" (hybrid). 5k: the 5 km time, only after '30+'. */
export type GuideStep =
  | { k: 'lift'; key: LiftKey | null; exId: string; covers: string[]; perHand: boolean }
  | { k: 'run' }
  | { k: '5k' }
export type LiftStep = Extract<GuideStep, { k: 'lift' }>

export const RUN_ANSWERS: RunAnswer[] = ['30+', '10-30', 'under10', 'unknown']
export const RUN_ANSWER_LABEL: Record<RunAnswer, string> = { '30+': '30 min or more', '10-30': '10 to 30 min', under10: 'Under 10 min', unknown: 'I don’t know' }
/** The 5 km control: the first + or - lands here (27:30). */
export const FIVEK_ANCHOR = 1650
/** Paces from a 5 km time, in seconds per km, as the run engine sets them (plan.ts easyPlan, intervalsPlan). */
export const fiveKPaces = (sec: number) => ({ easy: (sec / 5) * 1.27, long: (sec / 5) * 1.3, intervals: sec / 5 })

const family = (key: LiftKey) => Object.keys(BASE_MAP).filter((id) => BASE_MAP[id][0] === key)
const curWeek = (p: Profile, today: Date) => Math.max(0, weekIndexOf(p.startDate, today))

/** The weighted main lifts of her week, in session order, once each. */
export function mainLifts(p: Profile, logs: Log[] = [], today = todayLocal()): string[] {
  const out: string[] = []
  for (const s of weekPlan({ ...p, firstDay: null }, curWeek(p, today), undefined, logs)) {
    for (const e of s.exercises) if (e.main && byId(e.exId).loadType === 'weight' && !out.includes(e.exId)) out.push(e.exId)
  }
  return out
}

/** The family was asked once: a max on any of its lifts, an onboarding max, or "I don't know". */
const asked = (p: Profile, key: LiftKey) => !!p.baselines[key] || family(key).some((id) => (p.maxes?.[id]?.w ?? 0) > 0 || !!p.maxSkip?.[id])
/** The lift already has a start: "I don't know", a known max, or a logged set. */
const covered = (p: Profile, logs: Log[], id: string) => !!p.maxSkip?.[id] || !!knownMax(p, id) || history(logs, id).length > 0
/** A member who signed up before v1.7 (signup v2 or none): never gated. With numbers she already started; with none, the
 *  v1.6 start weight question in the check-in asks her missing lifts (progress.ts maxesToAsk). The guide cannot serve her:
 *  its own first answer would count as v1.6 numbers and end it after one screen. */
const legacyStarted = (p: Profile) => p.signup?.v !== 3

/** The screens still to ask, in order: one per lift family in her week (squat, bench, deadlift), then any main lift no
 *  family maps to (after a swap), then for hybrid members the running question, then the 5 km time after '30+'.
 *  None once the guide is finished (guided), once a session is logged, or for a member who signed up before v1.7.
 *  A main lift that appears later (a new day, a new setup) starts light: it is never asked (progress.ts lightStart). */
export function guideSteps(p: Profile, logs: Log[], today = todayLocal()): GuideStep[] {
  if (p.guided || logs.length || legacyStarted(p)) return []
  const mains = mainLifts(p, logs, today)
  const steps: GuideStep[] = []
  for (const key of KEYS) {
    const covers = mains.filter((id) => BASE_MAP[id]?.[0] === key)
    if (!covers.length || asked(p, key) || covers.every((id) => covered(p, logs, id))) continue
    const exId = GUIDE_LIFT[p.setup][key]
    steps.push({ k: 'lift', key, exId, covers, perHand: isPerHand(byId(exId)) })
  }
  for (const id of mains) if (!BASE_MAP[id] && !covered(p, logs, id)) steps.push({ k: 'lift', key: null, exId: id, covers: [id], perHand: isPerHand(byId(id)) })
  if (p.mode === 'hybrid') {
    // v1.6 hybrids answered "Can you run 30 min non-stop?" in onboarding (runBase): they are not asked again
    if (p.run == null && (p.signup?.v === 3 || p.runBase == null)) steps.push({ k: 'run' })
    else if (p.run === '30+' && p.fiveK == null && !p.fiveKSkip) steps.push({ k: '5k' })
  }
  return steps
}

/** The gate: no session until this is false. Derived from the answers, never stored. */
export const needsSetup = (p: Profile, logs: Log[], today = todayLocal()): boolean => guideSteps(p, logs, today).length > 0

/** What a guide screen dispatches ({ t: 'patch', p: guidePatch(...) }): its answer, plus guided (today) when it was the
 *  last screen, so the guide is never asked again. answer: liftAnswer, runAnswer or fiveKAnswer. */
export function guidePatch(p: Profile, logs: Log[], answer: Partial<Profile>, today = todayLocal()): Partial<Profile> {
  return guideSteps({ ...p, ...answer }, logs, today).length ? answer : { ...answer, guided: iso(today) }
}

/** The patch a lift answer writes. A set: maxes[exId] (knownMax starts every covered lift from it). "I don't know":
 *  maxSkip on every lift of the family, so each one starts light (startWeight) and none is asked again. */
export function liftAnswer(p: Profile, step: LiftStep, entry: MaxEntry | null): Partial<Profile> {
  if (entry) return { maxes: { ...p.maxes, [step.exId]: entry } }
  const ids = [...new Set([step.exId, ...step.covers, ...(step.key ? family(step.key) : [])])]
  return { maxSkip: { ...p.maxSkip, ...Object.fromEntries(ids.map((id) => [id, true as const])) } }
}

/** The patch the running answer writes, on the fields the engine already reads (no new run sessions):
 *  '30+': normal runs, then the 5 km step. '10-30' and 'under10': run-walk from stage 1 (runBase false), as v1.6's
 *  "Not yet" (a later start stage needs Diogo). 'unknown': normal runs by feel, no 5 km step, as v1.6's default answer. */
export function runAnswer(ans: RunAnswer): Partial<Profile> {
  if (ans === '30+') return { run: ans, runBase: true }
  if (ans === 'unknown') return { run: ans, runBase: true, fiveK: null }
  return { run: ans, runBase: false, fiveK: null }
}

/** The patch the 5 km answer writes: the time in seconds, or "I don't know" (runs by feel, never asked again). */
export const fiveKAnswer = (sec: number | null): Partial<Profile> => (sec != null && sec > 0 ? { fiveK: Math.round(sec) } : { fiveKSkip: true })

/** Sessions from today on: the rest of this week (not done), then next week. weeks: AppState.weeks overrides. */
export function upcomingSessions(p: Profile, logs: Log[], weeks: AppState['weeks'] = {}, today = todayLocal()): PlannedSession[] {
  const raw = weekIndexOf(p.startDate, today), w = Math.max(0, raw), t = raw < 0 ? -1 : weekday(today)
  const done = new Set(logs.map((l) => l.key))
  const cur = weekPlan(p, w, weeks[w], logs).filter((s) => s.day != null && s.day >= t && !done.has(s.key))
  const next = weekPlan(p, w + 1, weeks[w + 1], logs).filter((s) => s.day != null && !done.has(s.key))
  return [...cur, ...next]
}

/** Her first session from today: the guide's last screen and the gate card. */
export const firstSession = (p: Profile, logs: Log[], weeks: AppState['weeks'] = {}, today = todayLocal()): PlannedSession | null =>
  upcomingSessions(p, logs, weeks, today)[0] ?? null

/** The live payoff line of a lift screen: the first upcoming session with a covered lift, and its load under this answer
 *  ("Thursday: Back Squat 70 kg × 8"). entry null: the light start of "I don't know". */
export interface LiftPreview { session: PlannedSession; exId: string; sg: Suggestion }
export function liftPreview(p: Profile, logs: Log[], step: LiftStep, entry: MaxEntry | null, today = todayLocal()): LiftPreview | null {
  const q: Profile = { ...p, ...liftAnswer(p, step, entry) }
  for (const s of upcomingSessions(q, logs, {}, today)) {
    const pe = s.exercises.find((e) => step.covers.includes(e.exId))
    if (pe) return { session: s, exId: pe.exId, sg: suggest(q, logs, pe, s.week) }
  }
  return null
}
