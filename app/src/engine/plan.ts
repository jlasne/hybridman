// Plan engine. Every rule here is a default suggestion that Diogo validates.
import { byId, available, pickFor, SETUP_EQUIPMENT, type Pattern } from '../data/exercises'
import { DAY_LONG, fmtPace } from './dates'
import type { Log, PlannedExercise, PlannedSession, Profile, RunPlan, RunStep, SessionId, WeekOverride } from './types'

export const BLOCK_LEN = 5 // 4 build weeks + 1 deload week
export const blockWeek = (w: number) => ((w % BLOCK_LEN) + BLOCK_LEN) % BLOCK_LEN
export const isDeload = (w: number) => blockWeek(w) === BLOCK_LEN - 1
export const blockNum = (w: number) => Math.floor(w / BLOCK_LEN)

type Focus = 'lower' | 'upper' | 'full' | 'run'
interface Meta { title: string; short: string; kind: 'strength' | 'run'; focus: Focus }

export const META: Record<SessionId, Meta> = {
  lower: { title: 'Lower body', short: 'Legs', kind: 'strength', focus: 'lower' },
  lower_b: { title: 'Lower body B', short: 'Legs B', kind: 'strength', focus: 'lower' },
  upper: { title: 'Upper body', short: 'Upper', kind: 'strength', focus: 'upper' },
  upper_b: { title: 'Upper body B', short: 'Upper B', kind: 'strength', focus: 'upper' },
  full_a: { title: 'Full body A', short: 'Full A', kind: 'strength', focus: 'full' },
  full_b: { title: 'Full body B', short: 'Full B', kind: 'strength', focus: 'full' },
  easy: { title: 'Easy run', short: 'Easy', kind: 'run', focus: 'run' },
  intervals: { title: 'Intervals', short: 'Intervals', kind: 'run', focus: 'run' },
  long: { title: 'Long run', short: 'Long', kind: 'run', focus: 'run' },
}

interface Slot { pattern: Pattern; repMin: number; repMax: number; main?: boolean; prefer?: string[] }

const TEMPLATES: Partial<Record<SessionId, Slot[]>> = {
  lower: [
    { pattern: 'squat', repMin: 6, repMax: 8, main: true },
    { pattern: 'hinge', repMin: 8, repMax: 10 },
    { pattern: 'lunge', repMin: 10, repMax: 12 },
    { pattern: 'core', repMin: 30, repMax: 45 },
  ],
  lower_b: [
    { pattern: 'hinge', repMin: 5, repMax: 7, main: true, prefer: ['deadlift', 'db-rdl'] },
    { pattern: 'squat', repMin: 8, repMax: 10, prefer: ['leg-press', 'goblet-squat', 'back-squat'] },
    { pattern: 'lunge', repMin: 8, repMax: 10, prefer: ['bulgarian', 'db-lunge', 'reverse-lunge'] },
    { pattern: 'core', repMin: 8, repMax: 12, prefer: ['hanging-knee', 'plank'] },
  ],
  upper: [
    { pattern: 'hpush', repMin: 6, repMax: 8, main: true },
    { pattern: 'hpull', repMin: 8, repMax: 10 },
    { pattern: 'vpush', repMin: 8, repMax: 10 },
    { pattern: 'vpull', repMin: 8, repMax: 10 },
  ],
  upper_b: [
    { pattern: 'vpush', repMin: 6, repMax: 8, main: true },
    { pattern: 'vpull', repMin: 8, repMax: 10, prefer: ['lat-pulldown', 'pull-up', 'db-pullover'] },
    { pattern: 'hpush', repMin: 8, repMax: 12, prefer: ['db-bench', 'push-up', 'bench'] },
    { pattern: 'hpull', repMin: 10, repMax: 12, prefer: ['cable-row', 'db-row', 'barbell-row'] },
  ],
  full_a: [
    { pattern: 'squat', repMin: 6, repMax: 8, main: true },
    { pattern: 'hpush', repMin: 6, repMax: 8 },
    { pattern: 'hpull', repMin: 8, repMax: 10 },
    { pattern: 'core', repMin: 30, repMax: 45 },
  ],
  full_b: [
    { pattern: 'hinge', repMin: 6, repMax: 8, main: true },
    { pattern: 'vpush', repMin: 8, repMax: 10 },
    { pattern: 'vpull', repMin: 8, repMax: 10 },
    { pattern: 'lunge', repMin: 10, repMax: 12 },
  ],
}

// Rep ranges for bodyweight and timed moves
const OWN_RANGE: Record<string, [number, number]> = {
  'pull-up': [5, 10], 'push-up': [10, 20], 'reverse-lunge': [10, 14], 'hanging-knee': [8, 15], plank: [30, 60], 'row-erg': [240, 480],
}

export function sessionsFor(p: Profile): SessionId[] {
  const n = Math.min(6, Math.max(1, p.days.length))
  if (p.mode === 'strength') {
    const m: Record<number, SessionId[]> = {
      1: ['full_a'], 2: ['full_a', 'full_b'], 3: ['full_a', 'upper', 'full_b'],
      4: ['lower', 'upper', 'lower_b', 'upper_b'], 5: ['lower', 'upper', 'lower_b', 'upper_b', 'full_a'],
      6: ['lower', 'upper', 'lower_b', 'upper_b', 'full_a', 'full_b'],
    }
    return m[n]
  }
  const m: Record<number, SessionId[]> = {
    1: ['full_a'], 2: ['full_a', 'easy'],
    3: ['full_a', p.experience === 'beginner' ? 'easy' : 'intervals', 'full_b'],
    4: ['lower', 'upper', 'easy', 'intervals'], 5: ['lower', 'upper', 'easy', 'intervals', 'long'],
    6: ['lower', 'upper', 'easy', 'intervals', 'long', 'upper_b'],
  }
  return m[n]
}

// ---------- Scheduling ----------
const legLoad = (id: SessionId | null) => !!id && (META[id].focus === 'lower' || META[id].focus === 'full')
const isUpper = (id: SessionId | null) => !!id && META[id].focus === 'upper'

function pairPenalty(a: SessionId | null, b: SessionId | null): number {
  if (!a || !b) return 0
  let p = 0
  if (legLoad(a) && b === 'intervals') p += 10 // no hard running the day after legs
  if (a === 'long' && legLoad(b)) p += 6 // no legs the day after a long run
  if (legLoad(a) && legLoad(b)) p += 8 // never legs two days in a row
  if (a === 'intervals' && legLoad(b)) p += 4
  if ((a === 'intervals' && b === 'long') || (a === 'long' && b === 'intervals')) p += 5
  if (legLoad(a) && b === 'long') p += 3
  if (isUpper(a) && isUpper(b)) p += 4
  if (legLoad(a) && b === 'easy') p -= 1 // easy run after legs helps recovery
  return p
}

function weekScore(week: (SessionId | null)[]): number {
  let s = 0
  for (let d = 0; d < 7; d++) s += pairPenalty(week[d], week[(d + 1) % 7])
  week.forEach((id, d) => {
    if (id === 'long' && d >= 5) s -= 2 // long runs fit the weekend
  })
  return s
}

function permutations<T>(arr: T[]): T[][] {
  if (arr.length <= 1) return [arr]
  const out: T[][] = []
  arr.forEach((x, i) => {
    for (const rest of permutations([...arr.slice(0, i), ...arr.slice(i + 1)])) out.push([x, ...rest])
  })
  return out
}

/** Place sessions on free days. `fixed` holds days already taken (done sessions). */
export function assign(ids: SessionId[], days: number[], fixed: (SessionId | null)[] = Array(7).fill(null)): Partial<Record<SessionId, number>> {
  const free = [...days].sort((a, b) => a - b)
  const padded: (SessionId | null)[] = [...ids, ...Array(Math.max(0, free.length - ids.length)).fill(null)]
  let best: (SessionId | null)[] | null = null
  let bestScore = Infinity
  const seen = new Set<string>()
  for (const perm of permutations(padded)) {
    const sig = perm.join(',')
    if (seen.has(sig)) continue
    seen.add(sig)
    const week = [...fixed]
    perm.forEach((id, i) => { if (id) week[free[i]] = id })
    const sc = weekScore(week)
    if (sc < bestScore) { bestScore = sc; best = perm }
  }
  const out: Partial<Record<SessionId, number>> = {}
  best?.forEach((id, i) => { if (id) out[id] = free[i] })
  return out
}

// ---------- Explanations ----------
function why(id: SessionId, week: (SessionId | null)[], day: number): string {
  const prev = week[(day + 6) % 7]
  const next = week[(day + 1) % 7]
  const t = (x: SessionId) => META[x].title.toLowerCase()
  if (id === 'easy') {
    if (legLoad(prev)) return `Easy run the day after ${t(prev!)}: low effort keeps blood moving and helps your legs recover.`
    return 'Easy run: builds your aerobic base at a pace you can talk at, without taxing tomorrow.'
  }
  if (id === 'intervals') {
    if (!legLoad(prev)) return `Intervals on ${DAY_LONG[day]}: no leg session the day before, so your legs are fresh for hard running.`
    return 'Intervals after legs is the only fit this week. Start the first rep easy and judge by feel.'
  }
  if (id === 'long') {
    if (!legLoad(next)) return `Long run on ${DAY_LONG[day]}: no leg session the next day, so you recover fully.`
    return 'Long run before a leg day: keep it fully easy so the lift is not compromised.'
  }
  if (legLoad(id)) {
    if (next === 'easy') return `${META[id].title} on ${DAY_LONG[day]}, easy run the next day by design: light running speeds up leg recovery.`
    if (prev === 'intervals' || prev === 'long') return `${META[id].title} today: your hard run was yesterday, keep the first sets light until you feel warm.`
    return `${META[id].title} on ${DAY_LONG[day]}: no hard run the day before, so your legs are fresh for heavy work.`
  }
  if (legLoad(prev)) return 'Upper body today: your legs rest from yesterday while you train push and pull.'
  return 'Upper body today: push and pull, with legs fully at rest.'
}

// ---------- Exercises ----------
export function plannedExercises(p: Profile, id: SessionId, w: number): PlannedExercise[] {
  const slots = TEMPLATES[id] ?? []
  const eq = SETUP_EQUIPMENT[p.setup]
  return slots.map((s, i) => {
    const slot = `${id}.${i}`
    const swapped = p.swaps[slot] ? byId(p.swaps[slot]) : null
    const ex = swapped && available(swapped, eq) ? swapped : pickFor(s.pattern, eq, s.prefer)
    const range = ex.loadType === 'weight' ? [s.repMin, s.repMax] : OWN_RANGE[ex.id] ?? [8, 15]
    let sets = s.main ? (p.experience === 'beginner' ? 3 : 4) : 3
    if (isDeload(w)) sets = Math.max(2, sets - 1)
    const rest = s.main ? 150 : ex.compound ? 120 : 60
    return { slot, exId: ex.id, sets, repMin: range[0], repMax: range[1], rest, main: !!s.main }
  })
}

// ---------- Running ----------
const DEFAULT_PACE = 390 // 6:30 per km, used only to estimate distance when no 5 km time is known

export function runPlan(p: Profile, id: SessionId, w: number): RunPlan {
  const bw = blockWeek(w)
  const blk = blockNum(w)
  const deload = isDeload(w)
  const beg = p.experience === 'beginner'
  const p5 = p.fiveK ? p.fiveK / 5 : null
  const noPace = 'No 5 km time yet: run by feel. Add one in Profile and every pace becomes exact.'

  if (id === 'intervals') {
    const table: [number, number][] = [[5, 800], [6, 800], [4, 1000], [5, 1000]]
    let [reps, dist] = deload ? [4, 400] : table[bw]
    if (beg && !deload) reps -= 1
    if (!deload) reps += Math.min(blk, 2)
    const pace = p5 ? p5 * (deload ? 1.05 : 1) : undefined
    const steps: RunStep[] = [{ label: 'Warm-up jog', kind: 'warmup', durationSec: 600, pace: p5 ? p5 * 1.3 : undefined, effort: 'Very easy', zone: 2 }]
    for (let i = 0; i < reps; i++) {
      steps.push({ label: `Rep ${i + 1} of ${reps}`, kind: 'run', distanceM: dist, pace, effort: deload ? 'Smooth, not hard' : 'Hard, 5 km race effort', zone: deload ? 3 : 4 })
      if (i < reps - 1) steps.push({ label: 'Recovery jog', kind: 'recover', durationSec: dist >= 1000 ? 150 : 120, effort: 'Walk or slow jog', zone: 1 })
    }
    steps.push({ label: 'Cool-down jog', kind: 'cooldown', durationSec: 600, pace: p5 ? p5 * 1.3 : undefined, effort: 'Very easy', zone: 1 })
    const repSec = (dist / 1000) * (pace ?? DEFAULT_PACE * 0.85)
    const totalSec = 1200 + reps * repSec + (reps - 1) * (dist >= 1000 ? 150 : 120)
    const distanceKm = 2 * (600 / (p5 ? p5 * 1.3 : DEFAULT_PACE)) + (reps * dist) / 1000 + ((reps - 1) * 0.25)
    return {
      type: 'intervals', steps, totalMin: Math.round(totalSec / 60), distanceKm: round1(distanceKm),
      summary: `${reps} × ${dist} m`,
      lead: 'pace', zone: deload ? 3 : 4,
      goal: deload ? 'Keep the feel of speed while fatigue drops. Run the reps smooth: you should finish feeling you had more.'
        : 'Raise your speed. Pace rules this run: hit the target on every rep, the last one included. Heart rate lags 30 to 60 s behind effort, so ignore it during reps. Before each new rep, check it has dropped back toward zone 2.',
      paceWhy: deload ? 'Deload week: short reps, run smooth rather than hard. You keep the feel of speed while fatigue drops.'
        : p5 ? `Reps at ${fmtPace(p5)} per km, your 5 km race pace. Hard enough to raise your speed, short enough to recover between reps.` : noPace,
    }
  }

  const isLong = id === 'long'
  const base = isLong ? [45, 50, 55, 60][Math.min(bw, 3)] + Math.min(blk * 5, 20) - (beg ? 10 : 0)
    : [30, 35, 35, 40][Math.min(bw, 3)] + Math.min(blk * 5, 15) - (beg ? 5 : 0)
  const mins = deload ? (isLong ? 35 : 25) : base
  const pace = p5 ? p5 * (isLong ? 1.3 : 1.27) : undefined
  const distanceKm = round1((mins * 60) / (pace ?? DEFAULT_PACE))
  const prevMins = bw === 0 ? null : (isLong ? [45, 50, 55, 60] : [30, 35, 35, 40])[bw - 1] + Math.min(blk * 5, isLong ? 20 : 15) - (beg ? (isLong ? 10 : 5) : 0)
  const volume = deload ? 'Deload week: shorter run, same easy effort.'
    : prevMins === null ? 'First week of the block: base volume.'
    : mins > prevMins ? `+${mins - prevMins} min vs last week: run volume rises step by step, then drops on the deload week.`
    : 'Same duration as last week: you consolidate before the next step.'
  return {
    type: isLong ? 'long' : 'easy',
    steps: [{ label: isLong ? 'Long run' : 'Easy run', kind: 'run', durationSec: mins * 60, pace, effort: 'Conversational: you can speak full sentences', zone: 2 }],
    lead: 'hr', zone: 2,
    goal: isLong
      ? 'Time on feet. Heart rate rules this run: stay in zone 2 from start to finish. It drifts up in the last third, so slow down or walk a few steps when you pass the top of the zone. The pace is only a guide.'
      : 'Build your aerobic base without tiring your legs for the next lift. Heart rate rules this run: stay in zone 2, even if it means slowing down or walking up hills. The pace is only a guide, it changes with heat, sleep and fatigue.',
    totalMin: mins,
    distanceKm,
    summary: `${mins} min ${isLong ? 'long run' : 'easy'}`,
    paceWhy: (p5 ? `${fmtPace(pace!)} per km: your 5 km pace is ${fmtPace(p5)}. ${isLong ? 'Long runs sit about 30% slower: time on feet matters more than speed.' : 'Easy runs sit about 25% slower, so you build endurance without hurting tomorrow’s lift.'}` : noPace) + ' ' + volume,
  }
}

const round1 = (x: number) => Math.round(x * 10) / 10

// ---------- Week ----------
export function baseAssign(p: Profile, w = 1): Partial<Record<SessionId, number | null>> {
  const ids = sessionsFor(p)
  // Week 1 can start mid-week: only days from sign-up onward, most important sessions first
  if (w === 0 && p.firstDay != null && p.firstDay > 0) {
    const days = p.days.filter((d) => d >= p.firstDay!)
    const keep = [...ids].sort((a, b) => PRIORITY.indexOf(a) - PRIORITY.indexOf(b)).slice(0, days.length)
    const out: Partial<Record<SessionId, number | null>> = assign(keep, days)
    for (const id of ids) if (!keep.includes(id)) out[id] = null
    return out
  }
  return assign(ids, p.days)
}

export function weekPlan(p: Profile, w: number, ov: WeekOverride | undefined, logs: Log[]): PlannedSession[] {
  const ids = sessionsFor(p)
  const a: Partial<Record<SessionId, number | null>> = { ...baseAssign(p, w), ...(ov?.assign ?? {}) }
  // Done sessions sit on the day they were done
  for (const l of logs) if (l.week === w && ids.includes(l.sessionId)) a[l.sessionId] = weekdayFromIso(l.date)
  const week: (SessionId | null)[] = Array(7).fill(null)
  ids.forEach((id) => { const d = a[id]; if (d != null && !week[d]) week[d] = id })
  return ids.map((id) => {
    const m = META[id]
    const day = a[id] ?? null
    const exercises = m.kind === 'strength' ? plannedExercises(p, id, w) : []
    const run = m.kind === 'run' ? runPlan(p, id, w) : undefined
    const durationMin = run ? run.totalMin : Math.round((5 * 60 + exercises.reduce((s, e) => s + e.sets * (40 + e.rest), 0)) / 60 / 5) * 5
    return {
      key: `${w}:${id}`, week: w, id, kind: m.kind, title: m.title, short: m.short, day,
      durationMin, why: day == null ? (w === 0 && !ov?.assign?.[id] ? 'Your first week starts mid-week: this one joins from Monday.' : 'Dropped this week to protect recovery.') : why(id, week, day), exercises, run,
    }
  }).sort((x, y) => (x.day ?? 9) - (y.day ?? 9))
}

function weekdayFromIso(s: string): number {
  const [y, m, d] = s.split('-').map(Number)
  return (new Date(y, m - 1, d).getDay() + 6) % 7
}

const PRIORITY: SessionId[] = ['lower', 'intervals', 'upper', 'full_a', 'full_b', 'long', 'lower_b', 'upper_b', 'easy']

/** Missed-session handling: move what still fits, drop the least important, never stack. */
export function reconcile(p: Profile, w: number, todayIdx: number, ov: WeekOverride | undefined, logs: Log[], skippedToday: string[]): WeekOverride | null {
  const plan = weekPlan(p, w, ov, logs)
  const done = new Set(logs.filter((l) => l.week === w).map((l) => l.sessionId))
  const missed = plan.filter((s) => s.day != null && !done.has(s.id) && (s.day < todayIdx || (s.day === todayIdx && skippedToday.includes(s.key))))
  if (!missed.length) return null
  const firstFree = missed.some((s) => s.day === todayIdx) ? todayIdx + 1 : todayIdx
  const fixed: (SessionId | null)[] = Array(7).fill(null)
  plan.forEach((s) => { if (done.has(s.id) && s.day != null) fixed[s.day] = s.id })
  const remaining = plan.filter((s) => !done.has(s.id) && s.day != null).map((s) => s.id)
  const freeDays = p.days.filter((d) => d >= firstFree && !fixed[d])
  const keep = [...remaining].sort((a, b) => PRIORITY.indexOf(a) - PRIORITY.indexOf(b)).slice(0, freeDays.length)
  const dropped = remaining.filter((id) => !keep.includes(id))
  const placed = assign(keep, freeDays, fixed)
  const newAssign: Partial<Record<SessionId, number | null>> = { ...(ov?.assign ?? {}) }
  for (const id of keep) newAssign[id] = placed[id] ?? null
  for (const id of dropped) newAssign[id] = null

  const parts: string[] = []
  for (const s of missed) {
    const nd = newAssign[s.id]
    parts.push(nd == null ? `${s.title} is dropped this week.` : `${s.title} moves from ${DAY_LONG[s.day!]} to ${DAY_LONG[nd]}.`)
  }
  for (const id of dropped) if (!missed.find((m) => m.id === id)) parts.push(`${META[id].title} is dropped this week.`)
  const left = freeDays.length
  const reason = left === 0
    ? 'No training days left this week. Fresh start on Monday.'
    : `${left} training day${left > 1 ? 's' : ''} left this week, so ${keep.slice(0, 2).map((id) => META[id].title.toLowerCase()).join(' and ')} come${keep.length > 1 ? '' : 's'} first.`
  return { assign: newAssign, note: `${parts.join(' ')} ${reason} No catch-up: stacking sessions raises injury risk more than it builds fitness.`, seen: false }
}
