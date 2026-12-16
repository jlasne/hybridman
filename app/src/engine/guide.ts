// The numbers guide (v1.7): after the reveal, before session 1. One question per screen, each with "I don't know".
// Asked once, never again. Answers land on the fields the engine already reads: maxes and maxSkip (progress.ts knownMax
// and the light start), runBase and fiveK (run-walk and paces). They never reshape the week she saw on the reveal:
// lifts only refine the graph's rate (onboarding.ts rateLevel). Spec: v1.7 section 5. Rules: docs/coaching-engine.md.
import { SETUP_EQUIPMENT, available, byId, isPerHand, type Equipment, type EquipmentSetup } from '../data/exercises'
import { iso, todayLocal, weekIndexOf, weekday } from './dates'
import { BLOCK_LEN, META, plannedExercises, sessionsFor, weekPlan } from './plan'
import { BASE_MAP, NEGATIVE, history, knownMax, suggest, type Suggestion } from './progress'
import type { AppState, LiftKey, Log, MaxEntry, PlannedSession, Profile, RunAnswer } from './types'

/** The lift the guide asks for each family, by setup. Other lifts of the family start from it through BASE_MAP
 *  (overhead press 0.62 × bench, RDL 0.7 × deadlift...): they are never asked. Dumbbells: the weight per hand
 *  (the goblet squat: the one dumbbell). */
export const GUIDE_LIFT: Record<EquipmentSetup, Record<LiftKey, string>> = {
  gym: { squat: 'back-squat', bench: 'bench', deadlift: 'deadlift' },
  home: { squat: 'back-squat', bench: 'bench', deadlift: 'deadlift' },
  dumbbells: { squat: 'goblet-squat', bench: 'db-bench', deadlift: 'db-rdl' },
  bodyweight: { squat: 'air-squat', bench: 'push-up', deadlift: 'single-leg-rdl' }, // never asked: away periods only
}
const KEYS: LiftKey[] = ['squat', 'bench', 'deadlift']

/** One guide screen.
 *  lift: "Your best squat set?" exId is the lift asked (GUIDE_LIFT, or the main lift itself when no family maps to it:
 *  key null). covers: the main lifts of her week this answer starts. perHand: dumbbells, kg per hand.
 *  run: "How long can you run non-stop?" (hybrid). vol: "How much do you run a week?" and 5k: the 5 km time, only
 *  after '30+'. */
export type GuideStep =
  | { k: 'lift'; key: LiftKey | null; exId: string; covers: string[]; perHand: boolean }
  | { k: 'run' }
  | { k: 'vol' }
  | { k: '5k' }
  | { k: 'bw'; exId: BwMove }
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
    else if (p.run === '30+') {
      if (p.runWeek === undefined) steps.push({ k: 'vol' })
      if (p.fiveK == null && !p.fiveKSkip) steps.push({ k: '5k' })
    }
  }
  return steps
}

// ---------------------------------------------------------------- pull-ups and dips (v1.8)
/** The bodyweight moves the guide asks as max reps, and the bar each one needs. */
export type BwMove = 'pull-up' | 'dip'
export type BwStep = Extract<GuideStep, { k: 'bw' }>
export const BW_MOVES: { exId: BwMove; eq: Equipment }[] = [{ exId: 'pull-up', eq: 'pullupbar' }, { exId: 'dip', eq: 'dipbar' }]
/** Dips take her triceps slot from this many reps: fewer and 3 sets of 70% are too few reps for the slot's work. */
export const DIP_SLOT_MIN = 5
/** What "I can't yet" on pull-ups swaps them to: the lat pulldown with a cable, else slow negatives on the bar. */
export const easierPull = (p: Profile): string => (available(byId('lat-pulldown'), SETUP_EQUIPMENT[p.setup]) ? 'lat-pulldown' : NEGATIVE)
/** The swaps each answer can write, so a new answer (Back) takes the old ones out. */
const BW_SWAPS: Record<BwMove, string[]> = { 'pull-up': ['lat-pulldown', NEGATIVE], dip: ['dip'] }

const hasStrength = (p: Profile, today: Date) => weekPlan({ ...p, firstDay: null }, curWeek(p, today), undefined, []).some((s) => s.kind === 'strength')

/** The pull-up and dip screens: a v1.7 sign-up with no logs, whose equipment has the bar, with a strength session in her
 *  week, not asked yet. They never gate session 1 (needsSetup reads guideSteps only): the guide shows them after the lifts,
 *  in the same visit. Once the guide is done on an earlier day, they are never asked. */
export function bwSteps(p: Profile, logs: Log[], today = todayLocal()): BwStep[] {
  if (logs.length || legacyStarted(p) || (p.guided && p.guided !== iso(today))) return []
  const eq = SETUP_EQUIPMENT[p.setup]
  const open = BW_MOVES.filter((m) => eq.includes(m.eq) && p.maxes?.[m.exId] == null && p.addedMax?.[m.exId] == null && !p.maxSkip?.[m.exId])
  return open.length && hasStrength(p, today) ? open.map((m) => ({ k: 'bw' as const, exId: m.exId })) : []
}

/** Every screen of the guide, in order: the lifts, then pull-ups and dips, then running and the 5 km time. */
export function guideFlow(p: Profile, logs: Log[], today = todayLocal()): GuideStep[] {
  const core = guideSteps(p, logs, today)
  const bw = bwSteps(p, logs, today)
  if (!bw.length) return core
  const i = core.findIndex((x) => x.k === 'run' || x.k === 'vol' || x.k === '5k')
  return i < 0 ? [...core, ...bw] : [...core.slice(0, i), ...bw, ...core.slice(i)]
}

/** How many questions her guide holds in all, answered or not (total), and how many are left (left): the "2 of 6" in the
 *  guide and the count on Today's gate. The steps of the profile with every guide answer taken out. The 5 km time counts
 *  from the start whenever the run question is in the flow; it leaves the count only when her run answer drops it. */
export function guideCount(p: Profile, logs: Log[], today = todayLocal()): { total: number; left: number } {
  const v3 = p.signup?.v === 3
  const blank: Profile = {
    ...p, maxes: v3 ? {} : p.maxes, maxSkip: v3 ? {} : p.maxSkip, addedMax: v3 ? {} : p.addedMax, guided: undefined, fiveKSkip: undefined,
    run: undefined, runBase: p.run != null ? undefined : p.runBase, fiveK: p.run != null ? null : p.fiveK, runWeek: undefined,
  }
  const all = guideFlow(blank, logs, today)
  // the weekly volume and the 5 km time: 2 more screens whenever her run answer may still lead to them
  const more = all.some((x) => x.k === 'run') && (p.run == null || p.run === '30+') ? 2 : 0
  const steps = guideFlow(p, logs, today)
  return { total: all.filter((x) => x.k !== '5k' && x.k !== 'vol').length + more, left: steps.length + (more && steps.some((x) => x.k === 'run') ? more : 0) }
}

/** Slots of her strength sessions where a matching move is planned, over 2 blocks (accessories rotate every block). */
function slotsWhere(p: Profile, hit: (exId: string) => boolean): string[] {
  const out = new Set<string>()
  for (const id of sessionsFor(p)) {
    if (META[id].kind !== 'strength') continue
    for (let w = 0; w < BLOCK_LEN * 2; w++) for (const e of plannedExercises(p, id, w)) if (e.focus !== 'finisher' && hit(e.exId)) out.add(e.slot)
  }
  return [...out]
}

/** A pull-up or dip answer: the most reps in one strict set at body weight (a number, 0 = "I can't yet"), her best set with
 *  ADDED weight ({ w: added kg, r: reps }, v1.8 beta 5, the main question), or null for "I don't know". */
export type BwAns = number | { w: number; r: number } | null

/** The patch a pull-up or dip answer writes. Added weight (the main question): addedMax[exId], { w added kg, r }, which
 *  progress.ts addedStart turns into her first loads on the total (body weight + added). Reps (the fallback): maxes[exId]
 *  with w 0 (body weight), progress.ts bwMax starts her first sets at about 70% of it. null = "I don't know" (maxSkip: the
 *  first session aims for the bottom of the range, never asked again).
 *  Pull-ups at 0 reps: every planned pull-up becomes the easier move (easierPull) through swaps, which she can undo in Program.
 *  Dips at DIP_SLOT_MIN reps or more, or with added weight: dips take her triceps slot (swaps). Fewer: her plan keeps its
 *  triceps move. */
export function bwAnswer(p: Profile, exId: BwMove, ans: BwAns, today = todayLocal()): Partial<Profile> {
  if (ans == null) return { maxSkip: { ...p.maxSkip, [exId]: true } }
  const loaded = typeof ans === 'object' && ans.w > 0
  const r = Math.max(typeof ans === 'object' ? 1 : 0, Math.round(typeof ans === 'object' ? ans.r : ans))
  const out: Partial<Profile> = loaded
    ? { addedMax: { ...p.addedMax, [exId]: { w: +(ans as { w: number }).w.toFixed(2), r, date: iso(today) } } }
    : { maxes: { ...p.maxes, [exId]: { w: 0, r, date: iso(today) } } }
  let slots: string[] = [], to = ''
  if (exId === 'pull-up' && !loaded && r === 0) { slots = slotsWhere(p, (id) => id === 'pull-up'); to = easierPull(p) }
  if (exId === 'dip' && (loaded || r >= DIP_SLOT_MIN) && SETUP_EQUIPMENT[p.setup].includes('dipbar')) { slots = slotsWhere(p, (id) => byId(id).pattern === 'triceps'); to = 'dip' }
  if (slots.length) out.swaps = { ...p.swaps, ...Object.fromEntries(slots.map((sl) => [sl, to])) }
  return out
}

/** The guide's own fields for a pull-up or dip step, back to how they were before it was answered. Only the swaps this
 *  answer could write go: the pull-up (or triceps) slots of her plan set to the easier move (or to dips). A swap she made
 *  herself in Program on another slot stays. */
export function bwUndo(p: Profile, exId: BwMove): Partial<Profile> {
  const drop = <T,>(r: Record<string, T> | undefined) => Object.fromEntries(Object.entries(r ?? {}).filter(([id]) => id !== exId))
  const ours = (to: string) => BW_SWAPS[exId].includes(to)
  const plain: Profile = { ...p, swaps: Object.fromEntries(Object.entries(p.swaps ?? {}).filter(([, to]) => !ours(to))) }
  const wrote = new Set(slotsWhere(plain, exId === 'pull-up' ? (id) => id === 'pull-up' : (id) => byId(id).pattern === 'triceps'))
  const swaps = Object.fromEntries(Object.entries(p.swaps ?? {}).filter(([sl, to]) => !(wrote.has(sl) && ours(to))))
  return { maxes: drop(p.maxes), maxSkip: drop(p.maxSkip) as Profile['maxSkip'], addedMax: drop(p.addedMax), swaps }
}

/** The live payoff of a pull-up or dip screen: the first upcoming session with the move, or the move this answer put in
 *  its place, and its reps under this answer. replaced: the move it took over from (dips) or replaced (pull-ups at 0). */
export interface BwPreview { session: PlannedSession; exId: string; sg: Suggestion; replaced: string | null }
export function bwPreview(p: Profile, logs: Log[], exId: BwMove, ans: BwAns, today = todayLocal()): BwPreview | null {
  const a = bwAnswer(p, exId, ans, today)
  const q: Profile = { ...p, ...a }
  const swapped = Object.entries(a.swaps ?? {}).filter(([sl, to]) => p.swaps?.[sl] !== to).map(([sl]) => sl)
  for (const s of upcomingSessions(q, logs, {}, today)) {
    const pe = s.exercises.find((e) => e.exId === exId || swapped.includes(e.slot))
    if (!pe) continue
    const was = swapped.includes(pe.slot) ? weekPlan(p, s.week, undefined, logs).find((x) => x.key === s.key)?.exercises.find((e) => e.slot === pe.slot)?.exId ?? null : null
    return { session: s, exId: pe.exId, sg: suggest(q, logs, pe, s.week), replaced: was && was !== pe.exId ? was : null }
  }
  return null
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

/** "How much do you run a week?": the km of each answer (the middle of its range), null for "I don't know". */
export type VolAnswer = 0 | 7 | 15 | 25 | 35 | null
export const VOL_ANSWERS: VolAnswer[] = [0, 7, 15, 25, 35, null]
/** The answer labels, in km or miles (10 km is about 6 mi). */
export const volLabel = (a: VolAnswer, mi: boolean): string => a == null ? 'I don’t know' : a === 0 ? 'Not running now'
  : mi ? ({ 7: 'Under 6 mi', 15: '6 to 12 mi', 25: '12 to 18 mi', 35: '18 mi or more' } as Record<number, string>)[a]
  : ({ 7: 'Under 10 km', 15: '10 to 20 km', 25: '20 to 30 km', 35: '30 km or more' } as Record<number, string>)[a]
/** The patch the weekly volume answer writes: her starting point for the running volume (plan.ts runStart). */
export const volAnswer = (a: VolAnswer): Partial<Profile> => ({ runWeek: a })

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
