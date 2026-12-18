// Coaching layer: reads the member's history and decides how the plan adapts.
// Every rule is deterministic and returns its reason, so the app can explain it.
// Thresholds are our defaults, to validate with Diogo. Full list: docs/coaching-engine.md
import { byId, type Exercise } from '../data/exercises'
import { addDays, dateOf, iso, parseIso, todayLocal, weekIndexOf } from './dates'
import { zones } from './hr'
import type { BodyZone, Log, Profile, RaceKind, RunLog, StrengthLog, TargetKind } from './types'

const DAY_MS = 86400000
export const daysBetween = (a: string, b: string) => Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / DAY_MS)

/** The date the plan reasons from for week w: today for the current week, the week's Monday otherwise. */
export function refDate(p: Profile, w: number, today = todayLocal()): string {
  return w === weekIndexOf(p.startDate, today) ? iso(today) : iso(dateOf(p.startDate, w, 0))
}

// ---------- 1. Comeback after a break ----------
// Strength fades slowly, tendons and bones adapt slower than heart and lungs:
// running restarts lower than lifting. Loads climb back about 10% a week.
// Founder, Dec 18, 2026: a week off (often an illness) gets a short ramp too: 1 week at 90% loads and 80% run time,
// and the first quality run back is a threshold run with 1 fewer rep (firstQualityBack). Intervals stay.
// Gaps count the days from one session to the next: 7 full days off is a gap of 8, so a member who trains once a week
// on the same day never reads as coming back.
const RAMPS = [
  { min: 42, strength: [0.6, 0.7, 0.8, 0.9], run: [0.4, 0.55, 0.7, 0.85], noIntervals: 2 },
  { min: 21, strength: [0.7, 0.8, 0.9], run: [0.5, 0.7, 0.85], noIntervals: 1 },
  { min: 12, strength: [0.8, 0.9], run: [0.7, 0.85], noIntervals: 1 },
  { min: 8, strength: [0.9], run: [0.8], noIntervals: 0 },
]
export const RETURN_MIN_GAP = 8
/** The gaps (days between 2 sessions) whose first quality run back is a threshold run, 1 fewer rep: 7 to 10 full days off. */
export const QUALITY_BACK = { min: 8, max: 12 }

export interface Comeback { gap: number; since: string; week: number; weeks: number; strength: number; run: number; noIntervals: boolean }

export function comeback(p: Profile, logs: Log[], w: number, today = todayLocal()): Comeback | null {
  const ref = refDate(p, w, today)
  const dates = [...new Set(logs.map((l) => l.date))].filter((d) => d < ref).sort()
  if (!dates.length) return null
  const curW = weekIndexOf(p.startDate, today)
  let gap = daysBetween(dates[dates.length - 1], ref)
  let since = dates[dates.length - 1]
  let week = Math.max(0, w - curW)
  if (gap < RETURN_MIN_GAP) {
    gap = 0
    for (let i = dates.length - 1; i > 0; i--) {
      const g = daysBetween(dates[i - 1], dates[i])
      if (g >= RETURN_MIN_GAP) { gap = g; since = dates[i - 1]; week = w - weekIndexOf(p.startDate, parseIso(dates[i])); break }
    }
    if (!gap) return null
  }
  const r = RAMPS.find((x) => gap >= x.min)!
  if (week >= r.strength.length || week < 0) return null
  return { gap, since, week, weeks: r.strength.length, strength: r.strength[week], run: r.run[week], noIntervals: week < r.noIntervals }
}

// ---------- 2. Fatigue check (several signals, not one) ----------
export const FATIGUE_WINDOW = 10 // days
export const FATIGUE_THRESHOLD = 3 // signals in the window bring the deload forward
export const FATIGUE_DAYS = 2 // ...from 2 different days at least

/** A tired or sore check-in (the readiness answer before a session). */
export const tiredCheckIn = (l: Log) => l.readiness === 'tired' || l.readiness === 'sore'

/** Fatigue signals over the 10 days up to `today`. days: the different days they came from.
 *  Founder, Dec 18, 2026: one bad day never brings the deload forward. A day gives 1 check-in signal at most, and the
 *  signals must come from 2 different days (fatigueDue). */
export function fatigue(logs: Log[], today = iso(todayLocal())): { score: number; reasons: string[]; days: number } {
  const from = iso(addDays(parseIso(today), -FATIGUE_WINDOW))
  const recent = logs.filter((l) => l.date > from && l.date <= today)
  const avg = (l: StrengthLog) => l.exercises.reduce((x, e) => x + e.rpe, 0) / Math.max(1, l.exercises.length)
  const heavy = recent.filter((l): l is StrengthLog => l.type === 'strength' && avg(l) >= 9.5)
  const hard = recent.filter((l): l is RunLog => l.type === 'run' && l.sessionId !== 'intervals' && l.stage == null && l.rpe >= 7)
  const max = recent.filter((l): l is RunLog => l.type === 'run' && l.sessionId === 'intervals' && l.rpe >= 9.5)
  const tiredDays = [...new Set(recent.filter(tiredCheckIn).map((l) => l.date))]
  const heavyLifts = heavy.length, hardEasy = hard.length, maxIntervals = max.length, tired = tiredDays.length
  const reasons: string[] = []
  if (heavyLifts) reasons.push(`${heavyLifts} lifting session${heavyLifts > 1 ? 's' : ''} at RPE 9.5 or more`)
  if (hardEasy) reasons.push(`${hardEasy} easy run${hardEasy > 1 ? 's' : ''} that felt hard`)
  if (maxIntervals) reasons.push(`${maxIntervals} interval session${maxIntervals > 1 ? 's' : ''} at max effort`)
  if (tired) reasons.push(`${tired} check-in${tired > 1 ? 's' : ''} tired or sore`)
  const days = new Set([...heavy, ...hard, ...max].map((l) => l.date).concat(tiredDays)).size
  return { score: heavyLifts + hardEasy + maxIntervals + tired, reasons, days }
}
/** True when the fatigue signals bring the deload forward: 3 or more, from 2 different days at least. */
export const fatigueDue = (f: { score: number; days: number }) => f.score >= FATIGUE_THRESHOLD && f.days >= FATIGUE_DAYS

// ---------- 2b. Still tired, sick: easy-only days (founder, Dec 18, 2026) ----------
/** "Still tired" (CHG-16): 4 tired or sore check-ins on different days within 14 days, or 2 in the 7 days right after a
 *  deload. Then 7 easy-only days. */
export const STILL_TIRED = { days: 14, n: 4, afterDeload: 2, easyDays: 7 }
/** Sick with fever or chest symptoms (SEC-16): back with as many easy-only days as days sick, 2 at least. */
export const SICK_EASY_MIN = 2

/** Sessions pause on day `ref`: sick with fever or chest symptoms from `from`, until the symptom-free day `to`. */
export const sickPaused = (p: Pick<Profile, 'sick'>, ref: string) => !!p.sick && ref >= p.sick.from && (!p.sick.to || ref < p.sick.to)

/** The easy-only days around day `ref`, or null. No load increases, intervals run easy. until: the last easy day (ISO).
 *  'tired': the 7 days after "Still tired" fired. 'sick': the days after a sick spell, as many as days sick (2 at least),
 *  from the symptom-free day; also while sessions are paused (nothing runs then). */
export function easyOnly(p: Pick<Profile, 'sick' | 'stillTired'>, ref: string): { why: 'tired' | 'sick'; until: string } | null {
  const sk = p.sick
  if (sk && ref >= sk.from) {
    if (!sk.to) return { why: 'sick', until: ref }
    const until = iso(addDays(parseIso(sk.to), Math.max(SICK_EASY_MIN, daysBetween(sk.from, sk.to)) - 1))
    if (ref <= until) return { why: 'sick', until }
  }
  const st = p.stillTired
  if (st && ref >= st.on) {
    const until = iso(addDays(parseIso(st.on), STILL_TIRED.easyDays - 1))
    if (ref <= until) return { why: 'tired', until }
  }
  return null
}

/** The first quality run back after 7 to 10 full days off (founder, Dec 18, 2026): no quality run logged since the break.
 *  A threshold run with 1 fewer rep then. */
export function firstQualityBack(logs: Log[], ref: string): boolean {
  const dates = [...new Set(logs.map((l) => l.date))].filter((d) => d < ref).sort()
  if (!dates.length) return false
  let end: string | null = null
  const lastGap = daysBetween(dates[dates.length - 1], ref)
  if (lastGap >= QUALITY_BACK.min) end = lastGap < QUALITY_BACK.max ? dates[dates.length - 1] : null
  else for (let i = dates.length - 1; i > 0; i--) {
    const g = daysBetween(dates[i - 1], dates[i])
    if (g >= QUALITY_BACK.min) { end = g < QUALITY_BACK.max ? dates[i - 1] : null; break }
  }
  if (!end) return false
  return !logs.some((l) => l.type === 'run' && l.sessionId === 'intervals' && l.stage == null && !l.easy && l.date > end! && l.date < ref)
}

// ---------- 3. Pain ----------
export const ZONES: { k: BodyZone; label: string }[] = [
  { k: 'knee', label: 'Knee' }, { k: 'back', label: 'Lower back' }, { k: 'shoulder', label: 'Shoulder' },
  { k: 'hip', label: 'Hip' }, { k: 'ankle', label: 'Ankle or shin' }, { k: 'elbow', label: 'Elbow or wrist' },
]
export const zoneLabel = (z: BodyZone) => ZONES.find((x) => x.k === z)!.label.toLowerCase()

const PATTERN_STRESS: Record<Exercise['pattern'], BodyZone[]> = {
  squat: ['knee', 'hip', 'back'], hinge: ['back', 'hip'], lunge: ['knee', 'hip', 'ankle'], quad: ['knee'], glute: ['hip'], calf: ['ankle'],
  hpush: ['shoulder', 'elbow'], vpush: ['shoulder', 'elbow'], fly: ['shoulder'], raise: ['shoulder'],
  hpull: ['back', 'elbow'], vpull: ['shoulder', 'elbow'], biceps: ['elbow'], triceps: ['elbow'], core: ['back'], conditioning: ['back'],
}
const EX_STRESS: Record<string, BodyZone[]> = {
  'leg-press': ['knee', 'hip'], 'hack-squat': ['knee', 'hip'], 'goblet-squat': ['knee', 'hip'], 'leg-curl': ['knee'],
  'cable-row': ['elbow'], 'machine-row': ['elbow'], 'db-row': ['elbow'], 'chest-press-machine': ['shoulder'], plank: [],
  'trap-bar-deadlift': ['back', 'hip', 'knee'], 'hip-thrust': ['hip'],
}
export const stressOf = (ex: Exercise): BodyZone[] => EX_STRESS[ex.id] ?? PATTERN_STRESS[ex.pattern]
export const RUN_STRESS: BodyZone[] = ['knee', 'ankle', 'hip']

const PAIN_MEMORY = 2 // a zone stays protected until 2 sessions in a row are pain-free
const PAIN_MAX_AGE = 10 // days: an old report no longer counts

export function activePain(logs: Log[], ref: string): BodyZone[] {
  const last = [...logs].filter((l) => l.date <= ref).sort((a, b) => a.date.localeCompare(b.date)).slice(-PAIN_MEMORY)
  const from = iso(addDays(parseIso(ref), -PAIN_MAX_AGE))
  return [...new Set(last.filter((l) => l.date >= from).flatMap((l) => l.pain ?? []))]
}

/** Zones reported in 3 sessions or more over 3 weeks: time to see a physio. */
export function recurringPain(logs: Log[], today = iso(todayLocal())): BodyZone[] {
  const from = iso(addDays(parseIso(today), -21))
  const count: Partial<Record<BodyZone, number>> = {}
  for (const l of logs) if (l.date >= from) for (const z of l.pain ?? []) count[z] = (count[z] ?? 0) + 1
  return (Object.keys(count) as BodyZone[]).filter((z) => (count[z] ?? 0) >= 3)
}

// ---------- 4. Run-walk until 30 min non-stop ----------
// [run seconds, walk seconds, repeats]. 2 comfortable sessions (RPE 6 or less) move to the next stage.
export const WALK_STAGES: [number, number, number][] = [
  [60, 90, 8], [90, 90, 8], [120, 60, 8], [180, 60, 6], [300, 60, 5], [480, 60, 3], [600, 60, 3], [900, 60, 2],
]

export function walkStage(p: Profile, logs: Log[]): number | null {
  if (p.mode !== 'hybrid' || p.runBase !== false) return null
  let stage = 0, ok = 0
  const runs = logs.filter((l): l is RunLog => l.type === 'run' && l.stage != null).sort((a, b) => a.date.localeCompare(b.date))
  for (const r of runs) {
    if (r.stage !== stage) continue
    if (r.rpe <= 6) { ok++; if (ok >= 2) { stage++; ok = 0 } }
    else if (r.rpe >= 9) { stage = Math.max(0, stage - 1); ok = 0 }
  }
  return stage >= WALK_STAGES.length ? null : stage
}

// ---------- 5. Paces learned from real runs ----------
/** Easy-run pace guide from the last 3 easy or long runs, corrected by heart rate or effort. */
export function learnedEasyPace(p: Profile, logs: Log[]): { pace: number; n: number } | null {
  const z = zones(p.hr)
  const runs = logs.filter((l): l is RunLog => l.type === 'run' && l.sessionId !== 'intervals' && l.stage == null && l.distanceKm > 0.5 && l.durationSec > 600)
    .sort((a, b) => a.date.localeCompare(b.date)).slice(-3)
  if (!runs.length) return null
  const est = runs.map((r) => {
    const pace = r.durationSec / r.distanceKm
    if (z && r.avgHr) return r.avgHr > z[1].hi ? pace + 10 : pace // above zone 2: next time slower
    return r.rpe >= 6 ? pace + 10 : pace // no heart rate: effort decides
  })
  let pace = est.reduce((a, b) => a + b, 0) / est.length
  if (p.fiveK) { const ref = (p.fiveK / 5) * 1.27; pace = Math.min(ref * 1.25, Math.max(ref * 0.85, pace)) } // guard against bad logs
  return { pace, n: runs.length }
}

/** Interval tuning from the last interval sessions. */
export function intervalTune(logs: Log[]): { paceK: number; reps: number; why: string } | null {
  const iv = logs.filter((l): l is RunLog => l.type === 'run' && l.sessionId === 'intervals' && l.stage == null && !l.easy).sort((a, b) => a.date.localeCompare(b.date))
  const last = iv[iv.length - 1]
  if (!last) return null
  if (last.rpe >= 9.5) return { paceK: 1, reps: -1, why: 'Your last intervals felt maximal: 1 fewer rep, same pace. Finishing every rep at the target builds more speed than failing the last one.' }
  const two = iv.slice(-2)
  if (two.length === 2 && two.every((l) => l.rpe <= 6.5)) return { paceK: 0.985, reps: 0, why: 'Your last 2 interval sessions felt 6/10 or easier: reps 1.5% faster. Log a 5K result to reset every pace.' }
  return null
}

// ---------- 6. Race ----------
export const RACE_LABEL: Record<RaceKind, string> = {
  '5k': '5K', '10k': '10K', half: 'Half marathon', marathon: 'Marathon', hyrox: 'HYROX', athx: 'ATHX',
  'deka-fit': 'DEKA FIT', 'deka-mile': 'DEKA MILE', 'deka-strong': 'DEKA STRONG',
  powerlifting: 'Powerlifting meet', streetlifting: 'Streetlifting meet', physique: 'Physique show',
}
/** A running race of any distance trains as the nearest standard one (5K, 10K, half, marathon), nearest by ratio:
 *  up to 7 km as a 5K (the 5K and 10K meet at 7.07 km), 8 to 14 km as a 10K, 15 km as a half marathon, 30 km as a
 *  marathon. */
export function runKindOf(km: number): RaceKind {
  const std: [RaceKind, number][] = [['5k', 5], ['10k', 10], ['half', 21.1], ['marathon', 42.2]]
  return std.reduce((a, b) => (Math.abs(Math.log(km / b[1])) < Math.abs(Math.log(km / a[1])) ? b : a))[0]
}
/** A race's name as she entered it: "15K", "Trail 15K", "Trail half marathon", else the kind's label. */
export function raceLabelOf(r: { kind: RaceKind; km?: number; trail?: true }): string {
  const base = r.km ? `${r.km}K` : RACE_LABEL[r.kind]
  return r.trail ? `Trail ${r.km || r.kind === '5k' || r.kind === '10k' ? base : base.toLowerCase()}` : base
}
/** Every kind, in the order the race question and Profile list them. */
export const RACE_KINDS: RaceKind[] = ['hyrox', 'athx', 'deka-fit', 'deka-mile', 'deka-strong', '5k', '10k', 'half', 'marathon', 'powerlifting', 'streetlifting', 'physique']
/** Kinds the plan trains for (race block, 2-week taper, race week). The others keep their date for a countdown only:
 *  strength meets and physique shows change no training until Diogo defines peaking. */
export const RACE_TRAINS: Record<RaceKind, boolean> = {
  '5k': true, '10k': true, half: true, marathon: true, hyrox: true, athx: true, 'deka-fit': true, 'deka-mile': true, 'deka-strong': true,
  powerlifting: false, streetlifting: false, physique: false,
}
// Long-run build in the race block: minutes added at most, and the cap. ATHX runs like HYROX; DEKA FIT and DEKA MILE
// hold 5 km or less of running, so no bonus; DEKA STRONG has no running, so no bonus and no cap. Countdown-only kinds
// never reach baseMins (weeksToRace is null for them).
export const RACE_LONG_BONUS: Record<RaceKind, number> = {
  '5k': 0, '10k': 5, half: 15, marathon: 30, hyrox: 5, athx: 5, 'deka-fit': 0, 'deka-mile': 0, 'deka-strong': 0,
  powerlifting: 0, streetlifting: 0, physique: 0,
}
export const RACE_LONG_CAP: Record<RaceKind, number> = {
  '5k': 60, '10k': 75, half: 105, marathon: 150, hyrox: 75, athx: 75, 'deka-fit': 60, 'deka-mile': 60, 'deka-strong': Infinity,
  powerlifting: Infinity, streetlifting: Infinity, physique: Infinity,
}

/** The 4 families of the competition question and the dashboard (photo, icon, order). */
export type RaceFamily = 'hybrid' | 'run' | 'strength' | 'physique'
export const RACE_FAMILY: Record<RaceKind, RaceFamily> = {
  hyrox: 'hybrid', athx: 'hybrid', 'deka-fit': 'hybrid', 'deka-mile': 'hybrid', 'deka-strong': 'hybrid',
  '5k': 'run', '10k': 'run', half: 'run', marathon: 'run',
  powerlifting: 'strength', streetlifting: 'strength', physique: 'physique',
}

// ---------- 7. Target (no competition) ----------
export const TARGET_LABEL: Record<TargetKind, string> = {
  heavier: 'Lift heavier', faster: 'Run faster', longer: 'Run longer', muscle: 'Build muscle', fat: 'Lose fat', consistent: 'Stay consistent',
}
/** Targets that change the training (through the focus rules, plan.ts targetFocus). The others keep the plan as it is
 *  until Diogo sets their rules: the screen says "Your training stays the same." */
export const TARGET_TRAINS: Record<TargetKind, boolean> = { heavier: true, faster: true, longer: true, muscle: false, fat: false, consistent: false }

/** Weeks from week w to the race week (0 = race week, -1 = week after). null without a race the plan trains for.
 *  A competition with "No date yet" (Profile.plannedRace) has no date: it is never read here, so nothing changes. */
export function weeksToRace(p: Profile, w: number): number | null {
  // Races belong to hybrid plans: a strength-only member who switched mode keeps the date for later, unused.
  // Strength meets and physique shows keep their date for a countdown only (RACE_TRAINS).
  if (p.mode !== 'hybrid' || !p.race?.date || !RACE_TRAINS[p.race.kind]) return null
  return weekIndexOf(p.startDate, parseIso(p.race.date)) - w
}
export const raceDay = (p: Profile) => (p.race ? (parseIso(p.race.date).getDay() + 6) % 7 : null)

export const exName = (id: string) => byId(id).name
