// Coaching audit: 12 member types followed for 24 weeks with the real engine. Every session done as planned: every set
// at RPE 8, every run at its planned time. Writes a JSON summary (weekly loads, sets per pattern, run minutes by type)
// to the path given as the first argument. Run: vite build --ssr scripts/coaching-audit.ts, then node on the output.
import { weekPlan, deloadNeedDue, deloadKind, blockNum, blockKind, racePhase, extraRunOffer, extraRunsPatch } from '../src/engine/plan'
import { suggest } from '../src/engine/progress'
import { byId } from '../src/data/exercises'
import { iso, addDays, mondayOf, todayLocal, dateOf } from '../src/engine/dates'
import type { Profile, Log, StrengthLog, RunLog, PlannedSession } from '../src/engine/types'
import { writeFileSync } from 'node:fs'

const WEEKS = 24
const start = iso(addDays(mondayOf(todayLocal()), -7 * WEEKS))
const raceOn = (w: number) => iso(dateOf(start, w, 6))
const B = { swaps: {}, startDate: start, firstDay: 0, block4: 0, hr: { age: 30 } }
// The weight found on a first time on a move, by level (kg)
const FOUND: Record<string, Record<string, number>> = {
  beginner: { 'back-squat': 40, bench: 30, 'barbell-row': 30, rdl: 40, 'overhead-press': 20, deadlift: 50 },
  intermediate: { 'back-squat': 80, bench: 60, 'barbell-row': 55, rdl: 80, 'overhead-press': 40, deadlift: 110 },
  advanced: { 'back-squat': 120, bench: 90, 'barbell-row': 80, rdl: 120, 'overhead-press': 55, deadlift: 160 },
}
const DB_FOUND: Record<string, number> = { beginner: 8, intermediate: 16, advanced: 24 }

interface Persona { k: string; who: string; yes: boolean; p: Profile }
const P = (o: Partial<Profile>) => ({ ...B, baselines: {}, ...o } as Profile)
const PERSONAS: Persona[] = [
  { k: 'novice2', who: 'Débutant total, 2 jours, haltères, ne court pas, veut perdre du gras', yes: false,
    p: P({ name: 'A', mode: 'hybrid', priority: 'balanced', days: [1, 4], experience: 'beginner', setup: 'dumbbells', fiveK: null, runBase: false, runWeek: 0, target: { kind: 'fat', weeks: 16, date: iso(dateOf(start, 15, 6)) } }) },
  { k: 'lea', who: 'Débutante hybride, 3 jours, salle, court 8 km/sem, sans objectif daté', yes: false,
    p: P({ name: 'B', mode: 'hybrid', priority: 'balanced', days: [0, 2, 4], experience: 'beginner', setup: 'gym', fiveK: 1860, runWeek: 8 }) },
  { k: 'senior', who: 'Débutant 62 ans, hybride, 3 jours, salle, court 5 km/sem', yes: false,
    p: P({ name: 'C', mode: 'hybrid', priority: 'balanced', days: [0, 2, 4], experience: 'beginner', setup: 'gym', fiveK: 2100, runWeek: 5, hr: { age: 62 }, body: { age: 62 } as Profile['body'] }) },
  { k: 'k10', who: 'Intermédiaire hybride équilibré, 4 jours, salle, 20 km/sem, 10K en semaine 16', yes: true,
    p: P({ name: 'D', mode: 'hybrid', priority: 'balanced', days: [0, 1, 3, 5], experience: 'intermediate', setup: 'gym', fiveK: 1500, runWeek: 20, race: { kind: '10k', date: raceOn(15) } as Profile['race'] }) },
  { k: 'half', who: 'Coureuse intermédiaire, course d\'abord, 5 jours, maison, 30 km/sem, semi en semaine 16', yes: true,
    p: P({ name: 'E', mode: 'hybrid', priority: 'run', days: [0, 1, 3, 5, 6], experience: 'intermediate', setup: 'home', fiveK: 1500, runWeek: 30, race: { kind: 'half', date: raceOn(15) } as Profile['race'] }) },
  { k: 'marathon', who: 'Intermédiaire, course d\'abord, 5 jours, salle, 40 km/sem, marathon en semaine 20', yes: true,
    p: P({ name: 'F', mode: 'hybrid', priority: 'run', days: [0, 1, 2, 4, 6], experience: 'intermediate', setup: 'gym', fiveK: 1380, runWeek: 40, race: { kind: 'marathon', date: raceOn(19) } as Profile['race'] }) },
  { k: 'hyrox', who: 'Intermédiaire hybride équilibré, 4 jours, salle, 15 km/sem, HYROX en semaine 14', yes: true,
    p: P({ name: 'G', mode: 'hybrid', priority: 'balanced', days: [0, 2, 3, 5], experience: 'intermediate', setup: 'gym', fiveK: 1560, runWeek: 15, race: { kind: 'hyrox', date: raceOn(13) } as Profile['race'] }) },
  { k: 'k5adv', who: 'Avancé, course d\'abord, 6 jours, salle, 50 km/sem, 5K en semaine 12', yes: true,
    p: P({ name: 'H', mode: 'hybrid', priority: 'run', days: [0, 1, 2, 3, 4, 5], experience: 'advanced', setup: 'gym', fiveK: 1140, runWeek: 50, baselines: { squat: 120, bench: 90, deadlift: 160 }, race: { kind: '5k', date: raceOn(11) } as Profile['race'] }) },
  { k: 'marc', who: 'Avancé hybride, force d\'abord, 4 jours, salle, 15 km/sem, veut soulever plus lourd', yes: false,
    p: P({ name: 'I', mode: 'hybrid', priority: 'strength', days: [0, 1, 3, 5], experience: 'advanced', setup: 'gym', fiveK: 1380, runWeek: 15, baselines: { squat: 140, bench: 100, deadlift: 180 }, target: { kind: 'heavier', weeks: 16, date: iso(dateOf(start, 15, 6)) } }) },
  { k: 'paul', who: 'Intermédiaire musculation seule, 4 jours, salle, prise de muscle', yes: false,
    p: P({ name: 'J', mode: 'strength', days: [0, 2, 4, 5], experience: 'intermediate', setup: 'gym', fiveK: null, baselines: { squat: 110, bench: 85, deadlift: 140 }, target: { kind: 'muscle', weeks: 16, date: iso(dateOf(start, 15, 6)) } }) },
  { k: 'novstr', who: 'Débutant musculation seule, 3 jours, salle', yes: false,
    p: P({ name: 'K', mode: 'strength', days: [0, 2, 4], experience: 'beginner', setup: 'gym', fiveK: null }) },
  { k: 'home3', who: 'Intermédiaire hybride, 3 jours, maison (haltères), 10 km/sem, veut courir plus vite', yes: false,
    p: P({ name: 'L', mode: 'hybrid', priority: 'balanced', days: [1, 3, 5], experience: 'intermediate', setup: 'home', fiveK: 1620, runWeek: 10, target: { kind: 'faster', weeks: 16, date: iso(dateOf(start, 15, 6)) } }) },
]

function simulate(per: Persona) {
  let p = per.p
  const logs: Log[] = []
  const weeks: unknown[] = []
  const found = FOUND[p.experience]
  for (let w = 0; w < WEEKS; w++) {
    const offer = extraRunOffer(p, w, logs)
    if (offer) p = per.yes ? { ...p, ...extraRunsPatch(p, offer.n, w) } : { ...p, extraNo: { w, n: (p.extraNo?.n ?? 0) + 1 } }
    const need = deloadNeedDue(p, w, logs)
    if (need) p = { ...p, deloadNeed: [...(p.deloadNeed ?? []), need] }
    let all: PlannedSession[]
    try { all = weekPlan(p, w, undefined, logs) } catch (e) { weeks.push({ w, error: String(e) }); continue }
    const strength: unknown[] = [], runs: unknown[] = []
    const setsBy: Record<string, number> = {}
    for (const s of all.filter((x) => x.day != null).sort((a, b) => a.day! - b.day!)) {
      const date = iso(dateOf(start, w, s.day!))
      if (s.kind === 'strength') {
        const log: StrengthLog = { type: 'strength', key: s.key, week: w, sessionId: s.id, date, durationSec: s.durationMin * 60, exercises: [] }
        const exs = []
        for (const pe of s.exercises) {
          const ex = byId(pe.exId), sg = suggest(p, logs, pe, w), weighted = ex.loadType === 'weight'
          const first = /dumbbell/i.test(ex.name) ? DB_FOUND[p.experience] : found[pe.exId] ?? 10
          const kg = weighted ? (sg.tag === 'calibrate' ? first : sg.weight ?? first) : 0
          setsBy[ex.pattern] = (setsBy[ex.pattern] ?? 0) + sg.sets
          exs.push({ id: pe.exId, pat: ex.pattern, main: pe.main, sets: sg.sets, reps: sg.reps, kg: weighted ? kg : null, tag: sg.tag })
          log.exercises.push({ exId: pe.exId, rpe: 8, sets: Array.from({ length: sg.sets }, () => ({ w: kg, r: sg.reps, done: true })) })
        }
        logs.push(log)
        strength.push({ day: s.day, id: s.id, min: s.durationMin, exs })
      } else {
        const r = s.run!
        const log: RunLog = { type: 'run', key: s.key, week: w, sessionId: s.id, date, durationSec: Math.round(r.totalMin * 60), distanceKm: r.distanceKm, rpe: r.type === 'intervals' ? 7 : r.type === 'long' ? 5 : 4 }
        if (r.walk != null) log.stage = r.walk
        logs.push(log)
        runs.push({ day: s.day, id: s.id, type: r.type, name: r.name ?? null, min: Math.round(r.totalMin), km: r.distanceKm, walk: r.walk ?? null })
      }
    }
    weeks.push({ w, block: blockNum(p, w), bkind: blockKind(p, w), deload: deloadKind(p, w), phase: racePhase(p, w),
      dropped: all.filter((s) => s.day == null).map((s) => s.id), strength, runs, setsBy,
      notes: [...new Set(all.flatMap((s) => (s.notes ?? []).map((n) => `${n.k}: ${n.text}`)))] })
  }
  return { k: per.k, who: per.who, profile: { mode: p.mode, priority: p.priority, days: p.days.length, exp: p.experience, setup: p.setup, race: p.race?.kind ?? null, extraRuns: p.extraRuns ?? null }, weeks }
}

const out = PERSONAS.map(simulate)
writeFileSync(process.argv[2] ?? 'audit.json', JSON.stringify(out))
console.log(`wrote ${out.length} personas x ${WEEKS} weeks`)
