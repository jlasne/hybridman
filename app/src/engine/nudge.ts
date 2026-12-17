// Coach messages: smart local notifications (spec: notif/spec.md, v1.7).
// Pure engine: no Capacitor import, no Date.now(), no Math.random() in this file. Everything that changes comes in as
// arguments, so the same state, `now` and options give the same list (spec 4, "Deterministic"). One known gap: plan.ts
// `weekPlan` has no `today` parameter yet, so its comeback ramp (session minutes in the copy) still reads the phone clock.
// This file already passes the day; the gap closes when plan.ts accepts it (engine-notes.md, wiring step).
//
// Two jobs, in the founder's words: (1) learn WHEN this member uses the app (app opens and session starts, per weekday,
// then day type, then all days, recency weighted; the time of the last visit for brand-new members), and (2) pick at most
// one message a day from what HIS USAGE says (sessions logged or not, opens without training, lapses, comebacks,
// milestones, week progress, race and target dates, check-ins). 7:00 to 21:00 only, rest days quiet, training data only.
import { isOff } from './away'
import { addDays, DAY_LONG, iso, lc, mondayOf, parseIso, weekday, weekIndexOf } from './dates'
import { blockNum, blockWeek, deloadWeek, earlyDeload, firstIso, firstMove, firstPending, firstRoll, racePhase, reconcile, sessionsFor, weekPlan as weekPlanRaw } from './plan'
import { activePain, comeback, daysBetween, exName, fatigue, FATIGUE_THRESHOLD, raceLabelOf, recurringPain, walkStage } from './coach'
import { anchorOf, countdown } from './target'
import { guideSteps, needsSetup, upcomingSessions } from './guide'
import { checkInDueDate, checkInStatus, fuelTarget } from './fuel'
import { NUDGE_DECK } from './nudgeCopy'
import type { AppState, Log, PlannedSession, Profile, RaceKind, Reminders, TargetKind, WeekOverride } from './types'

// ---------- Constants (spec 10.1): tune here, in one place ----------
export const NUDGE = {
  HORIZON_DAYS: 14, LEAD_MIN: 45, LATE_MIN: 30, QUIET_START: 7 * 60, QUIET_END: 21 * 60, EVENING: 19 * 60, RACE_MORNING: 7 * 60,
  RACE_EVE_AFTER_MIN: 60, EVENING_TRAINER: 17 * 60 + 30, DAY_START: 4 * 60,
  RECENT_DAY_MIN: 120, RECENT_EVENING_MIN: 60, PROMPT_WINDOW_MIN: 120, CONFIRM_MIN: 60,
  HABIT_HALF_LIFE: 14, WEEKDAY_MIN: 3, WEEKDAY_DAYS: 42, TYPE_MIN: 4, ALL_MIN: 4, TYPE_DAYS: 28, LAST_DAYS: 42, OPENS_DAYS: 42,
  OPENS_KEEP: 60, STARTS_KEEP: 40, LEGACY_OPENS: 4,
  FRESH_DAYS: 14, RECOVER_HALF_LIFE: 15, W_TAP: 0.2, JITTER: 0.05, PRIOR_N: 6,
  SENT_KEEP: 60, LAPSE_MIN_DAYS: 3, LAPSE_SESSION_DAYS: 2, FINAL_COOLDOWN: 60, LADDER_SHORT_MIN: 60,
  FORMED_WEEKS: 6, FORMED_RATE: 0.75, FORMED_STARTS: 8, FORMED_REVERT: 0.5,
  BACKOFF_DAYS: 10, BACKOFF_UNTAPPED: 3, PLAN_FIT_DAYS: 14, PLAN_FIT_COOLDOWN: 42, SAFETY_COOLDOWN: 7,
  COUNTDOWN_RACE: [56, 28], COUNTDOWN_TARGET: [28, 7], COUNTDOWN_SLIDE: 2, MILESTONES: [10, 25, 50, 100],
  GUIDE_MAX: 2, GUIDE_GAP: 2, FIRST_MAX: 2, FIRST_DAYS: 7, COMEBACK_MAX: 2, FUEL_MAX: 2, FUEL_GAP: 4, FUEL_WINDOW: 7,
  TITLE_MAX: 40, BODY_MAX: 110,
  // added after review (review-timing.md, review-usage.md, review-copy.md)
  WEEKDAY_W: 1.0, TYPE_W: 1.5, // a tier also needs this much recency weight, not just a count (T5)
  SPLIT_GAP_MIN: 240, SPLIT_SHARE: 0.3, SPLIT_RECENT_DAYS: 3, // two habits 4 h apart, each 30%+: follow the last 3 days (T6)
  SEEN_KEEP: 14, CLOCK_SKEW_DAYS: 1, // dates with a prompted open but no sample (T4); a stamp 1+ day ahead is a clock error (T2)
  BACKOFF_OPEN_DAYS: 3, // back-off is for the member who opens: 3+ open days in the last 10 (U2)
  LADDER_COOLDOWN: 14, // ladder step 1 once per 14 days (U5)
  PLAN_FIT_LONG_DAYS: 28, PLAN_FIT_RATE: 0.5, PLAN_FIT_LONG_MIN: 8, // plan fit also at 50% or less of planned over 28 days (U5)
  AWAY_DAYS: 3, LOGS_TARGET: 4, RECENT_WORK: 3, // "Welcome back" only after 3 days away (U3); counts in copy need 4 logs (C1)
} as const

// ---------- Types ----------
export type Situation =
  | 'checkin_safety' | 'race_day' | 'race_eve' | 'ladder_lighter' | 'ladder_fresh' | 'ladder_final' | 'ladder_final_new'
  | 'setup_guide' | 'first_session' | 'race_after' | 'week_race' | 'week_taper' | 'week_deload' | 'week_block'
  | 'countdown_session' | 'countdown_week' | 'countdown' | 'target_countdown' | 'target_day' | 'session_comeback'
  | 'plan_fit' | 'week_close_some' | 'week_close_none' | 'missed_session' | 'session_milestone' | 'session_strength'
  | 'session_easy' | 'session_intervals' | 'session_stations' | 'session_walk' | 'week_done' | 'week_ahead' | 'session_eve' | 'checkin_nutrition'

export type Channel = 'training' | 'checkins'
export type Slots = Partial<Record<string, string>>
export interface Template { situation: Situation; id: string; title: string; body: string; slots: string[]; gate?: string[] }
export type Tier = 'weekday' | 'daytype' | 'all' | 'last'
/** split: the tier holds two habits far apart and no recent sample says which one is current (T6). */
export interface HabitTime { min: number; tier: Tier; n: number; why: string; split?: boolean }
/** How a message's time was found (spec 2.4). */
export type Slot = 'start' | 'late' | 'open' | 'evening' | 'race' | 'raceEve'

/** Coach messages settings. Same key and shape as the v1.4 reminders, so old saves load unchanged (spec 9). */
export interface CoachReminders extends Reminders {
  timing?: 'smart' | 'fixed' // v1.7; missing in older saves (coachSettings migrates)
  checkins?: boolean // v1.7, opt-in: nutrition check-in reminder
}

export interface ScheduledNudge {
  id: number
  at: number // epoch ms: when Android posts it
  day: string // local ISO date it belongs to (cap, keys, display)
  targetStart?: string // local "HH:mm": the start habit it aimed at (2.2)
  targetOpen?: string // local "HH:mm": the open habit of its day (2.2)
  slot?: Slot // how its time was found; missing in entries stored before the review fixes
  sit: Situation
  tpl: string // template id, "session_easy.3"
  key?: string // de-duplication key, "safety:3:lower"
  o?: true // diagnostic: an open in the 120 min after it
}
export interface SentNudge extends ScheduledNudge {
  ok: boolean // confirmed: tapped, seen in the shade, or 60 min past its time (5.4)
  r: 0 | 1 // tapped
}
export interface NudgeStat { n: number; r: number; o: number; last: string } // confirmed deliveries, taps, opens after, ISO date of the last delivery

/** AppState.nudge. Every field optional, so any older save (or none) loads: read it through nudgeState(). */
export interface NudgeState {
  v?: 1 // first-run flag: the v1.4 clean-up ran
  opens?: string[] // earliest open at or after 4:00 of each date, "YYYY-MM-DDTHH:mm", 42 days and 60 entries kept; prompted opens stored at the corrected time
  starts?: string[] // earliest session start of each date (start tap), same format, 40 kept; prompted starts stored at the corrected time
  lastOpen?: string // the latest open, any time of day (0:00 to 3:59 counts for the date before)
  lastVisit?: string // the latest open at or after 4:00 that no message prompted: "the time of the last visit" (T10)
  seen?: string[] // ISO dates whose first open answered a message and left no sample: no later open of that date is a sample (T4)
  sched?: ScheduledNudge[] // what the last rebuild handed to Android
  sent?: SentNudge[] // past entries, oldest first, 60 kept
  stats?: Record<string, NudgeStat> // per template id; ids that left the deck are removed
  finalAt?: string // ISO date of the last ladder_final: once per 60 days, written by recordDeliveries
  formed?: string // ISO date the habit counted as formed (3.5); unset when it reverts
}

/** The AppState fields this module reads. AppState gains `nudge`, Reminders gains `timing` and `checkins`, and logs gain an
 *  optional `start` ("HH:mm" of the start tap) in the wiring step; until then this type adds them without touching types.ts. */
export type NudgeAppState = AppState & { reminders?: CoachReminders; nudge?: NudgeState }

export interface PlanOpts {
  permission?: boolean // POST_NOTIFICATIONS granted. Default true (the native layer checks first)
  muted?: ReadonlySet<Channel> // channels the member muted in phone settings (importance 0)
  deck?: Template[] // default NUDGE_DECK
}
export interface Nudge {
  id: number; at: number; day: string; targetStart?: string; targetOpen?: string; situation: Situation; tpl: string
  title: string; body: string; channel: Channel; key?: string; slot: Slot
  why: string // the 8.4 line, for the tap toast (carried in the notification's extra)
}

// ---------- Small helpers ----------
const pad = (x: number) => String(x).padStart(2, '0')
/** Local "YYYY-MM-DDTHH:mm" of a Date. */
export const localStamp = (d: Date) => `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
const stampMin = (s: string) => Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16))
const stampDate = (s: string) => s.slice(0, 10)
/** The 4:00 day of a local stamp: 0:00 to 3:59 counts for the date before (spec 2.1). */
export const dayOf = (s: string) => (stampMin(s) < NUDGE.DAY_START ? iso(addDays(parseIso(stampDate(s)), -1)) : stampDate(s))
const stampMs = (s: string) => { const d = parseIso(stampDate(s)); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), Number(s.slice(11, 13)), Number(s.slice(14, 16))).getTime() }
/** Epoch ms of a wall-clock time on a local date: the local constructor keeps 17:15 at 17:15 across daylight saving (2.6). */
const atMs = (dayIso: string, min: number) => { const d = parseIso(dayIso); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(min / 60), min % 60).getTime() }
/** "17:15", "8:00": the app's 24-hour display style. */
export const clock = (min: number) => `${Math.floor(min / 60)}:${pad(min % 60)}`
const hhmm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`
const hhmmMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5))
const plus = (dayIso: string, n: number) => iso(addDays(parseIso(dayIso), n))
const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`
const cap1 = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const round5 = (m: number) => Math.round(m / 5) * 5
const clampMin = (m: number) => Math.min(NUDGE.QUIET_END, Math.max(NUDGE.QUIET_START, round5(m)))
const isWeekend = (wd: number) => wd >= 5
const MS_MIN = 60000

/** nudgeId(day) = yyyymmdd * 100 + 10: one id per delivery day, under 2^31 until 2099 (spec 4). */
export const nudgeId = (dayIso: string) => Number(dayIso.replace(/-/g, '')) * 100 + 10
/** Our ids among delivered notifications: support replies share the shade. */
export const isNudgeId = (id: number) => id >= 2e9 && id % 100 >= 10 && id % 100 <= 19
/** v1.4 reminder ids (yyyymmdd mod 1e8 * 10 + k): cancelled once, at the first rebuild after the update. */
export const isLegacyReminderId = (id: number) => id >= 2e8 && id < 1e9
/** The ids a rebuild cancels, whatever their state: yesterday to today + 15 (spec 4, "Rebuild cancels a fixed id range"). */
export function nudgeIdRange(now: Date): number[] {
  const t = iso(now)
  return Array.from({ length: NUDGE.HORIZON_DAYS + 3 }, (_, k) => nudgeId(plus(t, k - 1)))
}

export const CHECKIN_SITS: ReadonlySet<Situation> = new Set<Situation>(['checkin_safety', 'checkin_nutrition'])
export const channelOf = (sit: Situation): Channel => (CHECKIN_SITS.has(sit) ? 'checkins' : 'training')
const RACE_SITS: ReadonlySet<Situation> = new Set<Situation>(['race_day', 'race_eve', 'race_after'])
const LADDER_SITS: ReadonlySet<Situation> = new Set<Situation>(['ladder_lighter', 'ladder_fresh', 'ladder_final', 'ladder_final_new'])

/** Weekly plan with the optional `today` the spec asks for (3.1). Extra arguments are ignored by JavaScript until plan.ts
 *  accepts it, so this call is already right once the plan code adds the parameter. */
const weekPlan = (p: Profile, w: number, ov: WeekOverride | undefined, logs: Log[], today?: Date): PlannedSession[] =>
  (weekPlanRaw as (p: Profile, w: number, ov: WeekOverride | undefined, logs: Log[], today?: Date) => PlannedSession[])(p, w, ov, logs, today)

const logStart = (l: Log) => (l as Log & { start?: string }).start

// ---------- Settings and migration (spec 9) ----------
export const DEFAULT_COACH: Required<CoachReminders> = { on: false, hour: 8, minute: 0, weekly: true, timing: 'smart', checkins: false }

/** Defaults and the v1.4 migration: smart when the time was the 8:00 default or before 7:00, else fixed (the member chose it). */
export function coachSettings(r: CoachReminders | undefined): Required<CoachReminders> {
  if (!r) return { ...DEFAULT_COACH }
  const min = r.hour * 60 + r.minute
  const timing = r.timing ?? (min === 8 * 60 || min < NUDGE.QUIET_START ? 'smart' : 'fixed')
  // the fixed time lives in the 7:00 to 21:00 window
  const fixed = Math.min(NUDGE.QUIET_END, Math.max(NUDGE.QUIET_START, min))
  return { on: r.on, hour: Math.floor(fixed / 60), minute: fixed % 60, weekly: r.weekly ?? true, timing, checkins: r.checkins ?? false }
}

/** A full NudgeState from whatever the save holds. */
export function nudgeState(n: NudgeState | undefined): Required<Pick<NudgeState, 'opens' | 'starts' | 'sched' | 'sent' | 'stats'>> & NudgeState {
  return { ...n, opens: n?.opens ?? [], starts: n?.starts ?? [], sched: n?.sched ?? [], sent: n?.sent ?? [], stats: n?.stats ?? {} }
}

// ---------- Usage log: reducers (spec 2.1, 2.2, 5.4) ----------
/** Situations about a later day: a start the same evening does not answer them (T7). */
const ABOUT_LATER: ReadonlySet<Situation> = new Set<Situation>(['session_eve', 'race_eve', 'week_done', 'week_ahead', 'countdown_week', 'target_countdown'])
const HABIT_SLOTS: ReadonlySet<Slot> = new Set<Slot>(['start', 'late', 'open'])
/** Local minutes of a message on the open's own date, else null (the 120 min window can cross 4:00 only in theory). */
const msgMinOn = (e: ScheduledNudge, date: string): number | null => { const d = new Date(e.at); return iso(d) === date ? d.getHours() * 60 + d.getMinutes() : null }

/** The delivered message an event at `ms` answers: within 120 min after its time (sent, or still in sched), the latest
 *  one that passes `fits`. */
function promptedBy(n: NudgeState, ms: number, fits: (e: ScheduledNudge) => boolean): ScheduledNudge | null {
  const all: ScheduledNudge[] = [...(n.sent ?? []), ...(n.sched ?? [])]
  let best: ScheduledNudge | null = null
  for (const e of all) {
    if (e.at > ms || ms - e.at > NUDGE.PROMPT_WINDOW_MIN * MS_MIN) continue
    if (!fits(e)) continue
    if (!best || e.at > best.at) best = e
  }
  return best
}

/** One sample per date: keeps the earliest of the date, drops samples older than `days` and keeps at most `keep`.
 *  A sample more than `days` after the newest one skips the age cut, so one future-dated stamp (wrong phone clock)
 *  cannot wipe the history. dropLater (the reducers): samples dated after the new one came from such a clock and go (T2). */
function addSample(list: string[], sample: string, days: number, keep: number, dropLater = false): string[] {
  const d = stampDate(sample)
  const cur = list.find((x) => stampDate(x) === d)
  const next = cur && cur <= sample ? list : [...list.filter((x) => stampDate(x) !== d), sample]
  const newest = list.map(stampDate).filter((x) => x < d).sort().pop()
  const jump = !!newest && daysBetween(newest, d) > days
  return next.filter((x) => (!dropLater || stampDate(x) <= d) && (jump || daysBetween(stampDate(x), d) <= days)).sort().slice(-keep)
}

/** The later of two stamps, except that a stored stamp 1+ day ahead of the new one is a clock error and is replaced (T2). */
const latestStamp = (cur: string | undefined, at: string) =>
  !cur || at > cur || daysBetween(stampDate(at), stampDate(cur)) > NUDGE.CLOCK_SKEW_DAYS ? at : cur

/** An app open (cold launch or resume) at local stamp `at`. Updates lastOpen; stores the earliest open of its 4:00 day.
 *  An open in the 120 min after a delivered message answers it, so it is corrected and never pulls a habit earlier (2.2):
 *  - after a message that invites a visit (open slot): the later of the open and the habit it aimed at, or of the open
 *    and the message's own time when it had no target (clamped or fixed time, T3);
 *  - after any other message: the later of the open and its open target, only when that target is at or after the
 *    message (T8). Otherwise no sample, and the date is marked seen so a later open of it cannot become the sample (T4). */
export function recordOpen(n0: NudgeState | undefined, at: string): NudgeState {
  const n = nudgeState(n0)
  const lastOpen = latestStamp(n.lastOpen, at)
  const min = stampMin(at)
  if (min < NUDGE.DAY_START) return { ...n, lastOpen } // night use: no habit sample, no send time
  const date = stampDate(at)
  const pr = promptedBy(n, stampMs(at), () => true)
  let sample: string | null = at
  let sent = n.sent, sched = n.sched, seen = n.seen
  if (pr) {
    const mm = msgMinOn(pr, date)
    const target = pr.targetOpen ? hhmmMin(pr.targetOpen) : null
    let floor: number | null
    if (pr.slot === 'open') floor = target ?? mm ?? min
    else if (pr.slot) floor = target != null && mm != null && target >= mm ? target : null
    else floor = target // stored before the review fixes: the old rule
    sample = floor == null ? null : `${date}T${hhmm(Math.max(min, floor))}`
    const mark = <T extends ScheduledNudge>(e: T): T => (e.id === pr.id && e.at === pr.at ? { ...e, o: true } : e)
    sent = sent.map(mark); sched = sched.map(mark)
  }
  const isSeen = (seen ?? []).includes(date)
  if (!sample && !n.opens.some((x) => stampDate(x) === date) && !isSeen) seen = [...(seen ?? []), date].sort().slice(-NUDGE.SEEN_KEEP)
  seen = seen?.filter((x) => x <= date)
  const skewed = (x?: string) => !!x && daysBetween(date, stampDate(x)) > NUDGE.CLOCK_SKEW_DAYS
  const lastVisit = pr ? (skewed(n.lastVisit) ? undefined : n.lastVisit) : latestStamp(n.lastVisit, at)
  const opens = sample && !isSeen ? addSample(n.opens, sample, NUDGE.OPENS_DAYS, NUDGE.OPENS_KEEP, true) : n.opens.filter((x) => stampDate(x) <= date)
  return { ...n, lastOpen, lastVisit, sent, sched, seen, opens }
}

/** A session start tap (Workout `started`, RunSession `startAt`) at local stamp `at`. A start in the 120 min after a
 *  training message about that same day (start, late or open slot; never a note about tomorrow, T7) is stored as the
 *  later of the start and the habit it aimed at, or of the start and the message's own time when it had no target (T3). */
export function recordSessionStart(n0: NudgeState | undefined, at: string): NudgeState {
  const n = nudgeState(n0)
  if (stampMin(at) < NUDGE.DAY_START) return n
  return { ...n, starts: addSample(n.starts, correctedStart(n, at), NUDGE.OPENS_DAYS, NUDGE.STARTS_KEEP, true) }
}

function correctedStart(n: NudgeState, at: string): string {
  const date = stampDate(at)
  const pr = promptedBy(n, stampMs(at), (e) => channelOf(e.sit) === 'training' && e.day === dayOf(at) &&
    (e.slot ? HABIT_SLOTS.has(e.slot) : !ABOUT_LATER.has(e.sit)))
  if (!pr) return at
  const floor = pr.targetStart ? hhmmMin(pr.targetStart) : msgMinOn(pr, date)
  return floor == null ? at : `${date}T${hhmm(Math.max(stampMin(at), floor))}`
}
/** Moves every entry of sched whose time passed into sent and confirms entries (shown: our ids still in the shade).
 *  Only confirmed entries update stats; unconfirmed ones still count for the cap and keys. Writes finalAt. Idempotent. */
export function recordDeliveries(n0: NudgeState | undefined, nowMs: number, shown: number[] = []): NudgeState {
  const n = nudgeState(n0)
  const stats = { ...n.stats }
  let finalAt = n.finalAt
  const confirm = (e: SentNudge): SentNudge => {
    if (e.ok || !(shown.includes(e.id) || nowMs >= e.at + NUDGE.CONFIRM_MIN * MS_MIN)) return e
    const st = stats[e.tpl] ?? { n: 0, r: 0, o: 0, last: e.day }
    stats[e.tpl] = { n: st.n + 1, r: st.r, o: st.o + (e.o ? 1 : 0), last: e.day > st.last ? e.day : st.last }
    return { ...e, ok: true }
  }
  const moved = n.sched.filter((e) => e.at <= nowMs)
  const known = new Set(n.sent.map((e) => `${e.id}|${e.at}`))
  const sent = [...n.sent, ...moved.filter((e) => !known.has(`${e.id}|${e.at}`)).map((e): SentNudge => ({ ...e, ok: false, r: 0 }))].map(confirm)
  for (const e of moved) if (e.sit === 'ladder_final' || e.sit === 'ladder_final_new') finalAt = !finalAt || e.day > finalAt ? e.day : finalAt
  return { ...n, stats, finalAt, sched: n.sched.filter((e) => e.at > nowMs), sent: sent.sort((a, b) => a.at - b.at).slice(-NUDGE.SENT_KEEP) }
}

/** A tap (localNotificationActionPerformed). Looks in sent, then sched (a warm tap arrives before the resume): reward 1 once,
 *  and a tap confirms the delivery. Idempotent; unknown ids are ignored. */
export function recordTap(n0: NudgeState | undefined, id: number, nowMs: number): NudgeState {
  const n = nudgeState(n0)
  let sent = n.sent, sched = n.sched
  let idx = -1
  for (let i = sent.length - 1; i >= 0; i--) if (sent[i].id === id) { idx = i; break }
  if (idx < 0) {
    const e = sched.find((x) => x.id === id && x.at <= nowMs)
    if (!e) return n
    sched = sched.filter((x) => x !== e)
    sent = [...sent, { ...e, ok: false, r: 0 } as SentNudge].sort((a, b) => a.at - b.at)
    idx = sent.findIndex((x) => x.id === e.id && x.at === e.at)
  }
  const e = sent[idx]
  if (e.r === 1) return n
  const st = n.stats[e.tpl] ?? { n: 0, r: 0, o: 0, last: e.day }
  const stats = { ...n.stats, [e.tpl]: { n: st.n + (e.ok ? 0 : 1), r: st.r + 1, o: st.o + (!e.ok && e.o ? 1 : 0), last: e.day > st.last ? e.day : st.last } }
  sent = sent.map((x, i) => (i === idx ? { ...x, ok: true, r: 1 as const } : x))
  return { ...n, sent: sent.slice(-NUDGE.SENT_KEEP), sched, stats }
}

/** The `nudgeSched` store action: moves past entries of the old list into sent (unconfirmed), then replaces the list. */
export function applySched(n0: NudgeState | undefined, sched: ScheduledNudge[], nowMs: number, formed?: string): NudgeState {
  const n = pruneStats(recordDeliveries(n0, nowMs, []))
  return { ...n, v: 1, sched: sched.filter((e) => e.at > nowMs), formed }
}

/** Backup restore (`replace`): sched emptied, lastOpen now. Opens, starts, sent and stats are kept. */
export const onRestore = (n0: NudgeState | undefined, at: string): NudgeState => ({ ...nudgeState(n0), sched: [], lastOpen: at })

/** Removes stats of template ids that left the deck. */
export function pruneStats(n0: NudgeState | undefined, deck: Template[] = NUDGE_DECK): NudgeState {
  const n = nudgeState(n0)
  const ids = new Set(deck.map((t) => t.id))
  return { ...n, stats: Object.fromEntries(Object.entries(n.stats).filter(([k]) => ids.has(k))) }
}

/** What a planned message becomes in the store. */
export const toScheduled = (x: Nudge): ScheduledNudge => ({
  id: x.id, at: x.at, day: x.day, sit: x.situation, tpl: x.tpl, slot: x.slot,
  ...(x.targetStart ? { targetStart: x.targetStart } : {}), ...(x.targetOpen ? { targetOpen: x.targetOpen } : {}), ...(x.key ? { key: x.key } : {}),
})

// ---------- Habit time (spec 2.3) ----------
/** One sample per day: the earliest open at or after 4:00 (already corrected for prompted opens). */
export const openSamples = (n: NudgeState | undefined): string[] => [...(n?.opens ?? [])]

/** One sample per day: the first session start. Starts recorded at the start tap first; a log's own `start` fills a date
 *  with none, corrected for prompted starts with the same rule (2.2). */
export function trainSamples(n0: NudgeState | undefined, logs: Log[]): string[] {
  const n = nudgeState(n0)
  let out = [...n.starts]
  const byDate = [...logs].filter((l) => logStart(l)).sort((a, b) => (a.date + logStart(a)).localeCompare(b.date + logStart(b)))
  for (const l of byDate) {
    if (out.some((x) => stampDate(x) === l.date)) continue
    out = addSample(out, correctedStart(n, `${l.date}T${logStart(l)}`), NUDGE.OPENS_DAYS, NUDGE.STARTS_KEEP)
  }
  return out.sort()
}

const TIER_WHY: Record<Tier, (wd: number) => string> = {
  weekday: (wd) => `on ${DAY_LONG[wd]}s`, daytype: (wd) => (isWeekend(wd) ? 'on weekends' : 'on weekdays'), all: () => 'most days', last: () => 'last time',
}

/** Habit time of day (minutes since midnight) for a weekday (Monday 0), from one sample per day ("YYYY-MM-DDTHH:mm").
 *  The first tier with enough data: same weekday (3 in 42 days, weight 1.0+), weekday or weekend (4 in 28, weight 1.5+),
 *  all days (4 in 28, weight 1.5+), the most recent sample (42 days; the same day type first). Each sample weighs
 *  0.5^(age/14), so a tier of stale samples gives way to fresh ones (T5); the habit is the weighted median (ties: the
 *  earlier time). Two habits 4+ h apart with 30%+ of the weight each (shift work, T6): the most recent sample of the last
 *  3 days, else the median flagged `split`. Samples dated after today are ignored (clock changes). */
export function habitTime(samples: string[], wd: number, today: string, opts: { noLast?: boolean } = {}): HabitTime | null {
  const xs = samples.map((s) => ({ s, age: daysBetween(stampDate(s), today), wd: weekday(parseIso(stampDate(s))), min: stampMin(s) })).filter((x) => x.age >= 0)
  const tiers: [Tier, typeof xs, number, number][] = [
    ['weekday', xs.filter((x) => x.wd === wd && x.age <= NUDGE.WEEKDAY_DAYS), NUDGE.WEEKDAY_MIN, NUDGE.WEEKDAY_W],
    ['daytype', xs.filter((x) => isWeekend(x.wd) === isWeekend(wd) && x.age <= NUDGE.TYPE_DAYS), NUDGE.TYPE_MIN, NUDGE.TYPE_W],
    ['all', xs.filter((x) => x.age <= NUDGE.TYPE_DAYS), NUDGE.ALL_MIN, NUDGE.TYPE_W],
  ]
  for (const [tier, set, need, needW] of tiers) {
    if (set.length < need) continue
    const ws = set.map((x) => ({ min: x.min, age: x.age, s: x.s, w: 0.5 ** (x.age / NUDGE.HABIT_HALF_LIFE) })).sort((a, b) => a.min - b.min)
    const total = ws.reduce((a, x) => a + x.w, 0)
    if (total < needW - 1e-9) continue
    const why = (m: number, extra = '') => `${clock(m)}, ${TIER_WHY[tier](wd)} (${set.length} samples${extra})`
    // split habit: the widest gap between neighbours, both sides holding 30%+ of the weight
    let run = 0, split = false
    for (let i = 0; i < ws.length - 1; i++) {
      run += ws[i].w
      if (ws[i + 1].min - ws[i].min >= NUDGE.SPLIT_GAP_MIN && run >= NUDGE.SPLIT_SHARE * total && total - run >= NUDGE.SPLIT_SHARE * total) { split = true; break }
    }
    if (split) {
      const recent = xs.filter((x) => x.age <= NUDGE.SPLIT_RECENT_DAYS).sort((a, b) => a.s.localeCompare(b.s)).pop()
      if (recent) return { min: recent.min, tier, n: set.length, why: why(recent.min, ', two usual times: the most recent') }
    }
    run = 0
    for (const x of ws) { run += x.w; if (run >= total / 2 - 1e-9) return { min: x.min, tier, n: set.length, why: why(x.min), ...(split ? { split: true } : {}) } }
  }
  if (opts.noLast) return null
  const recent = xs.filter((x) => x.age <= NUDGE.LAST_DAYS).sort((a, b) => a.s.localeCompare(b.s))
  const last = recent.filter((x) => isWeekend(x.wd) === isWeekend(wd)).pop() ?? recent.pop() // same day type first (U8)
  return last ? { min: last.min, tier: 'last', n: 1, why: `${clock(last.min)}, ${TIER_WHY.last(wd)}` } : null
}

export type StartSource = 'start' | 'open' | 'lastOpen' | 'fixed'
export interface Habit { min: number; tier: Tier | 'fixed'; src: StartSource; split?: boolean }

/** T_start(d) (2.3): session starts, every tier; then opens (never a single open); then, for members who signed up on v1.7
 *  with no start yet, the time of the last visit (the founder's rule: the latest open at or after 4:00 that no message
 *  prompted, T10); then the fixed time. A v1.4 member keeps the fixed time until 4 open samples or 1 session start exist. */
function startHabit(s: NudgeAppState, wd: number, today: string, tr: string[], op: string[]): Habit {
  const set = coachSettings(s.reminders)
  const fixed = set.hour * 60 + set.minute
  const a = habitTime(tr, wd, today)
  if (a) return { min: a.min, tier: a.tier, src: 'start', ...(a.split ? { split: true } : {}) }
  const legacy = s.profile?.signup?.v !== 3
  if (!legacy || op.length >= NUDGE.LEGACY_OPENS) {
    const b = habitTime(op, wd, today, { noLast: true })
    if (b) return { min: b.min, tier: b.tier, src: 'open', ...(b.split ? { split: true } : {}) }
  }
  if (!legacy && tr.length === 0) {
    const lv = s.nudge?.lastVisit
    const age = lv ? daysBetween(stampDate(lv), today) : -1
    if (lv && age >= 0 && age <= NUDGE.LAST_DAYS && stampMin(lv) >= NUDGE.DAY_START) return { min: stampMin(lv), tier: 'last', src: 'lastOpen' }
    const c = habitTime(op, wd, today)
    if (c) return { min: c.min, tier: 'last', src: 'lastOpen' }
  }
  return { min: fixed, tier: 'fixed', src: 'fixed' }
}

/** T_open(d): when the member tends to open the app, every tier, else the fixed time. */
function openHabit(s: NudgeAppState, wd: number, today: string, op: string[]): Habit {
  const set = coachSettings(s.reminders)
  const b = habitTime(op, wd, today)
  return b ? { min: b.min, tier: b.tier, src: 'open' } : { min: set.hour * 60 + set.minute, tier: 'fixed', src: 'fixed' }
}

export interface SendTimes {
  start: number; late: number; open: number; evening: number; race: number
  early: boolean // smart mode, start habit (from session starts, T1) before 7:45: start-slot messages move to 19:00 the evening before
  formed: boolean
  lateEarly: boolean // the late slot falls before 7:00: the member trains before we may send, so no late cue (T9)
  startHabit: Habit; openHabit: Habit
  startClamped: boolean; lateClamped: boolean; openClamped: boolean
  fixedMode: boolean
}

/** Send times for a date, in minutes (2.4). */
export function sendTimes(s: NudgeAppState, dayIso: string, today: string, formed: boolean): SendTimes {
  const set = coachSettings(s.reminders)
  const fixed = set.hour * 60 + set.minute
  const wd = weekday(parseIso(dayIso))
  const tr = trainSamples(s.nudge, s.logs), op = openSamples(s.nudge)
  const sh = startHabit(s, wd, today, tr, op), oh = openHabit(s, wd, today, op)
  if (set.timing === 'fixed') {
    return { start: fixed, late: fixed, open: fixed, evening: NUDGE.EVENING, race: NUDGE.RACE_MORNING, early: false, formed: false, lateEarly: false, startHabit: sh, openHabit: oh, startClamped: false, lateClamped: false, openClamped: false, fixedMode: true }
  }
  const lead = (h: Habit, k: number) => (h.tier === 'fixed' ? h.min : h.min + k) // no data: the fixed time, no lead (T4)
  const rs = round5(lead(sh, -NUDGE.LEAD_MIN)), rl = round5(lead(sh, NUDGE.LATE_MIN)), ro = round5(lead(oh, -NUDGE.LEAD_MIN))
  const out = (x: number) => x < NUDGE.QUIET_START || x > NUDGE.QUIET_END
  return {
    start: clampMin(rs), late: clampMin(rl), open: clampMin(ro), evening: NUDGE.EVENING, race: NUDGE.RACE_MORNING,
    // only a habit learned from session starts moves notes to the evening before: a morning app check is not a morning session (T1),
    // and a split habit with no recent sample to follow stays on the day (T6)
    early: sh.src === 'start' && !sh.split && sh.min - NUDGE.LEAD_MIN < NUDGE.QUIET_START, formed: formed && sh.src === 'start',
    lateEarly: rl < NUDGE.QUIET_START,
    startHabit: sh, openHabit: oh, startClamped: out(rs), lateClamped: out(rl), openClamped: out(ro), fixedMode: false,
  }
}

// ---------- Habit formed (3.5) ----------
function plannedAndLogged(s: NudgeAppState, today: string, days: number): { planned: number; logged: number } {
  const p = s.profile!
  let planned = 0
  const cache = new Map<number, PlannedSession[]>()
  for (let k = 1; k <= days; k++) {
    const d = plus(today, -k), w = weekIndexOf(p.startDate, parseIso(d))
    if (w < 0) continue
    if (!cache.has(w)) cache.set(w, weekPlan(p, w, s.weeks[w], s.logs, parseIso(today)))
    const wd = weekday(parseIso(d))
    planned += cache.get(w)!.filter((x) => x.day === wd).length
  }
  const from = plus(today, -days)
  const logged = s.logs.filter((l) => l.date >= from && l.date < today).length
  return { planned, logged }
}

/** Habit formed: 6+ weeks in, 75%+ of planned sessions logged over 28 days and 8+ start samples. Once formed it stays while
 *  the last 14 days hold 50%+ (hysteresis on nudge.formed). */
export function habitFormed(s: NudgeAppState, today: string): boolean {
  const p = s.profile
  if (!p || weekIndexOf(p.startDate, parseIso(today)) < NUDGE.FORMED_WEEKS) return false
  if (s.nudge?.formed) {
    const r = plannedAndLogged(s, today, 14)
    return r.planned > 0 && r.logged / r.planned >= NUDGE.FORMED_REVERT
  }
  if (trainSamples(s.nudge, s.logs).length < NUDGE.FORMED_STARTS) return false
  const r = plannedAndLogged(s, today, 28)
  return r.planned > 0 && r.logged / r.planned >= NUDGE.FORMED_RATE
}

/** The value of nudge.formed to store after a rebuild. */
export const formedFlag = (s: NudgeAppState, now: Date): string | undefined => (habitFormed(s, iso(now)) ? s.nudge?.formed ?? iso(now) : undefined)

// ---------- Copy (spec 5) ----------
export const CONTEXT_GATES: ReadonlySet<string> = new Set(['weekNote', 'partialWeek', 'lastBlock', 'earlyDeload', 'sameStage', 'logs10'])

/** Fill {slots}. null when a slot has no value. */
export function fill(text: string, slots: Slots): string | null {
  let ok = true
  const out = text.replace(/\{(\w+)\}/g, (_, k: string) => { const v = slots[k]; if (v == null || v === '') { ok = false; return '' } return v })
  // v1.8 duration style: from 1 hour, "1h15" instead of "75 min" (the templates say "{min} min")
  return ok ? out.replace(/(?<![\d:.,])(\d{2,3}) min\b/g, (x, n: string) => (+n >= 60 ? (+n % 60 ? `${Math.floor(+n / 60)}h${pad(+n % 60)}` : `${+n / 60}h`) : x)) : null // exact minutes: 62 min reads 1h02, never 1h (review L12)
}

/** FNV-1a, 32 bits: the deterministic tie-breaker. */
export function fnv1a32(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0
  return h
}

export interface TemplatePick { tpl: Template; title: string; body: string; pool: string[] }

/** 5.3: the best eligible template, or null. Eligible: gates hold, every slot has a value, title 40 and body 110 at most.
 *  Pool: context variants among the fresh ones, else the fresh ones (14+ days), else all. Score: 0.2 x tap lift over the
 *  member's own rate in this situation, minus the 15-day recovery penalty, plus a tiny hash. stats may hold provisional
 *  picks of the current plan (last only). force: only templates carrying that gate (a folded week change). */
export function pickTemplate(deck: Template[], sit: Situation, slots: Slots, ctx: ReadonlySet<string>, stats: Record<string, NudgeStat>, day: string, force?: string): TemplatePick | null {
  const eligible: { t: Template; title: string; body: string }[] = []
  for (const t of deck) {
    if (t.situation !== sit) continue
    if (!(t.gate ?? []).every((g) => ctx.has(g))) continue
    if (force && !(t.gate ?? []).includes(force)) continue
    const title = fill(t.title, slots), body = fill(t.body, slots)
    if (title == null || body == null || title.length > NUDGE.TITLE_MAX || body.length > NUDGE.BODY_MAX) continue
    eligible.push({ t, title, body })
  }
  if (!eligible.length) return null
  const age = (id: string) => (stats[id] ? Math.max(0, daysBetween(stats[id].last, day)) : Infinity)
  const fresh = eligible.filter((e) => age(e.t.id) >= NUDGE.FRESH_DAYS)
  const context = fresh.filter((e) => (e.t.gate ?? []).some((g) => CONTEXT_GATES.has(g)))
  const pool = context.length ? context : fresh.length ? fresh : eligible
  let T = 0, N = 0
  for (const t of deck) if (t.situation === sit && stats[t.id]) { T += stats[t.id].r; N += stats[t.id].n }
  const pbar = (T + 1) / (N + 7)
  const score = (t: Template) => {
    const a = age(t.id)
    const R = a === Infinity ? 0 : 0.5 ** (a / NUDGE.RECOVER_HALF_LIFE)
    const st = stats[t.id]
    const pi = ((st?.r ?? 0) + NUDGE.PRIOR_N * pbar) / ((st?.n ?? 0) + NUDGE.PRIOR_N)
    const L = Math.max(-1, Math.min(1, (pi - pbar) / pbar))
    const h = fnv1a32(`${day}|${sit}|${t.id}`) / 2 ** 32
    return NUDGE.W_TAP * L - R + NUDGE.JITTER * h
  }
  let best = pool[0], bs = score(best.t)
  for (const e of pool.slice(1)) { const sc = score(e.t); if (sc > bs) { best = e; bs = sc } }
  return { tpl: best.t, title: best.title, body: best.body, pool: pool.map((e) => e.t.id) }
}

// ---------- Slot values: training data only (5.2) ----------
const RACE_NAME: Record<RaceKind, string> = {
  hyrox: 'HYROX', athx: 'ATHX', 'deka-fit': 'DEKA FIT', 'deka-mile': 'DEKA MILE', 'deka-strong': 'DEKA STRONG',
  '5k': 'your 5K', '10k': 'your 10K', half: 'your half marathon', marathon: 'your marathon',
  powerlifting: 'your meet', streetlifting: 'your meet', physique: 'your show',
}
const TARGET_NAME: Record<TargetKind, string> = { heavier: 'lifting heavier', faster: 'running faster', longer: 'running longer', consistent: 'staying consistent', muscle: 'your goal', fat: 'your goal' }
const PERF_GOAL: Record<TargetKind, boolean> = { heavier: true, faster: true, longer: true, consistent: true, muscle: false, fat: false }
/** The race as Today and Profile name it (coach.ts raceLabelOf): a 15 km "Other" reads "your 15K", a trail race "your
 *  trail half marathon". Other kinds keep RACE_NAME. */
const RUN_KINDS: RaceKind[] = ['5k', '10k', 'half', 'marathon']
const raceSlots = (r: { kind: RaceKind; km?: number; trail?: true }): Slots => {
  const n = RUN_KINDS.includes(r.kind) && (r.km || r.trail) ? `your ${raceLabelOf(r).replace(/^Trail/, 'trail')}` : RACE_NAME[r.kind]
  return { race: n, Race: cap1(n) }
}
/** "4h20", "3h", "50 min": minutes rounded to 5, in the app's v1.8 duration style (dates.ts fmtDur). */
export function hoursText(min: number): string {
  const m = round5(min)
  if (m < 60) return `${m} min`
  return m % 60 ? `${Math.floor(m / 60)}h${pad(m % 60)}` : `${m / 60}h`
}
export const firstName = (p: Profile) => { const f = (p.name ?? '').trim().split(/\s+/)[0] ?? ''; return f && f.length <= 12 ? cap1(f) : undefined }
/** "Dumbbell shoulder press", "EZ-bar skull crusher", "Dumbbell RDL": sentence case mid-sentence, acronyms kept (C11). */
export const liftText = (name: string) =>
  name.split(' ').map((w, i) => (i === 0 ? w : w.split('-').map((part) => (/^[A-Z0-9]{2,}$/.test(part) ? part : part.toLowerCase())).join('-'))).join(' ')

// ---------- Priorities (3.2) ----------
const PRIO: Record<Situation, number> = {
  checkin_safety: 1, race_day: 2, race_eve: 3, ladder_lighter: 4, ladder_fresh: 4, ladder_final: 4, ladder_final_new: 4,
  setup_guide: 5, first_session: 6, race_after: 7, week_race: 8, week_taper: 8, week_deload: 8, week_block: 8,
  countdown_session: 9, countdown_week: 9, countdown: 9, target_countdown: 9, target_day: 9, session_comeback: 10,
  plan_fit: 11, week_close_some: 12, week_close_none: 12, missed_session: 13, session_milestone: 14, session_strength: 15,
  session_easy: 15, session_intervals: 15, session_stations: 15, session_walk: 15, week_done: 16, week_ahead: 16, session_eve: 17, checkin_nutrition: 18,
}
const PLAIN_CUES: ReadonlySet<Situation> = new Set<Situation>(['session_strength', 'session_easy', 'session_intervals', 'session_stations', 'session_walk'])
const WEEK_STARTS: ReadonlySet<Situation> = new Set<Situation>(['week_race', 'week_taper', 'week_deload', 'week_block'])
const EVE_PLAIN: ReadonlySet<Situation> = new Set<Situation>([...PLAIN_CUES, 'missed_session', 'week_close_some', 'week_close_none', 'session_milestone', 'first_session'])

interface Cand {
  sit: Situation
  prio: number
  ord: number // tie-break inside a priority (catalog order, or the original priority of a moved note)
  day: string // delivery day
  about: string // the day it describes
  slot: Slot
  slots: Slots
  ctx: Set<string>
  force?: string
  key?: string
  backoff?: boolean // held to 1 training message a week (3.4)
  eveMin?: number // race eve time
  moved?: boolean // early-bird note, sent the evening before
  weekNote?: string // the week change this note carries (early-bird fold)
  limit?: (h: Hist[], day: string) => boolean // extra limit read from deliveries plus this plan's picks
  multi?: boolean // the key may repeat (counted by its limit): guide, first session, comeback, plan fit, check-in
}
interface Hist { sit: Situation; key?: string; day: string; at: number; r: 0 | 1; ok: boolean }

// ---------- The planner (sections 3 and 4) ----------
/** The full 14-day set, sorted by time. Pure: same state, now and options, same list.
 *  Assumes the member never opens the app again after `now`; the app rebuilds at every open and every change. */
export function planNudges(s: NudgeAppState, now: Date, opts: PlanOpts = {}): Nudge[] {
  const p = s.profile
  const set = coachSettings(s.reminders)
  if (!p || !set.on || opts.permission === false) return []
  const deck = opts.deck ?? NUDGE_DECK
  const muted = opts.muted ?? new Set<Channel>()
  const n = nudgeState(s.nudge)
  const nowMs = now.getTime()
  const today = iso(now)
  const todayD = parseIso(today)
  const logs = s.logs
  const done = new Set(logs.map((l) => l.key))
  const lastOpenDay = n.lastOpen ? [dayOf(n.lastOpen), today].sort()[0] : today // a future stamp (wrong phone clock) counts as today (T2)
  const formed = set.timing === 'smart' && habitFormed(s, today)
  const name = firstName(p)
  const signupDay = p.signup?.at ?? p.startDate
  const hasLogs = logs.length > 0

  // History: confirmed or not, plus entries of the old list whose time passed (a rebuild before recordDeliveries)
  const hist: Hist[] = [
    ...n.sent.map((e) => ({ sit: e.sit, key: e.key, day: e.day, at: e.at, r: e.r, ok: e.ok })),
    ...n.sched.filter((e) => e.at <= nowMs && !n.sent.some((x) => x.id === e.id && x.at === e.at)).map((e) => ({ sit: e.sit, key: e.key, day: e.day, at: e.at, r: 0 as const, ok: false })),
  ]
  const passedDays = new Set(hist.filter((h) => h.at <= nowMs).map((h) => h.day))

  // ----- Plan cache -----
  const plans = new Map<string, PlannedSession[]>()
  // the plan as Today will show it on day D (spec 3.1): the comeback ramp depends on the day, so it is part of the key (U6)
  const planOf = (w: number, ov: WeekOverride | undefined, D: Date = todayD, pp: Profile = p) => {
    const k = `${w}|${JSON.stringify(ov?.assign ?? null)}|${ov?.setup ?? ''}|${comeback(p, logs, w, D)?.week ?? '-'}|${pp.firstOn ?? ''}`
    let x = plans.get(k)
    if (!x) { x = weekPlan(pp, w, ov, logs, D); plans.set(k, x) }
    return x
  }
  // First session not done yet (plan.ts firstRoll): on a later day Today offers it on that day, not as a miss. The profile as
  // Today will patch it on day d, so the messages describe the same plan. A pending first session never counts as a missed
  // day: no ladder step, missed-session note or weekend close for it.
  const pOn = (d: string): Profile => { const r = firstRoll(p, logs, d); return r ? { ...p, ...firstMove(p, r) } : p }
  const pendFirst = (d: string) => firstPending(p, logs, d)
  const stored = (w: number) => planOf(w, s.weeks[w])
  interface DayInfo { d: string; w: number; wd: number; plan: PlannedSession[]; all: PlannedSession[]; open: PlannedSession[] }
  const days = new Map<string, DayInfo | null>()
  // roll false: the plan as stored, without the first-session roll (the lapse count, below)
  const dayInfo = (d: string, roll = true): DayInfo | null => {
    const ck = roll ? d : `${d}|raw`
    if (days.has(ck)) return days.get(ck)!
    const D = parseIso(d), w = weekIndexOf(p.startDate, D), wd = weekday(D)
    let info: DayInfo | null = null
    if (w >= 0) {
      if (d < today) {
        const plan = stored(w)
        const all = plan.filter((x) => x.day === wd)
        info = { d, w, wd, plan, all, open: all.filter((x) => !done.has(x.key)) }
      } else {
        const skippedToday = d === today ? Object.keys(s.skipped).filter((k) => k.startsWith(`${w}:`)) : []
        const pp = roll ? pOn(d) : p
        const ov = reconcile(pp, w, wd, s.weeks[w], logs, skippedToday) ?? s.weeks[w]
        const plan = planOf(w, ov, D, pp)
        const all = plan.filter((x) => x.day === wd)
        info = { d, w, wd, plan, all, open: all.filter((x) => !done.has(x.key) && !(d === today && s.skipped[x.key])) }
      }
    }
    days.set(ck, info)
    return info
  }
  const hadSession = (d: string) => (dayInfo(d)?.all.length ?? 0) > 0
  // A day that counts toward a lapse: a session in the plan as stored (the roll would put one on every day), and not her
  // first session while it is still ahead: a first session moved with "Not today" is never an unopened session day
  const fIso = firstIso(p)
  const lapseDay = (d: string) => (dayInfo(d, false)?.all.length ?? 0) > 0 && !(d === fIso && pendFirst(d))
  const doneIn = (w: number) => new Set(logs.filter((l) => l.week === w).map((l) => l.key)).size
  const doneIdsIn = (w: number) => new Set(logs.filter((l) => l.week === w).map((l) => l.sessionId)).size

  // ----- Lapse (3.1): k >= 3 days since the last open and 2+ unopened session days -----
  const lapseCache = new Map<string, boolean>()
  const inLapse = (d: string) => {
    let v = lapseCache.get(d)
    if (v == null) {
      const k = daysBetween(lastOpenDay, d)
      let unopened = 0
      for (let i = 1; i < k; i++) if (lapseDay(plus(lastOpenDay, i))) unopened++
      v = k >= NUDGE.LAPSE_MIN_DAYS && unopened >= NUDGE.LAPSE_SESSION_DAYS
      lapseCache.set(d, v)
    }
    return v
  }

  // ----- Back-off (3.4): the member who opens but does not train. Last log 10+ days old, the last 3 confirmed training
  // messages untapped (ladder steps left out: they went to someone who was away) and 3+ open days in the last 10 (U2) -----
  const confirmedTraining = hist.filter((h) => h.ok && channelOf(h.sit) === 'training' && !LADDER_SITS.has(h.sit)).sort((a, b) => a.at - b.at)
  const untapped = confirmedTraining.length >= NUDGE.BACKOFF_UNTAPPED && confirmedTraining.slice(-NUDGE.BACKOFF_UNTAPPED).every((h) => h.r === 0)
  const lastLog = logs.map((l) => l.date).sort().pop()
  const openDays = new Set([...n.opens.map(stampDate), ...(n.seen ?? []), ...(n.lastOpen ? [lastOpenDay] : [])].filter((x) => x <= today && daysBetween(x, today) < NUDGE.BACKOFF_DAYS))
  const opener = openDays.size >= NUDGE.BACKOFF_OPEN_DAYS
  const backoffOn = (d: string) => untapped && opener && daysBetween(lastLog ?? signupDay, d) >= NUDGE.BACKOFF_DAYS
  // back today after 3+ days without an open: only then may a message say "Welcome back" (U3, C5)
  const away = lastOpenDay === today && ![...n.opens.map(stampDate), ...(n.seen ?? [])].some((x) => x < today && daysBetween(x, today) <= NUDGE.AWAY_DAYS)

  // ----- Send times per date -----
  const timesCache = new Map<string, SendTimes>()
  const times = (d: string) => { let t = timesCache.get(d); if (!t) { t = sendTimes(s, d, today, formed); timesCache.set(d, t) } return t }

  // ----- Slot values -----
  const anchor = anchorOf(p)
  const walking = walkStage(p, logs) != null
  const sessionSlots = (x: PlannedSession, info: DayInfo): { slots: Slots; ctx: Set<string> } => {
    const ctx = new Set<string>()
    // "Session n of count" counts against the whole week (review U14): sessions already logged come first, then the open
    // ones in day order. A reshuffled week gives logged sessions no day, so counting days alone said "1 of 2" on a Friday.
    const withDay = info.plan.filter((y) => y.day != null).sort((a, b) => (a.day! - b.day!))
    const logged = info.plan.filter((y) => done.has(y.key)).length
    const pend = withDay.filter((y) => !done.has(y.key))
    const pIdx = pend.findIndex((y) => y.key === x.key) + 1
    const nIdx = pIdx > 0 ? logged + pIdx : withDay.findIndex((y) => y.key === x.key) + 1
    const total = Math.max(nIdx, info.plan.filter((y) => y.day != null || done.has(y.key)).length)
    const slots: Slots = { session: lc(x.title), Session: x.title, min: String(x.durationMin), name, n: nIdx > 0 ? String(nIdx) : undefined, count: String(total) }
    if (nIdx > 0 && doneIn(info.w) === nIdx - 1) ctx.add('prevLogged')
    if (x.run) {
      slots.run = x.run.summary
      if (x.run.lead === 'hr' && p.hr) ctx.add('hrLead') // the heart-rate variant only for members with zones (C13)
      if (x.run.walk != null) {
        slots.stage = String(x.run.walk + 1)
        const walks = logs.filter((l) => l.type === 'run' && l.stage != null).sort((a, b) => a.date.localeCompare(b.date))
        const lastWalk = walks[walks.length - 1]
        if (lastWalk && lastWalk.type === 'run' && lastWalk.stage === x.run.walk && walks.filter((l) => l.type === 'run' && l.stage === x.run!.walk).length >= 2) ctx.add('sameStage')
      }
    }
    if (activePain(logs, info.d).length === 0) {
      ctx.add('noPain')
      const main = x.exercises.find((e) => e.main)
      if (main) slots.lift = liftText(exName(main.exId))
    }
    if (!walking) ctx.add('notWalk')
    if (logs.length >= 10) ctx.add('logs10')
    ctx.add(hasLogs ? 'hasLogs' : 'noLogs')
    return { slots, ctx }
  }
  const nextWeekSlots = (w: number): Slots | null => {
    const nx = stored(w + 1).filter((x) => x.day != null)
    if (!nx.length) return null
    const first = nx[0]
    return { countText: plural(nx.length, 'session'), hours: hoursText(nx.reduce((a, x) => a + x.durationMin, 0)), next: lc(first.title), Next: first.title, nextDay: DAY_LONG[first.day!] }
  }
  const weekNoteFor = (w: number): string | undefined => {
    const ph = racePhase(p, w)
    if (ph === 'race') return 'race week'
    if (ph === 'taper') return 'your taper week'
    if (deloadWeek(p, w)) return 'your deload week'
    if (blockWeek(p, w) === 0 && w > 0) return `block ${blockNum(p, w) + 1}`
    return undefined
  }
  const baseCtx = () => { const c = new Set<string>([hasLogs ? 'hasLogs' : 'noLogs']); if (!walking) c.add('notWalk'); if (logs.length >= 10) c.add('logs10'); return c }

  // ----- Candidates -----
  const byDay = new Map<string, Cand[]>()
  const push = (c: Cand) => { const l = byDay.get(c.day) ?? []; l.push(c); byDay.set(c.day, l) }
  const slides = new Map<string, Cand[]>() // countdown slides, added to their own day's candidates (U1)
  // Plain cues and the weekend close: 45 min before the start habit, or once the habit is formed the late slot (3.5, U9).
  // A formed member whose late slot falls before 7:00 trains before we may send: no cue at all (T9).
  const cueSlot = (d: string): Slot | null => { const t = times(d); return t.formed ? (t.lateEarly ? null : 'late') : 'start' }
  const lastDay = plus(today, NUDGE.HORIZON_DAYS)
  const count = (h: Hist[], pred: (x: Hist) => boolean) => h.filter(pred).length

  // Ladder (3.3): computed once from the last open
  const ladder: Cand[] = []
  {
    let L0: string | null = null
    for (let i = 1; i <= NUDGE.HORIZON_DAYS + 1 && !L0; i++) { const d = plus(lastOpenDay, i); if (d > lastDay) break; if (inLapse(d)) L0 = d }
    if (L0) {
      const lo = lastOpenDay, day14 = plus(lo, 14)
      // step 1 comes once per 14 days at most, so a member who trains on 2 of 4 days and opens only on those days is not
      // sent a ladder step every week (U5; plan_fit, widened to 50% of planned over 28 days, then suggests fewer days)
      let L1: string | null = L0
      if (hist.some((h) => h.key?.startsWith('lad1:') && h.key !== `lad1:${lo}` && Math.abs(daysBetween(h.day, L0!)) < NUDGE.LADDER_COOLDOWN)) L1 = null
      const L = L1 ?? L0
      let fresh: string | null = null
      for (let d = plus(L, 2); d <= plus(lo, 9); d = plus(d, 1)) if (weekday(parseIso(d)) === 0) { fresh = d; break }
      if (!fresh) fresh = [plus(lo, 7), plus(L, 2)].sort()[1]
      if (daysBetween(fresh, day14) < 2) fresh = null
      const finalOk = !n.finalAt || daysBetween(n.finalAt, day14) >= NUDGE.FINAL_COOLDOWN
      const steps: [Situation, string | null, string][] = [['ladder_lighter', L1, 'lad1'], ['ladder_fresh', fresh, 'lad2'], [hasLogs ? 'ladder_final' : 'ladder_final_new', finalOk ? day14 : null, 'lad3']]
      for (const [sit0, d, k] of steps) {
        if (!d || d < today || d > lastDay) continue
        const D = parseIso(d)
        // only step 1 may carry the setup guide: outside the first week, where P5 already sends it, and when no guide
        // message went out in the last 14 days (U12). Step 2 says ladder_fresh, whose first-session variant also invites
        // the guided start, so the same guide text never repeats within 14 days
        const firstWeek = p.signup?.v === 3 && daysBetween(signupDay, d) <= NUDGE.FIRST_DAYS
        const guide = sit0 === 'ladder_lighter' && !firstWeek && needsSetup(p, logs, D) && !hist.some((h) => h.sit === 'setup_guide' && Math.abs(daysBetween(h.day, d)) < NUDGE.FRESH_DAYS)
        const nx = upcomingSessions(pOn(d), logs, s.weeks, D)[0]
        const ctx = baseCtx()
        const slots: Slots = { name, session: nx ? lc(nx.title) : undefined, Session: nx?.title, min: nx ? String(nx.durationMin) : undefined }
        if (nx && nx.durationMin <= NUDGE.LADDER_SHORT_MIN) ctx.add('short')
        if (guide) slots.stepsText = plural(guideSteps(p, logs, D).length, 'question')
        const sit: Situation = guide ? 'setup_guide' : sit0
        ladder.push({ sit, prio: 4, ord: 0, day: d, about: d, slot: 'open', slots, ctx, key: `${k}:${lo}` })
      }
    }
  }

  const latest = [...logs].sort((a, b) => a.date.localeCompare(b.date)).pop()
  const safetySignal = (() => {
    if (!latest) return false
    if ((latest.pain?.length ?? 0) > 0 || latest.readiness === 'sore' || latest.readiness === 'tired') return true
    const before = logs.filter((l) => l !== latest && l.date <= latest.date)
    const prev = [...before].sort((a, b) => a.date.localeCompare(b.date)).pop()
    const rpNow = recurringPain(logs, latest.date).length > 0, rpPrev = prev ? recurringPain(before, prev.date).length > 0 : false
    const fNow = fatigue(logs, latest.date).score >= FATIGUE_THRESHOLD, fPrev = prev ? fatigue(before, prev.date).score >= FATIGUE_THRESHOLD : false
    return (rpNow && !rpPrev) || (fNow && !fPrev)
  })()
  const sortedLogs = [...logs].sort((a, b) => a.date.localeCompare(b.date))
  const milestone = (() => {
    const L = logs.length
    const ms: number[] = [...NUDGE.MILESTONES]
    for (let m = 150; m <= L; m += 50) ms.push(m)
    const m = ms.filter((x) => x <= L).pop()
    // only while the count is exact: a log between the milestone and its message would make "25 sessions" wrong (U10)
    return m && m === L ? { m, date: sortedLogs[m - 1].date } : null
  })()
  const firstSessionDayAfter = (from: string, within: number): string | null => {
    for (let i = 1; i <= within; i++) { const d = plus(from, i); if (hadSession(d)) return d }
    return null
  }
  const safetyDay = latest && safetySignal ? firstSessionDayAfter(latest.date, 7) : null
  const milestoneDay = milestone ? firstSessionDayAfter(milestone.date, 7) : null
  const firstSessionDayOfWeek = (w: number): string | null => {
    const mon = iso(addDays(mondayOf(parseIso(p.startDate)), w * 7))
    for (let i = 0; i < 7; i++) { const d = plus(mon, i); if (hadSession(d)) return d }
    return null
  }
  const fuelDue = (() => {
    if (!set.checkins || s.nutrition?.off || (s.nutrition?.health?.flags?.length ?? 0) > 0) return null
    return checkInDueDate(s)
  })()

  for (let k = 0; k <= NUDGE.HORIZON_DAYS; k++) {
    const d = plus(today, k)
    const info = dayInfo(d)
    if (!info) continue
    const { w, wd } = info
    const x = info.open[0]
    const cs: Cand[] = []
    const base = (sit: Situation, slot: Slot, slots: Slots, ctx: Set<string>, extra: Partial<Cand> = {}): Cand =>
      ({ sit, prio: PRIO[sit], ord: PRIO[sit], day: d, about: d, slot, slots, ctx, ...extra })
    const sess = x ? sessionSlots(x, info) : null

    // P1 safety check-in
    if (latest && safetyDay === d && x) {
      cs.push(base('checkin_safety', 'start', { name }, baseCtx(), { key: `safety:${latest.key}`,
        limit: (h, day) => !h.some((e) => e.sit === 'checkin_safety' && Math.abs(daysBetween(e.day, day)) < NUDGE.SAFETY_COOLDOWN) }))
    }
    // P2, P3, P7 race messages
    if (anchor?.kind === 'race') {
      const r = raceSlots(p.race ?? { kind: anchor.race })
      if (d === anchor.date) cs.push(base('race_day', 'race', { ...r, name }, baseCtx(), { key: `race:${anchor.date}` }))
      if (d === plus(anchor.date, -1)) {
        const sh = times(d).startHabit
        const evening = info.all.length > 0 && sh.tier !== 'fixed' && sh.min >= NUDGE.EVENING_TRAINER && !times(d).fixedMode
        const eveMin = evening ? Math.min(NUDGE.QUIET_END, round5(sh.min + NUDGE.RACE_EVE_AFTER_MIN)) : NUDGE.EVENING
        cs.push(base('race_eve', 'raceEve', { ...r, totalText: plural(logs.length, 'session') }, baseCtx(), { key: `eve:${anchor.date}`, eveMin }))
      }
      if (d === plus(anchor.date, 1)) cs.push(base('race_after', 'open', { ...r, name }, baseCtx(), { key: `after:${anchor.date}` }))
    }
    // P5 numbers guide, P6 first session
    const sinceSignup = daysBetween(signupDay, d)
    if (sinceSignup >= 1 && sinceSignup <= NUDGE.FIRST_DAYS && p.signup?.v === 3) {
      const D = parseIso(d)
      if (needsSetup(p, logs, D)) {
        const nx = upcomingSessions(pOn(d), logs, s.weeks, D)[0]
        cs.push(base('setup_guide', 'open', { stepsText: plural(guideSteps(p, logs, D).length, 'question'), session: nx ? lc(nx.title) : undefined }, baseCtx(), { key: 'guide', multi: true,
          limit: (h, day) => count(h, (e) => e.key === 'guide') < NUDGE.GUIDE_MAX && !h.some((e) => e.key === 'guide' && Math.abs(daysBetween(e.day, day)) < NUDGE.GUIDE_GAP) }))
      } else if (!hasLogs && x && sess) {
        cs.push(base('first_session', 'start', sess.slots, sess.ctx, { key: 'first', multi: true, limit: (h) => count(h, (e) => e.key === 'first') < NUDGE.FIRST_MAX }))
      }
    }
    // P8 week starts
    if (x && sess && firstSessionDayOfWeek(w) === d) {
      const ph = racePhase(p, w)
      const cd = countdown(p, parseIso(d))
      const sl: Slots = { ...sess.slots, week: String(w + 1), block: String(blockNum(p, w) + 1), daysText: cd ? plural(cd.days, 'day') : undefined, ...(p.race ? raceSlots(p.race) : {}) }
      const ctx = new Set(sess.ctx)
      let sit: Situation | null = null
      if (ph === 'race') sit = 'week_race'
      else if (ph === 'taper') sit = 'week_taper'
      else if (deloadWeek(p, w)) {
        // "deload" means nothing without recent training: no week_deload after 14 days without a log, and the
        // "recent work" variants need 3+ logs in those 14 days (U7)
        const recent = logs.filter((l) => l.date >= plus(d, -14) && l.date < d).length
        if (recent > 0) { sit = 'week_deload'; if (earlyDeload(p, w)) ctx.add('earlyDeload'); if (recent >= NUDGE.RECENT_WORK) ctx.add('recentWork') }
      }
      else if (blockWeek(p, w) === 0 && w > 0) {
        sit = 'week_block'
        const prevBlock = logs.filter((l) => blockNum(p, l.week) === blockNum(p, w) - 1).length
        if (prevBlock >= 4) { ctx.add('lastBlock'); sl.lastBlockText = plural(prevBlock, 'session') }
      }
      if (sit) cs.push(base(sit, 'start', sl, ctx, { key: `wk:${w}`, weekNote: weekNoteFor(w) }))
    }
    // P9 countdowns and target dates
    const cd = countdown(p, parseIso(d))
    if (cd && anchor?.kind === 'race' && anchor.race !== 'physique' && (NUDGE.COUNTDOWN_RACE as readonly number[]).includes(cd.days)) {
      const sl: Slots = { ...raceSlots(p.race ?? { kind: anchor.race }), daysText: plural(cd.days, 'day'), weeksText: plural(Math.floor(cd.days / 7), 'week'), name }
      const key = `cd:${anchor.date}:${cd.days}`
      const nw = nextWeekSlots(w)
      if (x && sess) cs.push(base('countdown_session', 'start', { ...sess.slots, ...sl }, sess.ctx, { key }))
      else if (wd === 6 && set.weekly && nw) cs.push(base('countdown_week', 'evening', { ...sl, ...nw }, baseCtx(), { key }))
      // a session day whose session is already logged (today only): the evening, the open slot has passed (U4)
      else cs.push(base('countdown', info.all.length > 0 ? 'evening' : 'open', sl, baseCtx(), { key }))
      // a milestone that loses its day slides to the next free day within 2 days. Slides are ordinary candidates of their
      // own day, so the muted channel, lapse and back-off rules apply (U1); they keep the milestone's priority (U4) and
      // its weeks, "8 weeks" (C6). The key keeps them to one delivery.
      for (let j = 1; j <= NUDGE.COUNTDOWN_SLIDE; j++) {
        const dj = plus(d, j)
        if (dj > lastDay) break
        const l = slides.get(dj) ?? []
        l.push({ sit: 'countdown', prio: PRIO.countdown, ord: PRIO.countdown + j, day: dj, about: dj, slot: 'open', slots: { ...sl, daysText: plural(cd.days - j, 'day') }, ctx: baseCtx(), key })
        slides.set(dj, l)
      }
    }
    if (cd && anchor?.kind === 'target') {
      const perf = PERF_GOAL[anchor.target]
      const ctx = baseCtx(); if (perf) ctx.add('perfGoal')
      if (logs.length >= NUDGE.LOGS_TARGET) ctx.add('logs4') // counts and "weeks of training" only with real training behind them (C1)
      const nw = nextWeekSlots(w)
      const sl: Slots = { weeksText: plural(Math.floor(cd.days / 7), 'week'), daysText: plural(cd.days, 'day'), target: TARGET_NAME[anchor.target], name, ...nw }
      if (perf && (NUDGE.COUNTDOWN_TARGET as readonly number[]).includes(cd.days) && nw) cs.push(base('target_countdown', set.weekly ? 'evening' : 'open', sl, ctx, { key: `tcd:${anchor.date}:${cd.days}` }))
      if (cd.days === 0) cs.push(base('target_day', 'evening', { ...sl, targetWeeks: p.target ? String(p.target.weeks) : undefined, totalText: plural(logs.length, 'session') }, ctx, { key: `tday:${anchor.date}` }))
    }
    // P10 comeback
    // only for the first session back: once a log follows the break, the ramp runs quietly (U3)
    const cb = x ? comeback(p, logs, w, parseIso(d)) : null
    if (x && sess && cb && !logs.some((l) => l.date > cb.since)) {
      const ctx = new Set(sess.ctx)
      if (away) ctx.add('away')
      cs.push(base('session_comeback', 'start', { ...sess.slots, rampWeeks: String(cb.weeks) }, ctx, { key: `cb:${cb.since}`, weekNote: 'your first week back', multi: true,
        limit: (h) => count(h, (e) => e.key === `cb:${cb.since}`) < NUDGE.COMEBACK_MAX }))
    }
    // P11 plan fit
    if (x && sess && !inLapse(d) && p.days.length >= 3 && daysBetween(signupDay, d) >= 21) {
      // planned = the plan as built (no override): Today's reconcile moves missed sessions forward, so the stored plan undercounts
      const plannedIn = (days: number) => {
        let k = 0
        for (let i = 1; i <= days; i++) {
          const e = parseIso(plus(d, -i)), we = weekIndexOf(p.startDate, e)
          if (we >= 0 && planOf(we, undefined).some((y) => y.day === weekday(e))) k++
        }
        return k
      }
      const loggedIn = (days: number) => { const from = plus(d, -days); return logs.filter((l) => l.date >= from && l.date < d).length }
      const short = plannedIn(NUDGE.PLAN_FIT_DAYS) >= 4 && loggedIn(NUDGE.PLAN_FIT_DAYS) <= 1
      // also the member who trains on half the planned days or fewer over 4 weeks: she needs it most (U5)
      const p28 = plannedIn(NUDGE.PLAN_FIT_LONG_DAYS)
      const long = p28 >= NUDGE.PLAN_FIT_LONG_MIN && loggedIn(NUDGE.PLAN_FIT_LONG_DAYS) <= NUDGE.PLAN_FIT_RATE * p28
      if (short || long) {
        cs.push(base('plan_fit', 'start', { planDays: String(p.days.length) }, baseCtx(), { key: 'fit', multi: true,
          limit: (h, day) => !h.some((e) => e.key === 'fit' && Math.abs(daysBetween(e.day, day)) < NUDGE.PLAN_FIT_COOLDOWN) }))
      }
    }
    // P12 weekend close
    if (x && sess && wd >= 5 && !pendFirst(d) && !info.plan.some((y) => y.day != null && y.day > wd && !done.has(y.key))) {
      const dn = doneIn(w)
      const slot = cueSlot(d)
      if (slot) cs.push(base(dn >= 1 ? 'week_close_some' : 'week_close_none', slot, { ...sess.slots, doneText: plural(dn, 'session'), doneNext: String(dn + 1) }, sess.ctx))
    }
    // P13 missed session: the latest unseen miss of this week, once a week. Never for a first session not done yet
    if (x && sess && !pendFirst(d)) {
      const mon = iso(mondayOf(parseIso(d)))
      let dStar: string | null = null
      for (let e = plus(d, -1); e >= today && e >= mon; e = plus(e, -1)) {
        if (e < lastOpenDay) break
        const sp = stored(w).filter((y) => y.day === weekday(parseIso(e)) && !done.has(y.key) && !s.skipped[y.key])
        if (sp.length) { dStar = e; break }
      }
      if (dStar) {
        cs.push(base('missed_session', 'start', { ...sess.slots, day: DAY_LONG[weekday(parseIso(dStar))] }, sess.ctx, { key: `miss:${mon}`,
          limit: (h) => !h.some((e) => e.sit === 'missed_session' && e.day >= mon && e.day <= plus(mon, 6)) && !h.some((e) => e.key === `miss:${mon}`) }))
      }
    }
    // P14 session milestone
    if (x && sess && milestone && milestoneDay === d) {
      cs.push(base('session_milestone', 'start', { ...sess.slots, totalText: plural(milestone.m, 'session') }, sess.ctx, { key: `ms:${milestone.m}` }))
    }
    // P15 plain session cue
    if (x && sess) {
      const sit: Situation = x.kind === 'strength' ? 'session_strength' : x.run?.walk != null ? 'session_walk' : x.run?.stations ? 'session_stations' : x.run?.type === 'intervals' ? 'session_intervals' : 'session_easy'
      const slot = cueSlot(d)
      if (slot) cs.push(base(sit, slot, sess.slots, sess.ctx))
    }
    // P16 Sunday recap
    if (wd === 6 && set.weekly) {
      const nw = nextWeekSlots(w)
      if (nw) {
        const dn = doneIdsIn(w), need = sessionsFor(p).length
        const ctx = baseCtx()
        const wn = weekNoteFor(w + 1)
        if (wn) ctx.add('weekNote')
        if (dn >= 2 && dn < need) ctx.add('partialWeek')
        const sl: Slots = { ...nw, doneText: plural(doneIn(w), 'session'), week: String(w + 1), weekNext: String(w + 2), weekNote: wn, name }
        cs.push(base(dn >= need ? 'week_done' : 'week_ahead', 'evening', sl, ctx, { key: `recap:${w}` }))
      }
    }
    // P18 nutrition check-in: floating in its window
    if (fuelDue && d > fuelDue && d <= plus(fuelDue, NUDGE.FUEL_WINDOW)) {
      const f = fuelTarget(s, d)
      if (f && checkInStatus(f.target) === 'due') {
        const key = `fuel:${fuelDue}`
        cs.push(base('checkin_nutrition', 'open', {}, baseCtx(), { key, multi: true,
          limit: (h, day) => count(h, (e) => e.key === key) < NUDGE.FUEL_MAX && !h.some((e) => e.key === key && Math.abs(daysBetween(e.day, day)) < NUDGE.FUEL_GAP) }))
      }
    }

    cs.push(...(slides.get(d) ?? []))
    // ----- Eligibility of the day it describes (4.4) -----
    const lapse = inLapse(d), bo = backoffOn(d)
    for (const c of cs) {
      if (muted.has(channelOf(c.sit))) continue
      if (lapse && !(c.prio <= 4 || c.prio === 7)) continue
      if (bo && channelOf(c.sit) === 'training' && !RACE_SITS.has(c.sit) && !LADDER_SITS.has(c.sit)) {
        if (c.sit === 'week_done' || c.sit === 'week_ahead') continue // recap skipped in back-off
        c.backoff = true
      }
      // ----- Early birds (2.4): start-slot messages move to 19:00 the evening before -----
      const t = times(d)
      if (c.slot === 'start' && t.early) {
        if (c.sit === 'checkin_safety') continue // the session's own check-in asks on the day
        const eve = plus(d, -1)
        if (c.sit === 'countdown_session') { push({ ...c, sit: 'countdown', slot: 'evening' }); continue } // the rest-day form, 19:00 on the day
        // Habit formed: one message per session at most, on the day at the late slot (the plain cue is there too, and the
        // daily cap keeps the more useful one). No note the evening before (review U10, F1). Late slot before 7:00: none.
        if (t.formed && c.sit !== 'plan_fit') { if (!t.lateEarly) push({ ...c, slot: 'late' }); continue }
        if (eve < today) continue
        if (c.sit === 'plan_fit') { push({ ...c, day: eve, slot: 'evening', moved: true }); continue }
        if (EVE_PLAIN.has(c.sit) || WEEK_STARTS.has(c.sit) || c.sit === 'session_comeback') {
          const carries = WEEK_STARTS.has(c.sit) || c.sit === 'session_comeback'
          if (carries && !c.weekNote) continue
          const ctx = new Set(c.ctx)
          if (carries) ctx.add('weekNote')
          push({ ...c, sit: 'session_eve', prio: PRIO.session_eve, ord: c.prio, day: eve, slot: 'evening', moved: true, ctx,
            slots: { ...c.slots, weekNote: carries ? c.weekNote : undefined }, force: carries ? 'weekNote' : undefined, weekNote: carries ? c.weekNote : undefined })
          continue
        }
      }
      push(c)
    }
  }
  for (const c of ladder) {
    if (muted.has(channelOf(c.sit))) continue
    push(c)
  }

  // ----- Per delivery day: drops, cap, priority, copy (4.6 to 4.8) -----
  const stats: Record<string, NudgeStat> = { ...n.stats }
  const out: Nudge[] = []
  for (let k = 0; k <= NUDGE.HORIZON_DAYS; k++) {
    const d = plus(today, k)
    if (passedDays.has(d)) continue // one a day: an entry of today already passed its time
    const cands = (byDay.get(d) ?? []).sort((a, b) => a.prio - b.prio || a.ord - b.ord)
    // a week change folded into a Sunday eve note travels with the recap (2.4)
    const foldNote = cands.find((c) => c.moved && c.weekNote)?.weekNote
    for (const c of cands) {
      if ((c.sit === 'week_done' || c.sit === 'week_ahead') && foldNote) { c.force = 'weekNote'; c.slots = { ...c.slots, weekNote: foldNote }; c.ctx.add('weekNote') }
      if (c.key && !c.multi && hist.some((h) => h.key === c.key)) continue // once per key
      if (c.limit && !c.limit(hist, d)) continue
      if (c.backoff) {
        const mon = iso(mondayOf(parseIso(c.about))), sun = plus(mon, 6)
        if (hist.some((h) => channelOf(h.sit) === 'training' && !RACE_SITS.has(h.sit) && !LADDER_SITS.has(h.sit) && h.day >= mon && h.day <= sun)) continue
        // 3.4: in back-off, plan_fit is that week's message when eligible, so other training candidates wait for it
        if (c.sit !== 'plan_fit') {
          let fitLater = false
          for (let e = d; e <= sun && !fitLater; e = plus(e, 1)) fitLater = (byDay.get(e) ?? []).some((y) => y.sit === 'plan_fit' && y.backoff && (!y.limit || y.limit(hist, e)))
          if (fitLater) continue
        }
      }
      const t = times(d)
      const min = c.slot === 'start' ? t.start : c.slot === 'late' ? t.late : c.slot === 'open' ? t.open : c.slot === 'race' ? t.race : c.slot === 'raceEve' ? c.eveMin ?? NUDGE.EVENING : t.evening
      const at = atMs(d, min)
      if (at <= nowMs + MS_MIN) continue // never in the past
      const exempt = c.sit === 'race_day' || c.sit === 'race_eve'
      if (!exempt && isOff(p, d)) continue // "No training" dates (engine/away.ts): coach messages stay quiet
      const evening = c.slot === 'evening' || c.slot === 'raceEve'
      if (!exempt && at < nowMs + (evening ? NUDGE.RECENT_EVENING_MIN : NUDGE.RECENT_DAY_MIN) * MS_MIN) continue // recently seen
      const pk = pickTemplate(deck, c.sit, c.slots, c.ctx, stats, d, c.force)
      if (!pk) continue
      const habitSlot = (c.slot === 'start' || c.slot === 'late' || c.slot === 'open') && !t.fixedMode
      const clamped = c.slot === 'start' ? t.startClamped : c.slot === 'late' ? t.lateClamped : c.slot === 'open' ? t.openClamped : false
      const fromHabit = c.slot === 'open' ? t.openHabit.tier !== 'fixed' : t.startHabit.src === 'start' || t.startHabit.src === 'open'
      const target = habitSlot && !clamped && fromHabit
      const nudge: Nudge = {
        id: nudgeId(d), at, day: d, situation: c.sit, tpl: pk.tpl.id, title: pk.title, body: pk.body, channel: channelOf(c.sit), slot: c.slot,
        why: whyLine(c, t, min, d),
        ...(target && (t.startHabit.src === 'start' || t.startHabit.src === 'open') ? { targetStart: hhmm(t.startHabit.min) } : {}),
        ...(target && t.openHabit.tier !== 'fixed' ? { targetOpen: hhmm(t.openHabit.min) } : {}),
        ...(c.key ? { key: c.key } : {}),
      }
      out.push(nudge)
      hist.push({ sit: c.sit, key: c.key, day: d, at, r: 0, ok: false })
      stats[pk.tpl.id] = { ...(stats[pk.tpl.id] ?? { n: 0, r: 0, o: 0 }), last: d }
      break
    }
  }
  return out.sort((a, b) => a.at - b.at)
}

/** The "why this message" line of 8.4, computed at plan time and carried in the notification's extra. */
function whyLine(c: Cand, t: SendTimes, min: number, d: string): string {
  if (c.slot === 'race') return `Race day message, ${clock(min)}.`
  if (c.slot === 'raceEve') return min === NUDGE.EVENING ? 'Race eve, 19:00.' : 'Race eve, after your usual evening session.'
  if (c.moved && c.slot === 'evening') return `Sent the evening before: you usually train before ${clock(NUDGE.QUIET_START + NUDGE.LEAD_MIN)}.`
  if (c.slot === 'evening') return c.sit === 'week_done' || c.sit === 'week_ahead' ? `Sunday recap, ${clock(min)}.` : `Sent at ${clock(min)}, the evening slot.`
  if (t.fixedMode) return `Sent at your chosen time, ${clock(min)}.`
  const edge = () => (min === NUDGE.QUIET_START ? `Sent at ${clock(min)}, the earliest time we send.` : `Sent at ${clock(min)}, the latest time we send.`)
  if (c.slot === 'late') return t.lateClamped ? edge() : 'You usually start by now, so this only comes on days you’re running late.'
  const clamped = c.slot === 'start' ? t.startClamped : t.openClamped
  if (clamped) return edge()
  const h = c.slot === 'open' ? t.openHabit : t.startHabit
  const wd = weekday(parseIso(d))
  if (h.tier === 'fixed') return `Sent at ${clock(min)} while we learn your usual time.`
  const verb = h.src === 'start' ? 'you usually start' : 'you usually open the app'
  const lead = `Sent ${NUDGE.LEAD_MIN} min before`
  if (h.src === 'lastOpen' || (h.src === 'open' && h.tier === 'last')) return `${lead} the time of your last visit. It learns from each visit.`
  if (h.tier === 'last') return `${lead} the time you started last session. It learns from each session.`
  if (h.tier === 'weekday') return `${lead} ${verb} on ${DAY_LONG[wd]}s.`
  if (h.tier === 'daytype') return `${lead} ${verb} on ${isWeekend(wd) ? 'weekends' : 'weekdays'}.`
  return `${lead} ${verb}.`
}

// ---------- Tap routing (8.6) ----------
export type NudgeRoute = 'today' | 'dashboard' | 'guide' | 'profile-days' | 'checkin'
export function tapRoute(sit: Situation, p: Profile | null): NudgeRoute {
  if (sit === 'setup_guide') return 'guide'
  if (sit === 'plan_fit') return 'profile-days'
  if (sit === 'checkin_nutrition') return 'checkin'
  if (sit === 'target_day') return p?.target && PERF_GOAL[p.target.kind] ? 'dashboard' : 'today'
  if (sit.startsWith('countdown') || sit === 'race_after' || sit === 'target_countdown') return 'dashboard'
  return 'today'
}

// ---------- Transparency: Profile lines (8.1) and explain() ----------
function habitSummary(s: NudgeAppState, today: string, kind: 'start' | 'open'): { weekdays?: number; weekends?: number; per: Habit[] } {
  const tr = trainSamples(s.nudge, s.logs), op = openSamples(s.nudge)
  const per = Array.from({ length: 7 }, (_, wd) => (kind === 'start' ? startHabit(s, wd, today, tr, op) : openHabit(s, wd, today, op)))
  const same = (xs: Habit[]) => xs.every((h) => h.min === xs[0].min && h.tier === xs[0].tier) ? xs[0].min : undefined
  return { weekdays: same(per.slice(0, 5)), weekends: same(per.slice(5)), per }
}

/** The Smart line under "Timing" in Profile (8.1). */
export function smartPreview(s: NudgeAppState, now: Date): string {
  const set = coachSettings(s.reminders)
  const today = iso(now)
  if (set.timing === 'fixed') return `Every message at ${clock(set.hour * 60 + set.minute)}. Sunday recap at ${clock(NUDGE.EVENING)}.`
  if (habitFormed(s, today)) return 'You train like clockwork, so the note only comes on days you run late.'
  const sum = habitSummary(s, today, 'start')
  const h = sum.per[weekday(now)]
  if (h.tier === 'fixed') return `Learning your usual time. Until then: ${clock(h.min)}.`
  if (h.src === 'lastOpen') {
    const m = round5(h.min - NUDGE.LEAD_MIN)
    // say the clamp when there is one: 7:00 is not "45 min before" a 7:20 visit (C7)
    if (m < NUDGE.QUIET_START) return `Learning your usual time. For now: ${clock(NUDGE.QUIET_START)}, the earliest time we send.`
    if (m > NUDGE.QUIET_END) return `Learning your usual time. For now: ${clock(NUDGE.QUIET_END)}, the latest time we send.`
    return `Learning your usual time. For now: ${clock(m)}, ${NUDGE.LEAD_MIN} min before your last visit.`
  }
  // the same rule as sendTimes: only session starts make an early bird (T1)
  if (sum.per.some((x) => x.src === 'start' && !x.split && x.min - NUDGE.LEAD_MIN < NUDGE.QUIET_START)) return `You start early, so notes come at ${clock(NUDGE.EVENING)} the evening before.`
  const send = (m: number) => clock(clampMin(m - NUDGE.LEAD_MIN))
  if (sum.weekdays != null && sum.weekends != null && sum.weekdays !== sum.weekends) return `Learns from your visits. Now about ${send(sum.weekdays)} on weekdays, ${send(sum.weekends)} on weekends.`
  return `Learns from your visits. Now about ${send(h.min)}.`
}

export interface Explained {
  habits: string[] // "We learned you usually train around 6:45 on weekdays."
  timing: string // the smartPreview line
  next: { day: string; time: string; situation: Situation; channel: Channel; title: string; body: string; why: string }[]
}

/** What the coach knows and what comes next, in plain lines (Profile, "Coach messages"). */
export function explain(s: NudgeAppState, now: Date, opts: PlanOpts = {}): Explained {
  const today = iso(now)
  const set = coachSettings(s.reminders)
  const habits: string[] = []
  // One line per habit (review U13): "Usual start: 6:45 weekdays, 9:30 weekends."
  const describe = (kind: 'start' | 'open', label: string) => {
    const sum = habitSummary(s, today, kind)
    // "usually" needs a pattern: a single sample (last tier) or a start time read from opens is not one (T11)
    const learned = sum.per.filter((h) => h.tier !== 'fixed' && h.tier !== 'last' && h.src === kind)
    if (!learned.length) return
    // Name a day only when it has its own data (weekday or day-type tier); a fallback to all days is not "usually on Sundays"
    const strong = (wd: number) => sum.per[wd].src === kind && (sum.per[wd].tier === 'weekday' || sum.per[wd].tier === 'daytype')
    const group = (wds: number[], label: string) => {
      const ss = wds.filter(strong)
      if (!ss.length) return [] as string[]
      if (ss.length === wds.length && ss.every((wd) => sum.per[wd].min === sum.per[ss[0]].min)) return [`${clock(sum.per[ss[0]].min)} ${label}`]
      return ss.map((wd) => `${clock(sum.per[wd].min)} ${DAY_LONG[wd]}s`)
    }
    const wk = group([0, 1, 2, 3, 4], 'weekdays'), we = group([5, 6], 'weekends')
    if (wk.length === 1 && we.length === 1 && wk[0].split(' ')[0] === we[0].split(' ')[0]) habits.push(`${label}: about ${wk[0].split(' ')[0]}.`)
    else if (wk.length || we.length) habits.push(`${label}: ${[...wk, ...we].join(', ')}.`)
    else habits.push(`${label}: about ${clock(learned[0].min)}.`)
  }
  if (set.timing === 'smart') {
    describe('start', 'Usual start')
    describe('open', 'Usual app visit')
    if (!habits.length) {
      const h = habitSummary(s, today, 'start').per[weekday(now)]
      habits.push(h.src === 'lastOpen' ? `For now we use the time of your last visit, ${clock(h.min)}.`
        : h.src === 'start' && h.tier === 'last' ? `For now we use the time you started your last session, ${clock(h.min)}.`
          : `We are still learning your usual time. Until then: ${clock(set.hour * 60 + set.minute)}.`)
    }
  }
  const list = planNudges(s, now, opts)
  return {
    habits, timing: smartPreview(s, now),
    next: list.map((x) => { const d = new Date(x.at); return { day: x.day, time: clock(d.getHours() * 60 + d.getMinutes()), situation: x.situation, channel: x.channel, title: x.title, body: x.body, why: x.why } }),
  }
}
