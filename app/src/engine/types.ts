import type { EquipmentSetup } from '../data/exercises'
import type { NutritionState } from './nutrition' // type-only: nutrition.ts imports this file too, nothing runs at load
import type { NudgeState } from './nudge' // type-only, same as above
import type { FoodEntry, FoodMemory, JournalDay, JournalSettings, OffProduct, StoredWeighIn } from './food' // type-only, same as above

export type Mode = 'strength' | 'hybrid'
export type Experience = 'beginner' | 'intermediate' | 'advanced'
// easy_b, easy_c: the 4th and 5th runs, added only once the member said yes (Profile.extraRuns, plan.ts extraRunOffer)
export type SessionId = 'lower' | 'lower_b' | 'upper' | 'upper_b' | 'full_a' | 'full_b' | 'easy' | 'intervals' | 'long' | 'easy_b' | 'easy_c'

export interface Profile {
  name: string
  mode: Mode
  days: number[] // 0 = Monday ... 6 = Sunday
  experience: Experience
  setup: EquipmentSetup
  fiveK: number | null // seconds
  baselines: { squat?: number; bench?: number; deadlift?: number } // estimated 1RM, kg
  startDate: string // ISO date of the Monday of week 0
  firstDay?: number | null // weekday of sign-up: week 0 only uses days from here
  swaps: Record<string, string> // slot key -> exercise id
  hr?: HrSetup
  priority?: Priority // hybrid only: which quality the plan grows first
  // Founder, Dec 16, 2026: her runs at their longest, the coach asks before adding a run. extraRuns: the runs she said yes
  // to (easy_b, then easy_c), from plan week `from`. extraNo: her last no (plan week w) and how many: asked again 6 weeks
  // later, never after 2 no's.
  extraRuns?: { n: 1 | 2; from: number; from2?: number } // from: the 4th run's first week, from2: the 5th's
  extraNo?: { w: number; n: number }
  race?: Race | null // optional target race
  runBase?: boolean // false = cannot run 30 min non-stop yet: run-walk until graduation
  block4?: number // first plan week of 4-week blocks (plan.ts blockPos); unset: 5-week blocks, as before v1.8 beta 12
  // deload weeks brought forward by the fatigue check (at: the day it fired, v1.8 beta 6). left: planned sessions still to
  // do that week when it fired (Dec 18, 2026): 2 or fewer keeps next week's calendar deload (plan.ts deloadWeek)
  deloads?: { w: number; why: string; at?: string; left?: number }[]
  // Founder, Dec 19, 2026: the calendar deload (week 4 of a block) runs only when needed. deloadNeed: the weeks it runs
  // because a need signal showed in the 2 weeks before it (plan.ts deloadNeedDue). Without one, it runs after 8 weeks.
  deloadNeed?: { w: number; why: string }[]
  // Founder, Dec 18, 2026 (CHG-16): "Still tired" fired on day `on` (ISO). For 7 days: no load increases, intervals run
  // easy (coach.ts easyOnly). n: the tired or sore check-ins that fired it; why: over 14 days, or right after a deload
  stillTired?: { on: string; n: number; why: 'streak' | 'deload' }
  // Founder, Dec 18, 2026 (SEC-16): "Sick" with fever or chest symptoms on day `from` (ISO). Sessions pause until `to`,
  // the symptom-free day she taps "Feeling better". Then as many easy-only days as days sick, 2 at least (coach.ts).
  // Stays on the phone, like body data: never in support metadata or analytics
  sick?: { from: string; to?: string }
  focus?: FocusTarget[] // up to 2 starred metrics that shape the sessions
  signup?: Signup // onboarding answers that do not drive the plan (segments, attribution)
  projection?: Projection[] // the week-12 estimate shown in onboarding: 1 or 2 panels
  maxes?: Record<string, MaxEntry> // exercise id -> the heaviest recent set the member entered; suggest() sets first loads from it
  maxSkip?: Record<string, true> // "I don't know": a light start (startWeight), never asked again
  // ---------- v1.7 (all optional: v1.6 saves load unchanged) ----------
  plannedRace?: RaceKind // a competition with "No date yet": a countdown prompt only, no training change. Cleared when race gets a date
  target?: Target // the target chosen when there is no competition (onboarding Target step)
  body?: BodyStats // sex, age, height, weight, goal weight: for the calorie and protein target. Stays on the phone, never sent to support
  run?: RunAnswer // the numbers guide: how long she can run non-stop. Mapped onto runBase and fiveK (guide.ts runAnswer)
  fiveKAt?: string // Dec 19, 2026: ISO day fiveK last changed (store.tsx patch). Interval paces learned from training count from it
  fiveKSkip?: true // the numbers guide: "I don't know" on the 5 km time. Runs by feel, never asked again
  runWeek?: number | null // the numbers guide (Dec 16, 2026): km she runs a week now (her starting point). null: "I don't know"
  guided?: string // ISO date the numbers guide was finished (guide.ts guidePatch): never asked again, even when the week changes
  // ---------- v1.8 (optional: older saves load unchanged) ----------
  retarget?: Retarget // the last goal change made in Profile: when it starts and how the plan ramps (engine/retarget.ts)
  units?: Units // the units she picked (onboarding, Profile): body, lifting loads, distance. Values are always stored metric
  custom?: CustomPlan // v1.8 Programs, "Build your own": the session types, pins and removed moves she chose (engine/programs.ts)
  // v1.8 Programs, "Beginner start": { from } = on it, with the level she had before (restored when she leaves it).
  // false = a beginner who picked another program (no longer labeled "Beginner start"). Missing: the old reading.
  beginnerStart?: { from: Experience } | false
  notInGym?: NotInGym[] // v1.8 beta 5: moves she marked "Not in my gym" during a session; future plans leave them out (engine/swap.ts)
  firstOn?: string // v1.8 beta 5: ISO date her first session moved to ("Not today", or rolled to the day she opened the app). Missing: the sign-up day (engine/plan.ts firstIso)
  planFrom?: number // 0-based week block 1 starts: the week of a first session moved to a later week (plan.ts firstMove)
  // v1.8 beta 5: pull-ups and dips asked as ADDED weight in the numbers guide: exercise id -> her best set with a load on
  // the belt (w = added kg, r = reps). The reps fallback stays in maxes (w 0). progress.ts addedStart reads it.
  addedMax?: Record<string, MaxEntry>
  // v1.8 beta 6: "This week is different" (engine/away.ts). Periods with dates; the plan reads the one covering a day and
  // goes back to normal after its last day. Past ones stay, so a paused week never reads as missed.
  away?: Away[]
  // v1.8 beta 6: "Edit" on a session, "All next ones" (engine/edits.ts). Session type -> her changes, from week `from` on.
  // The coach keeps loads, progression, deloads and the taper on what she chose. "Just this session" lives in WeekOverride.edits.
  edits?: Partial<Record<SessionId, SessionEdit & { from: number }>>
  // Founder, Dec 18, 2026 (SEC-09): the training side of the health screen. Stays on the phone, never sent to any SDK
  care?: Care
}

/** Pregnancy and birth for training (coach.ts). pregnant and nursing mirror AppState.nutrition.health (store.tsx syncCare,
 *  never for the male formula); baby is her answer to "Baby born in the last 12 weeks?" (at: the answer date). */
export interface Care { pregnant?: true; nursing?: true; baby?: { yes: boolean; at: string } }

/** One move changed by the member (founder R2, engine/edits.ts). Every field optional: a missing one keeps the coach's. */
export interface MoveEdit {
  exId?: string // swapped to this move
  sets?: number // her build-week sets: a deload halves them, the taper takes 1 off (plan.ts editSets)
  reps?: [number, number] // her rep range (seconds on a timed move)
  load?: number // her kg for the next session (weighted moves). Once she logs the move, progression takes over
  off?: true // removed (never a main lift)
}
/** A move she added at the end of a session. */
export interface AddedMove { exId: string; sets: number; repMin: number; repMax: number }
/** Her changes to one session: by slot key ("lower.1", added moves "lower.a0" or "lower.w0"), the moves added, the day. */
export interface SessionEdit {
  moves?: Record<string, MoveEdit>
  add?: AddedMove[]
  day?: number // moved to this weekday (0 = Monday). "Just this session" moves through WeekOverride.assign instead
  stack?: true // "All next ones" day move onto a day that has a session: she kept both (else the other one takes her old day)
  set?: string // ISO date of the last change: a load she picked holds until she logs that move on or after it
}

/** The 8 program presets of the library (engine/programs.ts PRESETS). Each one is a mix of the profile fields above. */
export type ProgramId = 'hyrox' | 'balanced' | 'strength-first' | 'run-first' | 'pure-strength' | 'muscle' | 'fat' | 'beginner'
/** "Build your own" (v1.8). The member picks the shape; the coach keeps loads, sets, deloads, run paces and the taper.
 *  Every field optional: a missing one keeps the engine's default. plan.ts reads it (sessionsFor, baseAssign,
 *  baseExercises) only when it is valid, so a broken value falls back to the generated week. */
export interface CustomPlan {
  base: ProgramId // "Custom: based on HYROX prep"
  sessions?: SessionId[] // the session types of the week, each once, 1 to 6, never more than the training days
  pins?: Partial<Record<SessionId, number>> // session -> weekday (0 = Monday). A pin on a day she does not train is ignored
  drops?: string[] // slot keys ("upper.4") of removed moves. Main lifts can only be swapped, never removed
}

/** Display units (engine/units.ts). Storage stays metric: BodyStats cm and kg, logged sets kg, runs km, paces sec per km.
 *  Missing on old saves: engine/units.ts unitsOf() keeps cm and kg when a body is saved, else the phone's region.
 *  load and distance (imperial pass) are optional: a save without them keeps kg loads and km. */
export interface Units { height: 'cm' | 'ftin'; weight: 'kg' | 'lb'; load?: 'kg' | 'lb'; distance?: 'km' | 'mi' }

/** The settings that shape the plan, as they were before a goal change. null = not set (JSON keeps null, drops undefined). */
export interface PlanShape { mode: Mode; days: number[]; priority: Priority | null; race: Race | null; target: Target | null
  custom?: CustomPlan // v1.8 Programs: present only when set, so a record saved before it compares the same
}
/** A weekly cap that ramps: week k of the ramp (0-based) allows ref x rate^(k+1). ref: minutes or sets. */
export interface Ramp { ref: number; rate: number; weeks: number }
/** A goal change (engine/retarget.ts). Weeks before `from` keep `before`; from `from`, the new settings, with run minutes
 *  and hard sets ramped so neither jumps more than about 20% a week (plan.ts planFor, rampCap). */
export interface Retarget { date: string; from: number; before: PlanShape; run?: Ramp; sets?: Ramp }

/** Body numbers for the daily calorie and protein target (src/engine/nutrition.ts). Kilograms and centimetres.
 *  sex 'both' = the "Show me both" answer: the average of the two formulas, every check-in question (docs/nutrition.md R2, R14). */
export interface BodyStats { sex: 'male' | 'female' | 'both'; age: number; heightCm: number; weightKg: number; goalKg?: number
  /** Birth date, YYYY-MM-DD (founder 2026-12-12): age follows it on its own (store.tsx migrateAge). Older saves have only age. */
  birth?: string }

/** The calorie and protein target's memory between weeks (AppState.nutrition). nutrition.ts NutritionState stays the source
 *  of truth for each field; engine/fuel.ts turns this into the NutritionState the engine reads. Optional everywhere: a
 *  missing field takes the engine's safe default. Stays on the phone, like Profile.body: never in support metadata. */
export type NutritionData = Pick<NutritionState,
  | 'goalSet' | 'goalStartKg' | 'weightDate' | 'activity' | 'bodyFatPct' | 'health' | 'doctorOk' | 'contraception'
  | 'checkIns' | 'paused' | 'frozen' | 'showKcal' | 'correction' | 'makeWeight'> & {
  off?: true // Profile switch "Calorie and protein targets" off: no card, no health or check-in prompts
  // ---------- v1.8 weigh-ins and food journal (engine/fuel.ts, engine/food.ts). All optional: older saves load unchanged.
  // Body and food data like the rest of this object: on the phone only, never in support metadata. ----------
  log?: boolean // weekly weigh-ins on (opt-in). Missing or false: the engine runs without weigh-in feedback
  weighIns?: StoredWeighIn[] // typed weigh-ins, one per day, oldest first
  weighDay?: number // the weigh-in day, 0 = Monday ... 6 = Sunday. Default 2 (Wednesday)
  tuneAsked?: string // ISO date the "Did you eat close to your target?" question was last answered
  journal?: JournalSettings // the food journal switch and its pause
  foodLog?: FoodEntry[] // food entries, oldest first
  foodDays?: JournalDay[] // the target of each logged day, saved that day (past targets cannot be rebuilt later)
  foodMem?: Record<string, FoodMemory> // per food: the last portion and the favorite star
  offCache?: Record<string, OffProduct> // Open Food Facts answers by barcode: a second scan sends nothing
  scanOk?: string // ISO date the member read the notice before her first scan
}

/** The numbers guide's running question: how long she can run without stopping. */
export type RunAnswer = '30+' | '10-30' | 'under10' | 'unknown'

/** A target with no competition. heavier, faster and longer shape the training through the focus rules (plan.ts targetFocus);
 *  muscle, fat and consistent change no training until Diogo sets their rules. */
export type TargetKind = 'heavier' | 'faster' | 'longer' | 'muscle' | 'fat' | 'consistent'
/** Target lengths end on a block deload (4-week blocks): weeks 8, 12 and 16 are deload weeks. 10, 15 and 20: targets
 *  saved with 5-week blocks, before v1.8 beta 12 (their date is stored, so they still end where they did). */
export type TargetWeeks = 8 | 12 | 16 | 10 | 15 | 20
export interface Target { kind: TargetKind; weeks: TargetWeeks; date: string } // date: ISO, the Sunday that ends deload week `weeks` (target.ts targetDate)

/** A recent hard set, as entered (not a tested max). e1rm() turns it into an estimated max. */
export interface MaxEntry { w: number; r: number; date: string }

/** A move marked "Not in my gym" in the workout (engine/swap.ts). slot and to: the swap it wrote, undone with it. */
export interface NotInGym { exId: string; slot?: string; to?: string; date: string }

/** "This week is different" (v1.8 beta 6, engine/away.ts). off: no training (the plan pauses, nothing counts as missed,
 *  coach messages stay quiet, the first session back is lighter). bodyweight: bodyweight versions, runs kept. gym: another
 *  gym, its setup for those dates. short: less time, main lifts kept, extra moves dropped. ISO dates, both included. */
export type AwayKind = 'off' | 'bodyweight' | 'gym' | 'short'
export interface Away {
  kind: AwayKind
  from: string
  to: string
  setup?: EquipmentSetup // gym: the equipment of that gym
  notInGym?: NotInGym[] // "Not in my gym" during the period: holds for these dates only
  set?: string // ISO date it was set
}

export type CoachHistory = 'coach' | 'program' | 'self' | 'new'
export type Source = 'instagram' | 'tiktok' | 'youtube' | 'diogo' | 'friend' | 'gym' | 'store' | 'newsletter' | 'site' | 'other' // store = Google Play, site = hybridman.app
export type LiftKey = 'squat' | 'bench' | 'deadlift'

/** Onboarding answers kept for segments and support. */
export interface Signup {
  v: 2 | 3 // onboarding version: 2 = v1.6 (numbers in onboarding), 3 = v1.7 (numbers in the guide after the reveal)
  at: string // ISO sign-up date
  coach: CoachHistory
  source: Source | null // null = skipped
  sourceText?: string // "Other", 24 chars max
  experienceFrom: 'coach' | 'lifts' | 'default' | 'profile' // how the level was inferred; 'profile' = picked by the member in Profile
  weeklyMin: number // weeklyTime().weeklyMin at sign-up
}

/** One panel of the onboarding gap graph: today vs week 12. */
export interface Projection {
  side: 'muscles' | 'miles'
  kind: 'lift' | 'fiveK' | 'nonstop' | 'runMin' | 'sessions'
  label: string // "Squat, estimated max"
  exId?: string // 'back-squat' | 'deadlift' | 'bench' for kind 'lift'
  start: number // kg, seconds, minutes or count
  target: number // week-12 value
  low?: number // band, estimates only
  high?: number
  monthly?: number // rate used, after the priority factor
  estimate: boolean // false = plan data
  made: string // ISO date
}

/** A starred metric, resolved to what the plan can train more. */
export type FocusTarget =
  | { metricId: string; label: string; kind: 'lift'; exIds: string[] }
  | { metricId: string; label: string; kind: 'run'; run: 'speed' | 'endurance' }

/** Hybrid priority: you can't max strength and endurance at once, so one leads. */
export type Priority = 'strength' | 'balanced' | 'run'
// Running races and hybrid races (HYROX, ATHX, DEKA) shape the plan. Strength meets and physique shows keep their date
// for a countdown only, until Diogo defines peaking (RACE_TRAINS in coach.ts).
export type RaceKind = '5k' | '10k' | 'half' | 'marathon' | 'hyrox' | 'athx' | 'deka-fit' | 'deka-mile' | 'deka-strong'
  | 'powerlifting' | 'streetlifting' | 'physique'
/** km: a running race off the 4 standard distances ("Other", founder Dec 16, 2026), its kind the nearest standard
 *  distance (coach.ts runKindOf), which the plan trains for. trail: a trail race; the plan trains it by distance. */
export interface Race { kind: RaceKind; date: string; km?: number; trail?: true }

export type BodyZone = 'knee' | 'back' | 'shoulder' | 'ankle' | 'hip' | 'elbow'

/** One coaching adjustment applied to a session, with its reason. */
/** Why a planned move keeps its load without a readiness check-in (PlannedExercise.hold). */
export type HoldKind = 'easy' | 'race' | 'legs'
export type NoteKind = 'deload' | 'return' | 'pain' | 'taper' | 'race' | 'cap' | 'hold' | 'walk' | 'travel' | 'block' | 'tune' | 'focus' | 'mix'
export interface CoachNote { k: NoteKind; text: string }

/** Heart-rate inputs. The best available method is picked automatically. */
export interface HrSetup { age?: number; max?: number; rest?: number; lthr?: number }

// sick (Dec 18, 2026): above the neck only. Fever or chest symptoms log nothing: the day becomes rest (Profile.sick)
export type Readiness = 'ready' | 'tired' | 'sore' | 'sick'

export interface PlannedExercise {
  slot: string
  exId: string
  sets: number
  repMin: number
  repMax: number
  rest: number
  main: boolean
  hold?: boolean | HoldKind // true: readiness (tired, sore, sick), no load increase today. A kind says why (Dec 18, 2026): 'easy' easy-only
  // days (still tired, back from sick), 'race' the race week and the week before, 'legs' a leg session the day after another
  lighter?: number // the week after a marathon (founder, Dec 18, 2026): leg moves at this share of the usual load
  deload?: boolean // deload week: half the sets. Planned: same loads, 3 reps left. Early (deloadEarly): 80% loads, 4 left
  deloadEarly?: true // the deload was brought forward by the fatigue check (Dec 18, 2026)
  ret?: { factor: number; since: string; week: number; weeks: number; gap: number } // comeback ramp after a break
  pain?: BodyZone // move kept despite a painful zone: lighter, pain-free range
  painSwap?: { from: string; zone: BodyZone } // move swapped away from a painful zone
  // Founder, Dec 18, 2026: a zone this move loads was released (coach.ts painTrack). since: its first report, end: its
  // last protected day, ease: in the 7-day step. The load climbs back 90% then 100% of the pre-pain load (progress.ts)
  back?: { zone: BodyZone; since: string; end: string; ease: boolean }
  focus?: 'first' | 'finisher' // starred metric: moved first with 1 extra set, or added at the end
  load?: number // v1.8 beta 6: the kg she picked in "Edit" (progress.ts suggest builds from it until she logs the move)
  edited?: true // v1.8 beta 6: she changed or added this move (engine/edits.ts)
}

export interface RunStep {
  label: string
  kind: 'warmup' | 'run' | 'recover' | 'cooldown' | 'station' // station: a HYROX-style move between runs (v1.8 beta 13)
  reps?: number // station reps (a station has reps or distanceM)
  durationSec?: number
  distanceM?: number
  pace?: number // sec per km
  effort: string
  zone?: number // target heart-rate zone 1-5
}

export interface RunPlan {
  type: 'easy' | 'intervals' | 'long'
  steps: RunStep[]
  totalMin: number
  distanceKm: number
  summary: string
  paceWhy: string
  lead: 'hr' | 'pace' // the metric that rules this run
  zone: number // main heart-rate zone target
  goal: string // the coach's goal for this run
  walk?: number // run-walk stage (0-based) when the member is building up to 30 min
  name?: string // the quality run's name: "4 × 4 min intervals", "Threshold run" (quality.ts, Dec 16, 2026)
  stations?: true // HYROX run + stations: the intervals of a race-specific week (v1.8 beta 13)
  notes?: CoachNote[] // run-level adjustments, merged into the session notes
}

export interface PlannedSession {
  key: string
  week: number
  id: SessionId
  kind: 'strength' | 'run'
  title: string
  short: string
  day: number | null // null = dropped this week
  durationMin: number
  why: string
  exercises: PlannedExercise[]
  run?: RunPlan
  readiness?: Readiness
  adjustNote?: string
  deload?: boolean
  notes?: CoachNote[] // coaching adjustments applied by the engine, each with its reason
  setup?: EquipmentSetup // equipment for this session (an away period can differ)
  away?: AwayKind // v1.8 beta 6: the session falls in a "This week is different" period (paused when its day is null)
  edited?: true // v1.8 beta 6: she edited this session (engine/edits.ts)
  sick?: true // Dec 18, 2026: paused while she is sick with fever or chest symptoms (Profile.sick, day null)
}

export interface SetLog { w: number; r: number; done: boolean }
export interface ExerciseLog { exId: string; sets: SetLog[]; rpe: number }

export interface StrengthLog {
  type: 'strength'
  key: string
  week: number
  sessionId: SessionId
  date: string
  durationSec: number
  start?: string // v1.8: local "HH:mm" of the start tap (coach messages learn the usual time); missing in older logs
  exercises: ExerciseLog[]
  readiness?: Readiness
  pain?: BodyZone[]
}

export interface RunLog {
  type: 'run'
  key: string
  week: number
  sessionId: SessionId
  date: string
  durationSec: number
  start?: string // v1.8: local "HH:mm" of the start tap (coach messages learn the usual time); missing in older logs
  distanceKm: number
  rpe: number
  avgHr?: number
  readiness?: Readiness
  pain?: BodyZone[]
  stage?: number // run-walk stage of this run
  easy?: true // an intervals session run as an easy run (first block, 80/20, 48 h from legs, comeback, pain): never tunes intervals
}

export type Log = StrengthLog | RunLog

export interface WeekOverride {
  assign: Partial<Record<SessionId, number | null>>
  note: string
  seen: boolean
  setup?: EquipmentSetup // legacy travel week (dumbbells only for that week): still read, no longer set
  edits?: Partial<Record<SessionId, SessionEdit>> // v1.8 beta 6: "Edit", "Just this session" (engine/edits.ts). Optional
}

export interface AppState {
  version: 1
  profile: Profile | null
  logs: Log[]
  weeks: Record<number, WeekOverride>
  skipped: Record<string, true>
  connections?: { health: boolean; garmin: boolean; strava: boolean } // legacy: no integration ships yet; kept so old saves and backups load
  metrics?: TrackedMetric[] // the member's own progress metrics
  entries?: MetricEntry[] // manual results (race times, PRs, custom)
  dismissed?: Record<string, true> // cards the member closed (weekly recap...)
  unitsNote?: true // v1.8 beta 10: an old save was given lb loads or miles (engine/units.ts migrateUnits): Today shows one notice until dismissed['units-note']
  reminders?: Reminders
  /** How a strength session shows (founder Dec 16, 2026): 'focus' one set at a time full screen, 'list' the whole
   *  workout on one screen. Asked at the first session; the top right button switches and keeps the choice. */
  sessionView?: 'focus' | 'list'
  lastBackup?: string // ISO date of the last saved backup file
  nutrition?: NutritionData // v1.7: the calorie and protein target (engine/fuel.ts). Old saves without it load unchanged
  nudge?: NudgeState // v1.8: coach messages, the local usage log (engine/nudge.ts). Every field optional; old saves load unchanged
  paywall?: PaywallLog // v1.8: when the paywall showed and was skipped (screens/Paywall.tsx). Optional; old saves load unchanged
  drafts?: Record<string, import('./draft').SessionDraft> // v1.8 beta 6: sessions left half done, by session key (engine/draft.ts). Optional
  startSeen?: string[] // v1.8 beta 6: exercise ids whose starting-point note she has seen (Workout.tsx). Optional
}

/** The paywall's own log (v1.8, docs/paywall.md). Dates are ISO days. No purchase or body data: access lives in billing.ts. */
export interface PaywallLog {
  first?: string // first time it showed
  shown?: string // last day it showed: at most once a day at app open
  views?: number
  plans?: number // times the plans step opened
  skips?: number // "Continue free for now"
  lastSkip?: string
  tries?: number // "Start my plan" taps while billing is not live (the stub): purchase intent, the member goes on to the plan
}

/** Coach messages (v1.4 "reminders": same key and shape, so old saves load unchanged). engine/nudge.ts coachSettings()
 *  reads it with defaults and migrates a save without `timing`. */
export interface Reminders {
  on: boolean
  hour: number; minute: number // the fixed time, 7:00 to 21:00
  weekly: boolean // Sunday recap
  timing?: 'smart' | 'fixed' // v1.8; missing in older saves
  checkins?: boolean // v1.8, opt-in: nutrition check-in reminder
}

export type MetricKind = 'lift' | 'total' | 'race' | 'z2pace' | 'custom'
export interface TrackedMetric {
  id: string
  kind: MetricKind
  label: string
  exId?: string // lift
  measure?: 'e1rm' | 'top' // lift
  parts?: string[] // total: ids of other metrics in kg
  distanceKm?: number // race
  unit?: 'kg' | 'reps' | 'time' | 'km' | 'other' // custom
  linkEx?: string // custom: the exercise it measures, so a focus can train it
  better?: 'up' | 'down'
  goal?: number // Progress "Your goals": the member's goal, in the metric's units (unset: the automatic one, engine/goals.ts)
}
export interface MetricEntry { id: string; metricId: string; date: string; value: number }
