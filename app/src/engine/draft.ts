// v1.8 beta 6 (founder R1): a session left half done is kept as a draft, a done session can be reopened or removed.
// Logs drive the whole plan (loads, progression, deloads, the week, coach messages), so removing one is enough: every
// screen re-reads the logs. Drafts live on this phone only, in AppState.drafts, one per session key.
import { fatigue, FATIGUE_THRESHOLD } from './coach'
import type { AppState, BodyZone, Log, PlannedExercise, PlannedSession, Readiness, RunLog, StrengthLog } from './types'
import type { LoadGrid } from './units'

export interface DraftRow { w: number | null; r: number; done: boolean }
/** What a reopened log keeps: its day, its start and its check-in. A draft without it is a session not logged yet. */
export interface DraftBase { date: string; start?: string; readiness?: Readiness; pain?: BodyZone[] }

export interface StrengthDraft {
  kind: 'strength'
  key: string; week: number; sessionId: PlannedSession['id']
  saved: string // ISO day of the last save
  elapsedSec: number // time on the clock so far
  start?: string // local "HH:mm" of the first start tap
  items: { pe: PlannedExercise; rows: DraftRow[]; rpe: number | null }[]
  readiness?: Readiness // the check-in before the first start
  base?: DraftBase // set when a done session is reopened: the log it replaces
}

export interface RunDraft {
  kind: 'run'
  key: string; week: number; sessionId: PlannedSession['id']
  saved: string
  mode: 'live' | 'log'
  elapsedSec: number; idx: number; stepSec: number // the guided run: time so far, the step, time in the step
  dist: number | null; mins: number | null; hr: number | null; rpe: number
  start?: string
  readiness?: Readiness
  base?: DraftBase
}

export type SessionDraft = StrengthDraft | RunDraft

/** A draft older than this is dropped at the next save: the plan has moved on. */
export const DRAFT_DAYS = 14

const dayGap = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000)

/** Store a draft (one per session key) and drop the stale ones. */
export function putDraft(s: AppState, dr: SessionDraft): AppState {
  const keep = Object.fromEntries(Object.entries(s.drafts ?? {}).filter(([k, v]) => k !== dr.key && dayGap(v.saved, dr.saved) <= DRAFT_DAYS))
  return { ...s, drafts: { ...keep, [dr.key]: dr } }
}

export function dropDraft(s: AppState, key: string): AppState {
  if (!s.drafts?.[key]) return s
  const { [key]: _gone, ...rest } = s.drafts
  return { ...s, drafts: rest }
}

/** The draft of a session, if any. */
export const draftOf = (s: Pick<AppState, 'drafts'>, key: string): SessionDraft | null => s.drafts?.[key] ?? null

/** Sets logged in a strength draft (Today's "Resume" line). */
export const draftSets = (dr: SessionDraft): number => (dr.kind === 'strength' ? dr.items.reduce((a, x) => a + x.rows.filter((r) => r.done).length, 0) : 0)

/** A done session removed: the log goes, with its draft. Nothing else is stored from a log, so the plan, the next loads,
 *  the week and the coach messages all recompute from what is left. */
export function removeLog(s: AppState, key: string): AppState {
  const gone = s.logs.find((l) => l.key === key)
  const logs = s.logs.filter((l) => l.key !== key)
  return dropDraft({ ...s, logs, ...(gone && s.profile ? { profile: undoEarlyDeload(s.profile, logs, gone) } : {}) }, key)
}

/** An early (fatigue) deload the removed session tipped goes too: the logs left score under the threshold on the day it
 *  fired, and no session was logged in that week after it (a deload session done keeps it). Older entries (no day) stay. */
export function undoEarlyDeload(p: NonNullable<AppState['profile']>, logs: Log[], gone: Log): NonNullable<AppState['profile']> {
  const ds = p.deloads ?? []
  const keep = ds.filter((x) => !(x.at && gone.date <= x.at && fatigue(logs, x.at).score < FATIGUE_THRESHOLD && !logs.some((l) => l.week === x.w && l.date > x.at!)))
  if (keep.length === ds.length) return p
  return { ...p, deloads: keep.length ? keep : undefined }
}

const baseOf = (l: Log): DraftBase => ({ date: l.date, ...(l.start ? { start: l.start } : {}), ...(l.readiness ? { readiness: l.readiness } : {}), ...(l.pain ? { pain: l.pain } : {}) })

/** A done strength session reopened to add sets: every logged set stays done, a planned move finished early gets its
 *  sets left back (same weight and reps as her last set), the planned moves she did not log come back with their sets
 *  to do. A move swapped in during the session (not in the plan) keeps the shape of the move at its place, or of the
 *  first planned move, and only its logged sets. */
export function reopenStrength(log: StrengthLog, session: PlannedSession, today: string): StrengthDraft {
  const planned = session.exercises
  const items: StrengthDraft['items'] = log.exercises.map((e, k) => {
    const own = planned.find((x) => x.exId === e.exId)
    const pe = own ?? { ...(planned[k] ?? planned[0] ?? { sets: e.sets.length, repMin: 8, repMax: 12, rest: 90, main: false }), slot: `reopen~${e.exId}`, exId: e.exId }
    const rows: DraftRow[] = e.sets.map((x) => ({ w: x.w, r: x.r, done: true }))
    const lastSet = e.sets[e.sets.length - 1]
    for (let j = rows.length; own && lastSet && j < own.sets; j++) rows.push({ w: lastSet.w || null, r: lastSet.r, done: false })
    return { pe, rows, rpe: e.rpe }
  })
  for (const pe of planned) if (!log.exercises.some((e) => e.exId === pe.exId)) items.push({ pe, rows: Array.from({ length: pe.sets }, () => ({ w: null, r: pe.repMin, done: false })), rpe: null })
  return { kind: 'strength', key: log.key, week: log.week, sessionId: log.sessionId, saved: today, elapsedSec: log.durationSec, ...(log.start ? { start: log.start } : {}), items, base: baseOf(log) }
}

/** A done run reopened: the log form, filled with what she saved. */
export function reopenRun(log: RunLog, today: string): RunDraft {
  return { kind: 'run', key: log.key, week: log.week, sessionId: log.sessionId, saved: today, mode: 'log', elapsedSec: log.durationSec, idx: 0, stepSec: 0,
    dist: log.distanceKm, mins: Math.max(1, Math.round(log.durationSec / 60)), hr: log.avgHr ?? null, rpe: log.rpe, ...(log.start ? { start: log.start } : {}), base: baseOf(log) }
}

/** The log a strength draft finishes into: done sets only, the moves with no set left out. A reopened log keeps its day. */
export function strengthLogOf(dr: Pick<StrengthDraft, 'key' | 'week' | 'sessionId' | 'items' | 'base' | 'start' | 'readiness'>, durationSec: number, today: string): StrengthLog {
  const b = dr.base, readiness = dr.readiness
  return {
    type: 'strength', key: dr.key, week: dr.week, sessionId: dr.sessionId, date: b?.date ?? today,
    ...((b?.readiness ?? readiness) ? { readiness: b?.readiness ?? readiness } : {}), ...(b?.pain ? { pain: b.pain } : {}),
    durationSec, ...((b?.start ?? dr.start) ? { start: b?.start ?? dr.start } : {}),
    exercises: dr.items.filter((x) => x.rows.some((r) => r.done)).map((x) => ({ exId: x.pe.exId, rpe: x.rpe ?? 8, sets: x.rows.filter((r) => r.done).map((r) => ({ w: r.w ?? 0, r: r.r, done: true })) })),
  }
}

// ---------- The starting point (founder R3): the first set of a move with no weight yet ----------

/** The one word after the first set, from the reps left she taps (RPE as the effort question stores it):
 *  5 or more left is up, 3 or 4 is keep (the target), 2 or fewer is down. Never the red. */
export type StartWord = 'up' | 'keep' | 'down'
export const startWord = (rpe: number): StartWord => (rpe <= 5 ? 'up' : rpe <= 7 ? 'keep' : 'down')

/** The next sets' weight after that word: one step up or down, never under one step. */
export function startNext(w: number, word: StartWord, step: number, g?: LoadGrid): number {
  // lb (engine/units.ts gridOf): one step on her lb grid, as exact kg
  if (g?.u === 'lb') return word === 'up' ? g.add(w) : word === 'down' ? g.round(w - g.inc) : w
  const n = word === 'up' ? w + step : word === 'down' ? w - step : w
  return Math.max(step, +n.toFixed(2))
}
