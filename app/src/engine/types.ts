import type { EquipmentSetup } from '../data/exercises'

export type Mode = 'strength' | 'hybrid'
export type Experience = 'beginner' | 'intermediate' | 'advanced'
export type SessionId = 'lower' | 'lower_b' | 'upper' | 'upper_b' | 'full_a' | 'full_b' | 'easy' | 'intervals' | 'long'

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
}

/** Heart-rate inputs. The best available method is picked automatically. */
export interface HrSetup { age?: number; max?: number; rest?: number; lthr?: number }

export type Readiness = 'ready' | 'tired' | 'sore'

export interface PlannedExercise {
  slot: string
  exId: string
  sets: number
  repMin: number
  repMax: number
  rest: number
  main: boolean
  hold?: boolean // readiness: no load increase today
}

export interface RunStep {
  label: string
  kind: 'warmup' | 'run' | 'recover' | 'cooldown'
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
  exercises: ExerciseLog[]
}

export interface RunLog {
  type: 'run'
  key: string
  week: number
  sessionId: SessionId
  date: string
  durationSec: number
  distanceKm: number
  rpe: number
  avgHr?: number
}

export type Log = StrengthLog | RunLog

export interface WeekOverride {
  assign: Partial<Record<SessionId, number | null>>
  note: string
  seen: boolean
}

export interface AppState {
  version: 1
  profile: Profile | null
  logs: Log[]
  weeks: Record<number, WeekOverride>
  skipped: Record<string, true>
  connections: { health: boolean; garmin: boolean; strava: boolean }
  metrics?: TrackedMetric[] // the member's own progress metrics
  entries?: MetricEntry[] // manual results (race times, PRs, custom)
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
  better?: 'up' | 'down'
}
export interface MetricEntry { id: string; metricId: string; date: string; value: number }
