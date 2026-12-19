// Coaching journeys: 4 member types followed for 12 weeks with the real engine. Writes docs/coaching/09-parcours.md.
// Run: npm run docs:coaching (also rebuilds the reading page). Each member does every session as planned: all reps at
// RPE 8, every run at its planned time. Numbers come from the engine, never typed by hand.
import { weekPlan, deloadKind, blockNum, blockKind, racePhase, extraRunOffer, extraRunsPatch, isExtra, maintPhase } from '../src/engine/plan'
import { suggest } from '../src/engine/progress'
import { nutritionTarget, type NutritionBody, type NutritionState, type WeighIn } from '../src/engine/nutrition'
import { byId } from '../src/data/exercises'
import { iso, addDays, mondayOf, todayLocal, dateOf } from '../src/engine/dates'
import type { Profile, Log, StrengthLog, RunLog, PlannedSession } from '../src/engine/types'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const WEEKS = 12
const start = iso(addDays(mondayOf(todayLocal()), -7 * WEEKS))
const DAY = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
// The weight a member finds on her first time on a move ("First time on…" sheet), kg. The engine suggests the empty bar.
const FOUND: Record<string, number> = { 'back-squat': 40, bench: 30, 'barbell-row': 30, rdl: 40, 'overhead-press': 20, deadlift: 50 }

interface Persona { k: string; name: string; tag: string; bio: string; yes: boolean; body: NutritionBody & { goalKg?: number }; p: Profile }
const B = { swaps: {}, startDate: start, firstDay: 0, block4: 0, hr: { age: 30 } }
const raceOn = (w: number) => iso(dateOf(start, w, 6))
const PERSONAS: Persona[] = [
  { k: 'lea', name: 'Léa', tag: 'Débutante', yes: false,
    bio: 'Hybride, équilibré · salle · 3 jours (lun, mer, ven) · "I don\'t know" à tous les maxima · court 8 km par semaine · 28 ans, 68 kg, objectif 62 kg.',
    body: { sex: 'female', age: 28, heightCm: 165, weightKg: 68, goalKg: 62 },
    p: { ...B, name: 'Léa', mode: 'hybrid', priority: 'balanced', days: [0, 2, 4], experience: 'beginner', setup: 'gym', fiveK: 1860, runWeek: 8, baselines: {} } as Profile },
  { k: 'marc', name: 'Marc', tag: 'Avancé', yes: false,
    bio: 'Hybride, force d\'abord · salle · 4 jours (lun, mar, jeu, sam) · squat 140, couché 100, soulevé de terre 180 · court 15 km par semaine · 85 kg, garde son poids.',
    body: { sex: 'male', age: 34, heightCm: 180, weightKg: 85 },
    p: { ...B, name: 'Marc', mode: 'hybrid', priority: 'strength', days: [0, 1, 3, 5], experience: 'advanced', setup: 'gym', fiveK: 1380, runWeek: 15, baselines: { squat: 140, bench: 100, deadlift: 180 } } as Profile },
  { k: 'sofia', name: 'Sofia', tag: 'Coureuse', yes: true,
    bio: 'Hybride, course d\'abord · maison · 5 jours (lun, mar, jeu, sam, dim) · aucun maximum · court 30 km par semaine · semi-marathon en semaine 11 · dit oui aux courses en plus · 60 kg, garde son poids.',
    body: { sex: 'female', age: 31, heightCm: 170, weightKg: 60 },
    p: { ...B, name: 'Sofia', mode: 'hybrid', priority: 'run', days: [0, 1, 3, 5, 6], experience: 'intermediate', setup: 'home', fiveK: 1500, runWeek: 30, baselines: {}, race: { kind: 'half', date: raceOn(10) } } as Profile },
  { k: 'paul', name: 'Paul', tag: 'Force seule', yes: false,
    bio: 'Musculation seule · salle · 4 jours (lun, mer, ven, sam) · squat 110, couché 85, soulevé de terre 140 · 72 kg, objectif 77 kg (prise de masse).',
    body: { sex: 'male', age: 25, heightCm: 178, weightKg: 72, goalKg: 77 },
    p: { ...B, name: 'Paul', mode: 'strength', days: [0, 2, 4, 5], experience: 'intermediate', setup: 'gym', fiveK: null, baselines: { squat: 110, bench: 85, deadlift: 140 } } as Profile },
]

const TAG: Record<string, string> = { start: 'départ', up: 'charge +', reps: 'rep +', hold: 'maintien', deload: 'décharge', calibrate: '1re fois', return: 'reprise', protect: 'protégé', down: 'charge −' }
const nf = (n: number) => String(n).replace('.', ',')
const kcal = (n: number | null) => (n == null ? 'aucun chiffre' : n.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' '))
const hm = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`)

interface Ex { n: string; main: boolean; sets: number; reps: number; kg: number | null; logged: number; tag: string; unit: string }
interface Row { day: number; t: string; min: number; kind: 'strength' | 'run'; exs?: Ex[]; type?: string; name?: string | null; km?: number; extra?: boolean; notes: { k: string; text: string }[] }

function nutState(per: Persona, w: number): { st: NutritionState; wi: WeighIn[] } {
  const today = iso(dateOf(start, w, 0)), health = { flags: [], date: start }
  if (!per.body.goalKg) return { st: { today, health }, wi: [] }
  const cut = per.body.goalKg < per.body.weightKg
  // A cut: weekly weigh-ins (−0.35 kg a week) and the 4-week check-in answered "no" each time
  const wi = cut ? Array.from({ length: w + 1 }, (_, i) => ({ date: iso(dateOf(start, i, 1)), kg: Math.round((per.body.weightKg - 0.35 * i) * 10) / 10 })) : []
  const checkIns = cut ? [0, 4, 8].filter((k) => k <= w).map((k) => ({ date: iso(dateOf(start, k, 0)), kg: per.body.weightKg - 0.35 * k, yes: false })) : undefined
  return { st: { today, health, goalSet: start, goalStartKg: per.body.weightKg, ...(cut ? { contraception: false, checkIns } : {}) }, wi }
}

function simulate(per: Persona) {
  let p = per.p
  const logs: Log[] = []
  const weeks = []
  for (let w = 0; w < WEEKS; w++) {
    const offer = extraRunOffer(p, w, logs)
    if (offer) p = per.yes ? { ...p, ...extraRunsPatch(p, offer.n, w) } : { ...p, extraNo: { w, n: (p.extraNo?.n ?? 0) + 1 } }
    const all: PlannedSession[] = weekPlan(p, w, undefined, logs)
    const rows: Row[] = []
    for (const s of all.filter((x) => x.day != null).sort((a, b) => a.day! - b.day!)) {
      const date = iso(dateOf(start, w, s.day!))
      const notes = (s.notes ?? []).map((n) => ({ k: n.k, text: n.text }))
      if (s.kind === 'strength') {
        const exs: Ex[] = [], log: StrengthLog = { type: 'strength', key: s.key, week: w, sessionId: s.id, date, durationSec: s.durationMin * 60, exercises: [] }
        for (const pe of s.exercises) {
          const ex = byId(pe.exId), sg = suggest(p, logs, pe, w), weighted = ex.loadType === 'weight'
          const kg = weighted ? (sg.tag === 'calibrate' ? FOUND[pe.exId] ?? sg.weight ?? 10 : sg.weight ?? FOUND[pe.exId] ?? 10) : 0
          exs.push({ n: ex.name, main: pe.main, sets: sg.sets, reps: sg.reps, kg: weighted ? sg.weight : null, logged: kg, tag: sg.tag, unit: ex.loadType === 'time' ? 's' : '' })
          log.exercises.push({ exId: pe.exId, rpe: 8, sets: Array.from({ length: sg.sets }, () => ({ w: kg, r: sg.reps, done: true })) })
        }
        logs.push(log)
        rows.push({ day: s.day!, t: s.title, min: s.durationMin, kind: 'strength', exs, notes })
      } else {
        const r = s.run!
        const log: RunLog = { type: 'run', key: s.key, week: w, sessionId: s.id, date, durationSec: Math.round(r.totalMin * 60), distanceKm: r.distanceKm, rpe: r.type === 'intervals' ? 7 : r.type === 'long' ? 5 : 4 }
        if (r.walk != null) log.stage = r.walk
        logs.push(log)
        rows.push({ day: s.day!, t: r.name ?? s.title, min: Math.round(r.totalMin), kind: 'run', type: r.type, km: r.distanceKm, extra: isExtra(s.id), notes })
      }
    }
    const { st, wi } = nutState(per, w)
    const t = nutritionTarget(per.body, p, w, logs, wi, st)
    weeks.push({ w, block: blockNum(p, w), bkind: blockKind(p, w), deload: deloadKind(p, w), phase: racePhase(p, w), maint: maintPhase(p, w), offer: offer ? { n: offer.n, yes: per.yes } : null,
      dropped: all.filter((s) => s.day == null).map((s) => s.title), rows, nut: { kcal: t.kcal, prot: t.proteinG, dir: t.direction, line: t.lines[1] ?? '' },
      runMin: rows.filter((r) => r.kind === 'run').reduce((a, r) => a + r.min, 0) })
  }
  return weeks
}

const PHASE: Record<string, string> = { build: 'Préparation', block: 'Bloc course', taper: 'Affûtage', race: 'Semaine de course', after: 'Semaine d\'après' }
function phaseOf(wk: ReturnType<typeof simulate>[number]): string {
  const parts = [`Bloc ${wk.block + 1} · ${wk.bkind === 'strength' ? 'force' : 'volume'}`]
  if (wk.deload) parts.push(wk.deload === 'early' ? 'Décharge avancée' : 'Décharge')
  if (wk.phase) parts.push(PHASE[wk.phase])
  return parts.join(' · ')
}
const exLine = (e: Ex) => {
  const load = e.tag === 'calibrate' ? `1re fois, ${nf(e.logged)} kg notés` : e.kg != null ? `${nf(e.kg)} kg` : e.unit === 's' ? '' : 'poids du corps'
  const reps = e.unit === 's' ? `${e.reps} s` : `${e.reps}`
  return `${e.n} ${e.sets} × ${reps}${load ? ` · ${load}` : ''}${e.tag === 'calibrate' ? '' : ` (${TAG[e.tag] ?? e.tag})`}`
}
function events(wk: ReturnType<typeof simulate>[number], prev?: ReturnType<typeof simulate>[number]): string[] {
  const out: string[] = []
  const ks = new Set(wk.rows.flatMap((r) => r.notes.map((n) => n.k)))
  const txt = (k: string) => wk.rows.flatMap((r) => r.notes).find((n) => n.k === k)?.text ?? ''
  if (ks.has('block')) out.push(wk.bkind === 'strength' ? 'Nouveau bloc force : 4 à 6 reps sur le mouvement principal, 3 min de repos' : 'Nouveau bloc volume : 6 à 8 reps sur le mouvement principal')
  if (/Accessory moves switch/.test(txt('block'))) out.push('Les mouvements accessoires changent, les mouvements principaux restent')
  if (wk.deload) { const m = /runs (\d+)% shorter/.exec(wk.rows.flatMap((r) => r.notes).map((n) => n.text).join(' ')); const early = /Deload brought forward/.test(wk.rows.flatMap((r) => r.notes).map((n) => n.text).join(' ')); out.push(`Décharge : moitié des séries, charges ${early ? 'à 80 %' : 'identiques'}${m ? `, courses ${m[1]} % plus courtes` : ''}`) }
  if (wk.maint) out.push('Phase de course : 1 seule séance full body, les autres séances de muscu sortent (4 dernières semaines)')
  if (ks.has('taper')) out.push(wk.phase === 'race' ? 'Semaine de course : moitié du temps de course, tout en facile, 1 série de moins en muscu' : 'Affûtage : temps de course −30 %, 1 série de moins en muscu, charges gardées')
  if (ks.has('race')) out.push('Semaine d\'après course : 40 % de course en moins, aucun fractionné')
  const caps = wk.rows.flatMap((r) => r.notes).filter((n) => n.k === 'cap').map((n) => n.text)
  if (caps.some((c) => /this week/.test(c))) out.push('Volume de course plafonné : +10 % max sur une semaine récente')
  if (caps.some((c) => /this time/.test(c))) out.push('Sortie plafonnée : +10 % max sur la plus longue sortie des 30 derniers jours')
  if (ks.has('mix')) out.push('2 séances le même jour : course d\'abord, muscu 6 h plus tard au moins')
  if (wk.offer) out.push(`Le coach propose une ${wk.offer.n === 1 ? '4e' : '5e'} course : ${wk.offer.yes ? 'oui, elle démarre la semaine suivante à 30 min' : 'non, il redemandera dans 6 semaines'}`)
  if (wk.dropped.length) out.push(`Retirée cette semaine : ${wk.dropped.join(', ')}`)
  if (prev && prev.nut.dir !== wk.nut.dir) out.push(`Nutrition : passe en ${wk.nut.dir === 'lose' ? 'perte' : wk.nut.dir === 'gain' ? 'prise' : 'maintien'}`)
  return out
}
function lecture(per: Persona, weeks: ReturnType<typeof simulate>): string[] {
  const out: string[] = []
  const mains = new Map<string, { a: number | null; b: number | null }>()
  for (const wk of weeks) for (const r of wk.rows) for (const e of r.exs ?? []) {
    if (!e.main || e.kg == null || wk.deload || e.tag === 'calibrate') continue
    const m = mains.get(e.n) ?? { a: e.kg, b: e.kg }; m.b = e.kg; mains.set(e.n, m)
  }
  const lifts = [...mains].filter(([, m]) => m.a != null).slice(0, 3).map(([n, m]) => `${n} ${nf(m.a!)} → ${nf(m.b!)} kg`)
  if (lifts.length) out.push(`Charges de travail (hors décharge) : ${lifts.join(' · ')}.`)
  const runs = weeks.map((w) => w.runMin)
  if (Math.max(...runs) > 0) out.push(`Course par semaine : ${hm(runs[0])} en semaine 1, ${hm(Math.max(...runs))} au plus haut, ${hm(runs[runs.length - 1])} en semaine 12.`)
  const dl = weeks.filter((w) => w.deload).map((w) => w.w + 1)
  if (dl.length) out.push(`Décharges : semaines ${dl.join(', ')}.`)
  const k = weeks.map((w) => w.nut.kcal ?? 0)
  out.push(`Nutrition : ${kcal(Math.min(...k))} à ${kcal(Math.max(...k))} kcal par jour, ${weeks[0].nut.prot} g de protéines en semaine 1. ${weeks[0].nut.dir === 'lose' ? 'Perte de poids' : weeks[0].nut.dir === 'gain' ? 'Prise de masse' : 'Maintien'}.`)
  return out
}

const md: string[] = ['# PAR · Parcours', '',
  'Quatre membres types suivis pendant 12 semaines avec le moteur de l\'app. Chacune fait toutes ses séances comme prévu : toutes les répétitions à RPE 8, chaque course au temps prévu.',
  `Les chiffres sortent du moteur, rien n'est tapé à la main. Généré le ${new Date(todayLocal()).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} par \`scripts/coaching-journeys.ts\` (npm run docs:coaching).`, '',
  'Lecture des étiquettes : départ (1er poids calculé depuis ses maxima), 1re fois (elle cherche son poids), rep + (même poids, 1 répétition de plus), charge + (poids augmenté), maintien, décharge.', '']
for (const per of PERSONAS) {
  const weeks = simulate(per)
  md.push(`## ${per.name} · ${per.tag}`, '', `- **Profil** : ${per.bio}`)
  for (const l of lecture(per, weeks)) md.push(`- **À retenir** : ${l}`)
  md.push('', '| Sem. | Phase | Séances | Course | Nutrition | Ce que le coach fait |', '|---|---|---|---|---|---|')
  weeks.forEach((wk, i) => {
    const sess = wk.rows.map((r) => `${DAY[r.day]} ${r.t}`).join(' · ')
    const ev = events(wk, weeks[i - 1])
    md.push(`| ${wk.w + 1} | ${phaseOf(wk)} | ${sess} | ${wk.runMin ? hm(wk.runMin) : '0 min'} | ${kcal(wk.nut.kcal)} kcal · ${wk.nut.prot} g | ${ev.length ? ev.join(' ; ') : 'Semaine normale'} |`)
  })
  md.push('')
  for (const wk of weeks) {
    md.push(`### Semaine ${wk.w + 1} · ${phaseOf(wk)}`)
    for (const r of wk.rows) {
      const what = r.kind === 'strength' ? (r.exs ?? []).map(exLine).join(' · ') : `${nf(r.km ?? 0)} km${r.extra ? ' · course en plus' : ''}`
      md.push(`- **${DAY[r.day]} · ${r.t} · ${r.min} min** : ${what}`)
    }
    md.push(`- **Nutrition** : ${kcal(wk.nut.kcal)} kcal · ${wk.nut.prot} g de protéines. "${wk.nut.line}"`, '')
  }
}
const out = join(process.cwd(), 'docs/coaching/09-parcours.md') // npm runs scripts from app/
writeFileSync(out, md.join('\n'))
console.log('wrote', out)
