// Responder audit: the real engine follows members who respond differently to the same plan, for 24 weeks.
// Each lift has a true max that grows by the member's response rate when the sets are hard enough (RPE 7 or more), and
// a fatigue that grinding sets (RPE 9 or more) add and easy weeks clear. Each session the member lifts the suggested
// load: the reps asked when she can (stopping at 1 rep left at worst), and logs the RPE her true max gives.
// Responders: fast (found weight far under her max, quick gains), normal, slow (slow gains, more bad days, fatigue
// builds faster), slump (normal, then 4 weeks of poor sleep: 10% weaker and tired check-ins). Writes JSON to argv[2].
// Run: vite build --ssr scripts/coaching-responders.ts, then node on the output.
import { weekPlan, deloadNeedDue, deloadKind, fatigueDeload } from '../src/engine/plan'
import { suggest } from '../src/engine/progress'
import { byId } from '../src/data/exercises'
import { iso, addDays, mondayOf, todayLocal, dateOf } from '../src/engine/dates'
import type { Profile, Log, StrengthLog, RunLog, PlannedSession } from '../src/engine/types'
import { writeFileSync } from 'node:fs'

const WEEKS = 24
const start = iso(addDays(mondayOf(todayLocal()), -7 * WEEKS))
const B = { swaps: {}, startDate: start, firstDay: 0, block4: 0, hr: { age: 30 } }
const P = (o: Partial<Profile>) => ({ ...B, baselines: {}, ...o } as Profile)
const FOUND: Record<string, Record<string, number>> = {
  beginner: { 'back-squat': 40, bench: 30, 'barbell-row': 30, rdl: 40, 'overhead-press': 20, ohp: 20, deadlift: 50 },
  intermediate: { 'back-squat': 80, bench: 60, 'barbell-row': 55, rdl: 80, 'overhead-press': 40, ohp: 40, deadlift: 110 },
  advanced: { 'back-squat': 120, bench: 90, 'barbell-row': 80, rdl: 120, 'overhead-press': 55, ohp: 55, deadlift: 160 },
}
const DB_FOUND: Record<string, number> = { beginner: 8, intermediate: 16, advanced: 24 }

interface Responder { k: string; start: number; rate: Record<string, number>; bad: number; badCut: number; fat: number; slump?: [number, number] }
// start: true max over the found weight's 6-rep max at RPE 6 (1.33). rate: weekly gain of the true max, by level.
const RESP: Responder[] = [
  { k: 'fast', start: 1.25, rate: { beginner: 0.03, intermediate: 0.01, advanced: 0.005 }, bad: 15, badCut: 0.05, fat: 0.01 },
  { k: 'normal', start: 1.05, rate: { beginner: 0.018, intermediate: 0.006, advanced: 0.003 }, bad: 10, badCut: 0.05, fat: 0.012 },
  { k: 'slow', start: 0.97, rate: { beginner: 0.007, intermediate: 0.0025, advanced: 0.0012 }, bad: 5, badCut: 0.07, fat: 0.02 },
  { k: 'slump', start: 1.05, rate: { beginner: 0.018, intermediate: 0.006, advanced: 0.003 }, bad: 10, badCut: 0.05, fat: 0.012, slump: [8, 11] },
]

const PERSONAS = [
  { k: 'novstr', who: 'Débutant muscu seule, 3 jours', p: P({ name: 'K', mode: 'strength', days: [0, 2, 4], experience: 'beginner', setup: 'gym', fiveK: null }) },
  { k: 'lea', who: 'Débutante hybride, 3 jours, 8 km/sem', p: P({ name: 'B', mode: 'hybrid', priority: 'balanced', days: [0, 2, 4], experience: 'beginner', setup: 'gym', fiveK: 1860, runWeek: 8 }) },
  { k: 'paul', who: 'Intermédiaire muscu seule, 4 jours', p: P({ name: 'J', mode: 'strength', days: [0, 2, 4, 5], experience: 'intermediate', setup: 'gym', fiveK: null }) },
  { k: 'k10', who: 'Intermédiaire hybride, 4 jours, 10K en semaine 16', p: P({ name: 'D', mode: 'hybrid', priority: 'balanced', days: [0, 1, 3, 5], experience: 'intermediate', setup: 'gym', fiveK: 1500, runWeek: 20, race: { kind: '10k', date: iso(dateOf(start, 15, 6)) } as Profile['race'] }) },
  { k: 'marc', who: 'Avancé hybride, force d\'abord, 4 jours', p: P({ name: 'I', mode: 'hybrid', priority: 'strength', days: [0, 1, 3, 5], experience: 'advanced', setup: 'gym', fiveK: 1380, runWeek: 15 }) },
]

const r05 = (x: number) => Math.round(x * 2) / 2
function simulate(per: typeof PERSONAS[number], rs: Responder) {
  let p = per.p
  const logs: Log[] = []
  const lift: Record<string, { max: number; fat: number; trained: boolean }> = {}
  const weeks: unknown[] = []
  let seed = 7
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  for (let w = 0; w < WEEKS; w++) {
    const slump = rs.slump && w >= rs.slump[0] && w <= rs.slump[1]
    const need = deloadNeedDue(p, w, logs)
    if (need) p = { ...p, deloadNeed: [...(p.deloadNeed ?? []), need] }
    let all: PlannedSession[]
    try { all = weekPlan(p, w, undefined, logs) } catch (e) { weeks.push({ w, error: String(e) }); continue }
    const exs: unknown[] = []
    for (const s of all.filter((x) => x.day != null).sort((a, b) => a.day! - b.day!)) {
      const date = iso(dateOf(start, w, s.day!))
      const tired = slump && (s.day! % 2 === 0)
      if (s.kind === 'strength') {
        const log: StrengthLog = { type: 'strength', key: s.key, week: w, sessionId: s.id, date, durationSec: s.durationMin * 60, exercises: [], ...(tired ? { readiness: 'tired' as const } : {}) }
        const bad = rnd() < 1 / rs.bad ? rs.badCut : 0
        for (const pe of s.exercises) {
          const ex = byId(pe.exId)
          if (ex.loadType !== 'weight') continue
          const sg = suggest(p, logs, pe, w)
          const first = /dumbbell/i.test(ex.name) ? DB_FOUND[p.experience] : FOUND[p.experience][pe.exId] ?? 10
          const kg = sg.tag === 'calibrate' ? first : sg.weight ?? first
          const L = lift[pe.exId] ??= { max: first * (1 + 10 / 30) * rs.start, fat: 0, trained: false }
          const cap = L.max * (1 - L.fat) * (1 - bad) * (slump ? 0.9 : 1)
          const can = 30 * (cap / kg - 1) // reps to failure on set 1
          const sets = []
          let last = 0, lastLeft = 0
          for (let k = 0; k < sg.sets; k++) {
            const ck = can - 0.7 * k // later sets lose reps
            const r = Math.max(1, Math.min(sg.reps, Math.floor(ck - 1)))
            sets.push({ w: kg, r, done: true }); last = r; lastLeft = ck - r
          }
          const rpe = Math.max(5, Math.min(10, r05(10 - lastLeft)))
          log.exercises.push({ exId: pe.exId, rpe, sets })
          if (rpe >= 7) L.trained = true
          if (rpe >= 9) L.fat += rs.fat
          if (pe.main) exs.push({ id: pe.exId, day: s.day, kg, sets: sg.sets, reps: sg.reps, done: sets.map((x) => x.r), rpe, tag: sg.tag, max: Math.round(L.max * 10) / 10, work: Math.round(kg * (1 + (last + Math.max(0, 10 - rpe)) / 30) * 10) / 10 })
        }
        logs.push(log)
        const fd = fatigueDeload(p, w, logs, date, all.filter((x) => x.day != null && x.day > s.day!).length)
        if (fd) p = { ...p, deloads: [...(p.deloads ?? []), fd] }
      } else {
        const r = s.run!
        const log: RunLog = { type: 'run', key: s.key, week: w, sessionId: s.id, date, durationSec: Math.round(r.totalMin * 60), distanceKm: r.distanceKm, rpe: r.type === 'intervals' ? 7 : r.type === 'long' ? 5 : 4, ...(tired ? { readiness: 'tired' as const } : {}) }
        logs.push(log)
      }
    }
    // End of week: trained lifts grow, fatigue clears (most of it in a deload week)
    const dk = deloadKind(p, w)
    for (const L of Object.values(lift)) {
      if (L.trained && !dk) L.max *= 1 + rs.rate[p.experience] * (1 - Math.min(0.8, L.fat * 8))
      L.fat = Math.max(0, L.fat * (dk ? 0.2 : 0.75))
      L.trained = false
    }
    weeks.push({ w, deload: dk, exs })
  }
  return { k: per.k, who: per.who, resp: rs.k, weeks }
}

const out = PERSONAS.flatMap((per) => RESP.map((rs) => simulate(per, rs)))
writeFileSync(process.argv[2] ?? 'responders.json', JSON.stringify(out))
console.log(`wrote ${out.length} runs x ${WEEKS} weeks`)
