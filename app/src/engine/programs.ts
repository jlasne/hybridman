// Programs by goal (v1.8): a library of 8 presets plus "Build your own".
// Each preset is a mix of real profile fields (mode, priority, race, target, experience): nothing else is invented, and
// the coach keeps what it always kept (loads, sets, rep ranges, deloads, run minutes and paces, the taper, pain swaps).
// Build your own adds Profile.custom (plan.ts customSessions, pinsOf, dropAllowed): the session types, a pin to a day,
// removed optional moves. Swaps and locks are Profile.swaps: a swapped slot skips the per-block rotation.
// A switch goes through the goal-change flow (engine/retarget.ts): the change summary, then a smooth ramp.
// Honest cards: HYROX prep runs station work (run + stations, plan.ts stationsPlan) 8 to 2 weeks before a dated HYROX, with
// no sled or SkiErg; Build muscle and Lose fat change no training (TARGET_TRAINS).
// Safety gate: "Lose fat, keep strength" is refused for members the nutrition engine excludes, here and on screen.
import { RACE_LABEL, raceLabelOf, RACE_TRAINS, weeksToRace } from './coach'
import { fmtDay, iso, todayLocal, weekIndexOf } from './dates'
import { HYBRID_RACES, ADULT_AGE, bmiFloor, type HealthFlag } from './nutrition'
import { META, sessionsFor, weekCost } from './plan'
import { makeTarget } from './target'
import type { AppState, CustomPlan, Mode, Profile, ProgramId, Race, RaceKind, SessionId, Target, TargetKind } from './types'

export type ProgramTag = 'race' | 'strength' | 'run' | 'body'
export const PROGRAM_TAGS: [ProgramTag | 'all', string][] = [['all', 'All'], ['race', 'Race'], ['strength', 'Strength'], ['run', 'Run'], ['body', 'Body']]

export interface ProgramPreset {
  id: ProgramId
  name: string // tile name
  title: [string, string, string] // detail title: before, the italic word, after ("HYROX", "prep", "")
  tags: ProgramTag[]
  icon: 'flag' | 'bolt' | 'lift' | 'run' | 'plan' | 'physique' | 'scale' | 'sprout' // ui/kit.tsx icon names
  lead: string // bold part of the tile line: the days, or "Trains like Strength first"
  line: string // the rest of the tile line
  days: [number, number] // the range the tile names
}

export const PRESETS: ProgramPreset[] = [
  { id: 'hyrox', name: 'HYROX prep', title: ['HYROX', 'prep', ''], tags: ['race'], icon: 'flag', lead: '3 to 5 days', line: 'run and strength, no sled yet', days: [3, 5] },
  { id: 'balanced', name: 'Hybrid balanced', title: ['Hybrid', 'balanced', ''], tags: ['strength', 'run'], icon: 'bolt', lead: '3 to 6 days', line: 'lift and run, no race', days: [3, 6] },
  { id: 'strength-first', name: 'Strength first', title: ['Strength', 'first', ''], tags: ['strength'], icon: 'lift', lead: '3 to 6 days', line: 'lifts lead, short runs', days: [3, 6] },
  { id: 'run-first', name: 'Run first', title: ['Run', 'first', ''], tags: ['race', 'run'], icon: 'run', lead: '4 to 5 days', line: '5K, 10K, half, marathon', days: [4, 5] },
  { id: 'pure-strength', name: 'Pure strength', title: ['Pure', 'strength', ''], tags: ['strength'], icon: 'plan', lead: '2 to 6 days', line: 'no running', days: [2, 6] },
  { id: 'muscle', name: 'Build muscle', title: ['Build', 'muscle', ''], tags: ['body', 'strength'], icon: 'physique', lead: 'Trains like Strength first', line: 'plus a surplus', days: [3, 6] },
  { id: 'fat', name: 'Lose fat, keep strength', title: ['Lose', 'fat', ', keep strength'], tags: ['body'], icon: 'scale', lead: 'Trains like Strength first', line: 'cut from food', days: [3, 6] },
  { id: 'beginner', name: 'Beginner start', title: ['Beginner', 'start', ''], tags: ['strength', 'run'], icon: 'sprout', lead: '3 days', line: 'new to lifting or running', days: [3, 3] },
]
export const presetOf = (id: ProgramId) => PRESETS.find((x) => x.id === id)!

// ---------- Safety gate ----------
/** Health answers that rule out a loss program: the nutrition engine's exclusions (docs/nutrition.md R1). Diabetes and
 *  a doctor-managed diet count even after "My doctor said OK": the stricter reading wins for a program card. */
const NO_LOSS: HealthFlag[] = ['pregnant', 'breastfeeding', 'eating-disorder', 'kidney', 'diabetes', 'doctor']

/** "Lose fat, keep strength" is shown and accepted only for an adult with body numbers, the health screen answered with
 *  none of the flags above, a BMI at or over the floor, no fast-loss pause and no "yes" on a check-in, with the calorie
 *  targets on (the deficit comes from food). Reads the save only: never sent anywhere. */
export function fatAllowed(s: Pick<AppState, 'profile' | 'nutrition'>): boolean {
  const b = s.profile?.body, n = s.nutrition
  if (!b || n?.off) return false
  if (!(b.age >= ADULT_AGE) || !(b.heightCm >= 120) || !(b.weightKg >= 30)) return false
  if (!n?.health) return false
  const flags = n.health.flags.filter((f) => b.sex !== 'male' || (f !== 'pregnant' && f !== 'breastfeeding'))
  if (flags.some((f) => NO_LOSS.includes(f))) return false
  if (b.weightKg / (b.heightCm / 100) ** 2 < bmiFloor(b.age)) return false
  if (n.paused || (n.checkIns ?? []).some((c) => c.yes)) return false
  return true
}

/** The presets the library shows: every one but "Lose fat" when the gate refuses it. No message explains a missing card. */
export const visiblePresets = (s: Pick<AppState, 'profile' | 'nutrition'>) => PRESETS.filter((x) => x.id !== 'fat' || fatAllowed(s))

// ---------- Which program she is on ----------
const isHybridRace = (k?: RaceKind | null) => !!k && HYBRID_RACES.includes(k)
const isRunRace = (k?: RaceKind | null) => !!k && RACE_TRAINS[k] && !HYBRID_RACES.includes(k)

/** Her race, when it still shapes the plan or waits for a date: a dated race up to its week after, or "No date yet". */
export function raceNow(p: Profile, today = todayLocal()): { kind: RaceKind; date: string | null } | null {
  if (p.race?.date) {
    const cur = Math.max(0, weekIndexOf(p.startDate, today))
    const wtr = weeksToRace({ ...p, mode: 'hybrid' }, cur)
    return wtr == null || wtr >= -1 ? { kind: p.race.kind, date: p.race.date } : null
  }
  return p.plannedRace ? { kind: p.plannedRace, date: null } : null
}

/** A dated hybrid race (HYROX, ATHX, DEKA) that still shapes the plan: HYROX prep keeps it, else asks for a date. */
export const hasHybridRaceDate = (p: Profile, today = todayLocal()) => { const r = raceNow(p, today); return !!r?.date && isHybridRace(r.kind) }

/** The preset her profile matches. Build your own keeps the program it started from. */
export function currentProgram(p: Profile, today = todayLocal()): ProgramId {
  if (p.custom?.base && PRESETS.some((x) => x.id === p.custom!.base)) return p.custom.base
  const t = p.target && p.target.date >= iso(today) ? p.target.kind : null
  if (t === 'fat') return 'fat'
  if (t === 'muscle') return 'muscle'
  const r = raceNow(p, today)
  const pr = p.priority ?? 'balanced'
  if (p.mode === 'hybrid' && isHybridRace(r?.kind) && pr === 'balanced') return 'hyrox'
  if (p.beginnerStart) return 'beginner'
  if (p.experience === 'beginner' && p.beginnerStart !== false && (p.mode === 'strength' || pr === 'balanced')) return 'beginner'
  if (p.mode === 'strength') return 'pure-strength'
  return pr === 'strength' ? 'strength-first' : pr === 'run' ? 'run-first' : 'balanced'
}

/** "Custom: based on HYROX prep", or the preset's name. */
export const programLabel = (p: Profile, today = todayLocal()) =>
  p.custom ? `Custom: based on ${presetOf(currentProgram(p, today)).name}` : presetOf(currentProgram(p, today)).name

// ---------- The draft ----------
/** What the member set on the detail screen. sessions null: the preset's own split. goal: the "Goal on top" target
 *  (hidden with a race and on Build muscle or Lose fat). race: HYROX prep's date when she has none yet. */
export interface ProgramDraft {
  id: ProgramId
  days: number[]
  sessions: SessionId[] | null
  pins: Partial<Record<SessionId, number>>
  drops: string[]
  swaps: Record<string, string>
  goal: Extract<TargetKind, 'heavier' | 'faster' | 'longer'> | null
  raceDate: string | null // HYROX prep without a dated hybrid race: the date she picks, or null for "No date yet"
}

export const GOALS_ON_TOP: ProgramDraft['goal'][] = ['heavier', 'faster', 'longer']

/** The draft that opens a tile: her days, swaps and goal; her own sessions, pins and moves only on her current program. */
export function draftFor(p: Profile, id: ProgramId, today = todayLocal()): ProgramDraft {
  const mine = id === currentProgram(p, today) && p.custom
  const t = p.target && p.target.date >= iso(today) ? p.target.kind : null
  const r = raceNow(p, today)
  return {
    id, days: [...p.days].sort((a, b) => a - b),
    sessions: mine && p.custom?.sessions?.length ? [...p.custom.sessions] : null,
    pins: mine ? { ...(p.custom?.pins ?? {}) } : {},
    drops: mine ? [...(p.custom?.drops ?? [])] : [],
    swaps: { ...p.swaps },
    goal: t === 'heavier' || t === 'faster' || t === 'longer' ? t : null,
    raceDate: r && isHybridRace(r.kind) ? r.date : null,
  }
}

/** Mode and priority of a preset, from her mode where the preset leaves it open (Build muscle, Lose fat, Beginner start
 *  keep a strength-only member lifting only). */
function shapeOfPreset(p: Profile, id: ProgramId): { mode: Mode; priority?: Profile['priority'] } {
  switch (id) {
    case 'hyrox': case 'balanced': return { mode: 'hybrid', priority: 'balanced' }
    case 'strength-first': return { mode: 'hybrid', priority: 'strength' }
    case 'run-first': return { mode: 'hybrid', priority: 'run' }
    case 'pure-strength': return { mode: 'strength' }
    case 'muscle': case 'fat': return p.mode === 'strength' ? { mode: 'strength' } : { mode: 'hybrid', priority: 'strength' }
    case 'beginner': return p.mode === 'strength' ? { mode: 'strength' } : { mode: 'hybrid', priority: 'balanced' }
  }
}

/** Does the draft's program carry a race? HYROX prep always (dated or not); the others keep hers, except Hybrid balanced
 *  ("no race") and Run first, which drops a hybrid race (that would be HYROX prep). */
function raceOf(p: Profile, d: ProgramDraft, today: Date): { race: Race | null; plannedRace: RaceKind | undefined } {
  const r = raceNow(p, today)
  const keep = { race: p.race ?? null, plannedRace: p.plannedRace }
  if (d.id === 'hyrox') {
    const kind = r && isHybridRace(r.kind) ? r.kind : 'hyrox'
    return d.raceDate ? { race: { kind, date: d.raceDate }, plannedRace: undefined } : { race: null, plannedRace: kind }
  }
  if (d.id === 'balanced' && r && RACE_TRAINS[r.kind]) return { race: null, plannedRace: undefined }
  if (d.id === 'run-first' && r && isHybridRace(r.kind)) return { race: null, plannedRace: undefined }
  return keep
}

/** Is a race on the draft, so "Goal on top" hides? A dated race the plan trains for, or HYROX prep. */
export function draftHasRace(p: Profile, d: ProgramDraft, today = todayLocal()): boolean {
  const { race, plannedRace } = raceOf(p, d, today)
  return d.id === 'hyrox' || !!(race?.date && RACE_TRAINS[race.kind]) || (!!plannedRace && RACE_TRAINS[plannedRace])
}
/** "Goal on top" shows on open programs only: no race, not Build muscle or Lose fat. Run goals need running. */
export function goalsFor(p: Profile, d: ProgramDraft, today = todayLocal()): ProgramDraft['goal'][] {
  if (d.id === 'muscle' || d.id === 'fat' || draftHasRace(p, d, today)) return []
  return shapeOfPreset(p, d.id).mode === 'hybrid' ? GOALS_ON_TOP : ['heavier']
}

/** The profile change a draft makes, for retarget(). null: refused (Lose fat behind the gate). The custom record is
 *  kept only when the draft differs from the preset's own week; it goes when she picks a preset as it is. */
export function programChange(s: Pick<AppState, 'profile' | 'nutrition'>, d: ProgramDraft, today = todayLocal()): Partial<Profile> | null {
  const p = s.profile
  if (!p) return null
  if (d.id === 'fat' && !fatAllowed(s)) return null
  const shape = shapeOfPreset(p, d.id)
  const { race, plannedRace } = raceOf(p, d, today)
  const keepT = p.target && p.target.date >= iso(today) ? p.target : undefined
  const tKind: TargetKind | null = d.id === 'muscle' || d.id === 'fat' ? d.id : goalsFor(p, d, today).includes(d.goal) ? d.goal : null
  const target: Target | undefined = tKind ? (keepT?.kind === tKind ? keepT : makeTarget(p, tKind, keepT?.weeks ?? 12, today))
    // "Stay consistent" trains nothing and is not a goal on top: it stays. A muscle, fat or other target goes
    : keepT?.kind === 'consistent' ? keepT : undefined
  const change: Partial<Profile> = {
    mode: shape.mode, ...(shape.priority ? { priority: shape.priority } : {}),
    days: [...d.days].sort((a, b) => a - b),
    race, plannedRace, target,
    ...beginnerChange(p, d.id),
    swaps: { ...d.swaps },
  }
  const custom = customOf(p, d, change)
  change.custom = custom
  return change
}

/** Beginner start sets the beginner level and remembers the one before; leaving it gives that level back (review L2).
 *  A member who was a beginner before Beginner start stays one, marked as off the Beginner start program. */
function beginnerChange(p: Profile, id: ProgramId): Partial<Profile> {
  if (id === 'beginner') return { experience: 'beginner', beginnerStart: { from: p.beginnerStart ? p.beginnerStart.from : p.experience } }
  if (p.beginnerStart) return p.beginnerStart.from === 'beginner' ? { beginnerStart: false } : { experience: p.beginnerStart.from, beginnerStart: undefined }
  return p.experience === 'beginner' ? { beginnerStart: false } : {}
}

/** The Profile.custom of a draft, or undefined when it is the preset's own week (no own sessions, pins or removed moves). */
export function customOf(p: Profile, d: ProgramDraft, change: Partial<Profile>): CustomPlan | undefined {
  const q: Profile = { ...p, ...change, custom: undefined }
  const own = d.sessions && d.sessions.join(',') !== sessionsFor(q).join(',') ? d.sessions : null
  const ids = own ?? sessionsFor(q)
  const pins = Object.fromEntries(Object.entries(d.pins).filter(([id, day]) => ids.includes(id as SessionId) && typeof day === 'number' && q.days.includes(day)))
  const drops = d.drops.filter((k) => ids.includes(k.split('.')[0] as SessionId))
  if (!own && !Object.keys(pins).length && !drops.length) return undefined
  return { base: d.id, ...(own ? { sessions: [...own] } : {}), ...(Object.keys(pins).length ? { pins } : {}), ...(drops.length ? { drops } : {}) }
}

/** The detail's line under the title: what the program is, in her numbers, and what it does not do yet. */
export function presetLine(p: Profile, d: ProgramDraft, today = todayLocal()): string {
  const { race } = raceOf(p, d, today)
  const strengthOnly = shapeOfPreset(p, d.id).mode === 'strength'
  switch (d.id) {
    case 'hyrox': {
      const kind = race?.kind ?? raceNow(p, today)?.kind ?? 'hyrox'
      const label = RACE_LABEL[isHybridRace(kind) ? kind : 'hyrox']
      return race?.date ? `Run and strength to ${label} on ${fmtDay(race.date)}. No sled or wall balls yet.` : `Run and strength for ${label}. No sled or wall balls yet.`
    }
    case 'balanced': return 'Lift and run in 4-week blocks. No race.'
    case 'strength-first': return 'Lifts lead. Easy runs stay at 35 min or less.'
    case 'run-first': return race?.date && isRunRace(race.kind) ? `Runs lead, to your ${raceLabelOf(race)} on ${fmtDay(race.date)}. Lifting holds.` : 'Runs lead. Lifting holds at about a third less.'
    case 'pure-strength': return 'Lifting only. A volume block, then a strength block.'
    case 'muscle': return `Your training follows ${strengthOnly ? 'Pure strength' : 'Strength first'}. The surplus comes from food.`
    case 'fat': return `Your training follows ${strengthOnly ? 'Pure strength' : 'Strength first'}. The deficit comes from food, not extra cardio.`
    case 'beginner': return strengthOnly ? 'Light first loads. 3 days a week works best.' : 'Light first loads. Runs build to 30 min non-stop. 3 days works best.'
  }
}

// ---------- Build your own: sessions ----------
/** Session types she can pick: all 9 in hybrid mode, the 6 lifting ones when the program has no running. */
export const pickableTypes = (mode: Mode): SessionId[] => (Object.keys(META) as SessionId[]).filter((id) => mode === 'hybrid' || META[id].kind === 'strength')

/** Trim a list to n sessions, the least important first out (the missed-session order). */
export function trimSessions(ids: SessionId[], n: number): SessionId[] {
  const ORDER: SessionId[] = ['lower', 'intervals', 'upper', 'full_a', 'full_b', 'long', 'lower_b', 'upper_b', 'easy']
  if (ids.length <= n) return ids
  const keep = [...ids].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).slice(0, Math.max(1, n))
  return ids.filter((id) => keep.includes(id))
}

/** Trim to n sessions, then keep taking out the least important one while the week costs more than the budget. */
export function trimToBudget(ids: SessionId[], n: number, budget: number): SessionId[] {
  let out = trimSessions(ids, n)
  while (out.length > 1 && weekCost(out) > budget) out = trimSessions(out, out.length - 1)
  return out
}
