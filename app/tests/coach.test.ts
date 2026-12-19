// Scenario tests for the coaching engine. Run: npm run test:coach
// Each test is one rule from docs/coaching-engine.md, checked with simulated history.
import { cleanStart, weekPlan, runPlan, plannedExercises, sessionsFor, baseMins, deloadWeek, reconcile, program, weekFocus, sessionFocus, isDeload, blockNum, blockLen, block4From } from '../src/engine/plan'
import { META } from '../src/engine/plan'
const META_KIND = (id: string) => (META as Record<string, { kind: string }>)[id].kind
import { migrateBlocks } from '../src/store'
import { guessExercise } from '../src/engine/focus'
import { suggest, warmupFor, feelerFor, e1rm, startFrom, knownMax, maxesToAsk } from '../src/engine/progress'
import { rampAt, rampKind, jointArea, warmupOf, isPrimer } from '../src/engine/warmup'
import { runKindOf, raceLabelOf } from '../src/engine/coach'
import { GLOSSARY } from '../src/data/glossary'
import { comeback, fatigue, FATIGUE_THRESHOLD, walkStage, activePain, learnedEasyPace, intervalTune, recurringPain, weeksToRace } from '../src/engine/coach'
import { projection, inferExperience, rateLevel, loadProjection, graphLift } from '../src/engine/onboarding'
import { iso, addDays, mondayOf, todayLocal, weekIndexOf, dateOf, parseIso, weekday, fmtDur as fmtDurT } from '../src/engine/dates'
import { guideSteps, needsSetup, liftAnswer, runAnswer, fiveKAnswer, volAnswer, guidePatch, liftPreview, type GuideStep } from '../src/engine/guide'
import { targetDate, targetChoices, targetEffect, makeTarget, anchorOf, countdown, pendingRace, SAME } from '../src/engine/target'
import { targetFocus, enduranceRun } from '../src/engine/plan'
import * as LD from '../src/engine/load'
import * as PL from '../src/engine/plan'
import type { Profile, Log, StrengthLog, RunLog, RaceKind, Signup, TargetKind } from '../src/engine/types'
import { kgToLb, lbToKg, cmToIn, inToCm, defaultUnits, unitsOf, fmtHeight, fmtWeight } from '../src/engine/units'
import { goalPace } from '../src/engine/nutrition'
import { SOURCE_ASK, sourceSave } from '../src/engine/onboarding'
import { programChange as pgChange, draftFor as pgDraft, currentProgram as pgCurrent } from '../src/engine/programs'
import { altSuggest, rankAlternatives, swapPlanned, notInGymPatch, undoNotInGymPatch } from '../src/engine/swap'
import { firstChoices, firstMove, firstPending, firstRoll, signupIso } from '../src/engine/plan'
import { hyroxOf, stationsWeek, HYROX_PACE, qualityKind as qualityKindT, runRate as runRateT } from '../src/engine/plan'
import { qGoal as qGoalT, thrK as thrKT } from '../src/engine/quality'
import { adapt as adaptSession } from '../src/engine/adapt'
import { byId as exById, SETUP_EQUIPMENT as SETUP_EQ, available as exAvailable } from '../src/data/exercises'
import { putDraft, dropDraft, draftOf, draftSets, removeLog, reopenStrength, reopenRun, strengthLogOf, startWord, startNext, DRAFT_DAYS, type StrengthDraft } from '../src/engine/draft'
import type { AppState, Away, PlannedSession } from '../src/engine/types'
import { awayGonePatch, awayOn, currentAway, endAway, thisWeek, validAway, withAway } from '../src/engine/away'
import { addOptions, addedDose, changeLine, editOf, editPatch, editSets, editWarning, nominalSets, patched, type EditChange, type EditScope } from '../src/engine/edits'
import { asksLead, leadPatch } from '../src/engine/target'
import { jointWarmup, jointWarmupSec, ranRecently } from '../src/engine/warmup'
import { nutritionTarget as fuelTarget, weekLoads as fuelLoads, type NutritionState as FuelState } from '../src/engine/nutrition'
import { gridOf as gridOfT } from '../src/engine/units'
import { DAY_LONG as DAY_LONG_T } from '../src/engine/dates'

let pass = 0, fail = 0
const ok = (name: string, cond: boolean, info: unknown = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + JSON.stringify(info)}`) }

const today = todayLocal()
const start = iso(addDays(mondayOf(today), -7 * 8)) // week 8 is the current week
const W = weekIndexOf(start, today)
// The scenarios below were written on 5-week blocks: base is a member from before v1.8 beta 12 (block4 far ahead keeps
// the old blocks), so they check the shared rules on that path. The 4-week path has its own section ("4-week blocks").
const OLD = 1000
const base: Profile = { name: 'T', mode: 'hybrid', days: [0, 1, 3, 5], experience: 'intermediate', setup: 'gym', fiveK: 1500, baselines: { squat: 120, bench: 90, deadlift: 150 }, startDate: start, firstDay: null, swaps: {}, hr: { age: 30 }, block4: OLD }
// A hybrid with Lower and Upper sessions (strength first): balanced 4 days runs 2 full bodies since Dec 13, 2026
const baseLU: Profile = { ...base, priority: 'strength' }
const dIso = (w: number, d: number) => iso(dateOf(start, w, d))
const sq = (w: number, d: number, weight: number, reps: number[], rpe = 8, extra: Partial<StrengthLog> = {}): StrengthLog => ({ type: 'strength', key: `${w}:lower`, week: w, sessionId: 'lower', date: dIso(w, d), durationSec: 3600, exercises: [{ exId: 'back-squat', rpe, sets: reps.map((r) => ({ w: weight, r, done: true })) }], ...extra })
const run = (w: number, d: number, id: 'easy' | 'long' | 'intervals', min: number, km: number, rpe: number, extra: Partial<RunLog> = {}): RunLog => ({ type: 'run', key: `${w}:${id}`, week: w, sessionId: id, date: dIso(w, d), durationSec: min * 60, distanceKm: km, rpe, ...extra })
// Founder, Dec 18, 2026: a balanced or running-first hybrid Lower opens with the jump primer: the lifts come after it
const np = <T extends { exId: string }>(xs: T[]) => xs.filter((e) => !isPrimer(e))
const pe = (p: Profile, w: number, logs: Log[], id: 'lower' | 'upper' = 'lower') => np(plannedExercises(p, id, w, logs))[0]

// 1. Comeback after 30 days
{
  const logs: Log[] = [sq(W - 5, 0, 100, [8, 8, 8, 8]), sq(W - 5, 3, 100, [8, 8, 8, 8])]
  const cb = comeback(base, logs, W)
  ok('comeback detected after ~30 days', !!cb && cb.gap >= 21 && cb.strength === 0.7, cb)
  const x = pe(base, W, logs)
  const sg = suggest(base, logs, x, W)
  ok('comeback squat = 70% of 100 kg', sg.weight === 70 && sg.tag === 'return', sg)
  ok('comeback week 1: one set less', x.sets === 3, x.sets)
  const iv = runPlan(base, 'intervals', W, logs)
  ok('comeback: intervals become easy', iv.type === 'easy', iv.type)
  ok('comeback: easy run at 50%', runPlan(base, 'easy', W, logs).totalMin <= Math.ceil(baseMins(base, 'easy', W) * 0.5 / 5) * 5, runPlan(base, 'easy', W, logs).totalMin)
}
// 2. Two misses before the load drops
{
  const B = 11 // block 3, week 2: no deload, same block
  // (weeks chosen away from deload weeks)
  const one: Log[] = [sq(B - 1, 0, 100, [8, 8, 8, 8]), sq(B, 0, 100, [5, 4, 4, 4], 9.5)]
  const s1 = suggest(base, one, pe(base, B + 1, one), B + 1)
  ok('1 bad session: hold weight', s1.tag === 'hold' && s1.weight === 100, s1)
  const two: Log[] = [sq(B - 1, 0, 100, [5, 4, 5, 4], 9.5), sq(B, 0, 100, [5, 4, 4, 4], 9.5)]
  const s2 = suggest(base, two, pe(base, B + 1, two), B + 1)
  ok('2 bad sessions: step back 5%', s2.tag === 'down' && s2.weight === 95, s2)
  // Founder, Dec 17, 2026: −5% on a small load rounds back to the same weight, so the step back is one load step at least
  const small: Log[] = [sq(B - 1, 0, 40, [5, 4, 5, 4], 9.5), sq(B, 0, 40, [5, 4, 4, 4], 9.5)]
  const s3 = suggest(base, small, pe(base, B + 1, small), B + 1)
  ok('2 bad sessions at 40 kg: one step down to 35 kg', s3.tag === 'down' && s3.weight === 35 && s3.why.startsWith('One step down to 35 kg'), s3)
  const BP = { slot: 'x', exId: 'bench', sets: 3, repMin: 6, repMax: 8, rest: 120, main: true }
  const bl = (w: number): StrengthLog => ({ type: 'strength', key: `${w}:upper`, week: w, sessionId: 'upper', date: dIso(w, 1), durationSec: 3600, exercises: [{ exId: 'bench', rpe: 9.5, sets: [4, 4, 4].map((r) => ({ w: 20, r, done: true })) }] })
  const s4 = suggest(base, [bl(B - 1), bl(B)], BP, B + 1)
  ok('2 bad sessions on the empty bar: hold 20 kg, never under the bar', s4.tag === 'hold' && s4.weight === 20 && /already the lightest/.test(s4.why), s4)
}
// 3. Fatigue signals
{
  const logs: Log[] = [sq(W, 0, 100, [6, 6, 6], 10, { readiness: 'tired' }), run(W, 1, 'easy', 30, 5, 8), sq(W, 2, 100, [6, 6, 6], 10)]
  const f = fatigue(logs, dIso(W, 3))
  ok('fatigue: 4 signals (2 hard lifts, 1 hard easy run, 1 tired)', f.score === 4, f)
  const p = { ...base, deloads: [{ w: W, why: 'x' }] }
  ok('early deload applies', deloadWeek(p, W), null)
  ok('calendar deload skipped right after early one', !deloadWeek({ ...base, deloads: [{ w: 3, why: 'x' }] }, 4), null)
}
// 4. Weekly run cap
{
  const logs: Log[] = [sq(W - 1, 0, 100, [8, 8, 8, 8]), run(W - 1, 2, 'easy', 20, 3.5, 4), run(W - 2, 2, 'easy', 20, 3.5, 4)]
  const pp = { ...base, priority: 'balanced' as const, days: [0, 1, 2, 3, 5] }
  const plan = weekPlan(pp, W, undefined, logs)
  const runMin = plan.filter((s) => s.id === 'easy' || s.id === 'long').reduce((a, s) => a + s.run!.totalMin, 0)
  const floor = baseMins(pp, 'easy', 0) + baseMins(pp, 'long', 0)
  ok(`run cap: easy+long ≤ floor ${floor} (got ${runMin})`, runMin <= floor + 5, runMin)
  ok('run cap note present', plan.some((s) => s.notes?.some((n) => n.k === 'cap')), plan.map((s) => s.notes))
}
// 5. Run-walk
{
  const p = { ...base, runBase: false, fiveK: null }
  ok('run-walk starts at stage 0', walkStage(p, []) === 0)
  const logs: Log[] = [run(W - 1, 1, 'easy', 22, 2.5, 5, { stage: 0 }), run(W - 1, 3, 'easy', 22, 2.5, 6, { stage: 0 })]
  ok('2 comfortable sessions: stage 1', walkStage(p, logs) === 1, walkStage(p, logs))
  const hard: Log[] = [...logs, run(W, 1, 'easy', 22, 2.5, 9, { stage: 1 })]
  ok('9/10 steps back to stage 0', walkStage(p, hard) === 0, walkStage(p, hard))
  const rp = runPlan(p, 'intervals', W, logs)
  ok('run-walk replaces intervals', rp.walk === 1 && rp.steps.some((s) => s.kind === 'recover'), rp.summary)
  const grad: Log[] = []
  for (let st = 0; st < 8; st++) grad.push(run(0, 0, 'easy', 25, 3, 5, { stage: st, date: iso(addDays(today, -60 + st * 4)) }), run(0, 0, 'easy', 25, 3, 5, { stage: st, date: iso(addDays(today, -59 + st * 4)) }))
  ok('graduates after 8 stages', walkStage(p, grad) === null, walkStage(p, grad))
}
// 6. Pain
{
  const logs: Log[] = [sq(W, 0, 100, [8, 8, 8, 8], 8, { pain: ['knee'] })]
  ok('knee pain active', activePain(logs, dIso(W, 2)).includes('knee'))
  const ex = plannedExercises(base, 'lower', W, logs)
  ok('knee pain: no knee-loading move left unprotected', ex.every((e) => e.painSwap || e.pain || !['back-squat', 'leg-press', 'hack-squat', 'goblet-squat', 'sandbag-lunge', 'db-lunge', 'bulgarian', 'reverse-lunge', 'leg-extension'].includes(e.exId)), ex.map((e) => [e.exId, e.painSwap, e.pain]))
  ok('knee pain: intervals become easy', runPlan(base, 'intervals', W, logs).type === 'easy')
  const clear: Log[] = [...logs, run(W, 1, 'easy', 30, 5, 4), run(W, 2, 'easy', 30, 5, 4)]
  ok('2 pain-free sessions clear the zone', activePain(clear, dIso(W, 3)).length === 0)
  const rec: Log[] = [1, 2, 3].map((k) => ({ ...run(W, k, 'easy', 30, 5, 4), key: `k${k}`, pain: ['knee' as const] }))
  ok('3 reports in 3 weeks: physio flag', recurringPain(rec, dIso(W, 4)).includes('knee'))
}
// 7. Learned easy pace
{
  const logs: Log[] = [run(W - 1, 1, 'easy', 36, 6, 4, { avgHr: 125 }), run(W - 1, 3, 'easy', 36, 6, 4, { avgHr: 125 })]
  const lp = learnedEasyPace(base, logs)
  ok('learned pace = 6:00/km from 2 easy runs in zone', !!lp && Math.round(lp.pace) === 360, lp)
  const hot: Log[] = [run(W - 1, 1, 'easy', 36, 6, 4, { avgHr: 175 })]
  ok('HR above zone 2: guide +10 s', Math.round(learnedEasyPace(base, hot)!.pace) === 370, learnedEasyPace(base, hot))
}
// 8. Interval tuning
{
  ok('max-effort intervals: one rep less', intervalTune([run(W - 1, 2, 'intervals', 50, 8, 10)])?.reps === -1)
  ok('2 easy interval sessions: 1.5% faster', intervalTune([run(W - 2, 2, 'intervals', 50, 8, 6), run(W - 1, 2, 'intervals', 50, 8, 6)])?.paceK === 0.985)
  const ivs = (rpes: number[], from = W - 8) => rpes.map((r, i) => run(from + i, 2, 'intervals', 50, 8, r, { key: `${from + i}:intervals` }))
  ok('19 Dec: paces keep following: 4 easy sessions, 3% faster; 10, 6% (the cap)', intervalTune(ivs([6, 6, 6, 6]))?.paceK === 0.9702 && intervalTune(ivs([6, 6, 6, 6, 6, 6, 6, 6, 6, 6]))?.paceK === 0.94, [intervalTune(ivs([6, 6, 6, 6]))?.paceK])
  ok('19 Dec: a normal session keeps the faster pace, a maximal one steps back 1.5%', intervalTune(ivs([6, 6, 8]))?.paceK === 0.985 && /1\.5% faster than your 5K/.test(intervalTune(ivs([6, 6, 8]))!.why) && intervalTune(ivs([6, 6, 10]))?.paceK === 1 && intervalTune(ivs([6, 6, 10]))?.reps === -1)
  ok('19 Dec: a new 5K time restarts the count', intervalTune(ivs([6, 6, 6, 6]), dIso(W - 5, 0)) === null)
}
// 9. Race taper
{
  const raceDate = dIso(W + 1, 6) // Sunday next week
  const p = { ...base, race: { kind: 'half' as const, date: raceDate } }
  const wk1 = weekPlan(p, W, undefined, [])
  ok('1 week out: taper notes', wk1.some((s) => s.notes?.some((n) => n.k === 'taper')))
  const wk0 = weekPlan(p, W + 1, undefined, [])
  const legsLate = wk0.filter((s) => (s.id === 'lower' || s.id === 'lower_b' || s.id === 'full_a' || s.id === 'full_b') && s.day != null && s.day >= 3)
  ok('race week: no leg session in the 3 days before', legsLate.length === 0, wk0.map((s) => [s.id, s.day]))
  ok('race week: long run dropped or shakeout', wk0.filter((s) => s.id === 'long').every((s) => s.day == null || s.run!.totalMin <= 20), wk0.map((s) => [s.id, s.day, s.run?.totalMin]))
  const pb = { ...base, race: { kind: 'half' as const, date: dIso(W + 6, 6) } }
  ok('race block: long run longer than without race', baseMins(pb, 'long', W) > baseMins(base, 'long', W), [baseMins(pb, 'long', W), baseMins(base, 'long', W)])
  ok('race block: lifting at maintenance (accessory 2 sets)', np(plannedExercises(pb, 'lower', W, []))[1].sets === 2, np(plannedExercises(pb, 'lower', W, []))[1].sets)
}
// 10. Priority
{
  ok('strength first, 4 days: 1 run', sessionsFor({ ...base, priority: 'strength' }).filter((x) => ['easy', 'long', 'intervals'].includes(x)).length === 1)
  // Founder (Dec 13, 2026): every muscle group twice a week, so running first keeps 2 full bodies (1 only in the maintenance phase)
  ok('running first, 4 days: 2 runs and 2 full bodies', sessionsFor({ ...base, priority: 'run' }).filter((x) => ['easy', 'long', 'intervals'].includes(x)).length === 2 && sessionsFor({ ...base, priority: 'run' }).filter((x) => x.startsWith('full')).length === 2)
  {
    // Every split trains each muscle group at least twice a week
    const legsN = (ids: string[]) => ids.filter((x) => ['lower', 'lower_b', 'full_a', 'full_b'].includes(x)).length
    const upN = (ids: string[]) => ids.filter((x) => ['upper', 'upper_b', 'full_a', 'full_b'].includes(x)).length
    const miss: string[] = []
    for (const n of [2, 3, 4, 5, 6]) for (const v of [{ mode: 'strength' as const }, ...(['strength', 'balanced', 'run'] as const).map((priority) => ({ mode: 'hybrid' as const, priority }))]) for (const experience of ['beginner', 'intermediate'] as const) {
      const ids = sessionsFor({ ...base, ...v, experience, days: [0, 1, 2, 3, 4, 5, 6].slice(0, n) })
      if (legsN(ids) < 2 || upN(ids) < 2) miss.push(`${n}d ${v.mode}/${'priority' in v ? v.priority : ''} ${experience}: ${ids}`)
    }
    ok('every split: each muscle group at least twice a week', miss.length === 0, miss)
    // Maintenance phase: running first, the 4 weeks up to a dated race, 1 full body a week; never before, never after
    const rr: Profile = { ...base, priority: 'run', race: { kind: 'half', date: iso(dateOf(start, 20, 6)) } }
    const strengthIds = (w: number) => weekPlan(rr, w, undefined, []).filter((x) => META_KIND(x.id) === 'strength').map((x) => x.id)
    ok('maintenance phase: 1 full body a week in the 4 weeks up to the race', [17, 18, 19, 20].every((w) => strengthIds(w).length === 1), [17, 18, 19, 20].map(strengthIds))
    ok('maintenance phase: 2 full bodies before it and after the race', strengthIds(16).length === 2 && strengthIds(21).length === 2, [strengthIds(16), strengthIds(21)])
    ok('maintenance phase: never for a balanced plan', [17, 18, 19, 20].every((w) => weekPlan({ ...rr, priority: 'balanced' }, w, undefined, []).filter((x) => META_KIND(x.id) === 'strength').length >= 2))
  }
  ok('strength first: easy run capped at 35 min', baseMins({ ...base, priority: 'strength' }, 'easy', 18) <= 35)
  ok('running first: no accessories', !plannedExercises({ ...base, priority: 'run', days: [0, 1, 2, 3, 4, 5] }, 'upper', W, []).some((e) => e.exId === 'lateral-raise'))
  ok('balanced: upper has a shoulder raise accessory', plannedExercises(base, 'upper', W, []).some((e) => ['lateral-raise', 'cable-lateral-raise'].includes(e.exId)), plannedExercises(base, 'upper', W, []).map((e) => e.exId))
}
// 11. Warm-up
{
  const wu = warmupFor(100, 2.5, true)
  ok('warm-up for 100 kg: empty bar x10, 40x5, 55x3, 70x2, 85x1', JSON.stringify(wu) === JSON.stringify([{ w: 20, r: 10 }, { w: 40, r: 5 }, { w: 55, r: 3 }, { w: 70, r: 2 }, { w: 85, r: 1 }]), wu)
  const w80 = warmupFor(80, 2.5, true)
  ok('warm-up for 80 kg: empty bar x10, 32.5x5, 47.5x3, 65x1', JSON.stringify(w80) === JSON.stringify([{ w: 20, r: 10 }, { w: 32.5, r: 5 }, { w: 47.5, r: 3 }, { w: 65, r: 1 }]), w80)
  ok('warm-up for 40 kg dumbbells: 20x8, 30x3, no bar', JSON.stringify(warmupFor(40, 2, false)) === JSON.stringify([{ w: 20, r: 8 }, { w: 30, r: 3 }]), warmupFor(40, 2, false))
  ok('no warm-up under 30 kg', warmupFor(25, 2.5, true).length === 0)
  const pe = (exId: string, main = false) => ({ exId, main } as PlannedExercise)
  const legs = [pe('back-squat', true), pe('hip-thrust', true), pe('leg-extension')]
  ok('ramp: leg day ramps the squat only, not the hip thrust or leg extension after it', legs.map((_, i) => rampAt(legs, i)).join() === 'true,false,false')
  const mix = [pe('back-squat', true), pe('leg-extension'), pe('bench', true), pe('incline-db-press', true)]
  ok('ramp: the bench after the legs ramps (chest still cold), the incline press after it does not', mix.map((_, i) => rampAt(mix, i)).join() === 'true,false,true,false')
  ok('one lighter set: hip thrust 100 kg x 10 after the squat is 60 kg x 10 (lighter in weight, not reps)', JSON.stringify(feelerFor(100, 10, 5, false)) === JSON.stringify({ w: 60, r: 10 }), feelerFor(100, 10, 5, false))
  ok('one lighter set: dips on body weight are body weight, half the reps (3 at least)', JSON.stringify(feelerFor(0, 8, 1, false, undefined, false)) === JSON.stringify({ w: 0, r: 4 }) && feelerFor(0, 4, 1, false, undefined, false).r === 3)
  ok('one lighter set, first time on a barbell move: the empty bar for the work reps', JSON.stringify(feelerFor(null, 8, 2.5, true)) === JSON.stringify({ w: 20, r: 8 }), feelerFor(null, 8, 2.5, true))
  ok('one lighter set, first time on a dumbbell move: light, for the work reps', JSON.stringify(feelerFor(null, 10, 2, false)) === JSON.stringify({ w: 0, r: 10, light: true }), feelerFor(null, 10, 2, false))
  ok('one lighter set: a load too small to go lighter stays', feelerFor(2, 12, 2, false).w === 2)
  const dips = [pe('back-squat', true), pe('hip-thrust'), pe('bench', true), pe('dip'), pe('plank')]
  ok('ramp kinds: squat full, hip thrust one, bench full, dips one, plank none', dips.map((_, i) => rampKind(dips, i)).join() === 'full,one,full,one,', dips.map((_, i) => rampKind(dips, i)))
  { // warmupOf: what the session screen shows (founder Dec 17, 2026: a lighter set before every move, always)
    const fb = [pe('back-squat', true), pe('bench'), pe('barbell-row'), pe('plank')], kgG = (id: string) => gridOf(exById(id), 'kg')
    const first = fb.map((x, i) => JSON.stringify(warmupOf(fb, i, null, 8, kgG(x.exId)))).join(' ')
    ok('warm-up, first full body with no weights: the empty bar x work reps on each barbell move, none on the plank', first === '[{"w":20,"r":8}] [{"w":20,"r":8}] [{"w":20,"r":8}] []', first)
    const sq = warmupOf(fb, 0, 100, 8, kgG('back-squat')).map((u) => `${u.w}x${u.r}`).join(' ')
    ok('warm-up, squat at 100 kg first on the day: the full ramp bar x 10, 40 x 5, 55 x 3, 70 x 2, 85 x 1', sq === '20x10 40x5 55x3 70x2 85x1', sq)
    const rdl = warmupOf([pe('back-squat', true), pe('rdl')], 1, 85, 10, kgG('rdl')).map((u) => `${u.w}x${u.r}`).join(' ')
    ok('warm-up, RDL 85 kg x 10 after the squat: one lighter set, 50 x 10', rdl === '50x10', rdl)
  }
  ok('other run distance: 15 km trains as a half, 8 km as a 10K, 30 km as a marathon, 3 km as a 5K', runKindOf(15) === 'half' && runKindOf(8) === '10k' && runKindOf(30) === 'marathon' && runKindOf(3) === '5k')
  ok('race names: 15K, Trail 15K, Trail half marathon, Trail 10K, HYROX', raceLabelOf({ kind: 'half', km: 15 }) === '15K' && raceLabelOf({ kind: 'half', km: 15, trail: true }) === 'Trail 15K' && raceLabelOf({ kind: 'half', trail: true }) === 'Trail half marathon' && raceLabelOf({ kind: '10k', trail: true }) === 'Trail 10K' && raceLabelOf({ kind: 'hyrox' }) === 'HYROX')
  ok('joint warm-up: leg day legs, upper day upper, both full', jointArea(legs) === 'legs' && jointArea([pe('bench', true), pe('db-row')]) === 'upper' && jointArea(mix) === 'full')
}
// 12. Blocks
{
  const strW = 5 // block 2 = strength block for intermediates
  const m = np(plannedExercises(base, 'lower', strW, []))[0]
  ok('strength block: main lift 4-6 reps', m.repMin === 4 && m.repMax === 6, [m.repMin, m.repMax])
  const logs: Log[] = [sq(3, 0, 100, [8, 8, 8, 8])]
  const sg = suggest(base, logs, m, strW)
  ok('new rep range: load re-based on estimated max (8 reps at 100 kg -> 6 reps at 100 kg)', sg.weight! >= 100 && sg.tag === 'start' && sg.reps === 6, sg)
  const a0 = np(plannedExercises(base, 'lower', 0, []))[1].exId, a1 = np(plannedExercises(base, 'lower', 5, []))[1].exId
  ok('accessory rotates between blocks', a0 !== a1, [a0, a1])
  ok('main lift stays', np(plannedExercises(base, 'lower', 0, []))[0].exId === np(plannedExercises(base, 'lower', 5, []))[0].exId)
}
// 13. Travel week
{
  const plan = weekPlan(base, W, { assign: {}, note: '', seen: true, setup: 'dumbbells' }, [])
  const ids = plan.flatMap((s) => s.exercises.map((e) => e.exId))
  ok('travel week: dumbbell or bodyweight moves only', ids.every((id) => !['back-squat', 'bench', 'rdl', 'deadlift', 'leg-press', 'lat-pulldown', 'cable-row', 'barbell-row', 'ohp', 'pull-up', 'hanging-knee'].includes(id)), ids)
}
// 14. First week: the sign-up day always has a session
{
  const fri: Profile = { ...base, firstDay: 4, baselines: {} }
  const plan = weekPlan(fri, 0, undefined, []).filter((s) => s.day != null)
  ok('sign-up on Friday (days Mon Tue Thu Sat): a session on Friday', plan.some((s) => s.day === 4), plan.map((s) => [s.id, s.day]))
  ok('sign-up on Friday: 2 sessions in week 1', plan.length === 2, plan.length)
  ok('short first week: one lift and one easy run, no intervals', plan.some((s) => s.id === 'easy') && !plan.some((s) => s.id === 'intervals'), plan.map((s) => s.id))
  const mon: Profile = { ...base, days: [1, 3, 5, 6], firstDay: 0 }
  const pm = weekPlan(mon, 0, undefined, []).filter((s) => s.day != null)
  ok('sign-up on a Monday off-day: session on Monday, 4 sessions max', pm.some((s) => s.day === 0) && pm.length === 4, pm.map((s) => [s.id, s.day]))
}
// 15. Strength-only members never read about runs
{
  const st: Profile = { ...base, mode: 'strength', fiveK: null }
  const txt = weekPlan(st, W, undefined, []).map((s) => s.why).join(' ')
  ok('strength only: no mention of running in session notes', !/run/i.test(txt), txt)
}
// 16. Beginner first session: a light start weight, plain words
{
  const beg: Profile = { ...base, experience: 'beginner', baselines: {} }
  const x = pe(beg, W, [])
  const sg = suggest(beg, [], x, W)
  ok('beginner first squat: starts at the empty bar (20 kg)', sg.weight === 20 && sg.tag === 'calibrate', sg)
  ok('first-session text has no RPE jargon', !/RPE/.test(sg.why), sg.why)
  const mid = suggest({ ...base, baselines: {} }, [], pe(base, W, []), W)
  ok('intermediate first squat: picks own weight', mid.weight === null && !/RPE/.test(mid.why), mid)
}
// 17. Starred metrics shape the sessions, within 10% of the week
{
  const F = 12 // block 3 week 3: no deload
  // Strength first keeps an Upper body session (balanced runs 2 full bodies since Dec 13, 2026)
  const sf: Profile = { ...base, priority: 'strength' }
  const bench: Profile = { ...sf, focus: [{ metricId: 'm1', label: 'Bench Press', kind: 'lift', exIds: ['bench'] }] }
  const up = plannedExercises(bench, 'upper', F, [])
  const plain = plannedExercises(sf, 'upper', F, [])
  const b0 = plain.find((e) => e.exId === 'bench')!
  ok('focus lift: bench goes first', up[0].exId === 'bench' && up[0].focus === 'first', up.map((e) => e.exId))
  ok('focus lift: 1 extra set', up[0].sets === b0.sets + 1, [up[0].sets, b0.sets])
  ok('focus lift: a session note explains it', weekPlan(bench, F, undefined, []).find((x) => x.id === 'upper')!.notes!.some((n) => n.k === 'focus'))
  const pu: Profile = { ...base, focus: [{ metricId: 'm2', label: 'Curls', kind: 'lift', exIds: ['hammer-curl'] }] }
  const hostSess = sessionsFor(pu).map((id) => plannedExercises(pu, id, F, [])).find((xs) => xs.some((e) => e.focus === 'finisher'))
  ok('focus on a move missing from the plan: 2 sets at the end', !!hostSess && hostSess[hostSess.length - 1].exId === 'hammer-curl' && hostSess[hostSess.length - 1].sets === 2, hostSess?.map((e) => e.exId))
  const weekSets = (q: Profile) => sessionsFor(q).filter((id) => !['easy', 'long', 'intervals'].includes(id)).reduce((a, id) => a + plannedExercises(q, id, F, []).reduce((b, e) => b + e.sets, 0), 0)
  const two: Profile = { ...base, focus: [...bench.focus!, ...pu.focus!] }
  ok('2 focus metrics: extra work at most 10% of the week', weekSets(two) - weekSets(base) <= Math.max(2, Math.round(weekSets(base) * 0.1)), [weekSets(two), weekSets(base)])
  ok('focus pauses in a deload week', deloadWeek(bench, 4) && !plannedExercises(bench, 'upper', 4, []).some((e) => e.focus))
  const fast: Profile = { ...base, focus: [{ metricId: 'r5', label: '5 km time', kind: 'run', run: 'speed' }] }
  const iv0 = runPlan(base, 'intervals', F, []), iv1 = runPlan(fast, 'intervals', F, [])
  ok('focus 5 km: intervals get 1 extra rep', iv1.steps.filter((x) => x.kind === 'run').length === iv0.steps.filter((x) => x.kind === 'run').length + 1)
  const endu: Profile = { ...base, focus: [{ metricId: 'z2', label: 'Zone 2 pace', kind: 'run', run: 'endurance' }] }
  const id = sessionsFor(endu).includes('long') ? 'long' : 'easy'
  ok('focus zone 2: the endurance run is about 10% longer', runPlan(endu, id, F, []).totalMin > runPlan(base, id, F, []).totalMin, [runPlan(endu, id, F, []).totalMin, runPlan(base, id, F, []).totalMin])
  ok('custom metric name finds its exercise', guessExercise('Weighted pull-ups') === 'pull-up' && guessExercise('Body weight') === null, [guessExercise('Weighted pull-ups'), guessExercise('Body weight')])
}
// 18. Each program says what it trains, with the numbers the engine uses
{
  const V = 12, S = 5, D = 4 // volume block (block 3, week 3), strength block (block 2, week 1), deload (block 1, week 5)
  const str: Profile = { ...base, mode: 'strength', fiveK: null }
  const dose = (q: Profile, w: number, id: 'lower' | 'full_a' = 'lower') => { const m = np(plannedExercises(q, id, w, []))[0]; return `${m.sets} sets of ${m.repMin} to ${m.repMax} reps` }
  const vol = program(str, V)
  ok('strength only, volume block: name and the range of every main lift (deadlift 5 to 7)', vol.name === 'Volume block' && vol.line.includes('4 sets of 5 to 8 reps') && vol.line.includes('2.5 min rest'), vol)
  const hv = program(str, S)
  ok('strength only, strength block: 4 sets of 3 to 6 reps, 3 min rest', hv.name === 'Strength block' && hv.line.includes('4 sets of 3 to 6 reps') && hv.line.includes('3 min rest'), hv)
  const beg = program({ ...str, experience: 'beginner' }, S)
  ok('strength only, beginner: 3 sets of 5 to 8 reps, no strength block', beg.name === 'Strength foundation' && beg.line.includes('3 sets of 5 to 8 reps') && beg.line.includes('top of its range'), beg)
  const dl = program(str, D)
  // Founder, Dec 18, 2026: a planned deload keeps the same weights, 3 reps left
  ok('deload week: same name, deload line with the deload sets', dl.name === 'Volume block' && dl.line.startsWith('Deload week') && dl.line.includes('half the sets, same weights') && dl.line.includes('3 reps left') && dl.line.includes(`${plannedExercises(str, 'lower', D, [])[0].sets} sets on main lifts`) && !/run/i.test(dl.line), dl)
  const bal = program(base, V)
  ok('balanced: name and main-lift dose from the plan', bal.name === 'Balanced hybrid' && bal.line.includes(dose(base, V)) && bal.line.includes('lighter in week 15'), bal)
  const sf: Profile = { ...base, priority: 'strength' }
  const sfp = program(sf, V)
  ok('strength first: easy runs at 35 min or less, as planned', sfp.name === 'Strength first' && sfp.line.includes(dose(sf, V)) && sfp.line.includes('35 min') && baseMins(sf, 'easy', V) <= 35, sfp)
  const rf: Profile = { ...base, priority: 'run' }
  const rfp = program(rf, V), fa = np(plannedExercises(rf, 'full_a', V, []))
  ok('running first: +5 and +10 min, lifting at maintenance sets from the plan', rfp.name === 'Running first' && rfp.line.includes(`${fa[0].sets} sets on main lifts, ${fa[1].sets} on the rest`) && baseMins(rf, 'easy', V) - baseMins(base, 'easy', V) === 5 && baseMins(rf, 'long', V) - baseMins(base, 'long', V) === 10, rfp)
  const wk = (n: number) => dIso(V + n, 6) // a Sunday race, n weeks after week V
  const rb: Profile = { ...base, days: [0, 1, 2, 3, 5], race: { kind: 'half', date: wk(6) } }
  const rbp = program(rb, V)
  ok('race in 6 weeks, balanced: race block, long run bonus, maintenance', rbp.name === 'Half marathon race block' && rbp.line.includes('Race in 6 weeks') && rbp.line.includes(`Long run this week: ${fmtDurT(runPlan(rb, 'long', V, []).totalMin)}`) && rbp.line.includes(`${np(plannedExercises(rb, 'lower', V, []))[0].sets} sets on main lifts`), rbp)
  const sfr: Profile = { ...sf, race: { kind: 'half', date: wk(6) } }
  ok('race in 6 weeks, strength first: name stays, the countdown is a week event', program(sfr, V).name === 'Strength first' && weekFocus(sfr, V, []).some((x) => x.includes('in 6 weeks')), [program(sfr, V), weekFocus(sfr, V, [])])
  const tp = program({ ...rb, race: { kind: 'half', date: wk(1) } }, V)
  ok('race next week: taper, 30% shorter runs, sets from the plan', tp.name === 'Half marathon taper' && tp.line.includes('30% shorter') && tp.line.includes(`${np(plannedExercises({ ...rb, race: { kind: 'half', date: wk(1) } }, 'lower', V, []))[0].sets} sets on main lifts`), tp)
  const rw = program({ ...rb, race: { kind: 'half', date: wk(0) } }, V)
  ok('race week: race day named, no leg session in the 3 days before', rw.name === 'Half marathon race week' && rw.line.startsWith('Race on Sunday') && rw.line.includes('3 days before'), rw)
  ok('race week and race block: no duplicate countdown in the week events', !weekFocus({ ...rb, race: { kind: 'half', date: wk(0) } }, V, []).some((x) => /Half marathon/.test(x)) && !weekFocus(rb, V, []).some((x) => /Half marathon/.test(x)))
  ok('week events no longer repeat the priority or the block', !weekFocus(sf, V, []).some((x) => /Strength first|block/i.test(x)) && !weekFocus(rf, 10, []).some((x) => /Running first|block/i.test(x)))
  const walk = program({ ...base, runBase: false }, V)
  ok('run-walk member: the program says run-walk, not run minutes', walk.line.includes('run-walk') && !walk.line.includes('lighter in week'), walk)
  const all = [vol, hv, beg, dl, bal, sfp, rfp, rbp, tp, rw, walk]
  ok('program lines: no em dash, under 30 words a sentence, no "focus"', all.every((x) => !/\u2014|focus/i.test(x.line) && x.line.split(/[.:] /).every((t) => t.split(' ').length < 30)), all.map((x) => x.line))
  const focusTerm = GLOSSARY.find((t) => t.k === 'focus')!
  const blockNote = weekPlan(base, 10, undefined, []).flatMap((x) => x.notes ?? []).find((n) => n.k === 'block')
  ok('glossary: "focus" only underlines "your focus", never a block note', !!blockNote && !focusTerm.match.test(blockNote.text) && focusTerm.match.test('Your focus: Bench Press.'), blockNote)
  const heavyNote = weekPlan({ ...base, priority: 'strength' }, 5, undefined, []).find((x) => x.id === 'lower')!.notes!.find((n) => n.k === 'block')
  ok('block notes: the main lift range of that session (6 to 8, then 4 to 6)', !!blockNote && blockNote.text.includes('6 to 8 reps') && !!heavyNote && heavyNote.text.includes('4 to 6 reps'), [blockNote, heavyNote])
  const sess = weekPlan({ ...base, priority: 'strength' }, V, undefined, [])
  ok('session line: main lift dose, and minutes in zone 2 for runs', sessionFocus(sess.find((x) => x.id === 'lower')!).includes(dose({ ...base, priority: 'strength' }, V)) && /min in zone 2/.test(sessionFocus(sess.find((x) => x.id === 'easy')!)), sess.map(sessionFocus))
}
// 19. Start weights from the member's own heaviest recent set
{
  const F = 12 // volume block, 6 to 8 reps
  const me: Profile = { ...base, baselines: {}, maxes: { 'back-squat': { w: 100, r: 5, date: dIso(F, 0) } } }
  const x = pe(me, F, [])
  const sg = suggest(me, [], x, F)
  ok('100 kg x 5 on back squat: start at 85 kg x 8 (estimated max 116.7, about 3 reps left)', sg.tag === 'start' && sg.weight === 85 && sg.weight === startFrom(e1rm(100, 5), x, 5) && sg.reps === 8, sg)
  ok('start-weight text names the set, in plain words', sg.why.includes('100 kg × 5') && sg.why.includes('85 kg') && !/RPE/.test(sg.why), sg.why)
  const hv = suggest(me, [], pe(me, 5, []), 5)
  ok('same set in a strength block: 90 kg x 6', hv.weight === 90 && hv.reps === 6, hv)
  // Founder, Dec 18, 2026: a planned deload keeps the start weight; an early (fatigue) deload takes 20% off
  const dl = suggest(me, [], { ...pe(me, 4, []), deloadEarly: true }, 4)
  ok('early deload week: 20% lighter (85 kg x 0.8 = 68, on the 5 kg step: 70), and the text names the weight shown', dl.weight === 70 && dl.why.startsWith(`Starting at ${dl.weight} kg`) && dl.why.includes('20% lighter'), dl)
  const dlP = suggest(me, [], pe(me, 4, []), 4)
  ok('planned deload week: same start weight (85 kg), 3 or more reps left', dlP.weight === 85 && dlP.why.includes('3 or more') && !dlP.why.includes('20% lighter'), dlP)
  const both = suggest({ ...me, baselines: { squat: 150 } }, [], x, F)
  ok('own set on the lift beats an onboarding max', both.weight === 85, both)
  const old = suggest(me, [sq(F - 1, 0, 120, [8, 8, 8, 8])], x, F)
  ok('history beats the entered set', old.weight === 125 && old.tag === 'up', old)
  const re = suggest(base, [sq(3, 0, 100, [8, 8, 8, 8])], pe(base, 9, []), 9)
  ok('block change in a deload week: the text names the weight shown', re.tag === 'start' && re.why.includes(`: ${re.weight} kg comes from`), re)
  ok('a bench set feeds the overhead press through its ratio', Math.round(knownMax({ ...base, baselines: {}, maxes: { bench: { w: 100, r: 5, date: '' } } }, 'ohp')!.orm) === Math.round(e1rm(100, 5) * 0.62))
}
// 20. Which lifts get the question
{
  const F = 12
  const blank: Profile = { ...base, mode: 'strength', fiveK: null, baselines: {} }
  const wk = (q: Profile) => weekPlan(q, F, undefined, [])
  const lower = (q: Profile) => wk(q).find((x) => x.id === 'lower')!
  ok('no history, no max: back squat is asked', JSON.stringify(maxesToAsk(blank, [], lower(blank))) === '["back-squat"]', maxesToAsk(blank, [], lower(blank)))
  ok('"I don\'t know" is never asked again', maxesToAsk({ ...blank, maxSkip: { 'back-squat': true } }, [], lower(blank)).length === 0)
  ok('beginners keep the light start: no question', maxesToAsk({ ...blank, experience: 'beginner' }, [], lower(blank)).length === 0)
  ok('a squat max from onboarding: no question', maxesToAsk({ ...blank, baselines: { squat: 120 } }, [], lower(blank)).length === 0)
  ok('a logged squat: no question', maxesToAsk(blank, [sq(F - 1, 0, 100, [8, 8, 8, 8])], lower(blank)).length === 0)
  const ub = wk(blank).find((x) => x.id === 'upper_b')!
  ok('overhead press with a bench max: started from its ratio, no question', maxesToAsk({ ...blank, baselines: { bench: 90 } }, [], ub).length === 0 && maxesToAsk(blank, [], ub).length === 1, ub.exercises[0].exId)
  ok('run sessions: no question', maxesToAsk(base, [], weekPlan({ ...base, baselines: {} }, F, undefined, []).find((x) => x.kind === 'run')!).length === 0)
  const two = { ...lower(blank), exercises: [...lower(blank).exercises, { ...ub.exercises[0], main: true }, { ...plannedExercises(blank, 'upper', F, [])[0], main: true }] }
  ok('2 questions per check-in at most', maxesToAsk(blank, [], two).length === 2, maxesToAsk(blank, [], two))
}
// 21. The 12-week graph follows the plan
{
  const mon = iso(mondayOf(today))
  const g = (q: Profile) => projection({ ...q, startDate: mon, firstDay: null })[0]
  const noRace = g({ ...base, baselines: { squat: 100 } })
  const race11 = g({ ...base, baselines: { squat: 100 }, race: { kind: 'half', date: iso(addDays(mondayOf(today), 10 * 7 + 6)) } })
  ok('graph: race-block maintenance weeks add no lift gain', race11.target < noRace.target, [race11.target, noRace.target])
  ok('graph: the line ends on the rounded target', noRace.points[noRace.points.length - 1].v === noRace.target && noRace.points.every((q, i, a) => !i || q.v >= a[i - 1].v - 1e-9), noRace.points.slice(-3))
}
// 22. Race rules
{
  const L = (k: '5k' | '10k' | null) => baseMins(k ? { ...base, race: { kind: k, date: dIso(6, 6) } } : base, 'long', 1) // week 2, base long run 50 min
  ok('race bonus: 5 km leaves the long run unchanged, 10 km adds 5 min at most', L('5k') === L(null) && L('10k') - L(null) <= 5 && L('10k') > L(null), [L(null), L('5k'), L('10k')])
  ok('strength only: a leftover race is ignored', weeksToRace({ ...base, mode: 'strength', race: { kind: '10k', date: dIso(W + 1, 6) } }, W) === null)
}
// 23. v1.7 event kinds: hybrid races train like HYROX; strength meets and physique shows are a countdown only
{
  const at = (kind: RaceKind, mode: Profile['mode'] = 'hybrid'): Profile => ({ ...base, mode, race: { kind, date: dIso(W + 1, 6) } })
  ok('ATHX and DEKA get the race taper', (['athx', 'deka-fit', 'deka-mile', 'deka-strong'] as RaceKind[]).every((k) => weeksToRace(at(k), W) === 1))
  ok('meets and shows change no training (hybrid or strength only)', (['powerlifting', 'streetlifting', 'physique'] as RaceKind[]).every((k) => weeksToRace(at(k), W) === null && weeksToRace(at(k, 'strength'), W) === null))
  const sets = (p: Profile) => plannedExercises(p, 'lower', W, []).map((e) => e.sets).join()
  ok('a powerlifting meet next week leaves the sets as they were', sets(at('powerlifting')) === sets(base), [sets(at('powerlifting')), sets(base)])
  const L = (k: RaceKind | null) => baseMins(k ? { ...base, race: { kind: k, date: dIso(6, 6) } } : base, 'long', 1)
  ok('DEKA STRONG (no running) leaves the long run unchanged, ATHX adds 5 min at most', L('deka-strong') === L(null) && L('athx') - L(null) <= 5, [L(null), L('deka-strong'), L('athx')])
}
// 24. v1.7: the numbers guide, targets and the load graph
{
  const mon = iso(mondayOf(today))
  const v3: Signup = { v: 3, at: mon, coach: 'self', source: null, experienceFrom: 'default', weeklyMin: 180 }
  const fresh = (o: Partial<Profile> = {}): Profile => ({ name: 'T', mode: 'hybrid', days: [0, 1, 3, 5], experience: 'intermediate', setup: 'gym', fiveK: null, baselines: {}, startDate: mon, firstDay: null, swaps: {}, signup: v3, ...o })
  const sig = (xs: GuideStep[]) => xs.map((x) => (x.k === 'lift' ? `${x.exId}${x.perHand ? '/hand' : ''}` : x.k)).join()
  const strength4 = fresh({ mode: 'strength', days: [0, 1, 3, 4] })

  // guideSteps by setup: one screen per lift family in her week, then the running question for hybrids
  ok('guide, gym strength 4 days: squat, bench (covers the overhead press), deadlift', sig(guideSteps(strength4, [])) === 'back-squat,bench,deadlift'
    && (guideSteps(strength4, [])[1] as Extract<GuideStep, { k: 'lift' }>).covers.join() === 'bench,ohp', guideSteps(strength4, []))
  ok('guide, dumbbells strength 4 days: goblet squat, then kg per hand', sig(guideSteps({ ...strength4, setup: 'dumbbells' }, [])) === 'goblet-squat,db-bench/hand,db-rdl/hand', sig(guideSteps({ ...strength4, setup: 'dumbbells' }, [])))
  ok('guide, home hybrid 4 days: squat, deadlift, running (2 full bodies since Dec 13, 2026)', sig(guideSteps(fresh({ setup: 'home' }), [])) === 'back-squat,deadlift,run', sig(guideSteps(fresh({ setup: 'home' }), [])))
  ok('guide, gym hybrid 3 days: the deadlift answer starts the RDL', sig(guideSteps(fresh({ days: [0, 2, 4] }), [])) === 'back-squat,deadlift,run', sig(guideSteps(fresh({ days: [0, 2, 4] }), [])))

  // Answers: each screen asked once, then never again
  let q = fresh()
  const steps0 = guideSteps(q, []) as Extract<GuideStep, { k: 'lift' }>[]
  q = { ...q, ...liftAnswer(q, steps0[0], { w: 100, r: 5, date: mon }) }
  q = { ...q, ...liftAnswer(q, steps0[1], null) }
  ok('guide: "I don’t know" skips the whole family', ['deadlift', 'rdl', 'db-rdl'].every((id) => q.maxSkip?.[id]), q.maxSkip)
  ok('guide: after 2 lift answers only the running question is left', sig(guideSteps(q, [])) === 'run', sig(guideSteps(q, [])))
  q = { ...q, ...runAnswer('30+') }
  ok('guide: 30 min or more asks the weekly volume, then the 5 km time', sig(guideSteps(q, [])) === 'vol,5k' && q.runBase === true, sig(guideSteps(q, [])))
  q = { ...q, ...guidePatch(q, [], volAnswer(15)) }
  ok('guide: the weekly volume is saved in km, the 5 km time is next', q.runWeek === 15 && sig(guideSteps(q, [])) === '5k' && !q.guided)
  const last = guidePatch(q, [], fiveKAnswer(null))
  q = { ...q, ...last }
  ok('guide: the last answer marks the guide done, no screen left', !!last.guided && q.fiveKSkip === true && !needsSetup(q, []), last)
  ok('guide done: a new main lift is never asked, it starts light', !needsSetup({ ...q, mode: 'strength', days: [0, 1, 3, 4] }, [])
    && suggest({ ...q, mode: 'strength', days: [0, 1, 3, 4] }, [], plannedExercises({ ...q, mode: 'strength', days: [0, 1, 3, 4] }, 'lower_b', 1)[0], 1).weight === 40)
  ok('guide: run-walk answers map onto run-walk, "I don’t know" onto runs by feel', runAnswer('10-30').runBase === false && runAnswer('under10').runBase === false && runAnswer('unknown').runBase === true && runAnswer('unknown').fiveK === null)
  ok('guide: no check-in question for a v1.7 sign-up', maxesToAsk(fresh(), [], weekPlan(fresh(), 0, undefined, []).find((x) => x.kind === 'strength')!).length === 0)

  // v1.6 members keep working: never gated
  ok('v1.6 member with numbers: no guide', !needsSetup(base, []))
  ok('v1.6 member with "I don’t know" answers only: no guide', !needsSetup({ ...base, baselines: {}, signup: { ...v3, v: 2 }, maxSkip: { 'back-squat': true } }, []))
  ok('v1.6 member with a logged session: no guide', !needsSetup({ ...base, baselines: {} }, [sq(W - 1, 0, 100, [8, 8, 8])]))
  ok('v1.6 member with no numbers and no logs: no guide, the check-in asks her lifts', !needsSetup({ ...base, baselines: {}, signup: { ...v3, v: 2 } }, [])
    && maxesToAsk({ ...base, baselines: {}, signup: { ...v3, v: 2 } }, [], weekPlan({ ...base, baselines: {}, signup: { ...v3, v: 2 } }, W, undefined, []).find((x) => x.kind === 'strength')!).length > 0)
  ok('a new v1.7 member is gated until the guide is done', needsSetup(fresh(), []))

  // The light start at every level: "I don't know" gives a start weight, not "pick a weight"
  for (const experience of ['intermediate', 'advanced'] as const) {
    const p: Profile = { ...fresh({ experience }), maxSkip: { 'back-squat': true, deadlift: true } }
    const s1 = suggest(p, [], np(plannedExercises(p, 'lower', 1))[0], 1)
    const s2 = suggest({ ...p, mode: 'strength', days: [0, 1, 3, 4] }, [], plannedExercises({ ...p, mode: 'strength', days: [0, 1, 3, 4] }, 'lower_b', 1)[0], 1)
    ok(`${experience} "I don’t know": squat starts at 20 kg, deadlift at 40 kg`, s1.weight === 20 && s1.tag === 'calibrate' && s2.weight === 40, [s1.weight, s2.weight])
  }
  const db = fresh({ mode: 'strength', days: [0, 1, 3, 4], setup: 'dumbbells', maxes: { 'db-bench': { w: 30, r: 5, date: mon } } })
  const press = suggest(db, [], plannedExercises(db, 'upper_b', 1).find((e) => e.exId === 'db-press')!, 1)
  ok('dumbbell bench answer starts the dumbbell press (25/36 of it)', press.tag === 'start' && press.weight! > 0 && press.weight! < 30, press)
  const prev = liftPreview(fresh(), [], steps0[0], { w: 100, r: 5, date: mon })
  ok('guide preview: the first session with the lift, at its load', !!prev && prev.exId === 'back-squat' && prev.sg.weight === 85, prev?.sg)

  // The level comes from the coaching answer; lifts refine the graph's rate only
  ok('level from the coaching answer alone', inferExperience('new').experience === 'beginner' && inferExperience('self').experience === 'intermediate' && inferExperience('coach').experience === 'intermediate')
  const strong = fresh({ maxes: { 'back-squat': { w: 150, r: 3, date: mon }, deadlift: { w: 190, r: 3, date: mon } } })
  ok('strong guide lifts: advanced rate for the graph, the plan stays intermediate', rateLevel(strong) === 'advanced' && strong.experience === 'intermediate' && graphLift(strong) === 'squat'
    && JSON.stringify(weekPlan(strong, 1, undefined, []).map((x) => x.exercises.map((e) => e.sets))) === JSON.stringify(weekPlan(fresh(), 1, undefined, []).map((x) => x.exercises.map((e) => e.sets))))

  // Targets: 8, 12 or 16 weeks, each ending on a deload week
  ok('target dates end on the Sunday of a deload week', targetChoices(mon).every((c) => { const w = weekIndexOf(mon, parseIso(c.date)); return w === c.weeks - 1 && deloadWeek(fresh({ target: { kind: 'heavier', weeks: c.weeks, date: c.date } }), w) && weekday(parseIso(c.date)) === 6 }), targetChoices(mon))
  ok('target 8 weeks holds 1 deload (week 8), 12 weeks holds 2', targetChoices(mon)[0].deloads.join() === '8' && targetChoices(mon)[1].deloads.join() === '8,12' && targetDate(mon, 8) === iso(addDays(parseIso(mon), 55)))
  const later = targetChoices(start, today) // a target set in week 9 (Profile): the next deload at least 8 weeks away
  ok('a target set mid-plan ends on a later deload week', later[0].week === 15 && deloadWeek({ ...base, block4: 0 }, later[0].week) && later[0].deloads.join() === '16' && later.every((c) => c.week - W + 1 >= c.weeks), later)
  const oldT = targetChoices(base, today) // a member still on 5-week blocks: her own deload weeks
  ok('a target on 5-week blocks ends on her own deload week', oldT[0].week === 19 && deloadWeek(base, 19) && oldT[0].deloads.join() === '10,15,20', oldT)
  const tg = (kind: TargetKind, o: Partial<Profile> = {}) => fresh({ ...o, target: makeTarget(mon, kind, 16) })
  const lower = (p: Profile) => np(plannedExercises(p, 'full_a', 1)) // the squat leads Full body A (balanced 4 days), after the primer
  ok('Lift heavier: the squat goes first with 1 extra set', lower(tg('heavier'))[0].exId === 'back-squat' && lower(tg('heavier'))[0].focus === 'first' && lower(tg('heavier'))[0].sets === lower(fresh())[0].sets + 1, lower(tg('heavier'))[0])
  ok('Run faster: intervals get 1 extra rep', parseInt(runPlan(tg('faster'), 'intervals', 1).summary) === parseInt(runPlan(fresh(), 'intervals', 1).summary) + 1 && !!runPlan(tg('faster'), 'intervals', 1).notes?.some((n) => n.k === 'focus'), [runPlan(fresh(), 'intervals', 1).summary, runPlan(tg('faster'), 'intervals', 1).summary])
  const er = enduranceRun(fresh())
  ok('Run longer: the endurance run is 10% longer, within the caps', runPlan(tg('longer'), er, 1).totalMin > runPlan(fresh(), er, 1).totalMin && runPlan(tg('longer'), er, 1).totalMin <= Math.ceil(runPlan(fresh(), er, 1).totalMin * 1.1 / 5) * 5, [runPlan(fresh(), er, 1).totalMin, runPlan(tg('longer'), er, 1).totalMin])
  for (const k of ['muscle', 'fat', 'consistent'] as TargetKind[]) {
    const same = JSON.stringify(weekPlan(tg(k), 1, undefined, [])) === JSON.stringify(weekPlan(fresh(), 1, undefined, []))
    ok(`${k} target: the training stays the same, and the screen says so`, same && !targetEffect(fresh(), k).trains && targetEffect(fresh(), k).line === SAME)
  }
  ok('target effects name the change with her numbers', /\d/.test(targetEffect(fresh(), 'heavier').line) && /\d/.test(targetEffect(fresh(), 'faster').line) && /\d/.test(targetEffect(fresh(), 'longer').line), ['heavier', 'faster', 'longer'].map((k) => targetEffect(fresh(), k as TargetKind).line))
  ok('a target pauses on deload weeks and stops after its date', lower(tg('heavier')).length > 0 && plannedExercises(tg('heavier'), 'lower', 3)[0].focus === undefined && targetFocus(tg('heavier'), 16) === null && targetFocus(tg('heavier'), 15) !== null)

  // The load graph: horizon from the competition or the target, 8 to 24 weeks, else 12
  const lp = loadProjection(fresh({ target: makeTarget(mon, 'faster', 16) }), [], today)
  const sched = Array.from({ length: 16 }, (_, w) => weekPlan(fresh({ target: makeTarget(mon, 'faster', 16) }), w, undefined, []).filter((x) => x.day != null))
  ok('load graph: a 16-week target draws 16 weeks, its date on the last one, a deload', lp.horizon === 16 && lp.weeks.length === 16 && lp.weeks[15].anchor && lp.weeks[15].deload && lp.weeks[0].week === 1, lp.weeks[15])
  ok('load graph totals: sessions, hours, deloads', lp.totals.sessions === sched.flat().length && lp.totals.hours === Math.round(sched.flat().reduce((a, x) => a + x.durationMin, 0) / 60) && lp.totals.deloads === 2, lp.totals)
  ok('load graph: 12 weeks with no date', loadProjection(fresh(), [], today).horizon === 12)
  ok('load graph: a race in 30 weeks draws 24, a race in 3 weeks draws 8 with its taper', loadProjection(fresh({ race: { kind: 'hyrox', date: iso(addDays(mondayOf(today), 30 * 7 + 5)) } }), [], today).horizon === 24
    && (() => { const n = loadProjection(fresh({ race: { kind: 'hyrox', date: iso(addDays(mondayOf(today), 3 * 7 + 5)) } }), [], today); return n.horizon === 8 && n.weeks[3].anchor && n.weeks[2].taper && n.weeks[3].taper && !n.weeks[1].taper })())

  // A competition with no date yet: a countdown prompt only
  const nd = fresh({ plannedRace: 'hyrox' })
  ok('No date yet: no race weeks, no anchor, no countdown, the plan unchanged', weeksToRace(nd, 0) === null && anchorOf(nd) === null && countdown(nd, today) === null && pendingRace(nd) === 'hyrox'
    && JSON.stringify(weekPlan(nd, 1, undefined, [])) === JSON.stringify(weekPlan(fresh(), 1, undefined, [])))
  const cd = countdown(fresh({ race: { kind: 'hyrox', date: iso(addDays(today, 70)) } }), today)
  ok('countdown: days and weeks to the race, the race kind', !!cd && cd.days === 70 && cd.weeks === 10 && cd.anchor.kind === 'race' && cd.anchor.label === 'HYROX' && cd.phase !== null, cd)
}
// Support metadata (support.ts metadataOf) is an allowlist: body and nutrition data never reach the support chat
// (docs/nutrition.md section 8, Privacy). Same output with or without them, and none of their words or numbers.
import { metadataOf } from '../src/support'
{
  const su: Signup = { v: 3, at: start, coach: 'self', source: 'instagram', experienceFrom: 'default', weeklyMin: 200 }
  const plain: AppState = { version: 1, profile: { ...base, signup: su }, logs: [], weeks: {}, skipped: {} }
  const withBody: AppState = {
    ...plain,
    profile: { ...plain.profile!, body: { sex: 'female', age: 43, heightCm: 167, weightKg: 61.7, goalKg: 57.3 } },
    nutrition: {
      goalSet: start, goalStartKg: 61.7, weightDate: start, activity: 'most', bodyFatPct: 27.5, doctorOk: start, contraception: true, showKcal: true,
      health: { flags: ['eating-disorder', 'kidney', 'diabetes'], date: start }, checkIns: [{ date: start, kg: 61.7, yes: true }],
    },
  }
  const m = metadataOf(withBody)
  const txt = Object.entries(m).flat().join(' | ')
  const words = /\b(sex|female|male|both|age|years?|height|cm|weight|weigh|kg|goal|kcal|calories?|protein|health|eating|kidney|diabetes|pregnan\w*|breastfeeding|body|fat|birth|contracept\w*|doctor|check-?in|maintenance|cut)\b/i
  ok('support metadata: no weight, height, age, sex, goal, kcal, protein or health value', !words.test(txt) && !/\b(61\.7|167|57\.3|43|27\.5)\b/.test(txt), m)
  ok('support metadata: the same with or without body and nutrition data', JSON.stringify(m) === JSON.stringify(metadataOf(plain)), [m, metadataOf(plain)])
}

// ==== v1.8 guide lane: pull-ups, dips and the 5 km entry (engine/guide.ts bwSteps, bwAnswer; progress.ts bwMax) ====
import { guideFlow, guideCount, bwSteps, bwAnswer, bwUndo, bwPreview, easierPull, DIP_SLOT_MIN } from '../src/engine/guide'
import { bwMax, bwStart } from '../src/engine/progress'
{
  const mon = iso(mondayOf(today))
  const v3: Signup = { v: 3, at: mon, coach: 'self', source: null, experienceFrom: 'default', weeklyMin: 180 }
  const mk = (o: Partial<Profile> = {}): Profile => ({ name: 'T', mode: 'strength', days: [0, 1, 3, 4], experience: 'intermediate', setup: 'gym', fiveK: null, baselines: {}, startDate: mon, firstDay: null, swaps: {}, signup: v3, ...o })
  const sig = (xs: GuideStep[]) => xs.map((x) => (x.k === 'lift' || x.k === 'bw' ? x.exId : x.k)).join()
  const allEx = (p: Profile) => (['lower', 'upper', 'lower_b', 'upper_b'] as const).flatMap((id) => [0, 1, 5, 6].flatMap((w) => plannedExercises(p, id, w)))
  const g = mk()
  ok('v1.8 guide, gym: lifts, then pull-ups and dips', sig(guideFlow(g, [])) === 'back-squat,bench,deadlift,pull-up,dip', sig(guideFlow(g, [])))
  ok('v1.8 guide: pull-ups and dips never gate session 1 (guideSteps unchanged)', sig(guideSteps(g, [])) === 'back-squat,bench,deadlift')
  ok('v1.8 guide, home: pull-ups only (no dip bar); dumbbells: neither', sig(bwSteps(mk({ setup: 'home' }), [])) === 'pull-up' && bwSteps(mk({ setup: 'dumbbells' }), []).length === 0)
  ok('v1.8 guide, hybrid: pull-ups and dips come before running', sig(guideFlow(mk({ mode: 'hybrid' }), [])).endsWith('pull-up,dip,run'), sig(guideFlow(mk({ mode: 'hybrid' }), [])))
  ok('v1.8 guide: none after a logged session, for a v1.6 member, or once the guide was done on an earlier day',
    bwSteps(g, [sq(0, 0, 60, [8])]).length === 0 && bwSteps({ ...g, signup: { ...v3, v: 2 } }, []).length === 0
    && bwSteps({ ...g, guided: iso(addDays(today, -1)) }, []).length === 0 && bwSteps({ ...g, guided: iso(today) }, []).length === 2)

  // A max: about 70% of it per set, on the move as planned
  const p8 = { ...g, ...bwAnswer(g, 'pull-up', 8) }
  const pu = allEx(p8).find((e) => e.exId === 'pull-up')!
  const s8 = suggest(p8, [], pu, 0)
  ok('v1.8 pull-ups 8: stored as a bodyweight set, first sets of 6 reps', bwMax(p8, 'pull-up') === 8 && p8.maxes!['pull-up'].w === 0 && s8.reps === 6 && s8.tag === 'start' && !p8.swaps?.[pu.slot], s8)
  ok('v1.8 bodyweight max never feeds a weighted load', knownMax(p8, 'pull-up') === null && bwStart(30, 10) === 10 && bwStart(1, 10) === 1)
  ok('v1.8 answered: not asked again', sig(bwSteps(p8, [])) === 'dip' && sig(bwSteps({ ...g, ...bwAnswer(g, 'pull-up', null) }, [])) === 'dip')

  // "I can't yet": every planned pull-up becomes the easier move
  const p0 = { ...g, ...bwAnswer(g, 'pull-up', 0) }
  ok('v1.8 pull-ups 0, gym: lat pulldown in every pull-up slot', allEx(g).some((e) => e.exId === 'pull-up') && !allEx(p0).some((e) => e.exId === 'pull-up') && Object.values(p0.swaps!).every((x) => x === 'lat-pulldown'), p0.swaps)
  const h = mk({ setup: 'home' })
  const h0 = { ...h, ...bwAnswer(h, 'pull-up', 0) }
  const neg = allEx(h0).find((e) => e.exId === 'negative-pull-up')
  ok('v1.8 pull-ups 0, home: slow negatives, 3 per set', easierPull(h) === 'negative-pull-up' && !!neg && suggest(h0, [], neg!, 0).reps === 3 && !allEx(h0).some((e) => e.exId === 'pull-up'), neg)
  ok('v1.8 guide count: the weekly volume and 5 km steps count from the start for a hybrid, and leave when the run answer drops them (U9)', (() => {
    const h0: Profile = { ...base, signup: { v: 3, at: iso(today), coach: 'self', source: null, experienceFrom: 'default', weeklyMin: 200 }, maxes: {}, run: undefined, fiveK: null, baselines: {}, guided: undefined }
    const a = guideCount(h0, []), b = guideCount({ ...h0, run: '30+' }, []), c = guideCount({ ...h0, run: '10-30' }, [])
    return a.total === b.total && a.left === a.total && c.total === a.total - 2 && b.left === a.left - 1
  })())
  ok('v1.8 Back: bwUndo takes the answer and its swaps out', Object.keys({ ...p0, ...bwUndo(p0, 'pull-up') }.swaps ?? {}).length === 0 && bwMax({ ...p0, ...bwUndo(p0, 'pull-up') }, 'pull-up') === null)

  // Dips: 5 or more take the triceps slot
  const d10 = { ...g, ...bwAnswer(g, 'dip', 10) }
  const dip = allEx(d10).find((e) => e.exId === 'dip')
  ok(`v1.8 dips 10: dips take the triceps slot, ${Math.round(10 * 0.7)} reps per set`, !!dip && suggest(d10, [], dip!, 0).reps === 7 && !allEx(d10).some((e) => e.exId === 'triceps-pushdown'), dip)
  ok(`v1.8 dips under ${DIP_SLOT_MIN}: the plan keeps its triceps move`, !bwAnswer(g, 'dip', DIP_SLOT_MIN - 1).swaps && !bwAnswer(g, 'dip', 0).swaps)
  const prev = bwPreview(g, [], 'dip', 10)
  ok('v1.8 dip preview names the move it replaces', !!prev && prev.exId === 'dip' && !!prev.replaced && byIdT(prev.replaced).pattern === 'triceps', prev && [prev.exId, prev.replaced])

  // Old saves: no bodyweight max, the first session reads as before
  const old = suggest(base, [], { slot: 'x', exId: 'pull-up', sets: 3, repMin: 5, repMax: 10, rest: 120, main: false }, 0)
  ok('v1.8 old save: pull-up first time still aims for the bottom of the range', bwMax(base, 'pull-up') === null && old.reps === 5)
  const negLog: StrengthLog = { type: 'strength', key: '0:upper', week: 0, sessionId: 'upper', date: mon, durationSec: 1800, exercises: [{ exId: 'negative-pull-up', rpe: 8, sets: [5, 5, 5].map((r) => ({ w: 0, r, done: true })) }] }
  ok('v1.8 negatives: 5 on every set asks for 1 strict pull-up', /strict pull-up/.test(suggest(h0, [negLog], neg!, 1).why))
}
import { byId as byIdT } from '../src/data/exercises'

// ---------- v1.8 engine-time-retarget: session time, duration format, smooth goal change ----------
import { strengthTime, strengthMinutes, SESSION_TIME, planFor, rampCap, setCuts } from '../src/engine/plan'
import { fmtDur } from '../src/engine/dates'
import { weeklyTime, hoursLabel } from '../src/engine/onboarding'
import { retarget, retargetPreview, rampOf, rampSteps, weekNumbers } from '../src/engine/retarget'
{
  // A. Realistic session time: warm-up, warm-up sets, sets, rest, changeovers and cool-down
  const hy: Profile = { ...base, priority: 'strength', days: [0, 2, 4, 5], firstDay: null }
  const wk = (p: Profile, w = 1) => weekPlan(p, w, undefined, []).filter((x) => x.day != null)
  const dur = (p: Profile, id: string, w = 1) => wk(p, w).find((x) => x.id === id)!.durationMin
  ok('time: lower body 55 to 75 min (was 40)', dur(hy, 'lower') >= 55 && dur(hy, 'lower') <= 75, dur(hy, 'lower'))
  ok('time: upper body 55 to 75 min (was 45)', dur(hy, 'upper') >= 55 && dur(hy, 'upper') <= 75, dur(hy, 'upper'))
  const begFull = { ...hy, mode: 'strength' as const, days: [0, 2, 4], experience: 'beginner' as const }
  // Dec 17, 2026: the session time counts the warm-up sets the session shows (warmupOf): this beginner's 85 kg squat ramps fully
  ok('time: beginner full body 50 to 65 min', dur(begFull, 'full_a') >= 50 && dur(begFull, 'full_a') <= 65, dur(begFull, 'full_a'))
  const all = [hy, begFull, { ...hy, mode: 'strength' as const, days: [0, 1, 2, 3, 4, 5] }, { ...hy, priority: 'run' as const }, { ...hy, priority: 'balanced' as const }].flatMap((p) => [1, 4, 6].flatMap((w) => wk(p, w)))
  ok('time: every lifting session 40 to 80 min, on 5s', all.filter((x) => x.kind === 'strength').every((x) => x.durationMin % 5 === 0 && x.durationMin >= 40 && x.durationMin <= 80), all.filter((x) => x.kind === 'strength').map((x) => [x.id, x.durationMin]))
  ok('time: runs keep their planned time, nothing hidden added', all.filter((x) => x.kind === 'run').every((x) => x.durationMin === x.run!.totalMin))
  ok('time: an easy run stays about 30 min (strength first)', dur(hy, 'easy') >= 25 && dur(hy, 'easy') <= 35, dur(hy, 'easy'))
  // Half the sets and no accessories; warm-up, warm-up sets and cool-down stay, so the session is 15 to 55% shorter
  ok('time: a deload week is 15 to 55% shorter', ['lower', 'upper', 'full_b'].every((id) => { const a = dur(hy, id, 3), d = dur(hy, id, 4); return d <= a * 0.85 && d >= a * 0.45 }), ['lower', 'upper', 'full_b'].map((id) => [dur(hy, id, 3), dur(hy, id, 4)]))
  const travel = weekPlan(hy, 1, { assign: {}, note: '', seen: true, setup: 'dumbbells' }, []).filter((x) => x.kind === 'strength')
  ok('time: a travel week stays 40 to 80 min', travel.every((x) => x.durationMin >= 40 && x.durationMin <= 80), travel.map((x) => x.durationMin))
  const lo = wk(hy).find((x) => x.id === 'lower')!
  const st = strengthTime(lo.exercises)
  // Founder, Dec 18, 2026: the warm-up is the joint screen's own time, 3 min of cardio and 1 min per drill (legs: 3)
  ok('time: the parts add up, 6 min warm-up on legs, 3 warm-up sets on the main lift, 5 min cool-down', st.warmup === 180 + 3 * 60 && st.cooldown === SESSION_TIME.cooldown && st.ramp === 3 * SESSION_TIME.rampSet
    && st.total === st.warmup + st.ramp + st.sets + st.rest + st.change + st.cooldown && strengthMinutes(lo.exercises, false, { p: hy, logs: [], w: 1 }) === lo.durationMin, st)
  ok('time: beginners do 2 warm-up sets', strengthTime(lo.exercises, true).ramp === 2 * SESSION_TIME.rampSet)
  const wt = weeklyTime(hy)
  ok('founder case: 3 lifts + 1 easy run is 3h or more a week, not "2.5 hours"', wt.weeklyMin >= 180 && wt.label === fmtDur(wt.roundedMin) && /^\dh(\d\d)?$/.test(wt.label) && wt.roundedMin % 15 === 0, wt)

  // B. Duration format
  const fd: [number, number, string][] = [[45, 1, '45 min'], [60, 1, '1h'], [75, 1, '1h15'], [150, 1, '2h30'], [180, 1, '3h'], [65, 1, '1h05'], [157, 15, '2h30'], [222, 15, '3h45'], [52, 15, '45 min'], [0, 1, '0 min'], [59.6, 1, '1h']]
  ok('fmtDur: "45 min" under 1 hour, then 1h, 1h15, 2h30, 3h', fd.every(([m, k, out]) => fmtDur(m, k) === out), fd.map(([m, k]) => fmtDur(m, k)))
  ok('hoursLabel: nearest 15 min, never decimal hours', hoursLabel(157) === '2h30' && hoursLabel(175) === '3h' && hoursLabel(210) === '3h30' && !/\./.test(hoursLabel(155)), [hoursLabel(157), hoursLabel(175), hoursLabel(210)])

  // C. Smooth goal change. W is the current week; last week she did the strength first plan.
  const lastWeek: Log[] = [
    sq(W - 1, 0, 100, [8, 8, 8, 8]), run(W - 1, 2, 'easy', 30, 5, 4),
    // Dec 18, 2026: the last session on Sunday, so no weekday this week reads as 7 days off (the comeback ramp from 7 days)
    { ...sq(W - 1, 4, 60, [8, 8, 8, 8]), key: `${W - 1}:upper`, sessionId: 'upper' }, { ...sq(W - 1, 6, 80, [8, 8, 8, 8]), key: `${W - 1}:full_b`, sessionId: 'full_b' },
  ]
  const S = { profile: hy, logs: lastWeek }
  // A fixed Tuesday of week W: these checks need training days left in the week, whatever the real day is
  const rtDay = addDays(mondayOf(today), 1)
  const toRun = retarget(S, { priority: 'run' }, rtDay)
  const pr = { ...hy, ...toRun.patch } as Profile
  ok('retarget: nothing trained this week, so it starts today', toRun.from === W && toRun.preview.startsToday && toRun.preview.canStartToday && toRun.resetWeek, toRun)
  ok('retarget: the record keeps the old settings and a run ramp of 1 to 3 weeks at 20% a week at most', !!pr.retarget && pr.retarget.before.priority === 'strength' && !!pr.retarget.run && pr.retarget.run.weeks >= 1 && pr.retarget.run.weeks <= 3 && pr.retarget.run.rate <= 1.2, pr.retarget)
  const runMin = (p: Profile, w: number) => weekPlan(p, w, undefined, lastWeek).filter((x) => x.kind === 'run' && x.day != null).reduce((a, x) => a + x.durationMin, 0)
  const R = pr.retarget!.run!
  // Ramp steps count build weeks only: a deload inside the ramp keeps its step's cap and uses no step (L5)
  const fullAt = Array.from({ length: 10 }, (_, k) => k).find((k) => !rampCap(pr, W + k, 'run'))!
  const steps = Array.from({ length: fullAt + 1 }, (_, k) => runMin(pr, W + k))
  const full = weekNumbers({ ...hy, priority: 'run' }, W + fullAt).runMin
  ok('retarget: each ramp week stays under its cap', steps.slice(0, fullAt).every((m, k) => m <= rampCap(pr, W + k, 'run')!.cap + 5), [steps, rampSteps(R)])
  const odd = Array.from({ length: fullAt }, (_, k) => deloadWeek(pr, W + k)).filter(Boolean).length
  ok('retarget: a deload inside the ramp uses no ramp step', fullAt === R.weeks + odd && Array.from({ length: fullAt }, (_, k) => rampCap(pr, W + k, 'run')!.k).every((k, i, a) => i === 0 || k === a[i - 1] + (deloadWeek(pr, W + i - 1) ? 0 : 1)), [fullAt, R.weeks, odd])
  const caps = [R.ref, ...rampSteps(R), full]
  ok('retarget: the weekly caps rise about 20% at most, then the full plan (a deload week may dip below)', caps.slice(1).every((c, k) => c <= caps[k] * 1.21 + 1) && steps[fullAt] === full, [steps, caps])
  ok('retarget: running starts at half the new plan at least, never the full jump', steps[0] < full && steps[0] >= full * 0.45, [steps[0], full])
  ok('retarget: a ramp week explains itself', weekPlan(pr, W, undefined, lastWeek).some((x) => x.notes?.some((n) => n.k === 'cap' && /ramp week 1 of/.test(n.text))) && weekFocus(pr, W, lastWeek).some((x) => /ramps in/.test(x)), weekFocus(pr, W, lastWeek))
  ok('retarget preview: the plan name, sessions in and out, the run path now / first week / full plan with its date', !toRun.preview.lines.some((l) => /^Starts/.test(l)) && toRun.preview.lines.includes('Strength first becomes Running first.')
    && toRun.preview.lines.some((l) => /^Adds /.test(l)) && toRun.preview.lines.some((l) => /^Removes /.test(l))
    && toRun.preview.lines.some((l) => new RegExp(`^Running: \\d+ min (a week now|last week), (\\d+ min|\\dh\\d\\d) this week, \\dh\\d\\d from [A-Z][a-z]{2} \\d+\\.$`).test(l)) && !!toRun.preview.ramp.fullDate, toRun.preview.lines)
  ok('retarget preview: short lines, no em dash', toRun.preview.lines.every((l) => l.split(' ').length <= 14 && !l.includes('\u2014')), toRun.preview.lines)

  // Trained this week: the change waits for Monday, this week and her moves stay
  const thisWeek: Log[] = [...lastWeek, sq(W, 0, 100, [8, 8, 8, 8])]
  const ov = { assign: { upper: 3 }, note: '', seen: true }
  const nx = retarget({ profile: hy, logs: thisWeek }, { priority: 'run' }, rtDay)
  const pn = { ...hy, ...nx.patch } as Profile
  ok('retarget: trained this week, so it starts next Monday and this week is unchanged', nx.from === W + 1 && !nx.resetWeek && !nx.preview.canStartToday && /^Starts Mon, /.test(nx.preview.lines[0])
    && JSON.stringify(weekPlan(pn, W, ov, thisWeek)) === JSON.stringify(weekPlan(hy, W, ov, thisWeek)) && program(pn, W, thisWeek).name === 'Strength first' && program(pn, W + 1, thisWeek).name === 'Running first', nx.preview.lines)
  ok('retarget: next week follows the new plan', weekPlan(pn, W + 1, undefined, thisWeek).some((x) => x.id === 'long') && !weekPlan(pn, W, undefined, thisWeek).some((x) => x.id === 'long'))
  ok('retarget: the record survives a save (JSON) unchanged', JSON.stringify(weekPlan(JSON.parse(JSON.stringify(pn)), W, ov, thisWeek)) === JSON.stringify(weekPlan(pn, W, ov, thisWeek))
    && JSON.stringify(weekPlan(JSON.parse(JSON.stringify(pn)), W + 1, undefined, thisWeek)) === JSON.stringify(weekPlan(pn, W + 1, undefined, thisWeek)))
  const back = retarget({ profile: pn, logs: thisWeek }, { priority: 'strength' }, rtDay)
  // L1: a later change while a ramp still runs carries the ramp on; a change that keeps the week the same keeps the record
  const nextMon = addDays(mondayOf(today), 7)
  const mid = retarget({ profile: pr, logs: lastWeek }, { days: [0, 2, 4, 6] }, nextMon)
  const pm = { ...pr, ...mid.patch } as Profile
  ok('retarget: a days change mid-ramp keeps a run ramp from where it stands', !!pm.retarget?.run && pm.retarget.run.ref <= rampCap(pr, W + 1, 'run')!.cap, [pm.retarget, rampCap(pr, W + 1, 'run')])
  const keep = retarget({ profile: pr, logs: lastWeek }, { race: { kind: 'powerlifting', date: iso(addDays(today, 60)) } }, nextMon)
  ok('retarget: a change with the same typical week keeps the ramp record', keep.preview.same && !('retarget' in keep.patch), keep.patch)
  // L2: the same sessions on other days is a change: a line says which session moves
  const s3d: Profile = { ...base, mode: 'strength', days: [0, 2, 4], firstDay: null }
  const mv = retarget({ profile: s3d, logs: [] }, { days: [0, 1, 4] }, rtDay)
  ok('retarget: a days change with the same sessions shows the move', !mv.preview.same && mv.preview.lines.some((l) => / moves from [A-Z][a-z]+ to [A-Z][a-z]+\.$/.test(l) || /^Your days: /.test(l)), mv.preview.lines)
  // L6: Sunday with no session left starts next Monday
  const sun = addDays(mondayOf(today), 6)
  const su = retarget({ profile: hy, logs: [] }, { priority: 'run' }, sun)
  ok('retarget: Sunday with no training day left starts next Monday', su.from === weekIndexOf(hy.startDate, sun) + 1 && !su.preview.canStartToday, su.from)
  ok('retarget: changing back before Monday drops the waiting change', 'retarget' in back.patch && back.patch.retarget === undefined && back.preview.same, back)

  // More lifting days: hard sets ramp, main lifts keep 2 sets at least, every screen reads the same sets
  const s3: Profile = { ...base, mode: 'strength', days: [0, 2, 4], firstDay: null }
  // Dec 18, 2026: the last session on Sunday, so no weekday this week reads as 7 days off (the comeback ramp from 7 days)
  const s3logs: Log[] = [sq(W - 1, 0, 100, [8, 8, 8, 8]), { ...sq(W - 1, 2, 60, [8, 8, 8, 8]), key: `${W - 1}:upper`, sessionId: 'upper' }, { ...sq(W - 1, 6, 80, [8, 8, 8, 8]), key: `${W - 1}:full_b`, sessionId: 'full_b' }]
  const to5 = retarget({ profile: s3, logs: s3logs }, { days: [0, 1, 2, 4, 5] }, rtDay)
  const p5 = { ...s3, ...to5.patch } as Profile
  const sets = (p: Profile, w: number) => weekPlan(p, w, undefined, s3logs).filter((x) => x.day != null).reduce((a, x) => a + x.exercises.reduce((b, e) => b + e.sets, 0), 0)
  const cap = rampCap(p5, W, 'sets')
  ok('retarget: 3 to 5 lifting days ramps hard sets, under the cap', !!p5.retarget?.sets && !!cap && sets(p5, W) <= cap.cap && sets(p5, W) < weekNumbers({ ...s3, days: [0, 1, 2, 4, 5] }, W).sets, [sets(p5, W), cap, p5.retarget])
  const wkp = weekPlan(p5, W, undefined, s3logs)
  ok('retarget: main lifts keep 2 sets at least, accessories go first', wkp.every((x) => x.exercises.every((e) => e.sets >= 2)) && !!setCuts(p5, W, s3logs), wkp.map((x) => x.exercises.map((e) => e.sets)))
  ok('retarget: plannedExercises (the workout screen) reads the same cut sets as the week', wkp.filter((x) => x.kind === 'strength').every((x) => JSON.stringify(plannedExercises(p5, x.id, W, s3logs)) === JSON.stringify(x.exercises)))
  ok('retarget: a cut lifting session is shorter and says why', wkp.some((x) => x.notes?.some((n) => n.k === 'cap' && /fewer sets? this session/.test(n.text))))

  // Decreases apply at once; body goal changes no training; old saves load unchanged
  const pRun: Profile = { ...hy, priority: 'run' }
  const down = retarget({ profile: pRun, logs: [] }, { priority: 'strength' }, rtDay)
  ok('retarget: less running applies at once, no run ramp', !down.patch.retarget?.run && runMin({ ...pRun, ...down.patch } as Profile, W + 1) === weekNumbers(hy, W + 1).runMin, down.patch.retarget)
  const body = retarget({ profile: hy, logs: lastWeek }, { body: { sex: 'male', age: 30, heightCm: 180, weightKg: 88, goalKg: 82 } }, rtDay)
  ok('retarget: a body goal changes no training', body.preview.same && body.preview.lines.join() === SAME && !('retarget' in body.patch) && !body.resetWeek, body)
  ok('old saves: no retarget record, planFor returns the same profile', planFor(hy, W) === hy && rampCap(hy, W, 'run') === null && setCuts(hy, W) === null)
  ok('rampOf: small rises and decreases apply at once; a 5x jump starts at half and takes 3 weeks', rampOf(100, 115) === null && rampOf(100, 80) === null
    && (() => { const r = rampOf(30, 157)!; return r.ref === 79 && r.weeks === 3 && r.rate <= 1.2 && Math.abs(r.ref * r.rate ** 4 - 157) < 2 })(), rampOf(30, 157))
  ok('retargetPreview equals retarget().preview', JSON.stringify(retargetPreview(S, { priority: 'run' }, rtDay)) === JSON.stringify(toRun.preview))
}

// ---------------------------------------------------------------- v1.8 onboarding: body units, source answers
{
  ok('units: every whole lb from 77 to 551 reads back the same after kg storage', Array.from({ length: 475 }, (_, i) => 77 + i).every((lb) => kgToLb(lbToKg(lb)) === lb))
  ok('units: every whole inch from 51 to 87 reads back the same after cm storage', Array.from({ length: 37 }, (_, i) => 51 + i).every((n) => cmToIn(inToCm(n)) === n))
  ok('units: 5 ft 11 in is 180 cm, 185 lb is 83.9 kg', inToCm(71) === 180 && lbToKg(185) === 83.9)
  ok('units: US phones start in ft in and lb, others in cm and kg', JSON.stringify(defaultUnits('en-US')) === '{"height":"ftin","weight":"lb","load":"lb","distance":"mi"}' && JSON.stringify(defaultUnits('fr-FR')) === '{"height":"cm","weight":"kg","load":"kg","distance":"km"}' && defaultUnits('en').height === 'cm')
  ok('units: a v1.7 save with a body and no units stays cm and kg (L10)', JSON.stringify(unitsOf({ body: { sex: 'male', age: 30, heightCm: 180, weightKg: 80 } })) === JSON.stringify({ height: 'cm', weight: 'kg', load: 'kg', distance: 'km' }))
  ok('goal pace: a cut of 0.5% a week within 250 to 500 kcal, a gain by experience', Math.abs(goalPace(base, 90, 'lose') - 495 / 1100) < 0.001 && Math.abs(goalPace(base, 50, 'lose') - 275 / 1100) < 0.001 && goalPace({ ...base, experience: 'beginner' }, 80, 'gain') > goalPace(base, 80, 'gain'))
  ok('units: a save with units keeps them; display strings', unitsOf({ units: { height: 'cm', weight: 'lb' } }).weight === 'lb' && fmtHeight(178, { height: 'ftin', weight: 'kg' }) === '5 ft 10 in' && fmtWeight(80.5, { height: 'cm', weight: 'kg' }) === '80.5 kg' && fmtWeight(80, { height: 'cm', weight: 'lb' }) === '176 lb')
  ok('source: "My gym" leaves the screen, App Store joins it, Google Play stays, Other last', !SOURCE_ASK.includes('gym' as never) && SOURCE_ASK.includes('appstore') && SOURCE_ASK.includes('store') && SOURCE_ASK[SOURCE_ASK.length - 1] === 'other' && SOURCE_ASK.length === 10)
  ok('source: App Store saves as Other with its name (support.ts unchanged), Other keeps her words, skip is null',
    JSON.stringify(sourceSave('appstore')) === '{"source":"other","sourceText":"App Store"}' && JSON.stringify(sourceSave('other', '  Reddit ')) === '{"source":"other","sourceText":"Reddit"}'
    && JSON.stringify(sourceSave('other', ' ')) === '{"source":"other"}' && sourceSave(null).source === null && JSON.stringify(sourceSave('store')) === '{"source":"store"}')
}

// ---------------------------------------------------------------- Forge estimated max (plannpull.app/#method, founder Dec 13, 2026)
import { reffOf, forgeSet, forgeSets, kOf, currentMax, forgeMax, setMax, rirOf, K0 } from '../src/engine/forge'
{
  ok('forge: 4 x 5 to failure counts as 6.2 effective reps', Math.abs(reffOf(5, 0, 4) - 6.2) < 1e-9)
  ok('forge: reps + RIR capped at 12, sets capped at 6', reffOf(10, 5, 1) === 12 && reffOf(5, 0, 9) === reffOf(5, 0, 6))
  ok('forge: RIR = 10 - rpe, "5+" reads 5', rirOf(8) === 2 && rirOf(10) === 0 && rirOf(5) === 5 && rirOf(undefined) === null)
  const h = (w: number, reps: number[], rpe: number, date = '2026-11-02') => ({ date, week: 0, log: { exId: 'back-squat', rpe, sets: reps.map((r) => ({ w, r, done: true })) } })
  ok('forge: more than 3 reps left gives no estimate', forgeSet(h(85, [8, 8, 8, 8], 6)) === null && forgeSet(h(85, [8, 8, 8, 8], 7)) !== null)
  ok('forge: over 12 reps gives no estimate', forgeSet(h(60, [15], 10)) === null)
  // The founder's case: the next volume block restarts lighter, but with more reps left the estimate holds
  const w4 = forgeSet(h(90, [8, 8, 8, 8], 9))!, nb = forgeSet(h(85, [8, 8, 8, 8], 7))!
  ok('forge: 85 x 8 with 3 left reads at least 90 x 8 with 1 left (4 sets each)', setMax(nb) >= setMax(w4) - 1 && Math.abs(setMax(w4) - 125.9) < 0.1, [setMax(w4), setMax(nb)])
  ok('forge: Epley would read the restart 6 kg lower', 90 * (1 + 8 / 30) - 85 * (1 + 8 / 30) > 6)
  // Her own k: sets that follow 1RM 150 at k 40 across 6 formats fit k back
  const tk = 40, orm = 150
  const fmts: [number, number, number][] = [[1, 3, 1], [3, 5, 2], [4, 8, 2], [5, 3, 1], [3, 10, 2], [2, 6, 3]]
  const fs = fmts.map(([n, r, rir], i) => { const reff = reffOf(r, rir, n); return { date: `2026-11-0${i + 1}`, load: orm / (1 + reff / tk), reps: r, rir, sets: n, reff, single: false } })
  const kf = kOf(fs, '2026-11-07')
  ok('forge: 6 formats fit her own k (Forge stage)', kf.from === 'fit' && kf.stage === 'forge' && Math.abs(kf.k - tk) < 0.5 && Math.abs(currentMax(fs, '2026-11-07', kf.k)! - orm) < 0.5, kf)
  ok('forge: fewer than 3 formats keep the generic k', kOf(fs.slice(0, 2), '2026-11-07').k === K0 && kOf(fs.slice(0, 2), '2026-11-07').stage === 'allumage')
  ok('forge: 3 formats start Chauffe, generic k still used', kOf(fs.slice(0, 3), '2026-11-07').stage === 'chauffe' && kOf(fs.slice(0, 3), '2026-11-07').k === K0)
  // A tested single sets k from the best set of the 21 days before it, and counts as the max itself
  const test = forgeSet(h(140, [1], 10, '2026-11-20'))!
  const pre = { date: '2026-11-10', load: 125, reps: 5, rir: 2, sets: 1, reff: 7, single: false }
  const kt = kOf([pre, test], '2026-11-21')
  ok('forge: a tested single anchors k = Reff / (tested / load - 1)', test.single && kt.from === 'test' && Math.abs(kt.k - 7 / (140 / 125 - 1)) < 1e-9, kt)
  // Pull-ups run on body weight + added and show added kg
  const pu: Log[] = [{ type: 'strength', key: '0:upper', week: 0, sessionId: 'upper', date: '2026-11-02', durationSec: 3000, exercises: [{ exId: 'pull-up', rpe: 8, sets: [{ w: 20, r: 5, done: true }] }] }]
  const P2: Profile = { ...base, body: { sex: 'male', age: 30, heightCm: 178, weightKg: 80 } }
  const fm = forgeMax(P2, pu, 'pull-up', '2026-11-02')
  ok('forge: pull-ups count body weight, shown as added kg', !!fm && Math.abs(fm.v - (100 * (1 + 7 / 30) - 80)) < 0.01 && forgeSets(P2, pu, 'pull-up')[0].load === 100, fm)
}

// ---------------------------------------------------------------- v1.8 lift graphs: best weight by reps, estimated max, bodyweight reps
import { e1rmSet, liftSeries, repBests, maxTrend, repTrend, repBlocks, topTrend } from '../src/engine/perf'
{
  // Weeks 0 to 4 are block 0 (week 4 the deload), 5 to 9 block 1 (the current week, W = 8, is in it)
  const P: Profile = { ...base, baselines: { squat: 120 }, maxes: undefined, deloads: undefined }
  const lg: Log[] = [
    sq(0, 0, 100, [6, 6, 6]), sq(1, 0, 102.5, [6, 6, 7]), sq(2, 0, 97.5, [8, 8]), sq(3, 0, 105, [5, 5]),
    sq(4, 0, 90, [6, 6]), // deload week: 90% loads
    sq(5, 0, 107.5, [6, 6, 6]), sq(6, 0, 110, [5, 5]), { ...sq(7, 0, 115, [4, 4]), exercises: [{ exId: 'back-squat', rpe: 8, sets: [{ w: 115, r: 4, done: true }, { w: 60, r: 15, done: true }, { w: 120, r: 3, done: false }] }] },
  ]
  ok('lift graph: Epley only on 1 to 10 reps (a 15-rep set gives no estimate)', e1rmSet(60, 15) === null && e1rmSet(100, 1) === 100 && Math.abs(e1rmSet(100, 5)! - 116.67) < 0.01 && e1rmSet(0, 5) === null)
  const ls = liftSeries(lg, 'back-squat')
  // Forge (founder, Dec 13, 2026): the reps left are asked on the last set, so a session ending on a 15-rep set gives no estimate
  ok('lift graph: a session ending on 60 kg x 15 gives no estimate (Forge: over 12 reps); undone sets stay out', ls[ls.length - 1].e1rm === 0 && ls[ls.length - 1].most === 15 && ls[ls.length - 1].set.w === 115, ls[ls.length - 1])
  const rb = repBests(P, lg, 'back-squat')!
  ok('lift graph: latest block vs the one before, from their Mondays', rb.cur.block === 1 && rb.last?.block === 0 && rb.cur.from === dIso(5, 0) && rb.last.to === dIso(4, 6), [rb.cur, rb.last])
  const bar = (r: number) => rb.bars.find((b) => b.reps === r)
  ok('lift graph: heaviest set at each exact rep count, per block (deload sets count as logged)', bar(6)?.cur?.kg === 107.5 && bar(6)?.last?.kg === 102.5 && bar(4)?.cur?.kg === 115 && bar(4)?.last === null && bar(8)?.last?.kg === 97.5 && bar(8)?.cur === null, rb.bars)
  ok('lift graph: only logged rep counts from 1 to 10, sorted, no 15 and no undone 3', JSON.stringify(rb.bars.map((b) => b.reps)) === '[4,5,6,7,8]', rb.bars.map((b) => b.reps))
  ok('lift graph: the header names the rep count logged most in this block that both blocks have', rb.lead.reps === 6 && rb.lead.cur?.kg === 107.5 && rb.lead.last?.kg === 102.5, rb.lead)
  const many: Log[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r, i) => sq(5 + (i % 4), i % 3, 50 + i, [r]))
  ok('lift graph: 6 bars at most', repBests(P, many, 'back-squat')!.bars.length === 6)
  const mt = maxTrend(P, lg, 'back-squat')
  ok('lift graph: estimated max line leaves the deload week out and marks it', mt.deloads.length === 1 && mt.deloads[0] === dIso(4, 0) && !mt.pts.some((x) => x.date === dIso(4, 0)), mt)
  ok('lift graph: the line rises with recent heavy sets and holds through the deload (weighted current max)', mt.pts.slice(1).every((x) => x.v > 120 && x.v < 140), mt.pts)
  ok('lift graph: the onboarding max leads the line, hollow, from the start date', mt.pts[0].start === true && mt.pts[0].v === 120 && mt.pts[0].date <= mt.pts[1].date && mt.pts.length === 7, mt.pts)
  ok('lift graph: the member\'s own set beats the onboarding number as the start', maxTrend({ ...P, maxes: { 'back-squat': { w: 100, r: 5, date: dIso(0, 0) } } }, lg, 'back-squat').pts[0].v === 116.7)
  ok('lift graph: a start number entered after the first session is not drawn before it', !maxTrend({ ...P, baselines: {}, maxes: { 'back-squat': { w: 100, r: 5, date: dIso(6, 0) } } }, lg, 'back-squat').pts.some((x) => x.start))
  ok('lift graph: no start number on an old save without maxes or a matching baseline', !maxTrend({ ...P, baselines: {} }, lg, 'back-squat').pts.some((x) => x.start))
  const only15 = maxTrend({ ...P, baselines: {} }, [sq(5, 0, 50, [15, 15])], 'back-squat')
  ok('lift graph: a session of only 15-rep sets gives no point and is counted as left out', only15.pts.length === 0 && only15.over10 === 1, only15)
  const acc = repBests({ ...P, baselines: {} }, [sq(5, 0, 50, [15, 12]), sq(6, 0, 55, [12, 12])], 'back-squat')!
  ok('lift graph: a move only logged over 10 reps shows its own rep counts, and its heaviest set as the line', acc.high && JSON.stringify(acc.bars.map((b) => b.reps)) === '[12,15]' && acc.bars[0].cur?.kg === 55
    && JSON.stringify(topTrend(P, [sq(5, 0, 50, [15]), sq(6, 0, 55, [12])], 'back-squat').pts.map((x) => x.v)) === '[50,55]' && !repBests(P, lg, 'back-squat')!.high, acc)
  const early: Profile = { ...P, deloads: [{ w: 2, why: 'fatigue' }] }
  ok('lift graph: an early deload (fatigue check) is left out too', maxTrend(early, lg, 'back-squat').deloads.includes(dIso(2, 0)))
  const skip = repBests(P, [sq(0, 0, 100, [5]), sq(10, 0, 110, [5])], 'back-squat')!
  ok('lift graph: last block = the last block that had the move, not always the one just before', skip.cur.block === 2 && skip.last?.block === 0 && skip.bars[0].last?.kg === 100)
  ok('lift graph: one block only, no last block', repBests(P, [sq(5, 0, 100, [5])], 'back-squat')!.last === null && repBests(P, [], 'back-squat') === null)

  // Pull-ups and dips: most reps in one set over time, block vs block
  const pu = (w: number, reps: number[]): StrengthLog => ({ type: 'strength', key: `${w}:upper`, week: w, sessionId: 'upper', date: dIso(w, 2), durationSec: 3000, exercises: [{ exId: 'pull-up', rpe: 8, sets: reps.map((r) => ({ w: 0, r, done: true })) }] })
  const pl: Log[] = [pu(0, [8, 8, 7]), pu(1, [9, 8, 8]), pu(2, [9, 9, 8]), pu(4, [6, 6]), pu(5, [9, 9]), pu(6, [10, 9])]
  const PP: Profile = { ...P, maxes: { 'pull-up': { w: 0, r: 8, date: dIso(0, 0) } } }
  const rt = repTrend(PP, pl, 'pull-up')
  ok('pull-ups: start number first (hollow), most reps in a set per session, deload left out', rt.pts[0].start === true && rt.pts[0].v === 8 && JSON.stringify(rt.pts.slice(1).map((x) => x.v)) === '[8,9,9,9,10]' && rt.deloads.length === 1, rt)
  const rk = repBlocks(PP, pl, 'pull-up')!
  ok('pull-ups: this block vs last, most in a set and in a session, usual set count', rk.cur.set === 10 && rk.cur.session === 19 && rk.cur.sets === 2 && rk.last?.set === 9 && rk.last.session === 26 && rk.last.sets === 3, rk)
  ok('pull-ups: no start number when the guide was skipped', !repTrend({ ...P, maxSkip: { 'pull-up': true } }, pl, 'pull-up').pts.some((x) => x.start))
}

// ---------------------------------------------------------------- v1.8 Programs: library by goal and Build your own
import * as PRG from '../src/engine/programs'
import { pinsOf as pinsOfP, recoveryBudget as budgetP, weekClashes as clashesP, weekCost as costP, dropAllowed as dropOkP, blockNum as blockNumP } from '../src/engine/plan'
import { shapeOf as shapeOfP } from '../src/engine/retarget'
{
  const B: Profile = { ...base, priority: 'balanced', race: null, body: { sex: 'male', age: 31, heightCm: 180, weightKg: 88, goalKg: 82 } }
  const N = (x: Partial<AppState['nutrition']> = {}): AppState['nutrition'] => ({ health: { flags: [], date: start }, ...x })
  const S = (p: Profile = B, n: AppState['nutrition'] = N()) => ({ profile: p, nutrition: n })
  const D = (p: Profile, id: Parameters<typeof PRG.draftFor>[1]) => PRG.draftFor(p, id, today)
  const ch = (p: Profile, d: ReturnType<typeof PRG.draftFor>, n = N()) => PRG.programChange(S(p, n), d, today)!
  const fut = iso(addDays(today, 80))
  const hy: Profile = { ...B, race: { kind: 'hyrox', date: fut } }

  // Presets map to real profile fields only
  ok('programs: 8 presets, each a mix of mode, priority, race, target or experience', PRG.PRESETS.length === 8)
  const c1 = ch(B, D(B, 'strength-first'))
  ok('programs: Strength first = hybrid, priority strength, days kept', c1.mode === 'hybrid' && c1.priority === 'strength' && JSON.stringify(c1.days) === JSON.stringify(B.days) && c1.custom === undefined, c1)
  ok('programs: Pure strength = strength only', ch(B, D(B, 'pure-strength')).mode === 'strength')
  ok('programs: Beginner start sets the beginner level, keeps hybrid balanced', ch(B, D(B, 'beginner')).experience === 'beginner' && ch(B, D(B, 'beginner')).priority === 'balanced')
  ok('programs: Beginner start keeps a strength-only member lifting only', ch({ ...B, mode: 'strength' }, D({ ...B, mode: 'strength' }, 'beginner')).mode === 'strength')
  const c2 = ch(hy, D(hy, 'hyrox'))
  ok('programs: HYROX prep keeps her dated HYROX race, balanced, no target', c2.race?.kind === 'hyrox' && c2.race.date === fut && c2.priority === 'balanced' && c2.target === undefined, c2)
  const c3 = ch(B, D(B, 'hyrox'))
  ok('programs: HYROX prep without a race: "No date yet" (a countdown prompt, no training change)', c3.race === null && c3.plannedRace === 'hyrox')
  const c3b = ch(B, { ...D(B, 'hyrox'), raceDate: fut })
  ok('programs: HYROX prep with a date picked on the detail', c3b.race?.kind === 'hyrox' && c3b.race.date === fut && c3b.plannedRace === undefined)
  ok('programs: Hybrid balanced is "no race": a training race goes', ch(hy, D(hy, 'balanced')).race === null)
  const meet: Profile = { ...B, race: { kind: 'powerlifting', date: fut } }
  ok('programs: a countdown-only meet stays on Hybrid balanced', ch(meet, D(meet, 'balanced')).race?.kind === 'powerlifting')
  ok('programs: Run first drops a hybrid race (that would be HYROX prep), keeps a 10K', ch(hy, D(hy, 'run-first')).race === null && ch({ ...B, race: { kind: '10k', date: fut } }, D({ ...B, race: { kind: '10k', date: fut } }, 'run-first')).race?.kind === '10k')
  ok('programs: Strength first keeps her race (strength first until the taper)', ch(hy, D(hy, 'strength-first')).race?.kind === 'hyrox')
  const cm = ch(B, D(B, 'muscle'))
  ok('programs: Build muscle = a muscle target on Strength first (it changes no training: TARGET_TRAINS false)', cm.target?.kind === 'muscle' && cm.priority === 'strength')

  // Which program she is on
  ok('programs: current program from the profile', PRG.currentProgram(B, today) === 'balanced' && PRG.currentProgram(hy, today) === 'hyrox' && PRG.currentProgram({ ...B, mode: 'strength' }, today) === 'pure-strength'
    && PRG.currentProgram({ ...B, priority: 'run' }, today) === 'run-first' && PRG.currentProgram({ ...B, experience: 'beginner' }, today) === 'beginner'
    && PRG.currentProgram({ ...hy, priority: 'strength' }, today) === 'strength-first' && PRG.currentProgram({ ...B, target: makeTarget(start, 'fat', 15, today) }, today) === 'fat')
  ok('programs: Build your own keeps the program it started from, labeled Custom', PRG.currentProgram({ ...B, custom: { base: 'hyrox', sessions: ['lower', 'easy'] } }, today) === 'hyrox' && PRG.programLabel({ ...B, custom: { base: 'hyrox' } }, today) === 'Custom: based on HYROX prep')

  // Safety gate: Lose fat is hidden and refused by the engine, not only the screen
  ok('fat gate: a screened adult with a healthy BMI sees Lose fat', PRG.fatAllowed(S()) && PRG.visiblePresets(S()).some((x) => x.id === 'fat'))
  const refused: [string, ReturnType<typeof S>][] = [
    ['under 18', S({ ...B, body: { ...B.body!, age: 17 } })],
    ['no body numbers', S({ ...B, body: undefined })],
    ['health screen not answered', S(B, {})],
    ['eating disorder', S(B, N({ health: { flags: ['eating-disorder'], date: start } }))],
    ['kidney disease', S(B, N({ health: { flags: ['kidney'], date: start } }))],
    ['pregnancy', S({ ...B, body: { ...B.body!, sex: 'female' } }, N({ health: { flags: ['pregnant'], date: start } }))],
    ['breastfeeding', S({ ...B, body: { ...B.body!, sex: 'female' } }, N({ health: { flags: ['breastfeeding'], date: start } }))],
    ['doctor-managed diet', S(B, N({ health: { flags: ['doctor'], date: start }, doctorOk: start }))],
    ['BMI under the floor', S({ ...B, body: { ...B.body!, weightKg: 60 } })],
    ['calorie targets off', S(B, N({ off: true }))],
    ['a yes on a check-in', S(B, N({ checkIns: [{ date: start, kg: 88, yes: true }] }))],
    ['fast-loss pause', S(B, N({ paused: start }))],
  ]
  for (const [why, st] of refused) ok(`fat gate: hidden and refused for ${why}`, !PRG.fatAllowed(st) && !PRG.visiblePresets(st).some((x) => x.id === 'fat') && PRG.programChange(st, D(st.profile, 'fat'), today) === null)
  ok('fat gate: a stale pregnancy answer from before a switch to the male formula does not count', PRG.fatAllowed(S(B, N({ health: { flags: ['pregnant'], date: start } }))))
  ok('fat gate: allowed, Lose fat = a fat target, deficit from food, training as Strength first', ch(B, D(B, 'fat'))?.target?.kind === 'fat' && ch(B, D(B, 'fat')).priority === 'strength')

  // Goal on top: open programs only
  ok('goal on top: hidden with a race and on HYROX prep, Build muscle, Lose fat', PRG.goalsFor(hy, D(hy, 'strength-first'), today).length === 0 && PRG.goalsFor(B, D(B, 'hyrox'), today).length === 0 && PRG.goalsFor(B, D(B, 'muscle'), today).length === 0)
  ok('goal on top: Lift heavier, Run faster, Run longer on an open hybrid program; lifting only offers Lift heavier', PRG.goalsFor(B, D(B, 'balanced'), today).join() === 'heavier,faster,longer' && PRG.goalsFor(B, D(B, 'pure-strength'), today).join() === 'heavier')
  ok('goal on top: picked = a real target that trains', ch(B, { ...D(B, 'balanced'), goal: 'faster' }).target?.kind === 'faster' && ch(hy, { ...D(hy, 'strength-first'), goal: 'faster' }).target === undefined)

  // Build your own: session types
  const own: Profile = { ...B, custom: { base: 'balanced', sessions: ['lower', 'upper', 'long'] } }
  ok('build: her session types replace the split', sessionsFor(own).join() === 'lower,upper,long')
  ok('build: more types than days keeps the most important (missed-session order)', sessionsFor({ ...own, days: [0, 3] }).join() === 'lower,upper')
  ok('build: runs are ignored on a strength-only program, duplicates and unknown ids too', sessionsFor({ ...own, mode: 'strength', custom: { base: 'pure-strength', sessions: ['lower', 'lower', 'long', 'zz' as SessionId] } }).join() === 'lower')
  ok('build: an empty or broken list falls back to the engine split', sessionsFor({ ...B, custom: { base: 'balanced', sessions: [] } }).join() === sessionsFor(B).join() && sessionsFor({ ...B, custom: { base: 'balanced' } }).join() === sessionsFor(B).join())
  const wk = weekPlan({ ...own, firstDay: null }, W + 1, undefined, [])
  ok('build: 3 sessions on 4 days leaves a free day, never two sessions in a day', wk.filter((x) => x.day != null).length === 3 && new Set(wk.map((x) => x.day)).size === 3)

  // Recovery budget: the heaviest week the coach builds on that many days
  ok('budget: 4 balanced days = 10, her own priority only (founder, Dec 16, 2026)', budgetP(B) === 10 && costP(sessionsFor(B)) <= 10, [budgetP(B), costP(sessionsFor(B))])
  ok('budget: 4 running-first days = 11 (2 full bodies, a quality run and the long run)', budgetP({ ...B, priority: 'run' }) === 11 && costP(sessionsFor({ ...B, priority: 'run' })) === 11)
  ok('budget: 4 strength-first days = 10', budgetP({ ...B, priority: 'strength' }) === 10)
  ok('budget: swapping the easy run for Lower body B in a 4-day balanced week goes over', costP(['lower', 'upper', 'lower_b', 'intervals']) > budgetP(B))
  ok('budget: 3 leg sessions and intervals in a 4-day running-first week goes over', costP(['lower', 'lower_b', 'full_a', 'intervals']) > budgetP({ ...B, priority: 'run' }))

  // Training load (load.ts, founder Dec 16, 2026): effort x minutes, history x 1.10, invisible growth
  {
    const lp: Profile = { ...B, priority: 'run', days: [0, 1, 2, 4, 5, 6], fiveK: 1320, runWeek: 25, race: null, startDate: iso(mondayOf(addDays(today, -7 * 30))), firstDay: null }
    const follow = (q: Profile, weeks: number, k = 1) => {
      const L: Log[] = []
      for (let w = 0; w < weeks; w++) for (const s of weekPlan(q, w, undefined, L)) {
        if (s.day == null) continue
        const date = iso(dateOf(q.startDate, w, s.day))
        if (s.kind === 'run' && s.run) L.push({ type: 'run', key: `${w}${s.id}`, week: w, sessionId: s.id, date, durationSec: Math.round(s.run.totalMin * 60 * k), distanceKm: (s.run.distanceKm ?? 0) * k, rpe: s.run.type === 'intervals' ? 8 : s.run.type === 'long' ? 4 : 3 })
        if (s.kind === 'strength') L.push({ type: 'strength', key: `${w}${s.id}`, week: w, sessionId: s.id, date, durationSec: (s.durationMin ?? 50) * 60, exercises: s.exercises.map((e) => ({ exId: e.exId, rpe: 8, sets: [] })) })
      }
      return L
    }
    const L = follow(lp, 16)
    const wk = (q: Profile, w: number, l: Log[]) => weekPlan(q, w, undefined, l)
    const longOf = (x: PlannedSession[]) => x.find((s) => s.id === 'long')?.run?.totalMin ?? 0
    const free = wk(lp, 16, []) // the tables, no history
    ok('load: a run logs effort x minutes (40 min at 3/10 = 120 units)', LD.sessionLoad({ type: 'run', key: 'x', week: 0, sessionId: 'easy', date: '2026-01-01', durationSec: 2400, distanceKm: 6, rpe: 3 }) === 120)
    ok('load: a lift logs (mean RPE - 1) x minutes (RPE 8, 60 min = 420)', LD.sessionLoad({ type: 'strength', key: 'x', week: 0, sessionId: 'upper', date: '2026-01-01', durationSec: 3600, exercises: [{ exId: 'bench', rpe: 8, sets: [] }] }) === 420)
    ok('load: no history before 2 logged weeks', LD.loadHistory(L.filter((l) => l.week === 0), 1, () => false) === null)
    ok('load: a planned light week leaves the history as it is', LD.loadHistory([...L.filter((l) => l.week < 3)], 4, (k) => k === 3) === LD.loadHistory(L.filter((l) => l.week < 3), 3, () => false))
    ok('load: a week with no training lowers the history', (LD.loadHistory(L.filter((l) => l.week < 3), 4, () => false) ?? 0) < (LD.loadHistory(L.filter((l) => l.week < 3), 3, () => false) ?? 0))
    ok('load: the cap never passes 24 points', (LD.loadCap(L.map((l) => ({ ...l, durationSec: l.durationSec * 20 })), 16, () => false)?.cap ?? 0) === 24 * 150)
    ok('load: a member who follows the plan for 16 weeks runs a longer long run than the table', longOf(wk(lp, 16, L)) > longOf(free), [longOf(wk(lp, 16, L)), longOf(free)])
    ok('load: growth stops at 90 min for the long run with no race', longOf(wk(lp, 16, L)) <= 90)
    ok('load: growth adds no note (invisible)', !wk(lp, 16, L).some((s) => s.notes.some((n) => n.text.includes('grows about 10%'))))
    const half = follow(lp, 8, 0.5) // she ran half of each run for 8 weeks
    const w8 = wk(lp, 8, half)
    ok('load: under her history the runs shorten, with the reason', w8.some((s) => s.kind === 'run' && s.notes.some((n) => n.k === 'cap')), w8.flatMap((s) => s.notes.map((n) => n.text)))
    // Added runs: the coach asks first (founder, Dec 16, 2026)
    const firstOffer = (q: Profile, l: Log[], upTo: number) => { for (let w = 0; w < upTo; w++) { const o = PL.extraRunOffer(q, w, l.filter((x) => x.week < w)); if (o) return { w, o } } return null }
    const L30 = follow(lp, 30)
    const fo = firstOffer(lp, L30, 30)
    ok('extra run: offered once her runs are at their longest, past block 1', fo != null && fo.o.n === 1 && fo.w >= 4, fo)
    ok('extra run: never offered before she has run every planned run for 2 weeks', PL.extraRunOffer(lp, 12, L30.filter((l) => l.week < 12 && l.week !== 10)) === null)
    if (fo) {
      const yes: Profile = { ...lp, extraRuns: { n: 1, from: fo.w + 1 } }
      const Ly = L30.filter((l) => l.week < fo.w + 1)
      const nxt = weekPlan(yes, fo.w + 1, undefined, Ly)
      const eb = nxt.find((x) => x.id === 'easy_b')
      ok('extra run: after a yes, a 30-min easy run joins the next week', eb?.run?.type === 'easy' && eb.day != null && eb.run.totalMin <= 35, eb?.run?.totalMin)
      ok('extra run: not in the week of the yes', !weekPlan(yes, fo.w, undefined, L30.filter((l) => l.week < fo.w)).some((x) => x.id === 'easy_b'))
      ok('extra run: placed on a free day or after a lifting session, never with another run', eb?.day != null && !nxt.some((x) => x.id !== 'easy_b' && x.day === eb.day && x.kind === 'run'))
      ok('extra run: the offer names its day and the lift before it', fo.o.day === eb?.day)
      const no1: Profile = { ...lp, extraNo: { w: fo.w, n: 1 } }
      ok('extra run: after a no, asked again 6 weeks later, not before', PL.extraRunOffer(no1, fo.w + 5, L30.filter((l) => l.week < fo.w + 5)) === null)
      const no2: Profile = { ...lp, extraNo: { w: fo.w, n: 2 } }
      ok('extra run: never asked after 2 no\'s', [6, 8, 10].every((k) => PL.extraRunOffer(no2, fo.w + k, L30.filter((l) => l.week < fo.w + k)) === null))
    }
    // Step 3 (founder, Dec 16, 2026): longer runs for big runners, runs a week set by hand
    const runLogs = (min: number) => [1, 2, 3, 4].map((k) => ({ type: 'run' as const, key: `b${k}`, week: 20 - k, sessionId: 'easy' as const, date: '2026-01-01', durationSec: min * 60, distanceKm: 10, rpe: 3 }))
    ok('big runner: 300 min a week or more over 4 weeks', PL.bigRunner(runLogs(300), 20) && !PL.bigRunner(runLogs(290), 20))
    ok('big runner: easy runs grow to 90 min, the long run to 120', PL.growTop(lp, false, true) === 90 && PL.growTop(lp, true, true) === 120 && PL.growTop(lp, false) === 75 && PL.growTop(lp, true) === 90)
    ok('big runner: a marathon keeps its 150-min long run', PL.growTop({ ...lp, race: { kind: 'marathon', date: '2027-06-01' } }, true, true) === 150)
    const p1 = PL.extraRunsPatch(lp, 1, 10)
    ok('runs a week: a 4th run starts next week', p1.extraRuns?.n === 1 && p1.extraRuns.from === 11 && p1.extraNo === undefined)
    const p2 = PL.extraRunsPatch({ ...lp, ...p1 }, 2, 14)
    ok('runs a week: a 5th run starts next week, the 4th keeps its first week', p2.extraRuns?.n === 2 && p2.extraRuns.from === 11 && p2.extraRuns.from2 === 15)
    ok('runs a week: back to the coach plan clears both', PL.extraRunsPatch({ ...lp, ...p2 }, 0, 20).extraRuns === undefined)
    ok('runs a week: choosing them clears the coach\'s no\'s', PL.extraRunsPatch({ ...lp, extraNo: { w: 3, n: 2 } }, 1, 10).extraNo === undefined)
    ok('runs a week: 3 coach runs on 6 running-first days', PL.baseRunCount(lp) === 3 && PL.baseRunCount({ ...lp, ...p2 }) === 3)
    const ph = PL.phaseSessions({ ...lp, ...p2 }, 14)
    ok('runs a week: the 5th run is not in the week before its first week', ph.includes('easy_b') && !ph.includes('easy_c') && PL.phaseSessions({ ...lp, ...p2 }, 15).includes('easy_c'))
    ok('extra run: never offered to strength first or a beginner', firstOffer({ ...lp, priority: 'strength' }, follow({ ...lp, priority: 'strength' }, 20), 20) === null && firstOffer({ ...lp, experience: 'beginner' }, follow({ ...lp, experience: 'beginner' }, 20), 20) === null)
    const sfL = follow({ ...lp, priority: 'strength' }, 16)
    ok('load: strength first keeps its short easy runs (no growth)', (wk({ ...lp, priority: 'strength' }, 16, sfL).find((s) => s.id === 'easy')?.run?.totalMin ?? 0) <= 35)
  }

  // Strength first with a race (founder, Dec 16, 2026): strength leads, the easy run grows, legs 1 set lighter 4 to 2 weeks out
  {
    const sf: Profile = { ...B, priority: 'strength', experience: 'intermediate', days: [0, 2, 4, 5], race: { kind: 'half', date: dIso(W + 6, 6) } }
    const noRace: Profile = { ...sf, race: null }
    const sets = (q: Profile, w: number, id: 'lower' | 'upper') => plannedExercises(q, id, w).map((e) => e.sets)
    const legW = W + 3 // 3 weeks out: leg prep (a deload week keeps its own cut)
    const isDl = deloadWeek(sf, legW)
    ok('strength first + race: the easy run passes its 35-min cap in the race build', baseMins(sf, 'easy', W + 2) > 35 && baseMins(noRace, 'easy', W + 2) <= 35, [baseMins(sf, 'easy', W + 2), baseMins(noRace, 'easy', W + 2)])
    ok('strength first + race: squat, hinge and lunge 1 set lighter 3 weeks out, core and upper body unchanged', isDl || (sets(sf, legW, 'lower').join() === sets(noRace, legW, 'lower').map((x, i) => (i < 3 ? x - 1 : x)).join() && sets(sf, legW, 'upper').join() === sets(noRace, legW, 'upper').join()), [sets(sf, legW, 'lower'), sets(noRace, legW, 'lower')])
    ok('strength first + race: 6 weeks out, legs keep every set', deloadWeek(sf, W) || sets(sf, W, 'lower').join() === sets(noRace, W, 'lower').join())
    ok('strength first + race: the plan stays strength first (same sessions)', sessionsFor(sf).join() === sessionsFor(noRace).join())
    ok('balanced + race: no leg prep cut (maintenance already applies)', plannedExercises({ ...sf, priority: 'balanced' }, 'full_a', legW).every((e) => e.sets >= 2))
  }
  ok('budget: a strength-only member counts lifting weeks only', budgetP({ ...B, mode: 'strength', days: [0, 2, 4] }) === costP(sessionsFor({ ...B, mode: 'strength', days: [0, 2, 4] })))

  // Pins
  const pin: Profile = { ...B, firstDay: null, custom: { base: 'balanced', pins: { intervals: 5 } } }
  const wp = weekPlan(pin, W + 1, undefined, [])
  ok('pin: Intervals stay on Saturday, the rest placed around it', wp.find((x) => x.id === 'intervals')?.day === 5 && new Set(wp.map((x) => x.day)).size === wp.length, wp.map((x) => [x.id, x.day]))
  ok('pin: a pin on a day she does not train is ignored', JSON.stringify(pinsOfP({ ...pin, custom: { base: 'balanced', pins: { intervals: 2 } } })) === '{}')
  const wbad = weekPlan({ ...B, priority: 'strength', firstDay: null, custom: { base: 'balanced', pins: { lower: 0, upper: 1, full_b: 3, easy: 5 } } }, W + 1, undefined, [])
  ok('pin: pins hold even when they break a rule; the clash is reported, not blocked', wbad.find((x) => x.id === 'lower')?.day === 0)
  ok('pin: clash rules: legs 2 days in a row, intervals after legs, legs after a long run', clashesP(['lower', 'full_a', null, null, null, null, null])[0]?.rule === 'legs'
    && clashesP(['lower', 'intervals', null, null, null, null, null])[0]?.rule === 'intervals' && clashesP([null, null, null, null, null, 'long', 'lower'])[0]?.rule === 'long'
    && clashesP(['lower', null, 'upper', null, 'easy', null, null]).length === 0)

  // Moves: remove optional moves, main lifts never; lock a move over the block rotation
  const up = plannedExercises(B, 'upper', W)
  const accSlot = up.find((e) => !e.main)!.slot, mainSlot = up.find((e) => e.main)!.slot
  const dr = plannedExercises({ ...B, custom: { base: 'balanced', drops: [accSlot, mainSlot] } }, 'upper', W)
  ok('moves: a removed non-main move goes, a main lift cannot be removed', !dr.some((e) => e.slot === accSlot) && dr.some((e) => e.slot === mainSlot) && dr.length === up.length - 1)
  ok('moves: slot keys stay the template\'s after a removal (logs and swaps keep matching)', dr.every((e) => up.some((x) => x.slot === e.slot && x.exId === e.exId)))
  ok('moves: dropAllowed is false for main lifts and focus finishers', !dropOkP({ main: true }) && !dropOkP({ main: false, focus: 'finisher' }) && dropOkP({ main: false }))
  const lw = (p: Profile, w: number) => plannedExercises(p, 'lower', w).find((e) => e.slot === 'lower.1')!.exId
  const w0 = W - (W % 5), w1 = w0 + 5 // two consecutive blocks
  ok('moves: accessories rotate between blocks by default', blockNumP(w0) !== blockNumP(w1) && lw(B, w0) !== lw(B, w1), [lw(B, w0), lw(B, w1)])
  const locked: Profile = { ...B, swaps: { 'lower.1': lw(B, w0) } }
  ok('moves: a locked move (written into swaps) stays every block', lw(locked, w0) === lw(locked, w1))

  // The coach keeps loads, deloads, paces and the taper on a custom week
  const cw5 = Array.from({ length: 6 }, (_, k) => W + k).find((x) => deloadWeek(own, x))!
  const dl = weekPlan({ ...own, firstDay: null }, cw5, undefined, [])
  ok('coach keeps: a custom week still deloads (half the sets, shorter runs)', dl.every((x) => x.deload) && dl.some((x) => x.notes?.some((n) => n.k === 'deload')))
  const raceW = W + 3
  const rOwn: Profile = { ...own, firstDay: null, race: { kind: 'hyrox', date: iso(dateOf(start, raceW, 5)) }, custom: { base: 'hyrox', sessions: ['lower', 'upper', 'long'] } }
  ok('coach keeps: the taper on a custom week (race next week: runs 30% shorter)', weekPlan(rOwn, raceW - 1, undefined, []).some((x) => x.notes?.some((n) => n.k === 'taper')))

  // customOf: no record when she takes a preset as it is
  ok('custom: a preset as it is stores no custom record', ch(B, D(B, 'balanced')).custom === undefined && ch(B, { ...D(B, 'balanced'), sessions: sessionsFor(B) }).custom === undefined)
  const cc = ch(B, { ...D(B, 'balanced'), sessions: ['lower', 'upper', 'easy', 'long'], pins: { long: 5, upper: 6 }, drops: [accSlot, 'zz.1'] })
  ok('custom: own sessions, pins and drops stored; a pin on a rest day and a drop of a missing session left out', cc.custom?.base === 'balanced' && cc.custom.sessions?.join() === 'lower,upper,easy,long' && cc.custom.pins?.long === 5 && cc.custom.pins.upper === undefined && JSON.stringify(cc.custom.drops) === JSON.stringify([accSlot]), cc.custom)
  ok('custom: trimming sessions to fewer days drops the least important first', PRG.trimSessions(['lower', 'upper', 'easy', 'long'], 2).join() === 'lower,upper')

  // A switch goes through the goal change: summary, next Monday, this week unchanged, smooth ramp
  const STR: Profile = { ...B, mode: 'strength', days: [0, 2, 4] }
  const logs3: Log[] = [sq(W - 1, 0, 100, [8, 8, 8]), sq(W - 1, 2, 100, [8, 8, 8])]
  const toRun = ch(STR, { ...D(STR, 'run-first'), days: [0, 1, 3, 4, 6] })
  const rr = retarget({ profile: STR, logs: logs3 }, toRun, today, 'next')
  ok('switch: from next Monday, through the goal-change summary', rr.from === W + 1 && rr.preview.lines.length > 0 && !rr.preview.same)
  ok('switch: a big jump in running ramps in (retarget run ramp)', !!rr.patch.retarget?.run, rr.patch.retarget)
  const after: Profile = { ...STR, ...rr.patch }
  ok('switch: this week keeps the old program (planFor before `from`)', sessionsFor(planFor(after, W)).join() === sessionsFor(STR).join() && sessionsFor(planFor(after, W + 1)).join() === sessionsFor({ ...STR, ...toRun }).join())
  const toOwn = ch(B, { ...D(B, 'balanced'), sessions: ['lower', 'upper', 'easy'] })
  const ro = retarget({ profile: B, logs: logs3 }, toOwn, today, 'next')
  const aOwn: Profile = { ...B, ...ro.patch }
  ok('switch: a custom week also waits for Monday (custom is part of the plan shape)', sessionsFor(planFor(aOwn, W)).join() === sessionsFor(B).join() && sessionsFor(planFor(aOwn, W + 1)).join() === 'lower,upper,easy' && ro.preview.removed.length >= 1)
  ok('switch: the same program changes nothing', retargetPreview({ profile: B, logs: logs3 }, ch(B, D(B, 'balanced')), today, 'next').same)

  // Old saves keep loading
  const old = { ...B } as Profile
  delete (old as Partial<Profile>).custom
  ok('old saves: no custom field, the plan is unchanged', sessionsFor(old).join() === 'full_a,full_b,easy,intervals' && !('custom' in shapeOfP(old)))
  const oldRec: Profile = { ...B, custom: { base: 'balanced', sessions: ['lower', 'upper'] }, retarget: { date: start, from: W + 1, before: { mode: 'hybrid', days: B.days, priority: 'balanced', race: null, target: null } } }
  ok('old saves: a goal-change record saved before custom existed keeps this week on the generated split', sessionsFor(planFor(oldRec, W)).join() === sessionsFor(B).join())
}

// Review L2: Beginner start gives the level back when she leaves it
{
  const S0 = '2026-11-30'
  const adv: Profile = { name: 'A', mode: 'hybrid', priority: 'balanced', days: [0, 2, 4], experience: 'advanced', setup: 'gym', fiveK: 1500, baselines: {}, startDate: S0, firstDay: null, swaps: {} }
  const T0 = parseIso('2026-12-07')
  const toB = { ...adv, ...pgChange({ profile: adv }, pgDraft(adv, 'beginner', T0), T0)! }
  ok('Beginner start: beginner level, the level before remembered, labeled Beginner start', toB.experience === 'beginner' && toB.beginnerStart !== false && toB.beginnerStart?.from === 'advanced' && pgCurrent(toB, T0) === 'beginner', toB)
  const back = { ...toB, ...pgChange({ profile: toB }, pgDraft(toB, 'balanced', T0), T0)! }
  ok('then Hybrid balanced: advanced again, labeled Hybrid balanced', back.experience === 'advanced' && !back.beginnerStart && pgCurrent(back, T0) === 'balanced', back)
  const beg: Profile = { ...adv, experience: 'beginner' }
  const begOut = { ...beg, ...pgChange({ profile: beg }, pgDraft(beg, 'balanced', T0), T0)! }
  ok('a real beginner who picks Hybrid balanced: still a beginner, labeled Hybrid balanced', pgCurrent(beg, T0) === 'beginner' && begOut.experience === 'beginner' && pgCurrent(begOut, T0) === 'balanced', begOut)
}

// ---------- v1.8 beta 5: in-workout alternatives (engine/swap.ts) ----------
{
  const ids = (xs: { id: string }[]) => xs.map((e) => e.id)
  // Leg press taken in a full gym: squat-pattern moves first, weighted, best first, 2 to 4
  const gym = rankAlternatives(exById('leg-press'), 'gym')
  ok('alternatives: 2 to 4, all the same pattern for a squat move in a full gym', gym.length >= 2 && gym.length <= 4 && gym.every((e) => e.pattern === 'squat'), ids(gym))
  ok('alternatives: the coach\'s first choice leads (back squat for a leg press)', gym[0]?.id === 'back-squat', ids(gym))
  // Dumbbells only: every alternative fits the kit, no barbell, no machine
  const db = rankAlternatives(exById('bench'), 'dumbbells')
  ok('alternatives with dumbbells only: all fit the kit, a weighted dumbbell press first', db.length >= 2 && db.every((e) => exAvailable(e, SETUP_EQ.dumbbells)) && db[0].id === 'db-bench', ids(db))
  ok('alternatives with dumbbells only: never a barbell or machine move', !db.some((e) => e.equipment.some((q) => q === 'barbell' || q === 'machine' || q === 'cable')), ids(db))
  // Home gym: lat pulldown (cable) has pull-ups on the bar, never a machine
  const home = rankAlternatives(exById('lat-pulldown'), 'home')
  ok('alternatives in a home gym: pull-up first for a lat pulldown, no machine or cable', home[0]?.id === 'pull-up' && !home.some((e) => e.equipment.includes('machine') || e.equipment.includes('cable')), ids(home))
  // Weighted before bodyweight for a weighted move; moves already in the session and avoided moves left out
  const hp = rankAlternatives(exById('bench'), 'gym')
  ok('alternatives: weighted moves rank above bodyweight ones for a weighted lift', hp.findIndex((e) => e.loadType !== 'weight') < 0 || hp.findIndex((e) => e.loadType !== 'weight') > hp.findIndex((e) => e.loadType === 'weight'), ids(hp))
  const ex2 = rankAlternatives(exById('bench'), 'gym', { exclude: ['db-bench'], avoid: ['incline-db-press'] })
  ok('alternatives: never a move already in the session or marked Not in my gym', !ex2.some((e) => e.id === 'db-bench' || e.id === 'incline-db-press'), ids(ex2))
  // Load: a dumbbell swap never carries the barbell load
  const p0: Profile = { ...base, mode: 'strength', setup: 'gym' }
  const upper = weekPlan(p0, W, undefined, []).find((x) => x.id === 'upper' || x.id === 'full_a')!
  const benchPe = upper.exercises.find((e) => e.exId === 'bench')!
  const swapped = swapPlanned(p0, upper, benchPe, 'db-bench', [])
  const sgBar = suggest(p0, [], benchPe, W), sgDb = suggest(p0, [], swapped, W)
  ok('swap load: dumbbell bench starts well under the barbell bench load', swapped.exId === 'db-bench' && swapped.slot === benchPe.slot && sgDb.weight != null && sgBar.weight != null && sgDb.weight < sgBar.weight * 0.6, { bar: sgBar.weight, db: sgDb.weight })
  // Review finding (beta 5): a move with no history or max takes its load from the move it replaces, never the light start
  const inc = swapPlanned(p0, upper, benchPe, 'incline-db-press', [])
  const fromBar = { ...sgBar, weight: 72.5, reps: 6 }
  const sgInc = altSuggest(p0, [], benchPe, fromBar, [], inc, W)
  ok('swap load: incline dumbbell press from a 72.5 kg bench x 6 is about 27 kg each at 6 reps, not 8 kg x 4', sgInc.weight != null && sgInc.weight >= 24 && sgInc.weight <= 30 && sgInc.reps === Math.min(inc.repMax, Math.max(inc.repMin, 6)), { sgInc, inc })
  const dbPe = { ...swapped }
  const sgInc2 = altSuggest(p0, [], dbPe, { ...sgDb, weight: 26, reps: 6 }, [], inc, W)
  ok('swap load: incline dumbbell press from dumbbell bench 26 kg each is about 22 kg each', sgInc2.weight === 22, sgInc2)
  ok('swap load: a logged set wins over the plan (24 kg each x 8 done)', altSuggest(p0, [], dbPe, { ...sgDb, weight: 26, reps: 6 }, [{ w: 24, r: 8 }], inc, W).weight === 20)
  ok('swap load: a move with a known max keeps its own numbers (dumbbell bench from the bench max)', altSuggest(p0, [], benchPe, fromBar, [], swapped, W).weight === sgDb.weight)
  // Not in my gym: weekPlan leaves the move out, everywhere, and undo brings it back
  const pg: Profile = { ...base, mode: 'strength', days: [0, 1, 3, 4], setup: 'gym' }
  const has = (p: Profile, id: string) => [0, 1, 2].some((k) => weekPlan(p, W + k, undefined, []).some((x) => x.exercises.some((e) => e.exId === id)))
  ok('Not in my gym: leg press is in the plan before', has(pg, 'leg-press'))
  const lpW = [0, 1, 2].map((k) => W + k).find((w) => weekPlan(pg, w, undefined, []).some((x) => x.exercises.some((e) => e.exId === 'leg-press')))!
  const slot = weekPlan(pg, lpW, undefined, []).flatMap((x) => x.exercises).find((e) => e.exId === 'leg-press')!.slot
  const marked = { ...pg, ...notInGymPatch(pg, 'leg-press', slot, 'hack-squat', '2026-12-07') }
  ok('Not in my gym: weekPlan never plans leg press again', !has(marked, 'leg-press'), marked.notInGym)
  ok('Not in my gym: her pick takes the slot', weekPlan(marked, lpW, undefined, []).flatMap((x) => x.exercises).find((e) => e.slot === slot)?.exId === 'hack-squat')
  const other = { ...pg, notInGym: [{ exId: 'leg-press', date: '2026-12-07' }] }
  ok('Not in my gym with no swap: the slot takes the next move that fits', !has(other, 'leg-press') && weekPlan(other, lpW, undefined, []).flatMap((x) => x.exercises).some((e) => e.slot === slot), other.notInGym)
  const undone = { ...marked, ...undoNotInGymPatch(marked, 'leg-press') }
  ok('Undo Not in my gym: leg press comes back, the swap it wrote goes', has(undone, 'leg-press') && undone.notInGym === undefined && !(slot in undone.swaps), undone)
  // A slot never goes empty: marking every squat move still plans a squat
  const allSq = { ...pg, notInGym: ['back-squat', 'leg-press', 'hack-squat', 'goblet-squat'].map((exId) => ({ exId, date: '2026-12-07' })) }
  ok('Not in my gym on every squat move: the main squat slot still has a move', weekPlan(allSq, W, undefined, []).filter((x) => x.kind === 'strength').every((x) => x.exercises.length > 0))
}

// ---------- v1.8 beta 5: pull-ups and dips asked as ADDED weight (guide.ts bwAnswer, progress.ts addedStart) ----------
import { addedStart, addedMax as addedMaxOf, bodyKg } from '../src/engine/progress'
{
  const mon = iso(mondayOf(today))
  const v3: Signup = { v: 3, at: mon, coach: 'self', source: null, experienceFrom: 'default', weeklyMin: 180 }
  const body = { sex: 'male' as const, age: 30, heightCm: 180, weightKg: 80 }
  const g: Profile = { name: 'T', mode: 'strength', days: [0, 1, 3, 4], experience: 'advanced', setup: 'gym', fiveK: null, baselines: {}, startDate: mon, firstDay: null, swaps: {}, signup: v3, body }
  const PU = { slot: 'x', exId: 'pull-up', sets: 4, repMin: 5, repMax: 8, rest: 150, main: false }
  const DIP = { ...PU, exId: 'dip' }
  const at = (p: Profile, ans: Parameters<typeof bwAnswer>[2], exId: 'pull-up' | 'dip' = 'pull-up') => ({ ...p, ...bwAnswer(p, exId, ans) })

  // The added-load max drives the weighted prescription, on the total load (body weight + added)
  const a20 = at(g, { w: 20, r: 5 })
  const s20 = suggest(a20, [], PU, 0)
  ok('added max: stored in addedMax, never in maxes (the reps form)', a20.addedMax?.['pull-up']?.w === 20 && a20.addedMax['pull-up'].r === 5 && a20.maxes?.['pull-up'] == null && bwMax(a20, 'pull-up') === null, a20)
  ok('added max +20 kg x 5 at 80 kg: first sets +5 kg x 8 (share of the 117 kg total, minus body weight)', s20.weight === 5 && s20.reps === 8 && s20.tag === 'start' && /\+20 kg × 5/.test(s20.why), s20)
  ok('added max: a heavier set gives a heavier load (+40 x 3: +15 kg)', suggest(at(g, { w: 40, r: 3 }), [], PU, 0).weight === 15, suggest(at(g, { w: 40, r: 3 }), [], PU, 0))
  ok('added max: the same set weighs more for a lighter member (total-load math, 60 kg: +7.5 kg)', suggest(at({ ...g, body: { ...body, weightKg: 60 } }, { w: 20, r: 5 }), [], PU, 0).weight === 7.5)
  ok('added max: dips use their own max', suggest(at(a20, { w: 30, r: 5 }, 'dip'), [], DIP, 0).weight === 12.5 && suggest(a20, [], DIP, 0).weight == null)
  const light = addedStart(at(g, { w: 5, r: 1 }), 'pull-up', PU)
  ok('added max under one plate of working load: body weight, reps from the estimated max', !!light && light.added === null && light.reps >= 1 && suggest(at(g, { w: 5, r: 1 }), [], PU, 0).weight === null, light)
  const dl = suggest(a20, [], { ...PU, deload: true, deloadEarly: true }, 0)
  ok('added max: an early deload takes 20% off the total (lighter or fewer reps than the normal start)', (dl.weight ?? 0) * 100 + dl.reps < (s20.weight ?? 0) * 100 + s20.reps && dl.tag === 'start', dl)
  const dlP = suggest(a20, [], { ...PU, deload: true }, 0)
  ok('added max: a planned deload keeps the start load (Dec 18, 2026)', dlP.weight === s20.weight && dlP.reps === s20.reps && dlP.why.includes('3 or more'), dlP)
  // Review finding (beta 5): a weighted answer never starts worse than "I don't know". 88 kg, +10 kg x 5 on the 5 to 10 slot
  const g88: Profile = { ...g, body: { ...body, weightKg: 88 } }
  const PU10 = { ...PU, repMin: 5, repMax: 10 }
  const s88 = suggest(at(g88, { w: 10, r: 5 }), [], PU10, 0)
  const s88none = suggest(g88, [], PU10, 0)
  ok('added max +10 x 5 at 88 kg: a belt load at the bottom of the range, never fewer reps than "I don\'t know"', (s88.weight ?? 0) >= 2.5 && s88.reps >= s88none.reps, [s88, s88none])
  const tiny = addedStart(at(g88, { w: 2.5, r: 6 }), 'pull-up', PU10)
  ok('added max under one plate even at the bottom: body weight, never fewer reps than she did with the load', !!tiny && (tiny.added !== null || tiny.reps >= 6), tiny)
  ok('added max: no body weight on the profile uses 75 kg', bodyKg({ ...g, body: undefined }) === 75 && addedMaxOf(g, 'pull-up') === null)
  const log = (w: number, reps: number[], rpe = 8): StrengthLog => ({ type: 'strength', key: '0:upper', week: 0, sessionId: 'upper', date: mon, durationSec: 1800, exercises: [{ exId: 'pull-up', rpe, sets: reps.map((r) => ({ w, r, done: true })) }] })
  const up = suggest(a20, [log(5, [8, 8, 8, 8])], PU, 1)
  ok('added load logged: top of the range on every set at RPE 8 adds 2.5 kg', up.weight === 7.5 && up.reps === 5 && up.tag === 'up', up)
  const ch = suggest(a20, [log(5, [8, 7, 6, 6])], PU, 1)
  ok('added load logged: short of the range keeps the load and chases reps', ch.weight === 5 && ch.reps === 7 && ch.tag === 'reps', ch)
  const belt = suggest(a20, [log(0, [8, 8, 8, 8])], PU, 1)
  ok('body-weight sets at the top of the range after an added answer: the belt comes in (+2.5 kg, bottom of the range)', belt.weight === 2.5 && belt.reps === 5 && belt.tag === 'up', belt)
  ok('body-weight sets short of the range after an added answer: the reps rules (chase reps)', suggest(a20, [log(0, [8, 7, 6, 6])], PU, 1).weight === null && suggest(a20, [log(0, [8, 7, 6, 6])], PU, 1).reps === 7)
  ok('body-weight sets at the top but RPE 9.5: no belt yet', suggest(a20, [log(0, [8, 8, 8, 8], 9.5)], PU, 1).weight === null)
  // Founder, Dec 17, 2026 (MUS-9): the belt comes for every member at the top of the range; a body-weight setup holds there
  const beltAll = suggest(at(g, 8), [log(0, [8, 8, 8, 8])], PU, 1)
  ok('reps answer only (no added max), sets at the top: the belt comes in too (+2.5 kg, bottom of the range)', beltAll.weight === 2.5 && beltAll.reps === 5 && beltAll.tag === 'up', beltAll)
  const homeBw = suggest({ ...at(g, 8), setup: 'bodyweight' }, [log(0, [8, 8, 8, 8])], PU, 1)
  ok('body-weight setup, sets at the top: no belt, the reps hold at the top of the range', homeBw.weight === null && homeBw.reps === 8 && homeBw.tag === 'hold', homeBw)

  // The reps fallback still works
  const r8 = at(g, 8)
  const sr = suggest(r8, [], PU, 0)
  ok('reps fallback: 8 reps, stored in maxes with w 0, first sets of 6 at body weight', bwMax(r8, 'pull-up') === 8 && r8.addedMax == null && sr.weight === null && sr.reps === 6, sr)
  ok('reps fallback: 0 still swaps pull-ups to the easier move; added weight never does', !!at(g, 0).swaps && Object.keys(at(g, 0).swaps!).length > 0 && !bwAnswer(g, 'pull-up', { w: 10, r: 3 }).swaps)

  // No max keeps the default
  const none = suggest(g, [], PU, 0)
  ok('no max: body weight, the bottom of the range', none.weight === null && none.reps === 5, none)
  const skip = at(g, null)
  ok('"I don\'t know": the default start, not asked again', suggest(skip, [], PU, 0).reps === 5 && !bwSteps(skip, []).some((x) => x.exId === 'pull-up'))

  // The guide: answered once, Back takes it out, dips with added weight take the triceps slot
  ok('added answer: pull-ups not asked again', !bwSteps(a20, []).some((x) => x.exId === 'pull-up'))
  const back = { ...a20, ...bwUndo(a20, 'pull-up') }
  ok('added answer: Back (bwUndo) takes it out, the step comes back', addedMaxOf(back, 'pull-up') === null && bwSteps(back, []).some((x) => x.exId === 'pull-up'))
  ok('added answer on dips: dips take the triceps slot', Object.values(bwAnswer(g, 'dip', { w: 10, r: 5 }).swaps ?? {}).includes('dip'))
  const pv = bwPreview(g, [], 'pull-up', { w: 40, r: 3 })
  ok('added answer: the guide preview shows a load on the belt', !!pv && pv.exId === 'pull-up' && (pv.sg.weight ?? 0) > 0, pv && pv.sg)
  ok('guide count: an added answer counts as answered', guideCount(a20, []).total === guideCount(g, []).total && guideCount(a20, []).left === guideCount(g, []).left - 1, [guideCount(a20, []), guideCount(g, [])])
}

// v1.8 beta 5: the first session on sign-up day is offered, never forced ("Not today", and the quiet roll)
{
  const S0 = '2026-12-07' // a Monday
  const tue: Profile = { ...base, startDate: S0, firstDay: 1, days: [0, 2, 4, 5], baselines: {} } // signs up on Tuesday Dec 8
  const on = (q: Profile, w: number) => weekPlan(q, w, undefined, []).filter((x) => x.day != null)
  const daysOf = (xs: { day: number | null }[]) => xs.map((x) => x.day!)
  const unique = (xs: number[]) => new Set(xs).size === xs.length
  ok('first session: sign-up day has a session before any move', daysOf(on(tue, 0)).includes(1), daysOf(on(tue, 0)))
  const fc = firstChoices('2026-12-08')
  ok('first session: "Start another day" offers the next 14 days, from tomorrow', fc.length === 14 && fc[0] === '2026-12-09' && fc[13] === '2026-12-22', fc)
  // A 3-week delay: block 1 starts on the week of the first session, so the deload stays in week 4 of the block
  const t21: Profile = { ...tue, ...firstMove(tue, '2026-12-29') }
  ok('3-week delay: the plan starts at week 3', t21.planFrom === 3, t21.planFrom)
  ok('3-week delay: the weeks before hold no session', [0, 1, 2].every((w) => on(t21, w).length === 0), [0, 1, 2].map((w) => on(t21, w).length))
  ok('3-week delay: block 1 runs weeks 3 to 6, the deload is week 6', [3, 4, 5].every((w) => !isDeload(t21, w)) && isDeload(t21, 6) && !isDeload(t21, 7), [3, 4, 5, 6, 7].map((w) => isDeload(t21, w)))
  ok('3-week delay: block 2 starts at week 7', blockNum(t21, 3) === blockNum(t21, 6) && blockNum(t21, 7) === blockNum(t21, 3) + 1, [blockNum(t21, 3), blockNum(t21, 6), blockNum(t21, 7)])
  // Postpone to tomorrow (Wednesday)
  const t1: Profile = { ...tue, ...firstMove(tue, '2026-12-09') }
  const w1 = on(t1, 0)
  ok('postpone to tomorrow: the first session is on Wednesday', daysOf(w1).includes(2) && Math.min(...daysOf(w1)) === 2, daysOf(w1))
  ok('postpone to tomorrow: nothing left on the sign-up day', !daysOf(w1).includes(1), daysOf(w1))
  ok('postpone to tomorrow: never 2 sessions on one day', unique(daysOf(w1)), w1.map((x) => [x.id, x.day]))
  ok('postpone to tomorrow: the next weeks are untouched', JSON.stringify(on(t1, 1).map((x) => [x.id, x.day])) === JSON.stringify(on(tue, 1).map((x) => [x.id, x.day])))
  // Postpone 3 days (Friday)
  const t3: Profile = { ...tue, ...firstMove(tue, '2026-12-11') }
  const w3 = on(t3, 0)
  ok('postpone 3 days: the first session is on Friday, nothing before', Math.min(...daysOf(w3)) === 4 && daysOf(w3).includes(4), daysOf(w3))
  ok('postpone 3 days: the week reflows to the days left (Fri, Sat, Sun at most), one session a day', unique(daysOf(w3)) && w3.length <= 3 && w3.length >= 2, w3.map((x) => [x.id, x.day]))
  ok('postpone 3 days: no 2 leg sessions on back-to-back days', !w3.some((x) => (x.id === 'lower' || x.id === 'lower_b') && w3.some((y) => y !== x && (y.id === 'lower' || y.id === 'lower_b' || y.id === 'intervals' || y.id === 'long') && Math.abs(y.day! - x.day!) === 1)), w3.map((x) => [x.id, x.day]))
  // No double session on any choice
  ok('no double session for any "Not today" choice', firstChoices('2026-12-08').every((c) => { const q = { ...tue, ...firstMove(tue, c) }; return [0, 1].every((w) => unique(daysOf(on(q, w)))) }))
  // Across the week edge: a Sunday sign-up whose next Monday is leg day gets no leg session on the Sunday (founder, Dec 13)
  const sunUp: Profile = { ...tue, firstDay: 6, days: [6, 0, 1, 3, 5] }
  const sunS = on(sunUp, 0).find((x) => x.day === 6), monS = on(sunUp, 1).find((x) => x.day === 0)
  const legsId = (id?: string) => !!id && ['lower', 'lower_b', 'full_a', 'full_b'].includes(id)
  ok('Sunday sign-up: a session on the sign-up day', !!sunS, on(sunUp, 0).map((x) => [x.id, x.day]))
  ok('Sunday sign-up: never legs on Sunday then legs on Monday', !(legsId(sunS?.id) && legsId(monS?.id)), [sunS?.id, monS?.id])
  // Founder rule (Dec 13, 2026): never the same muscle group 2 days in a row, across the week edge too. Every set of days,
  // every sign-up day: a clash only stays when no order of the same sessions on the same days avoids it (too few rest days).
  {
    const grp = (id: string | null): string[] => (!id ? [] : ({ lower: ['l'], lower_b: ['l'], upper: ['u'], upper_b: ['u'], full_a: ['l', 'u'], full_b: ['l', 'u'] } as Record<string, string[]>)[id] ?? [])
    const same = (a: string | null, b: string | null) => grp(a).some((g) => grp(b).includes(g))
    const legsX = (id: string | null) => grp(id).includes('l')
    const anyRule = (a: string | null, b: string | null) => same(a, b) || (legsX(a) && b === 'intervals') || (a === 'intervals' && legsX(b)) || (a === 'long' && legsX(b))
    const perms = <T,>(a: T[]): T[][] => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r])))
    const fails: string[] = []
    for (let m = 0; m < 128; m++) {
      const days = [0, 1, 2, 3, 4, 5, 6].filter((i) => m & (1 << i))
      if (days.length < 2 || days.length > 6) continue
      for (const v of [{ mode: 'strength' as const }, ...(['strength', 'balanced', 'run'] as const).map((priority) => ({ mode: 'hybrid' as const, priority }))]) for (const fd of [0, 1, 2, 3, 4, 5, 6]) {
        const q: Profile = { ...base, ...v, startDate: S0, firstDay: fd, days, baselines: {} }
        const weeks = [0, 1, 2].map((w) => { const r: (string | null)[] = Array(7).fill(null); for (const x of on(q, w)) r[x.day!] = x.id; return r })
        for (const w of [0, 1]) {
          const prevSun = w ? weeks[w - 1][6] : null, nextMon = weeks[w + 1][0]
          const pairs = (r: (string | null)[]) => [[prevSun, r[0]], ...r.slice(1).map((x, d) => [r[d], x]), [r[6], nextMon]] as [string | null, string | null][]
          if (!pairs(weeks[w]).some(([a, b]) => same(a, b))) continue
          const ds = weeks[w].flatMap((x, d) => (x ? [d] : []))
          const clean = perms(ds.map((d) => weeks[w][d])).some((pp) => { const r: (string | null)[] = Array(7).fill(null); ds.forEach((d, i) => { r[d] = pp[i] }); return !pairs(r).some(([a, b]) => anyRule(a, b)) })
          // A week 0 that starts on Monday has no Sunday before it: an order clean there only, not in the weeks that repeat, is no miss
          if (clean && !(w === 0 && fd === 0)) fails.push(`${v.mode} days=${days} signup=${fd} w${w}: ${weeks[w].map((x) => x ?? '-').join(' ')}`)
        }
      }
    }
    ok('same muscle group 2 days in a row only when the days leave no other order (all day sets, all sign-up days)', fails.length === 0, fails.slice(0, 5))
  }
  // Founder (Dec 13, 2026): when the short sign-up week would force it, the plan starts on her next clean day instead
  {
    const legsG = (id: string | null) => !!id && ['lower', 'lower_b', 'full_a', 'full_b'].includes(id)
    const upG = (id: string | null) => !!id && ['upper', 'upper_b', 'full_a', 'full_b'].includes(id)
    const bad = (a: string | null, b: string | null) => (legsG(a) && legsG(b)) || (upG(a) && upG(b))
    const startN = (q: Profile) => {
      const fw = Math.max(0, weekIndexOf(q.startDate, parseIso(q.firstOn ?? dIsoOf(q))))
      const cal = [fw, fw + 1, fw + 2].flatMap((w) => { const r: (string | null)[] = Array(7).fill(null); for (const x of on(q, w)) r[x.day!] = x.id; return r })
      return cal.slice(1, 15).filter((x, i) => bad(cal[i], x)).length
    }
    const dIsoOf = (q: Profile) => iso(dateOf(q.startDate, 0, q.firstDay!))
    let had = 0, left = 0, moved = 0, signupFree = true
    for (let m = 0; m < 128; m++) {
      const days = [0, 1, 2, 3, 4, 5, 6].filter((i) => m & (1 << i))
      if (days.length < 2 || days.length > 6) continue
      for (const v of [{ mode: 'strength' as const }, ...(['strength', 'balanced', 'run'] as const).map((priority) => ({ mode: 'hybrid' as const, priority }))]) for (const fd of [0, 1, 2, 3, 4, 5, 6]) {
        const q: Profile = { ...base, ...v, startDate: S0, firstDay: fd, days, baselines: {} }
        const steady = on({ ...q, firstDay: null }, 1).map((x) => x.id), sd = on({ ...q, firstDay: null }, 1)
        const grid: (string | null)[] = Array(7).fill(null); for (const x of sd) grid[x.day!] = x.id
        if (grid.some((x, d) => bad(grid[(d + 6) % 7], x)) || !steady.length) continue // her days force it every week
        if (!startN(q)) continue
        had++
        const c = { ...q, ...cleanStart(q) }
        if (c.firstOn) moved++
        if (startN(c)) left++
        if (c.firstOn && on(c, 0).some((x) => x.day === fd && c.firstOn! > dIsoOf(q))) signupFree = false
      }
    }
    ok('clean start: a sign-up week that would stack the same muscle group starts on her next clean day instead', had > 100 && moved === had && left === 0, { had, moved, left })
    ok('clean start: no session on the sign-up day then', signupFree)
    ok('clean start: nothing moves when the sign-up week is already clean', Object.keys(cleanStart({ ...base, startDate: S0, firstDay: 1, days: [0, 2, 4, 5], baselines: {} })).length === 0)
  }
  // Across the week edge: a Sunday sign-up moved to Monday
  const sun: Profile = { ...tue, firstDay: 6 }
  const sm: Profile = { ...sun, ...firstMove(sun, '2026-12-14') }
  ok('Sunday sign-up moved to Monday: the sign-up week is empty, the first session is on Monday', on(sm, 0).length === 0 && daysOf(on(sm, 1)).includes(0) && unique(daysOf(on(sm, 1))), [daysOf(on(sm, 0)), daysOf(on(sm, 1))])
  ok('first session moved back to the sign-up day clears the field', firstMove(tue, signupIso(tue)!).firstOn === undefined && signupIso(tue) === '2026-12-08')
  // No miss counted for the sign-up day: nothing logged on Tuesday, she opens on Wednesday
  ok('first session pending on sign-up day and the day after', firstPending(tue, [], '2026-12-08') && firstPending(tue, [], '2026-12-09'))
  ok('first session not done: no roll on the sign-up day itself', firstRoll(tue, [], '2026-12-08') === null)
  const r = firstRoll(tue, [], '2026-12-09')
  ok('first session not done: it rolls to the next open day', r === '2026-12-09', r)
  const rolled: Profile = { ...tue, ...firstMove(tue, r!) }
  ok('rolled: Today offers a session on Wednesday', daysOf(on(rolled, 0)).includes(2), daysOf(on(rolled, 0)))
  ok('rolled: no missed session, so no "week adjusted" note', reconcile(rolled, 0, 2, undefined, [], []) === null)
  ok('without the roll the sign-up day would read as missed (the guard matters)', reconcile(tue, 0, 2, undefined, [], []) !== null)
  ok('rolled: never 2 sessions on one day', unique(daysOf(on(rolled, 0))))
  // A first session moved to Friday is not missed on Wednesday or Thursday
  ok('moved to Friday: no roll and no missed session on Wednesday', firstRoll(t3, [], '2026-12-09') === null && reconcile(t3, 0, 2, undefined, [], []) === null)
  // Once a session is logged, or 8 days after sign-up, a missed session is a missed session again
  const lg: Log = { type: 'run', key: '0:easy', week: 0, sessionId: 'easy', date: '2026-12-09', durationSec: 1800, distanceKm: 5, rpe: 5 }
  ok('after a logged session: no longer pending, no roll', !firstPending(tue, [lg], '2026-12-10') && firstRoll(tue, [lg], '2026-12-10') === null)
  ok('8 days after sign-up: the roll stops', firstRoll(tue, [], '2026-12-16') === null && firstRoll(tue, [], '2026-12-15') === '2026-12-15')
  ok('a member with no sign-up week (firstDay null) never rolls', firstRoll({ ...tue, firstDay: null }, [], '2026-12-09') === null)
}

// v1.8 beta 6, founder R1: undo a done session (remove or reopen), leave mid-session as a draft. R3: the starting point.
{
  const st = (logs: Log[]): AppState => ({ version: 1, profile: base, logs, weeks: {}, skipped: {} })
  // Remove a log: the next load recomputes from the logs left (logs drive progression)
  const B = 11
  const older = sq(B - 1, 0, 100, [6, 6, 6, 6], 8)
  const latest = sq(B, 0, 100, [8, 8, 8, 8], 7, { key: `${B}:lower` })
  const withBoth = st([older, latest])
  const x = pe(base, B + 1, [older, latest])
  const sBoth = suggest(base, withBoth.logs, x, B + 1)
  const removed = removeLog(withBoth, latest.key)
  ok('remove a log: only that session goes', removed.logs.length === 1 && removed.logs[0] === older, removed.logs.map((l) => l.key))
  const sAfter = suggest(base, removed.logs, pe(base, B + 1, removed.logs), B + 1)
  const sOnlyOlder = suggest(base, [older], pe(base, B + 1, [older]), B + 1)
  ok('remove a log: the next load is what the older history gives', JSON.stringify(sAfter) === JSON.stringify(sOnlyOlder), [sAfter, sOnlyOlder])
  ok('remove a log: the next load changes (the removed session no longer counts)', sAfter.weight !== sBoth.weight || sAfter.tag !== sBoth.tag || sAfter.reps !== sBoth.reps, [sBoth, sAfter])
  // Fatigue (early deload, coach messages) reads the logs too: a removed hard session leaves the score
  const hard: Log[] = [sq(W, 0, 100, [6, 6, 6], 10, { readiness: 'tired' }), run(W, 1, 'easy', 30, 5, 8), sq(W, 2, 100, [6, 6, 6], 10, { key: `${W}:upper`, sessionId: 'upper' })]
  const tW = hard[2].date // a fixed 'today' after the logs: the default (the real date) made this fail on Mondays and Tuesdays
  const f0 = fatigue(hard, tW).score, f1 = fatigue(removeLog(st(hard), `${W}:upper`).logs, tW).score
  ok('remove a log: the fatigue score recomputes lower', f1 < f0, [f0, f1])
  // An early deload the removed session tipped goes with it; a deload session already done keeps it
  const tip: Log[] = [sq(W, 0, 100, [6, 6, 6], 10), run(W, 1, 'easy', 30, 5, 8), sq(W, 2, 100, [6, 6, 6], 10, { key: `${W}:upper`, sessionId: 'upper' })]
  const day2 = tip[2].date
  const early: AppState = { ...st(tip), profile: { ...base, deloads: [{ w: W, why: 'test', at: day2 }] } }
  ok('remove a log: an early deload it tipped is undone', fatigue(tip, day2).score >= FATIGUE_THRESHOLD && !removeLog(early, `${W}:upper`).profile!.deloads, [fatigue(tip, day2).score])
  const kept: AppState = { ...early, logs: [...tip, sq(W, 4, 80, [6, 6], 6, { key: `${W}:full`, sessionId: 'full' })] }
  ok('remove a log: an early deload stays once a deload session was logged after it', removeLog(kept, `${W}:upper`).profile!.deloads?.length === 1)
  ok('remove a log: an older early deload (no day stored) stays', removeLog({ ...early, profile: { ...base, deloads: [{ w: W, why: 'old' }] } }, `${W}:upper`).profile!.deloads?.length === 1)
  ok('remove a log: its draft goes too', !draftOf(removeLog(putDraft(st([latest]), reopenStrength(latest, { key: latest.key, week: B, id: 'lower', exercises: [] } as never, '2026-12-07')), latest.key), latest.key))

  // Drafts: one per session, stale ones dropped, the log drops it
  const sess = { key: `${W}:lower`, week: W, id: 'lower', exercises: plannedExercises(base, 'lower', W, []) } as never as Parameters<typeof reopenStrength>[1]
  const dr: StrengthDraft = { kind: 'strength', key: `${W}:lower`, week: W, sessionId: 'lower', saved: '2026-12-07', elapsedSec: 900, start: '18:05', readiness: 'tired',
    items: sess.exercises.map((pe, k) => ({ pe, rows: Array.from({ length: pe.sets }, (_, j) => ({ w: 60, r: pe.repMin, done: k === 0 && j < 2 })), rpe: null })) }
  const s1 = putDraft(st([]), dr)
  ok('draft: stored by session key', draftOf(s1, dr.key) === dr && draftSets(dr) === 2)
  const old: StrengthDraft = { ...dr, key: '1:upper', saved: '2026-11-01' }
  const s2 = putDraft(putDraft(st([]), old), dr)
  ok(`draft: one older than ${DRAFT_DAYS} days is dropped at the next save`, !draftOf(s2, '1:upper') && !!draftOf(s2, dr.key))
  ok('draft: dropped on discard', !draftOf(dropDraft(s1, dr.key), dr.key))
  // Resume later then finish: only the done sets are logged, with the first start and the check-in
  const lg = strengthLogOf(dr, 1500, '2026-12-08')
  ok('draft finished: done sets only, moves with none left out', lg.exercises.length === 1 && lg.exercises[0].sets.length === 2, lg.exercises)
  ok('draft finished: keeps the first start and the check-in', lg.start === '18:05' && lg.readiness === 'tired' && lg.date === '2026-12-08', lg)
  ok('draft resumed: the session is still to do (no log until she finishes)', s1.logs.length === 0)

  // Reopen a done session: logged sets stay done, planned moves not logged come back to do, the day is kept
  const done: StrengthLog = { type: 'strength', key: `${W}:lower`, week: W, sessionId: 'lower', date: dIso(W, 0), durationSec: 2400, start: '07:10', readiness: 'sore',
    exercises: [{ exId: sess.exercises[0].exId, rpe: 8, sets: [{ w: 100, r: 5, done: true }, { w: 100, r: 5, done: true }] }, { exId: 'goblet-squat', rpe: 7, sets: [{ w: 20, r: 10, done: true }] }] }
  const ro = reopenStrength(done, sess, '2026-12-09')
  const p0 = sess.exercises[0]
  ok('reopen: logged sets come back done', ro.items[0].rows.slice(0, 2).every((r) => r.done && r.w === 100), ro.items[0].rows)
  ok('reopen: a move finished early gets its sets left back, at her last weight', ro.items[0].rows.length === Math.max(2, p0.sets) && ro.items[0].rows.slice(2).every((r) => !r.done && r.w === 100 && r.r === 5), [p0.sets, ro.items[0].rows])
  ok('reopen: a move swapped in keeps its sets and gets a plan shape', ro.items[1].pe.exId === 'goblet-squat' && ro.items[1].rows.length === 1 && ro.items[1].pe.repMin > 0, ro.items[1])
  ok('reopen: planned moves not logged come back to do', ro.items.length === 2 + sess.exercises.filter((x) => x.exId !== sess.exercises[0].exId && x.exId !== 'goblet-squat').length && ro.items.slice(2).every((x) => x.rows.every((r) => !r.done)))
  const added = { ...ro, items: ro.items.map((x, k) => (k === 0 ? { ...x, rows: [...x.rows, { w: 100, r: 4, done: true }] } : x)) }
  const relog = strengthLogOf(added, 2700, '2026-12-09')
  ok('reopen then save: the extra set is in, the day, start and check-in stay', relog.exercises[0].sets.length === 3 && relog.date === dIso(W, 0) && relog.start === '07:10' && relog.readiness === 'sore' && relog.key === done.key, relog)
  ok('reopen then save: moves still not done stay out', relog.exercises.length === 2)
  const rl: RunLog = run(W, 1, 'easy', 32, 5.4, 5, { avgHr: 142 })
  const rr = reopenRun(rl, '2026-12-09')
  ok('reopen a run: the log form comes back filled', rr.mode === 'log' && rr.dist === 5.4 && rr.mins === 32 && rr.hr === 142 && rr.base?.date === rl.date, rr)

  // R3: one word after the first set of a new move, from the reps left (3 to 4 left is the target, never the red)
  ok('starting point: 5+ reps left is up, 4 or 3 is keep, 2 or fewer is down', startWord(5) === 'up' && startWord(6) === 'keep' && startWord(7) === 'keep' && startWord(8) === 'down' && startWord(10) === 'down')
  ok('starting point: next sets move one step', startNext(20, 'up', 5) === 25 && startNext(20, 'keep', 5) === 20 && startNext(8, 'down', 2) === 6 && startNext(2, 'down', 2) === 2)
}

// ---------------------------------------------------------------- v1.8 beta 6: deload v2 (docs/coaching-engine.md section 3)
import { DELOAD, buildRunMin, deloadRunFactor, deloadKind } from '../src/engine/plan'
import { bwDeloadReps, deloadLoad } from '../src/engine/progress'
import { NUDGE_DECK as DECK6 } from '../src/engine/nudgeCopy'
{
  const r5t = (x: number) => Math.max(10, Math.round(x / 5) * 5)
  const f5t = (x: number) => Math.max(10, Math.floor(x / 5) * 5)
  const str: Profile = { ...base, mode: 'strength', fiveK: null, days: [0, 1, 3, 4] } // lower, upper, lower_b, upper_b
  const exs = (q: Profile, id: Parameters<typeof plannedExercises>[1], w: number, logs: Log[] = []) => np(plannedExercises(q, id, w, logs))
  // Lifting: sets
  ok('deload v2: main 4 sets to 2, other moves 3 to 2', exs(str, 'lower', 3)[0].sets === 4 && exs(str, 'lower', 4)[0].sets === 2 && exs(str, 'lower', 3)[1].sets === 3 && exs(str, 'lower', 4)[1].sets === 2, exs(str, 'lower', 4).map((e) => e.sets))
  const beg: Profile = { ...str, experience: 'beginner' }
  ok('deload v2: beginner main 3 sets to 2', exs(beg, 'lower', 3)[0].sets === 3 && exs(beg, 'lower', 4)[0].sets === 2)
  const rfp: Profile = { ...base, priority: 'run' }
  const mid = sessionsFor(rfp).find((id) => id === 'full_a' || id === 'lower') as 'full_a' | 'lower'
  ok('deload v2: maintenance 2 sets stay 2, never below 2', exs(rfp, mid, 4)[1].sets === 2 && [str, beg, rfp, base].every((q) => sessionsFor(q).filter((id) => !['easy', 'long', 'intervals'].includes(id)).every((id) => exs(q, id, 4).every((e) => e.sets >= 2))))
  // Accessories out, core kept
  const acc = (w: number) => exs(str, 'upper', w).some((e) => exById(e.exId).pattern === 'raise')
  ok('deload v2: accessories leave the deload week only', acc(3) && !acc(4) && acc(5), [acc(3), acc(4), acc(5)])
  ok('deload v2: core moves stay', exs(str, 'lower', 4).some((e) => exById(e.exId).pattern === 'core'))
  ok('deload v2: deloadKind', deloadKind(str, 4) === 'planned' && deloadKind(str, 3) === null && deloadKind({ ...str, deloads: [{ w: 2, why: 'x' }] }, 2) === 'early')
  // Founder, Dec 18, 2026: planned deload: same load, same work reps, 3 or more left. Early deload: 80%, bottom of the range
  const m4 = exs(base, 'lower', 4)[0]
  const d0 = suggest(base, [sq(3, 0, 100, [8, 8, 7, 7])], m4, 4)
  ok('deload v2: planned deload keeps 100 kg and the 7 work reps, half the sets, 3 or more left', d0.weight === 100 && d0.reps === 7 && d0.sets === m4.sets && d0.tag === 'deload' && d0.why.includes('100 kg') && d0.why.includes('3 or more'), d0)
  const d1 = suggest(base, [sq(3, 0, 100, [8, 8, 8, 8])], { ...m4, deloadEarly: true }, 4)
  ok('deload v2: early deload 80% of 100 kg = 80 kg, reps at the bottom, the why names the weight and 4 or more', d1.weight === 80 && d1.reps === m4.repMin && d1.tag === 'deload' && d1.why.includes('80 kg') && d1.why.includes('4 or more'), d1)
  // Barbell floor (early deload)
  const OHP = { slot: 'upper_b.0', exId: 'ohp', sets: 2, repMin: 6, repMax: 8, rest: 150, main: true, deload: true, deloadEarly: true as const }
  const ohp = (kgx: number): StrengthLog => ({ type: 'strength', key: '3:upper_b', week: 3, sessionId: 'upper_b', date: dIso(3, 1), durationSec: 3600, exercises: [{ exId: 'ohp', rpe: 8, sets: [{ w: kgx, r: 8, done: true }] }] })
  const f1 = suggest(base, [ohp(22.5)], OHP, 4), f2 = suggest(base, [ohp(20)], OHP, 4)
  ok('deload v2: never under the empty bar (22.5 kg x 0.8 = 18 gives 20, not 17.5)', f1.weight === 20 && /empty bar/.test(f1.why), f1)
  ok('deload v2: a load already at the floor stays', f2.weight === 20 && deloadLoad(exById('ohp'), 15) === 15, f2)
  // Block re-base in a deload week: 20% lighter than the plain re-base
  const reLogs = [sq(3, 0, 100, [8, 8, 8, 8])]
  const pe9 = exs(base, 'lower', 9)[0]
  const reD = suggest(base, reLogs, { ...pe9, deloadEarly: true }, 9), reN = suggest(base, reLogs, { ...pe9, deload: false }, 9)
  ok('deload v2: planned deload re-base keeps the full weight', suggest(base, reLogs, pe9, 9).weight === reN.weight)
  ok('deload v2: block re-base in an early deload week is about 20% lighter', reD.tag === 'start' && reD.weight! <= reN.weight! * 0.8 + 2.5 && reD.weight! >= reN.weight! * 0.8 - 2.5 && reD.why.includes('20% lighter'), [reD, reN.weight])
  // Bodyweight: about 60%, 2 under the lowest set from 3 reps
  ok('deload v2: bodyweight reps 10 -> 6, 4 -> 2, 3 -> 1, 2 -> 1, 1 -> 1', [10, 4, 3, 2, 1].map(bwDeloadReps).join() === '6,2,1,1,1', [10, 4, 3, 2, 1].map(bwDeloadReps))
  const PUP = { slot: 'upper.3', exId: 'pull-up', sets: 2, repMin: 5, repMax: 10, rest: 120, main: false, deload: true }
  const pu = (w: number, reps: number[]): StrengthLog => ({ type: 'strength', key: `${w}:upper`, week: w, sessionId: 'upper', date: dIso(w, 1), durationSec: 3600, exercises: [{ exId: 'pull-up', rpe: 8, sets: reps.map((r) => ({ w: 0, r, done: true })) }] })
  const bwd = suggest(base, [pu(3, [10, 10, 11])], { ...PUP, deloadEarly: true }, 4)
  ok('deload v2: early deload pull-ups 10 reps last time -> 6, half the sets', bwd.reps === 6 && bwd.tag === 'deload' && bwd.sets === 2, bwd)
  const bwP = suggest(base, [pu(3, [10, 10, 11])], PUP, 4)
  ok('deload v2: planned deload pull-ups keep their 10 reps, half the sets, 3 or more left', bwP.reps === 10 && bwP.tag === 'deload' && bwP.sets === 2 && bwP.why.includes('3 or more'), bwP)
  const plank = suggest(base, [{ ...sq(3, 0, 0, []), exercises: [{ exId: 'plank', rpe: 6, sets: [{ w: 0, r: 45, done: true }, { w: 0, r: 40, done: true }] }] }], { ...PUP, exId: 'plank', repMin: 30, repMax: 60 }, 4)
  ok('deload v2: timed moves keep their seconds', plank.reps === 40 && plank.tag === 'deload', plank)
  // Resume: progression ignores deload-week logs
  const ed: Profile = { ...base, deloads: [{ w: 2, why: 'fatigue' }] }
  const pe3 = exs(ed, 'lower', 3)[0]
  const res = suggest(ed, [sq(1, 0, 100, [8, 8, 8, 8]), sq(2, 0, 80, [6, 6])], pe3, 3)
  ok('deload v2: the week after a deload resumes from 100 kg (+5 earned), never 80', res.weight === 105 && res.tag === 'up', res)
  const resB = suggest(base, [sq(3, 0, 100, [8, 8, 8, 8]), sq(4, 0, 80, [6, 6])], exs(base, 'lower', 5)[0], 5)
  ok('deload v2: block change after the deload re-bases from the build-week sets', resB.tag === 'start' && resB.weight! >= 100, resB)
  const resP = suggest(ed, [pu(1, [8, 8, 8]), pu(2, [5, 5])], { ...PUP, deload: false }, 3)
  ok('deload v2: bodyweight resumes from the build week (8 -> 9)', resP.reps === 9, resP)
  const only = suggest(ed, [sq(2, 0, 80, [6, 6])], pe3, 3)
  ok('deload v2: a move met only in a deload resumes from deload weight / 0.8 (80 -> 100)', only.weight === 100, only)
  // No stacking: comeback week 1 inside a deload week
  const cbd: Profile = { ...base, deloads: [{ w: W, why: 'x' }] }
  const cbLogs = [sq(W - 5, 0, 100, [8, 8, 8, 8])]
  const cbe = pe(cbd, W, cbLogs)
  const cbs = suggest(cbd, cbLogs, cbe, W)
  ok('deload v2: comeback week 1 in a deload: 2 sets, the lower factor (70%)', cbe.sets === 2 && cbs.weight === 70, [cbe.sets, cbs])
  // Running: easy and long minutes from the build week
  const B3 = 14 // block 3 deload (week 14)
  const mins = (q: Profile, id: 'easy' | 'long', w: number, logs: Log[] = []) => runPlan(q, id, w, logs).totalMin
  const want = (q: Profile, id: 'easy' | 'long', w: number) => Math.min(baseMins(q, id, w), Math.max(id === 'long' ? 30 : 20, f5t(baseMins(q, id, w) * deloadRunFactor(q, w))))
  const ids = sessionsFor(base)
  const bal5: Profile = { ...base, days: [0, 1, 2, 3, 5] } // easy, intervals and long
  ok('deload v2: balanced intermediate in block 3 runs over 150 min, so -35%', buildRunMin(bal5, B3) >= 150 && deloadRunFactor(bal5, B3) === DELOAD.run, buildRunMin(bal5, B3))
  ok('deload v2: 4 days with 2 runs stays under 150 min, so -25%', buildRunMin(base, B3) < 150 && deloadRunFactor(base, B3) === DELOAD.runLow, buildRunMin(base, B3))
  ok('deload v2: easy and long = build minutes x 0.65, rounded down to 5', (['easy', 'long'] as const).filter((id) => ids.includes(id)).every((id) => mins(base, id, B3) === want(base, id, B3) && mins(base, id, B3) < baseMins(base, id, B3)), (['easy', 'long'] as const).map((id) => [mins(base, id, B3), baseMins(base, id, B3)]))
  const begSf: Profile = { ...base, experience: 'beginner', priority: 'strength' }
  ok('deload v2: under 150 min a week the cut is 25%, floors 20 and 30 min', buildRunMin(begSf, 4) < 150 && deloadRunFactor(begSf, 4) === DELOAD.runLow && sessionsFor(begSf).filter((id): id is 'easy' | 'long' => id === 'easy' || id === 'long').every((id) => mins(begSf, id, 4) === want(begSf, id, 4) && mins(begSf, id, 4) >= (id === 'long' ? 30 : 20)), [buildRunMin(begSf, 4), mins(begSf, 'easy', 4)])
  const mara: Profile = { ...base, days: [0, 1, 2, 3, 5], priority: 'run', race: { kind: 'marathon', date: dIso(B3 + 4, 6) } }
  ok('deload v2: marathon race block, the long run is cut from its real size', deloadWeek(mara, B3) && mins(mara, 'long', B3) === want(mara, 'long', B3) && baseMins(mara, 'long', B3) > 90, [mins(mara, 'long', B3), baseMins(mara, 'long', B3)])
  // Weekly run minutes 30 to 40% under the build week (no floor applies)
  const easyLong = (q: Profile, w: number) => weekPlan(q, w, undefined, []).filter((x) => x.id === 'easy' || x.id === 'long').reduce((a, x) => a + x.durationMin, 0)
  const cut = (q: Profile) => 1 - easyLong(q, B3) / easyLong(q, B3 - 1)
  ok('deload v2: easy and long run minutes 30 to 40% under the week before (balanced block 3, marathon block)', [bal5, mara].every((q) => cut(q) >= 0.3 && cut(q) <= 0.4), [cut(bal5), cut(mara)])
  // Planned deload intervals
  const iv = runPlan(base, 'intervals', B3)
  const reps = iv.steps.filter((x) => x.kind === 'run')
  ok('deload v2: intervals 400 m reps at 5 km pace (no +5%), zone 3, 4 to 8 reps, about half of week 4, never longer than the build week (19 Dec)', reps.every((x) => x.distanceM === 400 && x.pace === 300 && x.zone === 3) && reps.length >= 4 && reps.length <= Math.min(8, Math.max(4, Math.round((5 + 2) * 1000 / 2 / 400))) && iv.totalMin <= runPlan(base, 'intervals', B3 - 1).totalMin && runPlan(base, 'intervals', B3 - 1).type === 'intervals', [reps.length, iv.totalMin, runPlan(base, 'intervals', B3 - 1).totalMin])
  ok('deload v2: beginners get 4 reps', runPlan({ ...base, experience: 'beginner' }, 'intervals', B3).steps.filter((x) => x.kind === 'run').length === 4)
  // Early deload: easy only, strides, x0.6
  const ear: Profile = { ...base, deloads: [{ w: 12, why: '3 tired check-ins' }] }
  const eiv = runPlan(ear, 'intervals', 12)
  ok('deload v2: early deload, intervals become easy + 4 strides of 20 s', eiv.type === 'easy' && eiv.steps.filter((x) => x.label.startsWith('Stride')).length === 4 && eiv.steps.filter((x) => x.label.startsWith('Stride')).every((x) => x.durationSec === 20) && !eiv.steps.some((x) => x.label.startsWith('Rep')), eiv.steps.map((x) => x.label))
  ok('deload v2: early deload runs x 0.6', deloadRunFactor(ear, 12) === DELOAD.runEarly && (['easy', 'long'] as const).filter((id) => ids.includes(id)).every((id) => mins(ear, id, 12) === want(ear, id, 12)))
  ok('deload v2: week after an early deload, runs 10% under plan', (['easy', 'long'] as const).filter((id) => ids.includes(id)).every((id) => mins(ear, id, 13) === r5t(baseMins(ear, id, 13) * 0.9)) && runPlan(ear, 'easy', 13).notes!.some((n) => /early deload/.test(n.text)))
  const tuneLogs = [run(11, 5, 'intervals', 45, 8, 6), run(12, 5, 'intervals', 40, 6, 5)]
  ok('deload v2: deload-week intervals never tune the next ones', !runPlan(ear, 'intervals', 15, tuneLogs).notes!.some((n) => n.k === 'tune') && runPlan(base, 'intervals', 15, tuneLogs).notes!.some((n) => n.k === 'tune'))
  // Run-walk
  const wk: Profile = { ...base, runBase: false }
  const wr = (w: number) => runPlan(wk, 'easy', w).steps.filter((x) => x.kind === 'run').length
  ok('deload v2: run-walk, same stage, 25% fewer repeats (8 -> 6)', wr(3) === 8 && wr(4) === 6 && runPlan(wk, 'easy', 4).walk === 0, [wr(3), wr(4)])
  // Hybrid: one week for both modes
  ok('deload v2: lifting and running deload in the same week', weekPlan(base, B3, undefined, []).every((x) => x.deload))
  // Race: the taper wins
  const rc = (n: number): Profile => ({ ...base, priority: 'strength', race: { kind: 'half', date: dIso(B3 + n, 6) } }) // strength first: no maintenance, main lifts 4 sets
  ok('deload v2: calendar deload skipped at 1, 0 and -1 weeks to race, kept at 2', !deloadWeek(rc(1), B3) && !deloadWeek(rc(0), B3) && !deloadWeek(rc(-1), B3) && deloadWeek(rc(2), B3))
  const tw = weekPlan(rc(1), B3, undefined, [])
  const twL = tw.find((x) => x.id === 'lower')!
  ok('deload v2: taper week instead: taper notes, no deload note, sets cut once', tw.every((x) => !x.deload) && !tw.some((x) => x.notes?.some((n) => n.k === 'deload')) && twL.notes!.some((n) => n.k === 'taper') && twL.exercises[0].sets === 3, twL.exercises.map((e) => e.sets))
  ok('deload v2: no deload in the taper, race or after-race weeks of a race plan', Array.from({ length: 30 }, (_, w) => w).every((w) => { const t = weeksToRace(rc(4), w); return t == null || ![1, 0, -1].includes(t) || !deloadWeek(rc(4), w) }))
  // Copy
  const d2 = DECK6.find((t) => t.id === 'week_deload.2')!
  ok('deload v2: week_deload.2 says half the sets, true for both deloads', d2.body.startsWith('Half the sets this week') && !/80%/.test(d2.body), d2)
  ok('deload v2: no deload copy says 90% or 1 fewer set', !DECK6.filter((t) => t.situation === 'week_deload').some((t) => /90%|fewer set/.test(t.body + t.title)) && !/90%|fewer set/.test(GLOSSARY.find((t) => t.k === 'deload')!.def))
  const notes = [...weekPlan(base, B3, undefined, []), ...weekPlan(str, 4, undefined, []), ...weekPlan(ear, 12, undefined, [])].flatMap((x) => x.notes ?? []).filter((n) => n.k === 'deload').map((n) => n.text)
  ok('deload v2: notes say half the sets, same weights (planned) or at 80% (early), no em dash, sentences under 30 words', notes.length > 0 && notes.every((t) => !/90%|\u2014/.test(t) && t.split(/[.:] /).every((x) => x.split(' ').length < 30)) && notes.some((t) => /half the sets, same weights/i.test(t)) && notes.some((t) => t.includes('Half the sets, loads at 80%')), notes)
  ok('deload v2: strength-only notes never mention runs', weekPlan(str, 4, undefined, []).every((x) => !(x.notes ?? []).some((n) => /run/i.test(n.text))) && weekPlan({ ...str, deloads: [{ w: 12, why: 'x' }] }, 12, undefined, []).every((x) => !(x.notes ?? []).some((n) => /run/i.test(n.text))))
}

// v1.8 beta 6: "This week is different" (founder R4, engine/away.ts): 4 kinds, dates, back to normal after
{
  const X = W + 2 // a build week (block start), never a deload
  const fromX = dIso(X, 0), toX = dIso(X, 6)
  const per = (kind: 'off' | 'bodyweight' | 'gym' | 'short', o: Partial<Away> = {}, p: Profile = base): Profile => ({ ...p, away: [{ kind, from: fromX, to: toX, ...o }] })
  const plain = weekPlan(base, X, undefined, [])
  const exIds = (xs: PlannedSession[]) => xs.map((x) => `${x.id}@${x.day}:${x.exercises.map((e) => `${e.exId}x${e.sets}`).join(',')}:${x.run?.totalMin ?? ''}`).join('|')
  // (1) No training
  const off = weekPlan(per('off'), X, undefined, [])
  ok('away off: every session paused, none on a day', off.every((x) => x.day == null && x.away === 'off'), off.map((x) => [x.id, x.day, x.away]))
  ok('away off: paused why says nothing counts as missed', off.every((x) => /^Paused: no training .* Nothing counts as missed\.$/.test(x.why)), off.map((x) => x.why))
  ok('away off: nothing to reconcile, so nothing missed (Sunday)', reconcile(per('off'), X, 6, undefined, [], []) === null)
  ok('away off: the week line comes first and names the day back', weekFocus(per('off'), X, [])[0]?.startsWith('No training') && weekFocus(per('off'), X, [])[0].includes('picks up on'), weekFocus(per('off'), X, []))
  // Partial period: sessions move to free training days after it, else pause, never stacked
  const every: Profile = { ...base, days: [0, 1, 2, 3, 4, 5, 6] }
  const pe1 = weekPlan(every, X, undefined, [])
  const freeDay = [0, 1, 2, 3, 4, 5, 6].find((k) => !pe1.some((x) => x.day === k))
  const part = weekPlan({ ...every, away: [{ kind: 'off', from: fromX, to: dIso(X, 1) }] }, X, undefined, [])
  const daysP = part.filter((x) => x.day != null).map((x) => x.day!)
  ok('away off, Mon to Tue: no session on those days, none stacked', daysP.every((k) => k > 1) && new Set(daysP).size === daysP.length, part.map((x) => [x.id, x.day]))
  ok('away off, Mon to Tue: one session moves to the free day after, one pauses', freeDay != null && freeDay > 1 && daysP.includes(freeDay) && part.filter((x) => x.away === 'off' && x.day == null).length === 1, { freeDay, part: part.map((x) => [x.id, x.day, x.away]) })
  ok('away off: reconcile never moves a session onto a day off', (() => { const r = reconcile({ ...every, away: [{ kind: 'off', from: dIso(X, 3), to: dIso(X, 4) }] }, X, 2, undefined, [], []); return !r || Object.values(r.assign).every((d) => d == null || (d !== 3 && d !== 4)) })())
  // Auto return and the lighter first session back
  const back = weekPlan(per('off'), X + 1, undefined, [sq(X - 2, 3, 100, [8, 8, 8, 8])])
  const norm = weekPlan(base, X + 1, undefined, [sq(X - 2, 3, 100, [8, 8, 8, 8])])
  const first = back.filter((x) => x.day != null).sort((a, b) => a.day! - b.day!)[0]
  ok('away: the week after, no session is away and every day holds', back.every((x) => !x.away) && back.filter((x) => x.day != null).length === norm.filter((x) => x.day != null).length)
  ok('away off: first session back is lighter, with its note', first.notes!.some((n) => n.k === 'return' && n.text.startsWith('First session back after 7 days off') || n.k === 'return' && n.text.startsWith('First run back after 7 days off')), first.notes)
  if (first.kind === 'strength') {
    const nf = norm.find((x) => x.id === first.id)!
    ok('away off: first session back, 1 fewer set and loads at 90%', first.exercises.every((e, i) => e.sets === Math.max(2, nf.exercises[i].sets - 1) && e.ret?.factor === 0.9), first.exercises.map((e) => [e.sets, e.ret?.factor]))
    const sg = suggest(per('off'), [sq(X - 2, 3, 100, [8, 8, 8, 8])], np(first.exercises)[0], X + 1)
    ok('away off: first squat back at 90 kg (90% of 100)', sg.weight === 90, sg)
  }
  ok('away off: only the first session back is lighter', back.filter((x) => x.notes?.some((n) => n.k === 'return')).length === 1)
  const after = [sq(X - 2, 3, 100, [8, 8, 8, 8]), { ...sq(X + 1, 0, 90, [8, 8, 8]), key: `${X + 1}:lower` }]
  ok('away off: once a session is logged after the period, the plan is back to normal', !weekPlan(per('off'), X + 1, undefined, after).some((x) => x.notes?.some((n) => n.k === 'return')))
  ok('away off: 2 weeks later, back to the usual plan', exIds(weekPlan(per('off'), X + 3, undefined, [])) === exIds(weekPlan(base, X + 3, undefined, [])))
  // (2) Bodyweight only
  const bw = weekPlan(per('bodyweight'), X, undefined, [])
  ok('away bodyweight: every lift is a bodyweight move, main lifts included', bw.filter((x) => x.kind === 'strength').every((x) => x.setup === 'bodyweight' && x.away === 'bodyweight' && x.exercises.length >= 2 && x.exercises.every((e) => exAvailable(exById(e.exId), SETUP_EQ.bodyweight))), bw.map((x) => x.exercises.map((e) => e.exId)))
  ok('away bodyweight: runs kept as planned', bw.filter((x) => x.kind === 'run').every((x) => x.run!.totalMin === plain.find((y) => y.id === x.id)!.run!.totalMin && x.day === plain.find((y) => y.id === x.id)!.day))
  ok('away bodyweight: a note names the period', bw.filter((x) => x.kind === 'strength').every((x) => x.notes!.some((n) => n.k === 'travel' && n.text.startsWith('Bodyweight only until'))))
  ok('away bodyweight: other setups never pick the new bodyweight moves', ['gym', 'home', 'dumbbells'].every((st) => Array.from({ length: 10 }, (_, w) => w).every((w) => weekPlan({ ...base, setup: st as Profile['setup'] }, w, undefined, []).every((x) => x.exercises.every((e) => !['air-squat', 'single-leg-rdl', 'pike-push-up', 'door-row', 'prone-pull'].includes(e.exId))))))
  // (3) Another gym
  const db = weekPlan(per('gym', { setup: 'dumbbells' }), X, undefined, [])
  ok('away gym, dumbbells only: moves fit that kit', db.filter((x) => x.kind === 'strength').every((x) => x.setup === 'dumbbells' && x.away === 'gym' && x.exercises.every((e) => exAvailable(exById(e.exId), SETUP_EQ.dumbbells))), db.map((x) => x.exercises.map((e) => e.exId)))
  ok('away gym: note says moves picked for dumbbells only', db.filter((x) => x.kind === 'strength').every((x) => x.notes!.some((n) => n.text.startsWith('Another gym until') && n.text.includes('dumbbells only'))))
  const same = weekPlan(per('gym', { setup: 'gym' }), X, undefined, [])
  ok('away gym, same kit as home: same moves, still flagged away', exIds(same) === exIds(plain) && same.filter((x) => x.day != null).every((x) => x.away === 'gym'))
  ok('away gym: back to the usual moves after', exIds(weekPlan(per('gym', { setup: 'dumbbells' }), X + 1, undefined, [])) === exIds(weekPlan(base, X + 1, undefined, [])))
  // "Not in my gym" during the period holds for the period only
  const dbP = per('gym', { setup: 'dumbbells' })
  // The press of Full body A (balanced 4 days runs 2 full bodies since Dec 13, 2026)
  const up = db.find((x) => x.id === 'full_a')
  const ix = up ? up.exercises.findIndex((e) => /bench|press/.test(e.exId)) : -1
  if (up && ix >= 0) {
    const slot = up.exercises[ix].slot, from = up.exercises[ix].exId
    const gone: Profile = { ...dbP, away: awayGonePatch(dbP, fromX, { exId: from, slot, to: 'push-up', date: fromX }) }
    const inP = weekPlan(gone, X, undefined, []).find((x) => x.id === 'full_a')!
    const outP = weekPlan(gone, X + 1, undefined, []).find((x) => x.id === 'full_a')!
    ok('away: "Not in my gym" holds in the period', inP.exercises[ix].exId === 'push-up', inP.exercises.map((e) => e.exId))
    ok('away: "Not in my gym" leaves the home plan alone', outP.exercises[ix].exId === plain.find((x) => x.id === 'full_a')!.exercises[ix].exId && !gone.notInGym?.length && !Object.keys(gone.swaps).length)
  } else ok('away gym: the test plan has a press in Full body A', false, db.map((x) => x.id))
  // (4) Less time
  const sh = weekPlan(per('short'), X, undefined, [])
  ok('away short: 3 moves at most, main lift kept, shorter', sh.filter((x) => x.kind === 'strength').every((x) => { const pl = plain.find((y) => y.id === x.id)!; return x.exercises.length <= 3 && x.exercises.some((e) => e.main) && x.durationMin <= pl.durationMin && x.exercises.length < pl.exercises.length }), sh.map((x) => [x.id, x.exercises.length, x.durationMin]))
  ok('away short: runs kept', sh.filter((x) => x.kind === 'run').every((x) => x.run!.totalMin === plain.find((y) => y.id === x.id)!.run!.totalMin))
  ok('away short: the note counts the moves dropped', sh.filter((x) => x.kind === 'strength').every((x) => x.notes!.some((n) => /^Less time until .*: main lift kept, \d extra moves? dropped\./.test(n.text))))
  // Deload and taper still apply
  const Dl = W + 1 // deload week
  const dbw = weekPlan({ ...base, away: [{ kind: 'bodyweight', from: dIso(Dl, 0), to: dIso(Dl, 6) }] }, Dl, undefined, [])
  ok('away bodyweight in a deload week: deload sets and bodyweight moves', deloadWeek(base, Dl) && dbw.filter((x) => x.kind === 'strength').every((x) => x.deload && x.setup === 'bodyweight' && x.exercises.every((e) => e.sets <= 2)), dbw.map((x) => x.exercises.map((e) => e.sets)))
  ok('away off in a deload week: paused, first session back not lighter twice', weekPlan({ ...base, away: [{ kind: 'off', from: dIso(Dl, 0), to: dIso(Dl, 2) }] }, Dl, undefined, []).every((x) => !x.notes?.some((n) => n.k === 'return')))
  // Dates
  ok('away: "This week" runs today to Sunday', thisWeek('2026-12-09').from === '2026-12-09' && thisWeek('2026-12-09').to === '2026-12-13' && thisWeek('2026-12-13').to === '2026-12-13')
  ok('away: dates from today on, 28 days at most', validAway({ from: '2026-12-07', to: '2027-01-03' }, '2026-12-07') && !validAway({ from: '2026-12-07', to: '2027-01-04' }, '2026-12-07') && !validAway({ from: '2026-12-06', to: '2026-12-08' }, '2026-12-07') && !validAway({ from: '2026-12-09', to: '2026-12-08' }, '2026-12-07'))
  const hist: Profile = { ...base, away: [{ kind: 'off', from: '2026-11-02', to: '2026-11-08' }, { kind: 'short', from: '2026-12-07', to: '2026-12-13' }] }
  const re = withAway(hist, { kind: 'bodyweight', from: '2026-12-09', to: '2026-12-20' }, '2026-12-07')
  ok('away: a new period replaces the one to come, past ones stay', re.length === 2 && re[0].kind === 'off' && re[1].kind === 'bodyweight', re)
  const mid = withAway({ ...base, away: [{ kind: 'off', from: '2026-12-07', to: '2026-12-13' }] }, { kind: 'short', from: '2026-12-09', to: '2026-12-13' }, '2026-12-09')
  ok('away: changing a running period keeps its past days (ends yesterday)', mid.length === 2 && mid[0].kind === 'off' && mid[0].to === '2026-12-08' && awayOn({ away: mid }, '2026-12-07')?.kind === 'off' && awayOn({ away: mid }, '2026-12-10')?.kind === 'short', mid)
  const ended = endAway(hist, '2026-12-10')
  ok('away: back to normal now ends it yesterday', ended?.length === 2 && ended[1].to === '2026-12-09' && awayOn({ away: ended }, '2026-12-10') === null)
  ok('away: a period to come is cancelled outright', endAway(hist, '2026-12-05')?.length === 1)
  ok('away: currentAway finds the period covering today or the next one', currentAway(hist, '2026-12-05')?.kind === 'short' && currentAway(hist, '2026-12-14') === null)
  // Old saves: no away field, the old travel week override still reads
  ok('away: an old save without periods plans as before', exIds(weekPlan({ ...base, away: undefined }, X, undefined, [])) === exIds(plain))
  ok('away: an old travel week (week override) still gives dumbbell moves', weekPlan(base, X, { assign: {}, note: '', seen: true, setup: 'dumbbells' }, []).filter((x) => x.kind === 'strength').every((x) => x.exercises.every((e) => exAvailable(exById(e.exId), SETUP_EQ.dumbbells))))
  // Copy: no em dash, sentences under 30 words, strength-only never reads about runs
  const strOnly: Profile = { ...base, mode: 'strength', days: [0, 2, 4] }
  const lines = [...(['off', 'bodyweight', 'gym', 'short'] as const).flatMap((k) => [...weekFocus(per(k, { setup: 'home' }), X, []), ...weekPlan(per(k, { setup: 'home' }), X, undefined, []).flatMap((x) => [x.why, ...(x.notes ?? []).map((n) => n.text)])]), ...back.flatMap((x) => (x.notes ?? []).map((n) => n.text))]
  ok('away copy: no em dash, sentences under 30 words', lines.every((t) => !t.includes('—') && t.split(/[.:] /).every((x) => x.split(' ').length < 30)), lines.filter((t) => t.includes('—')))
  ok('away copy: strength-only week lines never mention runs', (['off', 'bodyweight', 'gym', 'short'] as const).every((k) => !weekFocus(per(k, { setup: 'home' }, strOnly), X, []).some((t) => /run/i.test(t))))
}

// ---------- Edit a session or the program (v1.8 beta 6, founder R2, engine/edits.ts) ----------
{
  const X = W // a build week (W + 1 is the deload)
  const T0 = dIso(X, 0)
  const ids = (xs: PlannedSession[], id: string) => xs.find((x) => x.id === id)!.exercises.map((e) => e.exId)
  const sessOf = (p: Profile, weeks: Record<number, import('../src/engine/types').WeekOverride>, w: number, id: string, logs: Log[] = []) => weekPlan(p, w, weeks[w], logs).find((x) => x.id === id)!
  const base = baseLU // edits on Lower and Upper sessions
  const plainX = weekPlan(base, X, undefined, [])
  const lower = plainX.find((x) => x.id === 'lower')!
  const hinge = lower.exercises[1]
  const alt = rankAlternatives(exById(hinge.exId), 'gym', { exclude: lower.exercises.map((e) => e.exId) })[0].id
  const run1 = (p: Profile, weeks: Record<number, import('../src/engine/types').WeekOverride>, ch: EditChange, scope: EditScope, w = X, id = 'lower', logs: Log[] = []) => {
    const x = editPatch(p, weeks, logs, sessOf(p, weeks, w, id, logs), ch, scope, T0)
    return patched(p, weeks, w, x)
  }
  // Swap: just this session, all next ones
  const once = run1(base, {}, { k: 'swap', slot: hinge.slot, to: alt }, 'once')
  ok('edit swap once: this session takes the new move', ids(weekPlan(once.p, X, once.weeks[X], []), 'lower')[1] === alt, ids(weekPlan(once.p, X, once.weeks[X], []), 'lower'))
  ok('edit swap once: next weeks keep the coach move', [X + 2, X + 5].every((w) => ids(weekPlan(once.p, w, once.weeks[w], []), 'lower').join() === ids(weekPlan(base, w, undefined, []), 'lower').join()) && !once.p.edits)
  ok('edit swap once: stored on the week, the session reads as edited', !!once.weeks[X].edits?.lower && weekPlan(once.p, X, once.weeks[X], []).find((x) => x.id === 'lower')!.edited === true)
  const all = run1(base, {}, { k: 'swap', slot: hinge.slot, to: alt }, 'all')
  ok('edit swap all: this week and the next ones', [X, X + 2, X + 6].every((w) => ids(weekPlan(all.p, w, all.weeks[w], []), 'lower')[1] === alt) && all.p.edits?.lower?.from === X)
  ok('edit swap all: weeks before it keep the coach move', ids(weekPlan(all.p, X - 1, undefined, []), 'lower')[1] !== alt)
  ok('edit swap all: Profile.swaps untouched', JSON.stringify(all.p.swaps) === '{}')
  // Remove: a non-main move goes, a main lift never
  const off = run1(base, {}, { k: 'off', slot: lower.exercises[2].slot }, 'all')
  const offX = weekPlan(off.p, X + 2, undefined, []).find((x) => x.id === 'lower')!
  ok('edit remove all: the move leaves every next session, the session is shorter', offX.exercises.length === lower.exercises.length - 1 && !offX.exercises.some((e) => e.slot === lower.exercises[2].slot) && offX.durationMin <= lower.durationMin)
  const offMain = run1(base, {}, { k: 'off', slot: lower.exercises[0].slot }, 'once')
  ok('edit remove: a main lift is never removed', weekPlan(offMain.p, X, offMain.weeks[X], []).find((x) => x.id === 'lower')!.exercises[0].main)
  // Sets, reps, load: the deload and the taper still apply on what she chose
  const main = lower.exercises[0]
  const dose = run1(base, {}, { k: 'dose', slot: main.slot, sets: 5, reps: [5, 6], load: 90 }, 'all')
  const dX = sessOf(dose.p, dose.weeks, X, 'lower').exercises[0]
  ok('edit dose all: her sets and reps this week', dX.sets === 5 && dX.repMin === 5 && dX.repMax === 6 && dX.load === 90, dX)
  const sgX = suggest(dose.p, [], dX, X)
  ok('edit dose: her load leads, the why line says so', sgX.weight === 90 && /Your pick: 90 kg/.test(sgX.why), sgX)
  const dD = sessOf(dose.p, dose.weeks, X + 1, 'lower').exercises[0]
  ok('edit dose + deload: half her sets', deloadWeek(base, X + 1) && dD.deload === true && dD.sets === 3, dD)
  const sgD = suggest(dose.p, [], dD, X + 1)
  ok('edit dose + planned deload: her pick stays, deload tag (Dec 18, 2026)', sgD.tag === 'deload' && sgD.weight === 90, sgD)
  const sgE = suggest(dose.p, [], { ...dD, deloadEarly: true }, X + 1)
  ok('edit dose + early deload: load 80% of her pick, deload tag', sgE.tag === 'deload' && sgE.weight! < 90 && sgE.weight! >= 70, sgE)
  const logged: Log[] = [sq(X, 0, 90, [6, 6, 6, 6, 6], 7)]
  const afterLog = sessOf(dose.p, dose.weeks, X + 2, 'lower', logged).exercises[0]
  ok('edit dose: once she logs the move, progression takes over from her log', afterLog.load == null && suggest(dose.p, logged, afterLog, X + 2).weight! >= 90 && !/Your pick/.test(suggest(dose.p, logged, afterLog, X + 2).why), suggest(dose.p, logged, afterLog, X + 2))
  ok('edit dose: progression ignores nothing she logged (90 kg x 6 at RPE 7 earns the next step)', suggest(dose.p, logged, { ...afterLog, repMin: 5, repMax: 6 }, X + 2).tag === 'up')
  // Taper: race next week takes 1 set off her sets too
  const raceP: Profile = { ...base, race: { kind: '10k', date: dIso(X + 1, 6) } }
  const tp = run1(raceP, {}, { k: 'dose', slot: main.slot, sets: 6, reps: [6, 8], load: null }, 'all')
  const coachT = sessOf(raceP, {}, X, 'lower').exercises[0].sets
  const mineT = sessOf(tp.p, tp.weeks, X, 'lower').exercises[0].sets
  ok('edit + taper: race next week trims her sets the same share', weeksToRace(raceP, X) === 1 && mineT === editSets(coachT, 6, nominalSets(raceP, X, true)) && mineT < 6 && mineT > coachT, { coachT, mineT })
  ok('edit + taper: the taper note stays', sessOf(tp.p, tp.weeks, X, 'lower').notes!.some((n) => n.k === 'taper'))
  // Add a move
  const addEx = addOptions(base, lower).flatMap((g) => g.moves)[0]
  const add = run1(base, {}, { k: 'add', move: addedDose(addEx) }, 'all')
  const aX = sessOf(add.p, add.weeks, X + 2, 'lower')
  ok('edit add all: the move joins every next session at the end, 3 sets', aX.exercises[aX.exercises.length - 1].exId === addEx.id && aX.exercises[aX.exercises.length - 1].sets === 3 && aX.durationMin >= lower.durationMin)
  const aD = sessOf(add.p, add.weeks, X + 1, 'lower')
  ok('edit add + deload: her added move leaves the deload week like the accessories, back after it', !aD.exercises.some((e) => e.exId === addEx.id) && sessOf(add.p, add.weeks, X + 2, 'lower').exercises.some((e) => e.exId === addEx.id))
  ok('edit sets: never under 2 in a deload (her 2 of 4 stays 2), her own 1 stays 1', editSets(2, 2, 4) === 2 && editSets(1, 1, 3) === 1 && editSets(2, 5, 4) === 3)
  // Only the fields she touched: a sets-only change leaves the coach's reps and load
  const setsOnly = run1(base, {}, { k: 'dose', slot: main.slot, sets: 5 }, 'all')
  const so = setsOnly.p.edits!.lower!.moves![main.slot]
  ok('edit dose: a sets-only change stores sets only (no reps, no load)', so.sets === 5 && so.reps == null && so.load == null, so)
  const soX = sessOf(setsOnly.p, setsOnly.weeks, X + 2, 'lower').exercises[0]
  const coachX2 = sessOf(base, {}, X + 2, 'lower').exercises[0]
  ok('edit dose: sets-only keeps the coach reps in later weeks', soX.repMin === coachX2.repMin && soX.repMax === coachX2.repMax && soX.load == null)
  // Her pick survives a deload-week log: progression ignores deload sets, so the pick still leads after it
  const pick = run1(base, {}, { k: 'dose', slot: main.slot, load: 110 }, 'all')
  const dlLog: Log[] = [sq(X + 1, 0, 88, [6, 6], 6)]
  const afterDl = sessOf(pick.p, pick.weeks, X + 2, 'lower', dlLog).exercises[0]
  ok('edit load: a deload-week log keeps her pick leading the next build week', afterDl.load === 110 && suggest(pick.p, dlLog, afterDl, X + 2).weight === 110, { load: afterDl.load, sg: suggest(pick.p, dlLog, afterDl, X + 2) })
  ok('edit add: options never repeat a move in the session or one her kit lacks', addOptions(base, lower).flatMap((g) => g.moves).every((e) => !lower.exercises.some((x) => x.exId === e.id) && exAvailable(e, SETUP_EQ.gym)))
  const addOnce = run1(base, {}, { k: 'add', move: addedDose(addEx) }, 'once')
  ok('edit add once: this session only', sessOf(addOnce.p, addOnce.weeks, X, 'lower').exercises.some((e) => e.exId === addEx.id) && !sessOf(addOnce.p, addOnce.weeks, X + 2, 'lower').exercises.some((e) => e.exId === addEx.id))
  const addOff = run1(addOnce.p, addOnce.weeks, { k: 'off', slot: 'lower.w0' }, 'all')
  ok('edit: a move added just this session stays a this-session change', !addOff.p.edits && !sessOf(addOff.p, addOff.weeks, X, 'lower').exercises.some((e) => e.exId === addEx.id))
  // Move to another day
  const plainDays = Object.fromEntries(plainX.map((x) => [x.id, x.day]))
  const free = [0, 1, 2, 3, 4, 5, 6].find((d) => !plainX.some((x) => x.day === d))!
  const mvOnce = run1(base, {}, { k: 'day', to: free, stack: false }, 'once')
  ok('edit move once: this week only', sessOf(mvOnce.p, mvOnce.weeks, X, 'lower').day === free && weekPlan(mvOnce.p, X + 2, undefined, []).find((x) => x.id === 'lower')!.day === plainDays.lower)
  const busy = plainX.find((x) => x.id !== 'lower' && x.day != null)!
  const mvAll = run1(base, {}, { k: 'day', to: busy.day!, stack: false }, 'all')
  ok('edit move all onto a busy day: the 2 sessions trade days, this week and next', [X, X + 2].every((w) => { const pl = weekPlan(mvAll.p, w, mvAll.weeks[w], []); return pl.find((x) => x.id === 'lower')!.day === busy.day && pl.find((x) => x.id === busy.id)!.day === plainDays.lower }))
  const mvStack = run1(base, {}, { k: 'day', to: busy.day!, stack: true }, 'all')
  ok('edit move all, keep both: 2 sessions that day', [X, X + 2].every((w) => weekPlan(mvStack.p, w, mvStack.weeks[w], []).filter((x) => x.day === busy.day).length === 2))
  ok('edit move: the warning names 2 sessions in a day', /^2 sessions on /.test(editWarning({ p: base, weeks: {} }, mvStack, X, []) ?? ''), editWarning({ p: base, weeks: {} }, mvStack, X, []))
  // Heavy week: legs 2 days in a row warns once, the coach's own week never
  const legDays = plainX.filter((x) => x.kind === 'strength' && x.id !== 'lower' && /lower|full/.test(x.id) && x.day != null)
  const nextToLeg = (() => { for (let d = 0; d < 7; d++) if (!plainX.some((x) => x.day === d && x.id !== 'lower')) { const prev = plainX.find((x) => x.day === (d + 6) % 7); const nxt = plainX.find((x) => x.day === (d + 1) % 7); if ((prev && /lower|full/.test(prev.id) && prev.id !== 'lower') || (nxt && /lower|full/.test(nxt.id) && nxt.id !== 'lower')) return d } return null })()
  const legsP: Profile = { ...base, mode: 'strength', days: [0, 2, 4, 5] }
  const lp = weekPlan(legsP, X, undefined, [])
  const lb = lp.find((x) => x.id === 'lower_b')!, la = lp.find((x) => x.id === 'lower')!
  const after = (() => { const x = editPatch(legsP, {}, [], la, { k: 'day', to: (lb.day! + 1) % 7, stack: false }, 'once', T0); return patched(legsP, {}, X, x) })()
  const warn = editWarning({ p: legsP, weeks: {} }, after, X, [])
  ok('edit warning: legs 2 days in a row, one line', !!warn && /legs 2 days in a row/.test(warn) && !warn.includes('—'), { warn, legDays: legDays.length, nextToLeg })
  ok('edit warning: a swap that changes nothing heavy says nothing', editWarning({ p: base, weeks: {} }, all, X, []) === null)
  const heavy = run1(base, {}, { k: 'dose', slot: main.slot, sets: 8, reps: [6, 8], load: null }, 'once')
  const heavy2a = run1(heavy.p, heavy.weeks, { k: 'dose', slot: lower.exercises[1].slot, sets: 8, reps: [8, 10], load: null }, 'once')
  const heavy2 = run1(heavy2a.p, heavy2a.weeks, { k: 'dose', slot: lower.exercises[2].slot, sets: 8, reps: [8, 10], load: null }, 'once')
  ok('edit warning: 25% more lifting sets in the week', /lifting sets this week, \d+% more than the coach’s plan/.test(editWarning({ p: base, weeks: {} }, heavy2, X, []) ?? ''), editWarning({ p: base, weeks: {} }, heavy2, X, []))
  // Reset
  const rs1 = run1(dose.p, dose.weeks, { k: 'reset' }, 'all')
  ok('edit reset all: back to the coach plan', !rs1.p.edits && sessOf(rs1.p, rs1.weeks, X + 2, 'lower').exercises[0].sets === main.sets && !sessOf(rs1.p, rs1.weeks, X, 'lower').edited)
  const rs2 = run1(once.p, once.weeks, { k: 'reset' }, 'once')
  ok('edit reset once: the week edit goes', !rs2.weeks[X].edits && ids(weekPlan(rs2.p, X, rs2.weeks[X], []), 'lower')[1] === hinge.exId)
  ok('edit all over once: the new rule shows this week', (() => { const r = run1(once.p, once.weeks, { k: 'swap', slot: hinge.slot, to: lower.exercises[1].exId === alt ? hinge.exId : rankAlternatives(exById(hinge.exId), 'gym', { exclude: [...lower.exercises.map((e) => e.exId), alt] })[0].id }, 'all'); return ids(weekPlan(r.p, X, r.weeks[X], []), 'lower')[1] === r.p.edits!.lower!.moves![hinge.slot].exId })())
  // Another week's override (reconcile) keeps her edits; old saves load
  const ovE = once.weeks[X]
  const rc = reconcile(once.p, X, 6, ovE, [], [])
  ok('edit: the missed-session rework keeps her edits', !rc || !!rc.edits?.lower)
  ok('edit: an old save (no edits fields) plans as before', JSON.stringify(weekPlan({ ...base, edits: undefined }, X, { assign: {}, note: '', seen: true }, [])) === JSON.stringify(weekPlan(base, X, { assign: {}, note: '', seen: true }, [])) && editOf(base, X, undefined, 'lower') === null)
  ok('edit: no change, no edited flag', plainX.every((x) => !x.edited && x.exercises.every((e) => !e.edited)))
  // Copy
  const chs: EditChange[] = [{ k: 'swap', slot: hinge.slot, to: alt }, { k: 'off', slot: hinge.slot }, { k: 'add', move: addedDose(addEx) }, { k: 'dose', slot: main.slot, sets: 5, reps: [5, 6], load: 90 }, { k: 'day', to: 2, stack: false }, { k: 'reset' }]
  const cl = [...chs.map((c) => changeLine(lower, c)), warn ?? '', sgX.why, sgD.why]
  ok('edit copy: no em dash, sentences under 30 words', cl.every((t) => !t.includes('—') && t.split(/[.:] /).every((x) => x.split(' ').length < 30)), cl)
}

// ---------- Imperial pass: lifting loads in lb (engine/units.ts, progress.ts on her lb grid) ----------
import { IMPERIAL, METRIC, LB_PER_KG, fmtMax, loadIn, loadFrom, lbToKgExact, fmtLoad, platesFor, gridOf, lbStepOf, systemOf, fmtVolume, fmtDist, fmtPaceU } from '../src/engine/units'
import { startWeight as startW, deloadLoad as dlLoad, addedText as addTxt } from '../src/engine/progress'
import { fmtValue as mFmt, fmtDelta as mDelta } from '../src/engine/metrics'
{
  // Conversions: every lb load from 2.5 to 1100 on a 2.5 step reads back the same after kg storage
  ok('lb loads: every 2.5 lb step from 2.5 to 1100 reads back the same after kg storage', Array.from({ length: 440 }, (_, i) => 2.5 * (i + 1)).every((lb) => loadIn(lbToKgExact(lb), 'lb') === lb))
  ok('lb loads: 225 lb is stored as exact kg (102.06), shows "225 lb"', Math.abs(loadFrom(225, 'lb') - 225 / LB_PER_KG) < 1e-12 && fmtLoad(loadFrom(225, 'lb'), 'lb') === '225 lb')
  ok('kg loads: unchanged (loadIn kg to 0.01, fmtLoad 1 decimal)', loadIn(102.5, 'kg') === 102.5 && fmtLoad(102.5, 'kg') === '102.5 kg' && loadFrom(100, 'kg') === 100)
  ok('lb steps from the kg step: 5 kg -> 10 lb, 2.5 -> 5, dumbbells 2 -> 5, 1 -> 2.5, leg press 10 -> 20', lbStepOf(5) === 10 && lbStepOf(2.5) === 5 && lbStepOf(2) === 5 && lbStepOf(1) === 2.5 && lbStepOf(10) === 20)
  // Plate math in lb: 45 lb bar, plates 45/35/25/10/5/2.5 each side
  const pl = (lb: number) => platesFor(loadFrom(lb, 'lb'), 'lb')
  ok('plates lb: 225 = 45 bar + 2 x 45 each side', JSON.stringify(pl(225)?.side) === '[45,45]' && pl(225)?.short === 0 && pl(225)?.bar === 45)
  ok('plates lb: 135 = one 45 each side, 315 = three, 185 = 45 + 25 each side', JSON.stringify(pl(135)?.side) === '[45]' && JSON.stringify(pl(315)?.side) === '[45,45,45]' && JSON.stringify(pl(185)?.side) === '[45,25]')
  ok('plates lb: 230 = 45 + 45 + 2.5 each side, 45 lb = empty bar (null)', JSON.stringify(pl(230)?.side) === '[45,45,2.5]' && pl(45) === null)
  ok('plates lb: 237.5 is 2.5 short (no 1.25 lb plate)', pl(237.5)?.short === 2.5, pl(237.5))
  ok('plates kg: unchanged, 100 kg = 25 + 15 each side on the 20 kg bar', JSON.stringify(platesFor(100, 'kg')?.side) === '[25,15]' && platesFor(100, 'kg')?.bar === 20)
  // Rounding grid
  const gSq = gridOf(exById('back-squat'), 'lb'), gB = gridOf(exById('bench'), 'lb'), gDb = gridOf(exById('db-bench'), 'lb')
  ok('lb rounding: real plates, 5 lb on squat, bench and dumbbells (2.5 lb on small moves); squat steps 10 lb', loadIn(gSq.round(loadFrom(223, 'lb')), 'lb') === 225 && gSq.step === 10 && loadIn(gridOf(exById('db-curl'), 'lb').round(loadFrom(13, 'lb')), 'lb') === 12.5 && loadIn(gB.round(loadFrom(223, 'lb')), 'lb') === 225 && loadIn(gDb.round(loadFrom(52, 'lb')), 'lb') === 50)
  ok('lb grid: a kg load from before the switch lands on the lb grid (100 kg + 10 lb = 230 lb)', loadIn(gSq.add(100), 'lb') === 230 && gSq.stepText === '+10 lb' && gB.stepText === '+5 lb')
  ok('kg grid: unchanged math (+5 kg, round to 2.5)', gridOf(exById('back-squat'), 'kg').add(100) === 105 && gridOf(exById('bench'), 'kg').round(71) === 70)
  // Light start in lb
  ok('light start lb: 45 lb bar, 95 lb deadlift, 90 lb leg press, 15 lb dumbbells, 20 lb goblet', loadIn(startW(exById('back-squat'), 'lb'), 'lb') === 45 && loadIn(startW(exById('deadlift'), 'lb'), 'lb') === 95 && loadIn(startW(exById('leg-press'), 'lb'), 'lb') === 90 && loadIn(startW(exById('db-bench'), 'lb'), 'lb') === 15 && loadIn(startW(exById('goblet-squat'), 'lb'), 'lb') === 20)
  ok('light start kg: unchanged (20 kg bar, 40 kg deadlift)', startW(exById('back-squat')) === 20 && startW(exById('deadlift')) === 40)
  ok('deload lb: 80% of 225 lb on the 10 lb squat grid = 180 lb, never under the 45 lb bar', loadIn(dlLoad(exById('back-squat'), loadFrom(225, 'lb'), 'lb'), 'lb') === 180 && loadIn(dlLoad(exById('back-squat'), loadFrom(50, 'lb'), 'lb'), 'lb') === 45)

  // The engine for an imperial member: start, progression, warm-up, copy, all in lb; no drift over sessions
  const F = 12
  const imp: Profile = { ...base, baselines: {}, units: { ...IMPERIAL }, maxes: { 'back-squat': { w: loadFrom(225, 'lb'), r: 5, date: dIso(F, 0) } } }
  const x = pe(imp, F, [])
  const sg = suggest(imp, [], x, F)
  const lbOf = (w: number | null) => (w == null ? NaN : loadIn(w, 'lb'))
  ok('imperial start: 225 lb x 5 on the squat starts on real plates (5 lb), the why line in lb', sg.tag === 'start' && lbOf(sg.weight) % 5 === 0 && sg.why.includes('225 lb × 5') && sg.why.includes(`${lbOf(sg.weight)} lb`) && !/kg/.test(sg.why), sg)
  const ramp = warmupOf([x], 0, sg.weight, sg.reps, gridOf(exById(x.exId), 'lb'))
  ok('imperial warm-up: ramp sets on real plates (5 lb), the empty 45 lb bar at least', ramp.length > 1 && ramp.every((u) => lbOf(u.w) % 5 === 0 && lbOf(u.w) >= 45), ramp)
  // She logs exactly what the coach set, hits the top of the range at RPE 8: +10 lb each time, exact, 6 sessions in a row
  let logs: Log[] = [], w = sg.weight!, lastLogged = w, drift = false, seen: number[] = []
  const wks = Array.from({ length: 12 }, (_, i) => F + i).filter((k) => !deloadWeek(imp, k)).slice(0, 6) // deload-week sets never drive progression
  for (const wk of wks) {
    logs = [...logs, sq(wk, 0, w, [x.repMax, x.repMax, x.repMax, x.repMax], 8)]
    lastLogged = w
    const next = suggest(imp, logs, { ...pe(imp, F, logs), repMin: x.repMin, repMax: x.repMax }, F)
    if (next.tag !== 'up' || Math.abs(lbOf(next.weight) - (lbOf(w) + 10)) > 1e-9 || loadIn(next.weight!, 'lb') !== Math.round(next.weight! * LB_PER_KG)) drift = true
    seen.push(lbOf(next.weight)); w = next.weight!
  }
  ok('imperial progression: a logged lb load comes back +10 lb exactly, 6 sessions in a row, no drift', !drift && seen.every((v, i) => i === 0 || v - seen[i - 1] === 10), seen)
  const up = suggest(imp, logs, { ...pe(imp, F, logs), repMin: x.repMin, repMax: x.repMax }, F)
  ok('imperial "up" copy: "+10 lb: you hit ... at N lb", no kg', up.why.startsWith('+10 lb: you hit') && !/kg/.test(up.why), up.why)
  // The same history read in kg: the kg member keeps her kg rules (exact kg of a lb load still progresses +5 kg)
  const kgView = suggest({ ...imp, units: { ...METRIC } }, logs, { ...pe(imp, F, logs), repMin: x.repMin, repMax: x.repMax }, F)
  ok('switching back to kg: the same logs progress about +5 kg, snapped onto the 2.5 kg plates', kgView.tag === 'up' && Math.abs(kgView.weight! / 2.5 - Math.round(kgView.weight! / 2.5)) < 1e-9 && Math.abs(kgView.weight! - (lastLogged + 5)) <= 2.5 && kgView.why.startsWith('+5 kg'), kgView)
  // A hold after a unit switch shows the same load on her plates (kg history read in lb, lb history read in kg)
  const kgHist: Log[] = [sq(wks[0], 0, 100, [x.repMax, x.repMax, x.repMax, x.repMax], 9.5)]
  const holdLb = suggest(imp, kgHist, { ...pe(imp, F, kgHist), repMin: x.repMin, repMax: x.repMax }, F)
  ok('unit switch kg -> lb: a "same weight" hold on 100 kg shows 220 lb (real plates), not 220.5', holdLb.tag === 'hold' && lbOf(holdLb.weight) % 5 === 0 && holdLb.why.includes('220 lb') && !/kg/.test(holdLb.why), holdLb)
  const lbHist: Log[] = [sq(wks[0], 0, loadFrom(225, 'lb'), [x.repMax, x.repMax, x.repMax, x.repMax], 9.5)]
  const holdKg = suggest({ ...imp, units: { ...METRIC } }, lbHist, { ...pe(imp, F, lbHist), repMin: x.repMin, repMax: x.repMax }, F)
  ok('unit switch lb -> kg: a "same weight" hold on 225 lb shows 102.5 kg on the kg plates', holdKg.tag === 'hold' && holdKg.weight === 102.5 && holdKg.why.includes('102.5 kg'), holdKg)
  const typedKg: Log[] = [sq(wks[0], 0, 101, [x.repMax, x.repMax, x.repMax, x.repMax], 8)]
  const typedUp = suggest({ ...imp, units: { ...METRIC } }, typedKg, { ...pe(imp, F, typedKg), repMin: x.repMin, repMax: x.repMax }, F)
  ok('kg member: a typed 101 kg still goes +5 to 106 kg exactly (old math)', typedUp.tag === 'up' && typedUp.weight === 106, typedUp)
  // Bench: +5 lb upper body
  const benchP: Profile = { ...imp, maxes: { bench: { w: loadFrom(185, 'lb'), r: 5, date: dIso(F, 0) } } }
  const bx = plannedExercises(benchP, 'upper', F, []).find((e) => e.exId === 'bench')
  if (bx) {
    const b0 = suggest(benchP, [], bx, F)
    const bl: StrengthLog = { type: 'strength', key: `${F}:upper`, week: F, sessionId: 'upper', date: dIso(F, 1), durationSec: 3600, exercises: [{ exId: 'bench', rpe: 8, sets: Array.from({ length: bx.sets }, () => ({ w: b0.weight!, r: bx.repMax, done: true })) }] }
    const b1 = suggest(benchP, [bl], bx, F)
    ok('imperial bench: starts on the 5 lb grid, then +5 lb', lbOf(b0.weight) % 5 === 0 && b1.tag === 'up' && lbOf(b1.weight) - lbOf(b0.weight) === 5 && b1.why.startsWith('+5 lb'), [b0, b1])
  } else ok('imperial bench: the upper session has a bench', false)
  // Light start for an imperial beginner
  const beg = suggest({ ...base, experience: 'beginner', baselines: {}, units: { ...IMPERIAL } }, [], pe(base, F, []), F)
  ok('imperial beginner: first squat at the empty 45 lb bar, copy in lb', lbOf(beg.weight) === 45 && beg.why.includes('45 lb') && !/kg/.test(beg.why), beg)
  // Added load on the belt: 5 lb steps
  const mon = iso(mondayOf(today))
  const v3: Signup = { v: 3, at: mon, coach: 'self', source: null, experienceFrom: 'default', weeklyMin: 180 }
  const gp: Profile = { name: 'T', mode: 'strength', days: [0, 1, 3, 4], experience: 'advanced', setup: 'gym', fiveK: null, baselines: {}, startDate: mon, firstDay: null, swaps: {}, signup: v3, body: { sex: 'male', age: 30, heightCm: 180, weightKg: lbToKg(180) }, units: { ...IMPERIAL }, addedMax: { 'pull-up': { w: loadFrom(45, 'lb'), r: 5, date: mon } } }
  const PU = { slot: 'x', exId: 'pull-up', sets: 4, repMin: 5, repMax: 8, rest: 150, main: false }
  const a0 = suggest(gp, [], PU, 0)
  ok('imperial belt: +45 lb x 5 starts on 5 lb plates, the why line in lb', a0.weight != null && lbOf(a0.weight) % 5 === 0 && a0.why.includes('+45 lb × 5') && !/kg/.test(a0.why), a0)
  const al: StrengthLog = { type: 'strength', key: '0:upper', week: 0, sessionId: 'upper', date: mon, durationSec: 3600, exercises: [{ exId: 'pull-up', rpe: 8, sets: Array.from({ length: 4 }, () => ({ w: a0.weight!, r: 8, done: true })) }] }
  const a1 = suggest(gp, [al], PU, 0)
  ok('imperial belt: the next load is +5 lb exactly', a1.tag === 'up' && lbOf(a1.weight) - lbOf(a0.weight) === 5 && a1.why.startsWith('+5 lb'), [a0, a1])
  ok('added text: "+25 lb", "+7.5 kg"', addTxt(loadFrom(25, 'lb'), 'lb') === '+25 lb' && addTxt(7.5) === '+7.5 kg')
  // Units model
  ok('units model (beta 10): an old save with units but no load or distance follows her body weight unit', JSON.stringify(unitsOf({ units: { height: 'ftin', weight: 'lb' } })) === JSON.stringify(IMPERIAL) && JSON.stringify(unitsOf({ units: { height: 'ftin', weight: 'kg' } })) === JSON.stringify({ height: 'ftin', weight: 'kg', load: 'kg', distance: 'km' }) && JSON.stringify(unitsOf({ units: { height: 'cm', weight: 'kg' } })) === JSON.stringify(METRIC))
  ok('units model: an old save with no units and no body keeps kg loads (whatever the region)', unitsOf({}).load === 'kg' && unitsOf({}).distance === 'km')
  ok('units model: systemOf metric, imperial, mixed', systemOf(METRIC) === 'metric' && systemOf(IMPERIAL) === 'imperial' && systemOf({ ...IMPERIAL, load: 'kg' }) === 'mixed')
  // Metrics and volume
  const liftM = { id: 'l', kind: 'lift' as const, label: 'Squat', exId: 'back-squat', measure: 'e1rm' as const }
  ok('metrics: a lift value and delta in lb', mFmt(liftM, loadFrom(315, 'lb'), 'lb') === '315 lb' && mDelta(liftM, loadFrom(20, 'lb'), 'lb') === '+20 lb' && mFmt(liftM, 140) === '140 kg')
  ok('volume: lb under 10k in full, then "12.5k lb"; kg in t from 1000', fmtVolume(loadFrom(8450, 'lb'), 'lb').v === '8,450' && fmtVolume(loadFrom(12500, 'lb'), 'lb').v === '12.5k' && fmtVolume(3400, 'kg').u === 't')
  ok('distance helpers: 5 km is 3.1 mi, 5:00 /km is 8:03 /mi', fmtDist(5, 'mi') === '3.1 mi' && fmtPaceU(300, 'mi') === '8:03 /mi' && fmtPaceU(300, 'km') === '5:00 /km')
  // startNext on the lb grid (the starting-point question)
  // Units model hardening: a restored backup with odd values falls back to metric, never crashes the load screens
  ok('units model: unknown values ("LB", "lbs", null units) fall back to metric', JSON.stringify(unitsOf({ units: { height: 'FT', weight: 'lbs', load: 'LB', distance: 'miles' } as never, body: { sex: 'male', age: 30, heightCm: 180, weightKg: 80 } })) === JSON.stringify(METRIC) && unitsOf({ units: null as never, body: { sex: 'male', age: 30, heightCm: 180, weightKg: 80 } }).load === 'kg')
  ok('region default: the first tag with a region wins; "en" alone is metric', defaultUnits('en-US').load === 'lb' && defaultUnits('en_US').distance === 'mi' && defaultUnits('es-419').load === 'kg' && defaultUnits('en').load === 'kg')
  ok('estimated maxes in whole lb: 346.5 lb reads "347 lb"; kg to 0.1', fmtMax(loadFrom(346.5, 'lb'), 'lb') === '347 lb' && fmtMax(157.2, 'kg') === '157.2 kg')
  ok('metrics: an lb lift max and its delta print whole lb', mFmt(liftM, loadFrom(286.4, 'lb'), 'lb') === '286 lb' && mDelta(liftM, loadFrom(46.5, 'lb'), 'lb') === '+47 lb')
  ok('kg grid after a lb history: 225 lb + 5 kg snaps onto the kg plates (107.5 kg)', (() => { const g = gridOf(exById('back-squat'), 'kg'); return Math.abs(g.add(loadFrom(225, 'lb')) - 107.5) < 1e-9 })())
  { const gl = gridOf(exById('back-squat'), 'lb'), wu = (lb: number) => warmupFor(loadFrom(lb, 'lb'), gl.inc, true, gl)
    ok('warm-up lb: 65 lb gives no ramp sets, 95 lb ramps on real plates from the 45 lb bar', wu(65).length === 0 && wu(95).length > 0 && wu(95).every((u) => loadIn(u.w, 'lb') % 5 === 0 && loadIn(u.w, 'lb') >= 45), [wu(65), wu(95)]) }
  ok('starting point lb: up from 95 lb is 105 lb on the deadlift (10 lb), down is 85 lb', loadIn(startNext(loadFrom(95, 'lb'), 'up', 5, gridOf(exById('deadlift'), 'lb')), 'lb') === 105 && loadIn(startNext(loadFrom(95, 'lb'), 'down', 5, gridOf(exById('deadlift'), 'lb')), 'lb') === 85)
}

// ==== Imperial pass, lane 2: distance and pace (engine/units.ts distance helpers, perf.ts buckets, plan.ts pace copy) ====
import { distIn as dIn, distFrom as dFrom, distNum as dNum, paceNum as pNum, paceSec as pSec, pacePer as pPer, DIST_BUCKETS as DB, KM_PER_MI as KPM } from '../src/engine/units'
import { distanceBests as dBests } from '../src/engine/perf'
import { fmtPace as fPace } from '../src/engine/dates'
{
  // Conversion: a mile is 1.609344 km, storage stays km
  ok('distance: 1 mi = 1.609344 km, 10 km = 6.2 mi, a marathon = 26.2 mi', dFrom(1, 'mi') === KPM && dNum(10, 'mi') === 6.2 && dNum(42.195, 'mi') === 26.2 && dIn(5, 'km') === 5)
  ok('distance: every 0.1 mi from 0.1 to 50 typed, stored in km, reads back the same', Array.from({ length: 500 }, (_, i) => +((i + 1) / 10).toFixed(1)).every((v) => dNum(dFrom(v, 'mi'), 'mi') === v))
  ok('distance: every 0.1 km reads back the same in km (metric unchanged)', Array.from({ length: 500 }, (_, i) => +((i + 1) / 10).toFixed(1)).every((v) => dNum(v, 'km') === v))
  // Pace: sec per km x 1.609344 per mile; a target rounds to 5 s in miles, a logged pace to the second
  ok('pace: 5:00 /km is 8:03 /mi logged, 8:05 /mi as a target', pNum(300, 'mi') === '8:03' && pNum(300, 'mi', true) === '8:05')
  ok('pace: 6:21 /km (easy from a 25:00 5K) is 10:15 per mile as a target', pPer(381, 'mi', true) === '10:15 per mile' && pPer(381, 'km', true) === '6:21 per km')
  ok('pace: every target pace in miles sits on 5 s, within 2.5 s of the exact pace', Array.from({ length: 600 }, (_, i) => 150 + i).every((s) => pSec(s, 'mi', true) % 5 === 0 && Math.abs(pSec(s, 'mi', true) - s * KPM) <= 2.5))
  ok('pace: km paces read exactly as before (target or not)', Array.from({ length: 600 }, (_, i) => 150 + i * 0.7).every((s) => pNum(s, 'km') === fPace(s) && pNum(s, 'km', true) === fPace(s)))
  ok('pace: a 9:59 /mi pace rolls to 10:00, never "9:60"', pNum(599.6 / KPM, 'mi') === '10:00')
  // Buckets
  ok('buckets: imperial 1 mi, 2 mi, 5K, 5 mi, 10K, 10 mi, half, marathon; metric keeps 3 km to marathon', DB.mi.map((x) => x.label).join(',') === '1 mi,2 mi,5K,5 mi,10K,10 mi,Half marathon,Marathon' && DB.km.map((x) => x.label).join(',') === '3 km,5K,8 km,10K,15 km,Half marathon,30 km,Marathon')
  const r = (d: string, km: number, sec: number): RunLog => ({ type: 'run', key: `${d}:easy`, week: 0, sessionId: 'easy', date: d, durationSec: sec, distanceKm: km, rpe: 5 })
  const st = { logs: [r('2026-11-02', 1.62, 480), r('2026-11-04', 3.2, 1000), r('2026-11-06', 5.0, 1500), r('2026-11-08', 8.1, 2700), r('2026-11-10', 16.0, 5800)], metrics: [], entries: [] } as unknown as AppState
  const bi = dBests(st, 'mi'), bk = dBests(st, 'km')
  ok('buckets: imperial runs land on 1 mi, 2 mi, 5K, 5 mi and 10 mi', bi.map((x) => x.label).join(',') === '1 mi,2 mi,5K,5 mi,10 mi', bi.map((x) => x.label))
  ok('buckets: a 1.62 km run scales to the exact mile (480 s x 1.609/1.62)', bi[0].points[0].time === Math.round((480 / 1.62) * KPM))
  ok('buckets: the same runs in metric land on 3 km, 5K, 8 km, 15 km', bk.map((x) => x.label).join(',') === '3 km,5K,8 km,15 km', bk.map((x) => x.label))
  ok('buckets: the profile decides when no unit is passed', dBests({ ...st, profile: { ...base, units: { ...IMPERIAL } } } as AppState)[0].label === '1 mi' && dBests({ ...st, profile: base } as AppState)[0].label === '3 km')
  // Plan copy follows her distance unit; reps stay in meters
  const imp: Profile = { ...base, units: { ...IMPERIAL } }
  const ez = runPlan(imp, 'easy', 1, []), ezk = runPlan(base, 'easy', 1, [])
  ok('plan copy: an imperial easy run reads per mile on 5 s steps, never per km', /\d+:\d[05] per mile/.test(ez.paceWhy) && !/per km|\/km/.test(ez.paceWhy) && ez.paceWhy.includes('your 5K pace is 8:05 per mile'), ez.paceWhy)
  ok('plan copy: metric easy run unchanged in km', /per km/.test(ezk.paceWhy) && !/mile/.test(ezk.paceWhy) && ez.distanceKm === ezk.distanceKm, ezk.paceWhy)
  const ivi = runPlan({ ...imp, block4: 0, race: { kind: '5k', date: iso(dateOf(start, 30, 5)) } }, 'intervals', 4, []) // 5K goal, block 2 build week 1: 1 km reps at 5K pace
  ok('plan copy: imperial intervals at 8:05 per mile, reps still in meters or km', ivi.paceWhy.startsWith('Reps at 8:05 per mile') && /× \d+ k?m$/.test(ivi.summary) && ivi.steps.filter((x) => x.kind === 'run').every((x) => x.distanceM && x.distanceM >= 400), [ivi.paceWhy, ivi.summary])
  ok('plan copy: no 5K time reads "No 5K time yet" in both units', runPlan({ ...imp, fiveK: null }, 'easy', 1, []).paceWhy.startsWith('No 5K time yet'))
  // Metrics: race pace, z2 pace and a custom distance in her unit
  const z2 = { id: 'z2', kind: 'z2pace' as const, label: 'Zone 2 pace' }
  const cd = { id: 'c', kind: 'custom' as const, label: 'Ruck', unit: 'km' as const }
  ok('metrics: zone 2 pace and its delta in /mi', mFmt(z2, 381, 'lb', 'mi') === '10:13 /mi' && mDelta(z2, -12, 'lb', 'mi') === '−0:19 /mi' && mFmt(z2, 381) === '6:21 /km')
  ok('metrics: a custom distance stored in km shows in mi', mFmt(cd, dFrom(6.2, 'mi'), 'lb', 'mi') === '6.2 mi' && mDelta(cd, dFrom(1.5, 'mi'), 'lb', 'mi') === '+1.5 mi' && mFmt(cd, 10) === '10 km')
}

// ==== v1.8 beta 10: old members' units, race names, lb dumbbells on the US rack ====
import { migrateUnits, keepUnitsNote, unitsNoteText, inferUnits, dbRack, dbNext, dbPrev, bumpLoad, isDumbbellMove, UNITS_NOTE } from '../src/engine/units'
import { migrateMetricLabels, raceLabel, raceName } from '../src/engine/metrics'
import type { TrackedMetric } from '../src/engine/types'
import { altSuggest as altSg } from '../src/engine/swap'
{
  const body = { sex: 'male' as const, age: 30, heightCm: 180, weightKg: 80 }
  const st = (units: Profile['units']): AppState => ({ version: 1, profile: { ...base, body, units }, logs: [], weeks: {}, skipped: {} })
  // 1. Old members: the missing units come from her body units, once, and stay
  const oldLb = migrateUnits(st({ height: 'ftin', weight: 'lb' }))
  ok('old lb member: lb loads and miles filled in, the one-time notice set', JSON.stringify(oldLb.profile!.units) === JSON.stringify(IMPERIAL) && oldLb.unitsNote === true, oldLb.profile!.units)
  ok('old lb member: the migration runs once (a second pass returns the same state)', migrateUnits(oldLb) === oldLb)
  ok('old lb with cm height: lb loads and miles too (body weight decides)', JSON.stringify(migrateUnits(st({ height: 'cm', weight: 'lb' })).profile!.units) === JSON.stringify({ height: 'cm', weight: 'lb', load: 'lb', distance: 'mi' }))
  const ftKg = migrateUnits(st({ height: 'ftin', weight: 'kg' }))
  ok('old ft in + kg member (UK habit): kg and km, no notice', ftKg.profile!.units!.load === 'kg' && ftKg.profile!.units!.distance === 'km' && !ftKg.unitsNote)
  const oldKg = migrateUnits(st({ height: 'cm', weight: 'kg' }))
  ok('old metric member: kg and km written once, no notice', JSON.stringify(oldKg.profile!.units) === JSON.stringify(METRIC) && !oldKg.unitsNote && migrateUnits(oldKg) === oldKg)
  const fresh = st({ ...IMPERIAL })
  ok('new member (all 4 units saved): untouched, no notice', migrateUnits(fresh) === fresh && !migrateUnits(fresh).unitsNote)
  const v17 = st(undefined)
  ok('v1.7 save (body, no units): untouched, metric, no notice', migrateUnits(v17) === v17 && JSON.stringify(unitsOf(v17.profile)) === JSON.stringify(METRIC))
  const noProfile: AppState = { version: 1, profile: null, logs: [], weeks: {}, skipped: {} }
  ok('no profile: untouched', migrateUnits(noProfile) === noProfile)
  const half = migrateUnits(st({ height: 'ftin', weight: 'lb', load: 'kg' }))
  ok('a saved load unit is kept: lb body, kg loads, only miles added', half.profile!.units!.load === 'kg' && half.profile!.units!.distance === 'mi' && half.unitsNote === true && unitsNoteText(unitsOf(half.profile)) === 'Runs in miles')
  ok('notice text: one short line, no em dash; none for metric', unitsNoteText(IMPERIAL) === 'Loads in lb, runs in miles' && unitsNoteText(METRIC) === null && unitsNoteText({ ...METRIC, load: 'lb' }) === 'Loads in lb' && !unitsNoteText(IMPERIAL)!.includes('—') && UNITS_NOTE === 'units-note')
  ok('notice text: a strength-only member hears about loads only; miles alone says nothing to her', unitsNoteText(IMPERIAL, 'strength') === 'Loads in lb' && unitsNoteText({ ...METRIC, distance: 'mi' }, 'strength') === null && unitsNoteText(IMPERIAL, 'hybrid') === 'Loads in lb, runs in miles')
  ok('restore: a units notice she closed stays closed after an older backup', keepUnitsNote({ dismissed: { [UNITS_NOTE]: true as const } }, { dismissed: { recap: true as const } }).dismissed![UNITS_NOTE] === true && keepUnitsNote({ dismissed: { [UNITS_NOTE]: true as const } }, {}).dismissed![UNITS_NOTE] === true && keepUnitsNote({}, { dismissed: {} }).dismissed![UNITS_NOTE] === undefined)
  ok('inferUnits: lb -> lb and mi, kg -> kg and km', JSON.stringify(inferUnits({ height: 'cm', weight: 'lb' })) === '{"load":"lb","distance":"mi"}' && JSON.stringify(inferUnits({ height: 'ftin', weight: 'kg' })) === '{"load":"kg","distance":"km"}')
  // Mid-progression: her history is typed kg; the next loads land on lb plates, no odd jumps
  const oldP = oldLb.profile!
  const W0 = Array.from({ length: 12 }, (_, i) => 12 + i).filter((k) => !deloadWeek(oldP, k))[0]
  const x0 = pe(oldP, W0, [])
  const kgLogs: Log[] = [sq(W0, 0, 100, Array(x0.sets).fill(x0.repMax), 8)]
  const nx = suggest(oldP, kgLogs, { ...pe(oldP, W0, kgLogs), repMin: x0.repMin, repMax: x0.repMax }, W0)
  ok('old lb member mid-progression: 100 kg squat (220 lb) goes up +10 lb to 230 lb, copy in lb', nx.tag === 'up' && loadIn(nx.weight!, 'lb') === 230 && nx.why.startsWith('+10 lb') && nx.why.includes('220 lb') && !/kg/.test(nx.why), nx)
  const holdLogs: Log[] = [sq(W0, 0, 100, Array(x0.sets).fill(x0.repMax), 9.5)]
  const hd = suggest(oldP, holdLogs, { ...pe(oldP, W0, holdLogs), repMin: x0.repMin, repMax: x0.repMax }, W0)
  ok('old lb member: a hold on 100 kg reads 220 lb, on the plates', hd.tag === 'hold' && loadIn(hd.weight!, 'lb') === 220, hd)
  const DBX = { slot: 'x', exId: 'db-bench', sets: 3, repMin: 8, repMax: 12, rest: 90, main: false }
  const dbLog = (wk: number, w: number, r: number, rpe = 8, exId = 'db-bench'): StrengthLog => ({ type: 'strength', key: `${wk}:upper`, week: wk, sessionId: 'upper', date: dIso(wk, 1), durationSec: 3600, exercises: [{ exId, rpe, sets: [0, 1, 2].map(() => ({ w, r, done: true })) }] })
  const dn = suggest(oldP, [dbLog(W0, 20, 12)], DBX, W0)
  ok('old lb member: 20 kg dumbbells (44 lb) go to 50 lb, the next dumbbell after 45', dn.tag === 'up' && loadIn(dn.weight!, 'lb') === 50 && dn.why.startsWith('+5 lb'), dn)
  const dk = suggest(oldKg.profile!, [dbLog(W0, 20, 12)], DBX, W0)
  ok('old metric member: same history stays kg (+2 kg to 22 kg)', dk.tag === 'up' && dk.weight === 22, dk)
  // kg dumbbells read in lb: never rounded up into a bigger jump, and the copy names what she lifted
  const G = { ...DBX, exId: 'goblet-squat' }
  const up8 = suggest(oldP, [dbLog(W0, 8, 12)], DBX, W0)
  ok('old lb member: 8 kg dumbbells (17.6 lb) go to 20 lb, "+2.5 lb ... at 17.5 lb"', up8.tag === 'up' && loadIn(up8.weight!, 'lb') === 20 && up8.why.startsWith('+2.5 lb: you hit 3 × 12 at 17.5 lb'), up8)
  const hold8 = suggest(oldP, [dbLog(W0, 8, 12, 9.5)], DBX, W0)
  ok('old lb member: a hold on 8 kg takes the 15 lb dumbbell, never 20', hold8.tag === 'hold' && loadIn(hold8.weight!, 'lb') === 15 && hold8.why.startsWith('15 lb, the closest dumbbell: all reps done at 17.5 lb'), hold8)
  const up15 = suggest(oldP, [dbLog(W0, 15, 12, 7.5, 'goblet-squat')], G, W0) // RPE 7.5: the one-step rise (RPE 7 or less jumps)
  ok('old lb member: 15 kg goblet (33.1 lb) goes to 35 lb, not 40; copy "+2 lb ... at 33 lb"', up15.tag === 'up' && loadIn(up15.weight!, 'lb') === 35 && up15.why.startsWith('+2 lb: you hit 3 × 12 at 33 lb'), up15)
  const hold125 = suggest(oldP, [dbLog(W0, 12.5, 12, 9.5, 'goblet-squat')], G, W0)
  ok('old lb member: a hold on 12.5 kg (27.6 lb) after RPE 9.5 is 25 lb, never 30', hold125.tag === 'hold' && loadIn(hold125.weight!, 'lb') === 25, hold125)
  const reps8 = suggest(oldP, [{ ...dbLog(W0, 8, 9), exercises: [{ exId: 'db-bench', rpe: 8, sets: [12, 9, 8].map((r) => ({ w: 8, r, done: true })) }] }], DBX, W0)
  ok('old lb member: chase reps on 8 kg takes 15 lb, names 17.5 lb', reps8.tag === 'reps' && loadIn(reps8.weight!, 'lb') === 15 && reps8.why.includes('at 17.5 lb'), reps8)
  const gcu = gridOf(exById('db-curl'), 'lb'), gbe = gridOf(exById('db-bench'), 'lb'), Lb = (lb: number) => loadFrom(lb, 'lb')
  ok('lb dumbbells: a typed 17.5 or 22.5 is kept on a hold and goes up one dumbbell (+2.5 lb)', loadIn(gcu.snap(Lb(17.5)), 'lb') === 17.5 && loadIn(gcu.add(Lb(17.5)), 'lb') === 20 && loadIn(gbe.add(Lb(17.5)), 'lb') === 20 && loadIn(gbe.add(Lb(22.5)), 'lb') === 25 && gbe.upText(Lb(22.5)) === '+2.5 lb' && gcu.upText(Lb(17.5)) === '+2.5 lb')
  ok('lb dumbbells: off-rack snap never more than 1 lb over what she lifted', [4, 6, 8, 10, 12, 12.5, 15, 16, 18, 20, 22, 24].every((kg) => loadIn(gbe.snap(kg), 'lb') <= kg * 2.20462 + 1 + 1e-6))
  const tough = suggest(oldP, [dbLog(W0, Lb(25), 6, 9.5, 'db-curl')], { ...DBX, exId: 'db-curl', repMin: 10, repMax: 12 }, W0)
  ok('lb dumbbells: the tough-day warning says one dumbbell down', tough.tag === 'hold' && tough.why.endsWith('you go one dumbbell down.'), tough)

  // 2. Race names: "5 km time" -> "5K time", idempotent
  const ms: TrackedMetric[] = [
    { id: 'race-5', kind: 'race', label: '5 km time', distanceKm: 5 }, { id: 'r10', kind: 'race', label: '10 km time', distanceKm: 10 },
    { id: 'r15', kind: 'race', label: '15 km time', distanceKm: 15 }, { id: 'rh', kind: 'race', label: '21.1 km time', distanceKm: 21.1 },
    { id: 'rm', kind: 'race', label: 'Marathon time', distanceKm: 42.2 }, { id: 'c', kind: 'custom', label: '5 km time', unit: 'time' },
    { id: 'l', kind: 'lift', label: 'Back Squat', exId: 'back-squat', measure: 'e1rm' },
  ]
  const ml = migrateMetricLabels({ metrics: ms })
  ok('race names: 5 km time -> 5K time, 10 km -> 10K, 21.1 km -> Half marathon; 15 km, custom and lifts stay', JSON.stringify(ml.metrics!.map((m) => m.label)) === JSON.stringify(['5K time', '10K time', '15 km time', 'Half marathon time', 'Marathon time', '5 km time', 'Back Squat']), ml.metrics!.map((m) => m.label))
  ok('race names: ids, distances and entries untouched', ml.metrics!.every((m, i) => m.id === ms[i].id && m.distanceKm === ms[i].distanceKm))
  ok('race names: idempotent, and nothing to do returns the same state', migrateMetricLabels(ml) === ml && migrateMetricLabels({}).metrics === undefined)
  const withFocus = migrateMetricLabels({ metrics: ms, profile: { ...base, focus: [{ metricId: 'race-5', label: '5 km time', kind: 'run', run: 'speed' }, { metricId: 'l', label: 'Back Squat', kind: 'lift', exIds: ['back-squat'] }] } })
  ok('race names: a starred 5 km time keeps up in profile.focus; lifts stay', withFocus.profile!.focus![0].label === '5K time' && withFocus.profile!.focus![1].label === 'Back Squat' && migrateMetricLabels(withFocus) === withFocus)
  ok('race names: new custom race labels', raceLabel(5) === '5K time' && raceLabel(10) === '10K time' && raceLabel(15) === '15 km time' && raceLabel(3, 'mi') === '3 mi time' && raceName(21.1) === 'Half marathon' && raceName(8) === null)

  // 3. Dumbbells in lb: 2.5 lb steps up to 15 lb, then 5 lb (US racks)
  ok('dumbbell rack: 13 -> 12.5, 17 -> 15, 18 -> 20, 22 -> 20, 23 -> 25; floor 19 -> 15', dbRack(13) === 12.5 && dbRack(17) === 15 && dbRack(18) === 20 && dbRack(22) === 20 && dbRack(23) === 25 && dbRack(19, 'floor') === 15 && dbRack(14, 'floor') === 12.5)
  ok('dumbbell rack: next and previous', dbNext(10) === 12.5 && dbNext(12.5) === 15 && dbNext(15) === 20 && dbNext(17.5) === 20 && dbPrev(20) === 15 && dbPrev(15) === 12.5 && dbPrev(2.5) === 2.5)
  ok('dumbbell moves: dumbbells and goblet yes; barbell, machine, cable no', isDumbbellMove(exById('db-curl')) && isDumbbellMove(exById('goblet-squat')) && !isDumbbellMove(exById('bench')) && !isDumbbellMove(exById('preacher-curl')))
  const gc = gridOf(exById('db-curl'), 'lb'), gdb = gridOf(exById('db-bench'), 'lb')
  const L = (lb: number) => loadFrom(lb, 'lb'), toLb = (kg: number) => loadIn(kg, 'lb')
  ok('lb curl (small move): +2.5 up to 15, then 15 -> 20 -> 25', toLb(gc.add(L(10))) === 12.5 && toLb(gc.add(L(12.5))) === 15 && toLb(gc.add(L(15))) === 20 && toLb(gc.add(L(20))) === 25 && gc.upText(L(10)) === '+2.5 lb' && gc.upText(L(15)) === '+5 lb')
  ok('lb dumbbell press (5 lb step): 10 -> 15, 12.5 -> 15 (never 17.5), 45 -> 50', toLb(gdb.add(L(10))) === 15 && toLb(gdb.add(L(12.5))) === 15 && toLb(gdb.add(L(45))) === 50 && gdb.upText(L(12.5)) === '+2.5 lb')
  ok('lb dumbbells: rounding never lands on 17.5 or 22.5', [16, 17, 17.5, 18, 21, 22.5, 24].every((lb) => { const v = toLb(gc.round(L(lb))); return v > 15 ? v % 5 === 0 : v % 2.5 === 0 }) && toLb(gc.round(L(17.5))) === 20)
  ok('lb dumbbells: one step down along the rack', toLb(gc.down(L(20))) === 15 && toLb(gc.down(L(15))) === 12.5 && toLb(gdb.down(L(25))) === 20)
  ok('kg dumbbells unchanged: +1 kg curl, +2 kg press, rounding to the step', gridOf(exById('db-curl'), 'kg').add(10) === 11 && gridOf(exById('db-bench'), 'kg').add(20) === 22 && gridOf(exById('db-curl'), 'kg').round(9.4) === 9)
  ok('stepper lb dumbbells: + 12.5 -> 15 -> 20, - 20 -> 15 -> 12.5; barbell lb and kg keep the fixed step', bumpLoad(exById('db-curl'), 'lb', 12.5, 1) === 15 && bumpLoad(exById('db-curl'), 'lb', 15, 1) === 20 && bumpLoad(exById('db-curl'), 'lb', 20, -1) === 15 && bumpLoad(exById('db-curl'), 'lb', 15, -1) === 12.5 && bumpLoad(exById('db-curl'), 'lb', null, 1) === 2.5 && bumpLoad(exById('bench'), 'lb', 135, 1) === 140 && bumpLoad(exById('db-curl'), 'kg', 10, 1) === 11 && bumpLoad(exById('db-curl'), 'kg', 0.5, -1) === 0)
  ok('light start lb on the rack: 10 lb curls, 15 lb dumbbell press, 20 lb goblet', toLb(startW(exById('db-curl'), 'lb')) === 10 && toLb(startW(exById('db-bench'), 'lb')) === 15 && toLb(startW(exById('goblet-squat'), 'lb')) === 20)
  ok('starting point lb dumbbells: up from 15 lb curls is 20, down is 12.5', toLb(startNext(L(15), 'up', 1, gc)) === 20 && toLb(startNext(L(15), 'down', 1, gc)) === 12.5)
  // Progression over sessions on the curl: 15 -> 20 -> 25 -> 30, always a real dumbbell
  const imp: Profile = { ...base, body, units: { ...IMPERIAL } }
  const CU = { slot: 'x', exId: 'db-curl', sets: 3, repMin: 10, repMax: 12, rest: 60, main: false }
  const wks = Array.from({ length: 16 }, (_, i) => 12 + i).filter((k) => !deloadWeek(imp, k)).slice(0, 4)
  let cl: Log[] = [], cw = L(15); const seenC: number[] = []
  for (const wk of wks.slice(0, 3)) { cl = [...cl, dbLog(wk, cw, 12, 8, 'db-curl')]; const nn = suggest(imp, cl, CU, wks[3]); seenC.push(toLb(nn.weight!)); cw = nn.weight! }
  ok('lb curl progression: 15 -> 20 -> 25 -> 30, no 17.5 or 22.5', JSON.stringify(seenC) === '[20,25,30]', seenC)
  // Two missed sessions at 25 lb: one dumbbell down to 20 (5% would round back to 25)
  const miss = [dbLog(wks[0], L(25), 6, 9.5, 'db-curl'), dbLog(wks[1], L(25), 6, 9.5, 'db-curl')]
  const dd = suggest(imp, miss, CU, wks[1])
  ok('lb dumbbell step back: 25 lb -> 20 lb, "One dumbbell down"', dd.tag === 'down' && toLb(dd.weight!) === 20 && dd.why.startsWith('One dumbbell down to 20 lb'), dd)
  const ddKg = suggest({ ...imp, units: { ...METRIC } }, [dbLog(wks[0], 20, 6, 9.5, 'db-curl'), dbLog(wks[1], 20, 6, 9.5, 'db-curl')], CU, wks[1])
  ok('kg step back unchanged: -5% to 19 kg', ddKg.tag === 'down' && ddKg.weight === 19 && ddKg.why.startsWith('−5% to 19 kg'), ddKg)
  // Swap: preacher curl 40 lb to dumbbell curls lands on the rack (17 lb -> 15, not 17.5)
  const PR = { slot: 'x', exId: 'preacher-curl', sets: 3, repMin: 10, repMax: 12, rest: 60, main: false }
  const sgPr = { weight: L(40), reps: 10, sets: 3, tag: 'start' as const, why: '' }
  const sw = altSg(imp, [], PR, sgPr, [{ w: L(40), r: 10 }], CU, wks[0])
  ok('swap lb: a 40 lb preacher curl gives 15 lb dumbbells (on the rack)', toLb(sw.weight!) === 15, sw)
  const sw2 = altSg(imp, [], PR, { ...sgPr, weight: L(50) }, [{ w: L(50), r: 10 }], CU, wks[0])
  ok('swap lb: a 50 lb preacher curl gives 20 lb dumbbells (21.25 -> 20)', toLb(sw2.weight!) === 20, sw2)
}

// ==== v1.8 beta 11: each unit on its own (onboarding dials, unit chips, Profile > Units) ====
import { withUnit, flipUnit, presetUnits, UNIT_PAIRS, unitText, loadUnitOf as luOf11, distUnitOf as duOf11, distNum as dNum11, distFrom as dFrom11, loadIn as lIn11, loadFrom as lFrom11 } from '../src/engine/units'
{
  const body = { sex: 'male' as const, age: 30, heightCm: 180, weightKg: 80 }
  const base: Profile = { name: 'T', mode: 'hybrid', days: [0, 2, 4], experience: 'intermediate', setup: 'gym', fiveK: 1500, baselines: {}, startDate: '2026-11-30', firstDay: null, swaps: {} }
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  // 1. Onboarding: a UK phone starts metric, she sets feet and inches on the height dial: weight, loads and runs stay
  const uk0 = defaultUnits('en-GB')
  const uk = withUnit(uk0, 'height', 'ftin')
  ok('onboarding mix: ft in on the height dial keeps kg, kg and km', same(uk, { height: 'ftin', weight: 'kg', load: 'kg', distance: 'km' }), uk)
  ok('onboarding mix: the system reads "mixed" (Profile: "Your own mix")', systemOf(uk) === 'mixed')
  const saved: Profile = { ...base, body, units: uk }
  ok('onboarding mix: the saved units read back exactly (unitsOf)', same(unitsOf(saved), uk))
  const st0: AppState = { version: 1, profile: saved, logs: [], weeks: {}, skipped: {} }
  ok('onboarding mix: the beta 10 migration leaves a full save alone (explicit choice wins)', migrateUnits(st0) === st0 && !migrateUnits(st0).unitsNote)
  // A US phone (imperial) that sets kg loads: ft in, lb body weight and miles stay
  const us = withUnit(defaultUnits('en-US'), 'load', 'kg')
  ok('onboarding mix: imperial with kg loads keeps ft in, lb and mi', same(us, { height: 'ftin', weight: 'lb', load: 'kg', distance: 'mi' }) && same(unitsOf({ units: us }), us))
  // 2. No flip: each dimension changes alone, both ways
  const dims = Object.keys(UNIT_PAIRS) as (keyof typeof UNIT_PAIRS)[]
  ok('no flip: switching one unit never moves the 3 others (4 starts x 4 units, and back)', [METRIC, IMPERIAL, uk, us].every((u0) => dims.every((dm) => {
    const u1 = flipUnit(u0, dm)
    return u1[dm] !== u0[dm] && dims.every((o) => o === dm || u1[o] === u0[o]) && same(flipUnit(u1, dm), u0)
  })))
  ok('no flip: withUnit to the same value changes nothing', dims.every((dm) => same(withUnit(uk, dm, uk[dm] as never), uk)))
  ok('preset: Metric or Imperial sets all 4', same(presetUnits('metric'), METRIC) && same(presetUnits('imperial'), IMPERIAL) && systemOf(presetUnits('imperial')) === 'imperial')
  ok('preset: a fresh copy each time (never the shared constant)', presetUnits('metric') !== METRIC)
  ok('chip labels: cm, ft in, kg, lb, km, mi', dims.flatMap((dm) => UNIT_PAIRS[dm].map(unitText)).join(',') === 'cm,ft in,kg,lb,kg,lb,km,mi')
  // 3. Toggle conversions: a value already typed converts and comes back
  ok('toggle round-trip: every lb load from 5 to 600 (step 2.5) reads back the same after kg and back', Array.from({ length: 239 }, (_, i) => 5 + i * 2.5).every((lb) => lIn11(lFrom11(lb, 'lb'), 'lb') === lb))
  ok('toggle round-trip: a typed kg load reads back the same after a trip through lb (kept in kg)', [20, 22.5, 60, 102.5, 140].every((kg) => lIn11(lFrom11(kg, 'kg'), 'kg') === kg))
  ok('toggle conversion: 100 kg typed reads 220.5 lb, 225 lb reads 102.06 kg', lIn11(100, 'lb') === 220.5 && lIn11(lFrom11(225, 'lb'), 'kg') === 102.06)
  ok('toggle conversion: a 10 km race reads 6.2 mi, 10 mi reads 16.1 km', dNum11(dFrom11(10, 'km'), 'mi') === 6.2 && dNum11(dFrom11(10, 'mi'), 'km') === 16.1)
  ok('toggle round-trip: whole lb body weight and whole inches survive kg and cm storage', [120, 165, 177, 240].every((lb) => kgToLb(lbToKg(lb)) === lb) && [60, 66, 71, 76].every((n) => cmToIn(inToCm(n)) === n))
  // 4. A UK member keeps her mix everywhere: kg sets, km runs, ft in height
  ok('UK mix everywhere: loads in kg, runs in km, height in ft in', luOf11(saved) === 'kg' && duOf11(saved) === 'km' && fmtHeight(180, unitsOf(saved)) === '5 ft 11 in' && fmtWeight(80, unitsOf(saved)) === '80 kg' && fmtDist(5, duOf11(saved)) === '5 km')
}

// ==== v1.8 beta 11 review fixes: a unit switched on the spot ====
import { loadOnStep, repaceText, perDist as perDist11 } from '../src/engine/units'
{
  const sq = exById('back-squat')
  // A typed max moved to the new unit lands on its step: 225 lb reads 102.5 kg (not 102.06) and goes back to 225 lb
  const k225 = loadOnStep(loadFrom(225, 'lb'), 'kg', 2.5)
  ok('switch on the spot: 225 lb typed reads 102.5 kg, and 225 lb again', k225 === 102.5 && loadIn(loadOnStep(k225, 'lb', 5), 'lb') === 225, k225)
  const l100 = loadOnStep(100, 'lb', 5)
  ok('best lift switch is exact: 100 kg stays 100 kg stored, reads 220.5 lb, then 100 kg again', lIn11(100, 'lb') === 220.5 && lIn11(100, 'kg') === 100 && lIn11(lFrom11(225, 'lb'), 'lb') === 225)
  ok('switch on the spot: 100 kg typed reads 220 lb, and 100 kg again', loadIn(l100, 'lb') === 220 && loadOnStep(l100, 'kg', 2.5) === 100)
  ok('switch on the spot: a kg load never shows more than 1 decimal after a switch (5 to 600 lb)', Array.from({ length: 120 }, (_, i) => 5 + i * 5).every((lb) => { const x = loadIn(loadOnStep(loadFrom(lb, 'lb'), 'kg', 2.5), 'kg'); return Math.abs(x * 10 - Math.round(x * 10)) < 1e-9 }))
  // Workout: the sets not done yet move onto the plates of the new unit (190 lb = 86.18 kg reads 85 kg)
  const g = gridOf(sq, 'kg')
  ok('workout switch: 190 lb left to lift reads 85 kg on kg plates (not 86.18)', g.snap(lbToKgExact(190)) === 85, g.snap(lbToKgExact(190)))
  ok('workout switch: a kg set moved to lb and back keeps its kg (85 -> 185 lb -> 85)', g.snap(gridOf(sq, 'lb').snap(85)) === 85 && loadIn(gridOf(sq, 'lb').snap(85), 'lb') === 185)
  // The coach copy of the set screen is rebuilt in the new unit (suggest reads the live profile)
  const pr = (load: 'kg' | 'lb'): Profile => ({ name: 'T', mode: 'strength', days: [0, 2, 4], experience: 'intermediate', setup: 'gym', fiveK: null, baselines: {}, maxes: { 'back-squat': { w: 100, r: 5, date: '2026-11-01' } }, startDate: '2026-11-30', firstDay: null, swaps: {}, units: { height: 'ftin', weight: 'kg', load, distance: 'km' } })
  const pe = { slot: 'squat', exId: 'back-squat', sets: 3, repMin: 5, repMax: 5, rest: 180, main: true }
  const sKg = suggest(pr('kg'), [], pe, 0), sLb = suggest(pr('lb'), [], pe, 0)
  ok('workout switch: the suggestion rebuilt in lb names lb, in kg names kg', /\bkg\b/.test(sKg.why) && !/\blb\b/.test(sKg.why) && /\blb\b/.test(sLb.why) && !/\bkg\b/.test(sLb.why) && loadIn(sLb.weight!, 'lb') % 5 === 0, [sKg.why, sLb.why])
  // Run screen: the paces in the coach copy read in the new unit, from the original text each time
  const t = 'Reps at 5:30 per km, your 5K race pace. Easy at 6:40 per km.'
  const mi = repaceText(t, 'km', 'mi')
  ok('run switch: "5:30 per km" reads "8:50 per mile", every pace in the text', mi === 'Reps at 8:50 per mile, your 5K race pace. Easy at 10:45 per mile.', mi)
  ok('run switch: no pace, same unit: the text is untouched', repaceText('Run by feel.', 'km', 'mi') === 'Run by feel.' && repaceText(t, 'km', 'km') === t)
  ok('run switch: a mile text reads in km', repaceText('Reps at 8:50 per mile.', 'mi', 'km') === `Reps at 5:29 ${perDist11('km')}.`, repaceText('Reps at 8:50 per mile.', 'mi', 'km'))
}


// ============ 4-week blocks (letters: every 4th week is the easy week) ============
{
  const nw: Profile = { ...base, block4: 0 } // a member from v1.8 beta 12 on
  const del = (p: Profile, n: number) => Array.from({ length: n }, (_, w) => w).filter((w) => isDeload(p, w)).join()
  ok('4-week: a new member deloads on weeks 4, 8, 12 (index 3, 7, 11)', del(nw, 12) === '3,7,11', del(nw, 12))
  ok('4-week: block numbers 0,0,0,0,1,1,1,1', Array.from({ length: 8 }, (_, w) => blockNum(nw, w)).join() === '0,0,0,0,1,1,1,1')
  ok('4-week: block4From rounds up to the next 5-week block start', [-2, 0, 3, 5, 7].map(block4From).join() === '0,0,5,5,10')
  const sw: Profile = { ...base, block4: 5 } // in week 3 at the update: the 5-week block ends, then 4-week blocks
  ok('4-week switch: old deload on week index 4, then 8 and 12', del(sw, 13) === '4,8,12', del(sw, 13))
  ok('4-week switch: block numbers carry on (block 1 starts at week 5)', blockNum(sw, 4) === 0 && blockNum(sw, 5) === 1 && blockNum(sw, 9) === 2 && blockLen(sw, 4) === 5 && blockLen(sw, 5) === 4)
  const mig = (startW: number) => migrateBlocks({ profile: { ...base, block4: undefined, startDate: iso(addDays(mondayOf(today), -7 * startW)) } } as AppState).profile!.block4
  ok('4-week migration: week 0 -> 0, week 3 -> 5, week 5 -> 5, week 8 -> 10', [0, 3, 5, 8].map(mig).join() === '0,5,5,10', [0, 3, 5, 8].map(mig))
  ok('4-week migration: a profile with block4 keeps it', migrateBlocks({ profile: { ...base, block4: 7 } } as AppState).profile!.block4 === 7)
  // A quality run every week (Dec 16, 2026); a beginner runs easy with strides in her first block
  const iv = Array.from({ length: 8 }, (_, w) => weekPlan(nw, w, undefined, []).find((x) => x.id === 'intervals')!.run!.type)
  ok('quality: a quality run every week, the deload keeps short relaxed reps', iv.every((t) => t === 'intervals'), iv)
  const nb: Profile = { ...nw, experience: 'beginner', days: [0, 2, 4, 5] }
  const ivb = Array.from({ length: 8 }, (_, w) => weekPlan(nb, w, undefined, []).find((x) => x.id === 'intervals')?.run?.type ?? '-')
  ok('quality: a beginner runs easy in block 1, quality runs from block 2', ivb.slice(0, 4).every((t) => t === 'easy') && ivb.slice(4).every((t) => t === 'intervals'), ivb)
  const wk0 = weekPlan(nb, 0, undefined, []).find((x) => x.id === 'intervals')!
  ok('quality: a converted week reads "Easy run" with 4 strides and a reason', wk0.title === 'Easy run' && wk0.run!.steps.filter((x) => x.label.startsWith('Stride')).length === 4 && wk0.notes!.some((n) => n.k === 'mix' && n.text.includes('first block')), wk0)
  // 48 h between heavy legs and a hard run: 3 days in a row leave no room, so the intervals run easy, 30 min at most
  const tight = weekPlan({ ...nw, days: [0, 1, 2] }, 1, undefined, [])
  const tiv = tight.find((x) => x.id === 'intervals')!
  ok('48 h: intervals the day after heavy legs become an easy run of 30 min at most', tiv.run!.type === 'easy' && tiv.durationMin <= 30 && tiv.notes!.some((n) => n.text.includes('48 h')), [tiv.run!.type, tiv.durationMin, tiv.notes])
  const spread = weekPlan(nw, 1, undefined, [])
  const legDays = spread.filter((x) => x.id === 'lower' || x.id === 'full_a' || x.id === 'full_b').map((x) => x.day!)
  const ivDay = spread.find((x) => x.id === 'intervals')!.day!
  ok('48 h: with room, the coach places intervals 2 days or more from heavy legs', legDays.every((d) => Math.min(Math.abs(d - ivDay), 7 - Math.abs(d - ivDay)) >= 2) && spread.find((x) => x.id === 'intervals')!.run!.type === 'intervals', spread.map((x) => `${x.day}:${x.id}`))
  // same day: the order note is said once, on the first session. Founder, Dec 18, 2026: an easy run (here intervals run
  // easy next to heavy legs) comes after the lift; run first + 6 h stays for hard runs (Running, races and week block)
  const same = weekPlan(nw, 1, { assign: { intervals: 0 }, note: '', seen: true }, [])
  const d0 = same.filter((x) => x.day === 0)
  ok('same day: an easy run comes after the lift, said once', d0.map((x) => x.kind).join() === 'strength,run' && d0[0].notes!.some((n) => n.text === 'Lift first, then your easy run right after, or later today.') && !d0[1].notes!.some((n) => n.k === 'mix' && n.text.startsWith('Lift first')), d0.map((x) => [x.id, x.notes]))
  ok('same day: intervals next to heavy legs run easy, 30 min at most', d0[1].run!.type === 'easy' && d0[1].durationMin <= 30)
  const st = weekPlan({ ...nw, priority: 'strength', mode: 'hybrid' }, 1, { assign: { easy: 0 }, note: '', seen: true }, []).filter((x) => x.day === 0)
  ok('same day, strength first: lift first, easy run after', st.length === 2 && st[0].kind === 'strength' && st[0].notes!.some((n) => n.text === 'Lift first, then your easy run right after, or later today.'), st.map((x) => [x.id, x.notes]))
}

// ============ HYROX: run + stations (v1.8 beta 13; Sub-1:15 Blueprint, 100 HYROX Workouts) ============
{
  const hx: Profile = { ...base, block4: 0, race: { kind: 'hyrox', date: iso(dateOf(start, 12, 5)) } } // race in week index 12
  const ivOf = (p: Profile, w: number) => weekPlan(p, w, undefined, []).find((x) => x.id === 'intervals')!
  const kinds = Array.from({ length: 14 }, (_, w) => { const x = ivOf(hx, w).run!; return x.stations ? 'S' : x.type === 'intervals' ? 'I' : 'e' }).join('')
  // weeks 5 and 9 are the hard build weeks within 8 weeks of the race; deloads (3, 7), taper (11), race week (12) keep their own runs
  ok('HYROX: stations replace the quality run in the last 8 weeks, except the 4 x 4 weeks (Dec 16, 2026)', kinds === 'IIIISSIIISSIIe', kinds)
  ok('HYROX: a 5K or a plain hybrid plan never gets stations', !hyroxOf({ ...hx, race: { kind: '10k', date: hx.race!.date } }) && !hyroxOf({ ...base, block4: 0 }) && !stationsWeek({ ...base, block4: 0 }, 5))
  ok('HYROX: a strength-only member with a HYROX date gets none', !hyroxOf({ ...hx, mode: 'strength' }))
  const nd: Profile = { ...base, block4: 0, race: undefined, plannedRace: 'hyrox' }
  ok('HYROX, no date yet: no stations (an undated race changes nothing)', Array.from({ length: 8 }, (_, w) => stationsWeek(nd, w)).every((x) => !x))
  const s5 = ivOf(hx, 5)
  const r = s5.run!
  const st = r.steps.filter((x) => x.kind === 'station'), runs = r.steps.filter((x) => x.kind === 'run')
  ok('HYROX session: titled "Run + stations", the why names it', s5.title === 'Run + stations' && s5.why.startsWith('Run + stations'), [s5.title, s5.why])
  ok('HYROX session: 5 rounds in block 2 of 1 km at race pace, a station after each, 90 s between rounds', runs.length === 5 && st.length === 5 && runs.every((x) => x.distanceM === 1000) && r.steps.filter((x) => x.kind === 'recover').every((x) => x.durationSec === 90) && r.summary === '5 × 1 km + station', r.summary)
  ok('HYROX session: race pace = 5K pace + 15%', runs.every((x) => Math.abs(x.pace! - (1500 / 5) * HYROX_PACE) < 0.01), runs[0].pace)
  ok('HYROX session: 5 different stations in a gym, sandbag lunges and a row among them', new Set(st.map((x) => x.label)).size === 5 && st.some((x) => x.label === 'Sandbag lunges') && st.some((x) => x.label === 'Row' && x.distanceM === 500))
  ok('HYROX session: each station has reps or meters and a cue', st.every((x) => (x.reps ?? x.distanceM ?? 0) > 0 && x.effort.length > 20))
  ok('HYROX session: 50 to 75 min with warm-up and cool-down', r.totalMin >= 50 && r.totalMin <= 75, r.totalMin)
  const dbs = ivOf({ ...hx, setup: 'dumbbells' }, 5).run!.steps.filter((x) => x.kind === 'station').map((x) => x.label)
  ok('HYROX, dumbbells only: no row, no sandbag', !dbs.includes('Row') && dbs.includes('Dumbbell lunges') && dbs.includes('Dumbbell thrusters'), dbs)
  const bw = runPlan({ ...hx, setup: 'bodyweight' }, 'intervals', 5, []).steps.filter((x) => x.kind === 'station').map((x) => x.label)
  ok('HYROX, bodyweight: burpee broad jumps and walking lunges only', bw.every((x) => x === 'Burpee broad jumps' || x === 'Walking lunges'), bw)
  const bg = runPlan({ ...hx, experience: 'beginner' }, 'intervals', 5, [])
  const bgSt = bg.steps.filter((x) => x.kind === 'station')
  ok('HYROX, beginner: 1 fewer round, 800 m runs, about 60% of the station reps', bg.steps.filter((x) => x.kind === 'run').length === 4 && bg.steps.filter((x) => x.kind === 'run').every((x) => x.distanceM === 800) && bgSt.every((x) => !x.reps || x.reps <= 12), bg.steps.map((x) => [x.label, x.reps ?? x.distanceM]))
  ok('HYROX, first block: 4 rounds', runPlan({ ...hx, race: { kind: 'hyrox', date: iso(dateOf(start, 6, 5)) } }, 'intervals', 1, []).steps.filter((x) => x.kind === 'run').length === 4)
  const tired = adaptSession(hx, s5, 'tired', [])
  ok('HYROX, tired check-in: becomes an easy run, the note names the stations', tired.run!.type === 'easy' && tired.adjustNote!.startsWith('Run + stations swapped'), tired.adjustNote)
}


// ============ Running coaching v2 (founder request, Dec 16, 2026): quality runs by goal, 80/20 in time, starting point ============
{
  const q0: Profile = { ...base, block4: 0, days: [0, 1, 2, 3, 4], priority: 'balanced', startDate: iso(mondayOf(today)) }
  const race = (kind: RaceKind) => ({ kind, date: iso(dateOf(q0.startDate, 30, 5)) })
  const names = (p: Profile, n = 8) => Array.from({ length: n }, (_, w) => qualityKindT(p, w))
  ok('quality: 5K rotation, threshold, 4 x 4, hills, then 1 km reps, 4 x 4, 1 km reps (deload weeks aside, Dec 18, 2026)', names({ ...q0, race: race('5k') }, 7).filter((_, i) => i !== 3).join() === 'thr,vo2,hills,k5,vo2,k5', names({ ...q0, race: race('5k') }, 7))
  const mar = names({ ...q0, priority: 'run', race: race('marathon') }, 8).filter((_, i) => i % 4 !== 3)
  ok('quality: marathon rotation has no VO2max intervals', !mar.includes('vo2') && mar.includes('steady') && mar.includes('sub10'), mar)
  ok('quality: no race trains general fitness: 4 x 4, threshold, hills', names(q0, 3).join() === 'vo2,thr,hills', names(q0, 3))
  ok('quality: the taper week runs the race-specific session', qualityKindT({ ...q0, race: { kind: '10k', date: iso(dateOf(q0.startDate, 9, 5)) } }, 8) === 'k10')
  ok('quality: ATHX and DEKA train on the HYROX rotation, strength meets on general', qGoalT({ ...q0, race: race('athx') }) === 'hyrox' && qGoalT({ ...q0, race: race('powerlifting') }) === 'general')
  // 80/20 in time: quality work 20% of the week's run time at most, on 2-run weeks too
  const hardShare = (p: Profile, w: number) => {
    const runs = weekPlan(p, w, undefined, []).filter((x) => x.kind === 'run' && x.run)
    const tot = runs.reduce((a, x) => a + x.run!.totalMin, 0)
    const q = runs.find((x) => x.id === 'intervals' && x.run!.type === 'intervals')
    const hard = q ? q.run!.steps.filter((x) => x.kind === 'run').reduce((a, x) => a + (x.durationSec ?? ((x.distanceM ?? 0) / 1000) * (x.pace ?? 330)), 0) / 60 : 0
    return hard / tot
  }
  const sf6: Profile = { ...q0, priority: 'strength', days: [0, 1, 2, 3, 4, 5] }
  const shares = Array.from({ length: 8 }, (_, w) => hardShare(sf6, w))
  ok('80/20: strength first on 6 days (2 runs), quality work 21% of run time at most every week', shares.every((x) => x <= 0.21), shares.map((x) => Math.round(x * 100)))
  const iv0 = runPlan(sf6, 'intervals', 0, [])
  ok('80/20: a capped session says so, with fewer reps', iv0.summary === '3 × 4 min' && !!iv0.notes?.some((n) => n.text.includes('20% of your run time')), [iv0.summary, iv0.notes])
  ok('quality: a quality run is named in the week ("4 × 4 min intervals")', weekPlan(sf6, 0, undefined, []).find((x) => x.id === 'intervals')!.title === '4 × 4 min intervals')
  ok('quality: running first on 4 days runs a quality run and the long run', sessionsFor({ ...q0, priority: 'run', days: [0, 2, 4, 5] }).join() === 'full_a,full_b,intervals,long' && sessionsFor({ ...q0, priority: 'run', days: [0, 2, 4, 5], experience: 'beginner' }).includes('easy'))
  ok('quality: threshold pace follows the 5K time (1.07 at 20 min, 1.04 at 35 min)', thrKT(1200) === 1.07 && thrKT(2100) === 1.04 && thrKT(null) === 1.06)
  // Starting point: the guide's weekly km
  const low: Profile = { ...q0, runWeek: 7 }
  ok('start: under 10 km a week, +20% a week; from 10 km, +10%', runRateT(low, 40) === 1.2 && runRateT(low, 80) === 1.1)
  ok('start: under 10 km, the first block runs easy with strides', weekPlan(low, 0, undefined, []).find((x) => x.id === 'intervals')!.run!.type === 'easy' && weekPlan(low, 4, undefined, []).find((x) => x.id === 'intervals')!.run!.type === 'intervals')
  const lowRuns = (w: number) => weekPlan(low, w, undefined, []).filter((x) => x.kind === 'run').reduce((a, x) => a + x.durationMin, 0)
  const capNote = weekPlan(low, 0, undefined, []).flatMap((x) => x.notes ?? []).find((n) => n.k === 'cap')
  ok('start: 7 km a week caps week 1 below the coach table, with the reason', lowRuns(0) < weekPlan(q0, 0, undefined, []).filter((x) => x.kind === 'run').reduce((a, x) => a + x.durationMin, 0) && !!capNote?.text.includes('you run about'), [lowRuns(0), capNote?.text])
  ok('start: the cap grows each week from her starting point', lowRuns(2) > lowRuns(0), [lowRuns(0), lowRuns(1), lowRuns(2)])
  const big: Profile = { ...q0, runWeek: 35 }
  ok('start: 35 km a week scales easy and long runs up, 1.5 times the table at most', baseMins(big, 'long', 0) > baseMins(q0, 'long', 0) && baseMins(big, 'long', 0) <= baseMins(q0, 'long', 0) * 1.5 + 5 && baseMins(big, 'easy', 0) > baseMins(q0, 'easy', 0), [baseMins(q0, 'long', 0), baseMins(big, 'long', 0)])
  ok('start: "I don\'t know" keeps the coach table', baseMins({ ...q0, runWeek: null }, 'long', 0) === baseMins(q0, 'long', 0))
  // Single-run spike guard (Frandsen 2025)
  const wk = 2, mon2 = iso(dateOf(q0.startDate, wk, 0))
  const last30: RunLog = { type: 'run', key: '1:easy', week: 1, sessionId: 'easy', date: iso(addDays(parseIso(mon2), -5)), durationSec: 30 * 60, distanceKm: 5, rpe: 4 }
  const lg = runPlan(q0, 'long', wk, [last30])
  ok('spike: a long run stays within 10% of the longest run of the last 30 days (30 min: 33 min)', lg.totalMin === 33 && !!lg.notes?.some((n) => n.text.includes('longest run of the last 30 days')), [lg.totalMin, lg.notes])
  ok('spike: with no recent run, the plan keeps its minutes', runPlan(q0, 'long', wk, []).totalMin === baseMins(q0, 'long', wk))
}

// Coaching gaps, strength, load and safety (17 Dec 2026)
{
  const PUx = { slot: 'x', exId: 'push-up', sets: 3, repMin: 10, repMax: 20, rest: 60, main: false }
  const bwLog = (w: number, exId: string, reps: number[], rpe = 8, wt: number | null = null): StrengthLog => ({ type: 'strength', key: `${w}:upper`, week: w, sessionId: 'upper', date: dIso(w, 1), durationSec: 1800, exercises: [{ exId, rpe, sets: reps.map((r) => ({ w: wt as number, r, done: true })) }] })
  const L = [bwLog(W - 1, 'push-up', [12, 12, 12])]
  const norm = suggest(base, L, PUx, W)
  ok('SEC-1 body weight, no pain: +1 rep (13)', norm.reps === 13 && norm.tag === 'reps', norm)
  const pn = suggest(base, L, { ...PUx, pain: 'shoulder' }, W)
  ok('SEC-1 body weight with a painful zone: 20% fewer reps (12 to 10), tag protect, pain line', pn.reps === 10 && pn.tag === 'protect' && pn.why.includes('3 out of 10'), pn)
  const hd = suggest(base, L, { ...PUx, hold: true }, W)
  ok('CHG-4 body weight on a tired or sore day: same reps, tag hold', hd.reps === 12 && hd.tag === 'hold', hd)
  const hard = suggest(base, [bwLog(W - 1, 'push-up', [12, 12, 12], 9.5)], PUx, W)
  ok('MUS-9 body weight at RPE 9.5: same reps', hard.reps === 12 && hard.tag === 'hold', hard)
  const top = suggest(base, [bwLog(W - 1, 'push-up', [20, 20, 20])], PUx, W)
  ok('MUS-9 body weight at the top of the range: hold at 20', top.reps === 20 && top.tag === 'hold', top)
  const near = suggest(base, [bwLog(W - 1, 'push-up', [19, 20, 20])], PUx, W)
  ok('MUS-9 body weight one rep under the top: 20, never above', near.reps === 20 && near.tag === 'reps', near)
  // SEC-3: comeback and pain on the same loaded move: the lighter of the two
  const ret = { factor: 0.9, since: dIso(W, 0), week: W, weeks: 2, gap: 3 }
  const preWk = [W - 2, W - 3, W - 5].find((k) => !deloadWeek(base, k))!
  const preL = [sq(preWk, 0, 100, [8, 8, 8, 8])]
  const sqPe = pe(base, W, preL)
  const back = suggest(base, preL, { ...sqPe, ret }, W)
  const both = suggest(base, preL, { ...sqPe, ret, pain: 'knee' }, W)
  ok('SEC-3 comeback alone: 90% of the 100 kg pre-break load', back.weight === 90 && back.tag === 'return', back)
  ok('SEC-3 comeback with knee pain: the lighter of the two (80 kg, 20% under 100), tag protect', both.weight === 80 && both.tag === 'protect', both)
  // MUS-10: weighted pull-ups, 2 missed sessions in a row at the same belt load: one plate off
  const g2: Profile = { ...base, mode: 'strength', body: { weightKg: 80 } as Profile['body'] }
  const PUw = { slot: 'x', exId: 'pull-up', sets: 4, repMin: 5, repMax: 8, rest: 150, main: false }
  const m1 = [bwLog(W - 1, 'pull-up', [5, 4, 3, 3], 9, 10)]
  const one = suggest(g2, m1, PUw, W)
  ok('MUS-10 belt +10 kg, one missed session: same load, tag hold', one.weight === 10 && one.tag === 'hold', one)
  const two = suggest(g2, [bwLog(W - 2, 'pull-up', [5, 4, 3, 3], 9, 10), ...m1], PUw, W)
  ok('MUS-10 belt +10 kg, two missed sessions in a row: one plate off (+7.5 kg), tag down', two.weight === 7.5 && two.tag === 'down', two)
  // SEC-4: run-walk with a painful knee: 30% fewer repeats, same stage, the 3/10 line
  const rw: Profile = { ...base, runBase: false, fiveK: null }
  const wkN = [W, W + 1, W + 2].find((k) => !deloadWeek(rw, k))!
  const rwNo = runPlan(rw, 'easy', wkN, [])
  const kneeLog: Log[] = [{ ...run(wkN, 0, 'easy', 20, 2, 5), key: 'kp', stage: 0, pain: ['knee'] } as RunLog]
  const rwPain = runPlan(rw, 'easy', wkN, kneeLog)
  ok('SEC-4 run-walk with knee pain: 30% fewer repeats (8 to 6), same stage, 3/10 note', rwNo.walk === 0 && rwPain.walk === 0 && rwNo.summary.startsWith('8 ×') && rwPain.summary.startsWith('6 ×') && !!rwPain.notes?.some((n) => n.k === 'pain' && n.text.includes('3 out of 10')), [rwNo.summary, rwPain.summary, rwPain.notes])
  // Quality rotation by goal (founder, Dec 18, 2026): 5K and 10K drop the sub-threshold run, block 2 is race-specific
  const qOf = (kind: '5k' | '10k') => { const q: Profile = { ...base, block4: 0, race: { kind, date: iso(dateOf(start, 30, 5)) } }; return [0, 1, 2, 4, 5, 6].map((k) => qualityKindT(q, k)).join() }
  ok('quality 5K: threshold, 4 x 4, hills, then 1 km at 5K pace, 4 x 4, 1 km at 5K pace', qOf('5k') === 'thr,vo2,hills,k5,vo2,k5', qOf('5k'))
  ok('quality 10K: threshold, 4 x 4, hills, then threshold, 4 x 4, 2 km at 10K pace', qOf('10k') === 'thr,vo2,hills,thr,vo2,k10', qOf('10k'))
}

// Coaching gaps, running, race and week (17 Dec 2026)
{
  const nw: Profile = { ...base, block4: 0 } // a new member: 4-week blocks from week 0
  // COU-1, COU-5: the run count the offer reads, and no added run for a beginner
  ok('COU-1: balanced 4 days has 2 coach-built runs, so the added run is the 3rd', PL.baseRunCount(nw) === 2 && PL.baseRunCount({ ...nw, extraRuns: { n: 1, from: 0 } }) === 2)
  ok('COU-5: a beginner keeps no added run in her week', !sessionsFor({ ...nw, experience: 'beginner', extraRuns: { n: 2, from: 0 } }).some((id) => id === 'easy_b' || id === 'easy_c') && sessionsFor({ ...nw, extraRuns: { n: 1, from: 0 } }).includes('easy_b'))
  // COU-3: load growth stays invisible
  const grownWhy = runPlan(nw, 'long', 9, [], { grow: 1.5 }).paceWhy
  ok('COU-3: a run grown by the load reads no growth line', !grownWhy.includes('A little longer') && !grownWhy.includes('ready for it'), grownWhy)
  // COU-7: "Not running now"
  const zero: Profile = { ...nw, days: [0, 1, 2, 3, 4], runWeek: 0 }
  const zNote = weekPlan(zero, 0, undefined, []).flatMap((x) => x.notes ?? []).find((n) => n.k === 'cap')
  ok('COU-7: from zero, the cap note says short runs first, never "about 0 min"', !!zNote && zNote.text.includes('you start with short runs') && !zNote.text.includes('0 min a week'), zNote?.text)
  // COU-8: 80/20 reads the real minutes of the week
  const few = runPlan(nw, 'intervals', 5, [], { easyMin: 30 }), lots = runPlan(nw, 'intervals', 5, [], { easyMin: 240 })
  const repsOf = (r: { summary: string }) => Number(r.summary.split(' ')[0])
  ok('COU-8: more real easy minutes leave room for more quality reps', repsOf(lots) > repsOf(few), [few.summary, lots.summary])
  const ex1: Profile = { ...nw, days: [0, 1, 3, 5], extraRuns: { n: 1, from: 0 } }
  const wk1 = weekPlan(ex1, 5, undefined, []).filter((x) => x.kind === 'run' && x.run && x.day != null)
  const q1 = wk1.find((x) => x.id === 'intervals' && x.run!.type === 'intervals')
  const share = q1 ? PL.hardMin(q1.run!) / wk1.reduce((a, x) => a + x.run!.totalMin, 0) : 0
  ok('COU-8: with an added run, hard time stays at 20% of the real week (rounding aside)', !!q1 && share <= 0.21 && repsOf(q1.run!) >= repsOf(runPlan({ ...ex1, extraRuns: undefined }, 'intervals', 5, [])), [share, q1?.run?.summary])
  // COU-9: a tired check-in on a run of 1 hour or more
  const lg = weekPlan({ ...nw, days: [0, 1, 2, 3, 4] }, 1, undefined, []).find((x) => x.id === 'long')!
  const long75 = { ...lg, durationMin: 75, run: { ...lg.run!, totalMin: 75, summary: '1h15 long run' } }
  const tiredLong = adaptSession(nw, long75, 'tired')
  ok('COU-9: Tired on a 1h15 long run reads "56 min long run", never "56h15"', tiredLong.run!.summary === '56 min long run', tiredLong.run!.summary)
  // COU-12: the session line names the quality run
  const ivs = weekPlan(nw, 1, undefined, []).find((x) => x.id === 'intervals')!
  ok('COU-12: the session line names the quality run, no "Speed ... 5K race pace"', !sessionFocus(ivs).startsWith('Speed') && sessionFocus(ivs).includes(ivs.run!.summary), sessionFocus(ivs))
  // CMP-2: a race cap never cuts the normal plan
  const b5: Profile = { ...nw, days: [0, 1, 2, 3, 4] }
  const r5k: Profile = { ...b5, race: { kind: '5k', date: dIso(16, 5) } }
  const longs = Array.from({ length: 15 }, (_, w) => [baseMins(b5, 'long', w), baseMins(r5k, 'long', w)])
  ok('CMP-2: a 5K keeps the long run of the plan (70 min in block 4), the cap only bounds the bonus', longs.every(([a, b]) => b >= a) && longs[14][1] === 70, longs)
  const rHalf: Profile = { ...b5, race: { kind: 'half', date: dIso(16, 5) } }
  ok('CMP-2: a half still grows the long run, up to its 105-min cap', baseMins(rHalf, 'long', 13) > baseMins(b5, 'long', 13) && baseMins(rHalf, 'long', 13) <= 105, [baseMins(b5, 'long', 13), baseMins(rHalf, 'long', 13)])
  // CMP-6: "How much does this race matter?" in Profile and Progress
  const sf: Profile = { ...nw, priority: 'strength' }
  ok('CMP-6: asked to strength first with a dated race the plan trains for, only', asksLead(sf, 'half', dIso(12, 5)) && !asksLead(nw, 'half', dIso(12, 5)) && !asksLead(sf, 'powerlifting', dIso(12, 5)) && !asksLead(sf, 'half', '') && !asksLead({ ...sf, mode: 'strength' }, 'half', dIso(12, 5)))
  ok('CMP-6: "It\'s my main goal" makes the plan balanced, "I want to finish it" keeps strength first', leadPatch('goal').priority === 'balanced' && !('priority' in leadPatch('finish')))
  // CMP-9: run + stations counts as hard time
  const hx: Profile = { ...nw, race: { kind: 'hyrox', date: iso(dateOf(start, 12, 5)) } }
  const sx = weekPlan(hx, 5, undefined, []).find((x) => x.id === 'intervals')!.run!
  ok('CMP-9: run + stations counts its runs and stations as hard time', !!sx.stations && PL.hardMin(sx) > 0 && PL.hardMin(sx) >= sx.totalMin - 20 - 5 * 1.5, [sx.totalMin, PL.hardMin(sx)])
  // SEM-4: the short first week starts with a lifting session
  const thu: Profile = { ...nw, firstDay: 3 }
  const fw = weekPlan(thu, 0, undefined, [])
  ok('SEM-4: sign-up Thursday, balanced 4 days: full A Thursday, easy run Saturday', fw.find((x) => x.id === 'full_a')!.day === 3 && fw.find((x) => x.id === 'easy')!.day === 5, fw.map((x) => [x.id, x.day]))
  // SEM-5: both full bodies outrank intervals and easy runs
  const rc = reconcile(nw, 1, 3, undefined, [], [])!
  ok('SEM-5: nothing done Monday and Tuesday, Thursday: full A and full B stay, the runs drop', rc.assign!.full_a != null && rc.assign!.full_b != null && rc.assign!.intervals == null && rc.assign!.easy == null, rc.assign)
  ok('SEM-5: strength first on 6 days with 4 days left keeps legs and upper body twice', PL.keepFor(['lower', 'upper', 'lower_b', 'upper_b', 'easy', 'intervals'], 4).join() === 'lower,upper,lower_b,upper_b')
  ok('SEM-5: running first on 5 days with 3 days left keeps both full bodies and the quality run', PL.keepFor(['full_a', 'easy', 'intervals', 'long', 'full_b'], 3).join() === 'full_a,full_b,intervals')
  ok('SEM-5: a full body done counts: 1 day left keeps the other one', PL.keepFor(['full_b', 'easy', 'intervals'], 1, undefined, ['full_a']).join() === 'full_b')
  // SEM-6: the real reason a session has no day
  const dropped = weekPlan(nw, 1, rc, []).find((x) => x.id === 'easy')!
  ok('SEM-6: a session dropped for lack of days says so', dropped.day == null && dropped.why === 'No free day left this week.', dropped.why)
  // ECH gap 2: the session time counts the warm-up sets the session shows
  const lo = weekPlan(baseLU, 1, undefined, []).find((x) => x.id === 'lower')!
  const shown = lo.exercises.reduce((a, e, i) => a + (exById(e.exId).loadType === 'time' ? 0 : warmupOf(lo.exercises, i, exById(e.exId).loadType === 'weight' ? suggest(baseLU, [], e, 1).weight : null, suggest(baseLU, [], e, 1).reps, gridOf(exById(e.exId), 'kg')).length), 0)
  const st2 = PL.strengthTime(lo.exercises, false, { p: baseLU, logs: [], w: 1 })
  ok('ECH-08: warm-up time = the ramp sets the session screen shows, 75 s each, plus the joint warm-up (6 min on legs)', st2.ramp === shown * 75 && st2.warmup === 360 && shown >= 4, [st2.ramp, shown])
}

// ---------- Warm-up, strength and fuel (18 Dec 2026) ----------
{
  const P = (exId: string, extra: Partial<PlannedExercise> = {}): PlannedExercise => ({ slot: `t.${exId}`, exId, sets: 3, repMin: 5, repMax: 8, rest: 120, main: false, ...extra })
  const txt = (xs: PlannedExercise[], beginner = false, ran = false) => jointWarmup(xs, beginner, ran).map((r) => `${r.joint} · ${r.drill}`)
  // ECH-01: 3 min of easy cardio, then 1 drill with a dose per joint
  const legsW = txt([P('back-squat')])
  ok('ECH-01: legs: easy cardio, then hips, knees and ankles, each with its drill', JSON.stringify(legsW) === JSON.stringify(['Easy cardio · 3 min', 'Hips · 10 leg swings a side', 'Knees · 10 bodyweight squats', 'Ankles · 10 knee-to-wall rocks a side']), legsW)
  const upW = txt([P('bench')])
  ok('ECH-01: upper body: shoulders, then elbows and wrists', JSON.stringify(upW) === JSON.stringify(['Easy cardio · 3 min', 'Shoulders · 15 arm circles, then 15 band pull-aparts or 10 scapular push-ups', 'Elbows and wrists · 10 wrist circles and 10 push-ups']), upW)
  ok('ECH-01: a beginner does incline push-ups', txt([P('bench')], true)[2] === 'Elbows and wrists · 10 wrist circles and 10 incline push-ups', txt([P('bench')], true))
  ok('ECH-01: full body: the 5 joints after the cardio', txt([P('back-squat'), P('bench')]).length === 6 && txt([P('back-squat'), P('bench')]).slice(1).map((x) => x.split(' · ')[0]).join() === 'Hips,Knees,Ankles,Shoulders,Elbows and wrists')
  ok('ECH-01: about 5 min of drills after the cardio: legs 6 min, upper 5, full body 8 in all', jointWarmupSec([P('back-squat')]) === 360 && jointWarmupSec([P('bench')]) === 300 && jointWarmupSec([P('back-squat'), P('bench')]) === 480)
  // ECH-01: no cardio row after a run in the last 2 hours
  ok('ECH-01: after a recent run the cardio row goes', txt([P('back-squat')], false, true)[0] === 'Hips · 10 leg swings a side' && txt([P('back-squat')], false, true).length === 3)
  const now = new Date('2026-12-18T12:00:00')
  const rl = (startHm: string | undefined, min: number): RunLog => ({ type: 'run', key: `r${startHm}`, week: 0, sessionId: 'easy', date: '2026-12-18', durationSec: min * 60, distanceKm: 5, rpe: 5, ...(startHm ? { start: startHm } : {}) })
  ok('ECH-01: a run ended 1 h ago counts as a warm-up', ranRecently([rl('10:30', 30)], now))
  ok('ECH-01: a run ended 3.5 h ago does not, nor a run with no start time, nor a run not started yet', !ranRecently([rl('08:00', 30)], now) && !ranRecently([rl(undefined, 30)], now) && !ranRecently([rl('13:00', 30)], now))
  // ECH-01: a painful zone gets 1 extra drill, right under its joint
  const kneeW = txt([P('back-squat', { pain: 'knee' })])
  ok('ECH-01: knee pain adds a wall sit under the knees row', kneeW[3] === 'Knees · 30 s wall sit' && kneeW[2] === 'Knees · 10 bodyweight squats' && kneeW.length === 5, kneeW)
  const backW = txt([P('rdl', { painSwap: { from: 'deadlift', zone: 'back' } })])
  ok('ECH-01: back pain adds a lower back row at the end', backW[backW.length - 1] === 'Lower back · 10 cat-cows' && backW.length === 5, backW)
  ok('ECH-08: the extra drill counts 1 min in the session time', jointWarmupSec([P('back-squat', { pain: 'knee' })]) === 420)
  // ECH-08: the painful zone's extra ramp set at 40%
  const kg = (id: string) => gridOfT(exById(id), 'kg')
  const sqPain = warmupOf([P('back-squat', { main: true, pain: 'knee' })], 0, 100, 5, kg('back-squat')).map((u) => `${u.w}x${u.r}`).join(' ')
  ok('ECH-08: knee pain, squat at 100 kg: 1 more set at 40% (40 x 5) in the ramp', sqPain === '20x10 40x5 40x5 55x3 70x2 85x1', sqPain)
  const rdlPain = warmupOf([P('back-squat', { main: true }), P('rdl', { pain: 'back' })], 1, 85, 10, kg('rdl')).map((u) => `${u.w}x${u.r}`).join(' ')
  ok('ECH-08: back pain, RDL 85 kg after the squat: 35 x 10, then the lighter set', rdlPain === '35x10 50x10', rdlPain)
  ok('ECH-08: only the first move of a painful zone gets it', warmupOf([P('back-squat', { main: true, pain: 'knee' }), P('leg-press', { pain: 'knee' })], 1, 150, 10, kg('leg-press')).length === 1)

  // MUS-03 / MUS-17: calves for hybrid athletes
  const wk = [W, W + 1, W + 2, W + 3].find((w) => !deloadWeek(base, w))!
  const dl = [W, W + 1, W + 2, W + 3, W + 4, W + 5].find((w) => deloadWeek(base, w))
  const sess = (p: Profile, id: string, w = wk, logs: Log[] = []) => weekPlan(p, w, undefined, logs).find((x) => x.id === id)
  const fb = sess(base, 'full_b')!
  const calf = fb.exercises[fb.exercises.length - 1]
  ok('MUS-03: hybrid full body B ends with single-leg calf raises, 10 to 15 reps', calf.exId === 'single-leg-calf-raise' && calf.repMin === 10 && calf.repMax === 15 && calf.sets === 3, calf)
  ok('MUS-03: hybrid strength first, full body B ends with calf raises too', sess(baseLU, 'full_b')?.exercises.at(-1)?.exId === 'single-leg-calf-raise', sess(baseLU, 'full_b')?.exercises.map((e) => e.exId))
  const lb6 = weekPlan({ ...baseLU, days: [0, 1, 2, 3, 4, 5] }, wk, undefined, []).find((x) => x.id === 'lower_b')
  ok('MUS-03: hybrid strength first on 6 days, lower body B ends with calf raises', lb6?.exercises.at(-1)?.exId === 'single-leg-calf-raise', lb6?.exercises.map((e) => e.exId))
  const so: Profile = { ...base, mode: 'strength' }
  ok('MUS-03: strength mode adds no calf raise', weekPlan(so, wk, undefined, []).every((x) => x.exercises.every((e) => e.exId !== 'single-leg-calf-raise')))
  ok('MUS-07: the calf raise never rotates', [wk, wk + 3, wk + 6].every((w) => (weekPlan(base, w, undefined, []).find((x) => x.id === 'full_b')?.exercises ?? []).some((e) => e.exId === 'single-leg-calf-raise')))
  ok('MUS-07: the calf raise has no video and still renders (cues, no media)', !exById('single-leg-calf-raise').video && exById('single-leg-calf-raise').cues!.length === 3)
  const calfLog = (r: number, rpe: number): StrengthLog => ({ type: 'strength', key: 'c', week: wk - 1, sessionId: 'full_b', date: dIso(wk - 1, 3), durationSec: 3600, exercises: [{ exId: 'single-leg-calf-raise', rpe, sets: [r, r, r].map((x) => ({ w: 0, r: x, done: true })) }] })
  const up = suggest(base, [calfLog(15, 8)], { ...calf, sets: 3 }, wk)
  ok('MUS-17: 3 x 15 at body weight: a dumbbell in hand, back to 10 reps', up.tag === 'up' && up.weight === 2.5 && up.reps === 10 && up.why.startsWith('Dumbbell in hand: you hit 3 × 15 at body weight last time'), up)
  ok('MUS-17: under 15 reps the calf raise adds reps', suggest(base, [calfLog(12, 8)], { ...calf, sets: 3 }, wk).weight == null)

  // MUS-20: the jump primer
  const fa = sess(base, 'full_a')!
  ok('MUS-20: balanced, full body A opens with the primer, 2 sets of 5 squat jumps or 20 s of pogo hops', isPrimer(fa.exercises[0]) && fa.exercises[0].sets === 2 && ['squat-jump', 'pogo-hop'].includes(fa.exercises[0].exId), fa.exercises.map((e) => [e.exId, e.sets]))
  ok('MUS-20: the main lift comes right after the primer', fa.exercises[1].main, fa.exercises.map((e) => e.exId))
  ok('MUS-20: running first, full body A opens with the primer too', isPrimer(sess({ ...base, priority: 'run' }, 'full_a')!.exercises[0]))
  ok('MUS-20: no primer in full body B', !sess(base, 'full_b')!.exercises.some(isPrimer))
  ok('MUS-20: strength first: no primer in lower body', !weekPlan(baseLU, wk, undefined, []).some((x) => x.exercises.some(isPrimer)))
  ok('MUS-20: primerOn holds for balanced, not for strength mode', PL.primerOn(base, wk) && !PL.primerOn(so, wk) && !PL.primerOn(baseLU, wk))
  ok('MUS-20: no primer in run-walk', !PL.primerOn({ ...base, runBase: false }, wk))
  ok('MUS-20: no primer in a deload week', dl != null && !PL.primerOn(base, dl) && !(sess(base, 'full_a', dl)?.exercises ?? []).some(isPrimer), dl)
  const bg: Profile = { ...base, experience: 'beginner', planFrom: wk - 2 }
  ok('MUS-20: no primer in a beginner\'s first 4 weeks, then yes', !PL.primerOn(bg, wk) && !PL.primerOn(bg, wk + 1) && PL.primerOn({ ...bg, planFrom: wk - 4 }, wk))
  ok('MUS-20: no primer with knee or ankle pain, back pain keeps it', !PL.primerOn(base, wk, [sq(wk, 0, 100, [8, 8, 8], 8, { pain: ['knee'] })]) && !PL.primerOn(base, wk, [sq(wk, 0, 100, [8, 8, 8], 8, { pain: ['ankle'] })]) && PL.primerOn(base, wk, [sq(wk, 0, 100, [8, 8, 8], 8, { pain: ['back'] })]))
  ok('MUS-20: no primer in pregnancy', !PL.primerOn({ ...base, care: { pregnant: true } }, wk))
  const pr = suggest(base, [], fa.exercises[0], wk)
  ok('MUS-20: the primer never climbs, "Primer" chip and its line', pr.tag === 'primer' && pr.weight == null && pr.sets === 2 && /^Primer: 2 × (5|20 s), fast and light, full rest between sets\.$/.test(pr.why), pr)
  ok('MUS-20: no warm-up set before the primer, the squat after it keeps its full ramp', warmupOf(fa.exercises, 0, null, 5, kg(fa.exercises[0].exId)).length === 0 && rampKind(fa.exercises, 1) === 'full')
  const sj = PL.strengthTime(fa.exercises, false, { p: base, logs: [], w: wk }), nj = PL.strengthTime(np(fa.exercises), false, { p: base, logs: [], w: wk })
  ok('ECH-08 / MUS-20: the session time counts the primer and an 8 min warm-up on full body', sj.warmup === 480 && sj.total > nj.total, [sj, nj])
  // NUT-03 / NUT-17: no cut on a big day
  const S1 = '2026-11-30'
  const ex1: Profile = { name: 'A', mode: 'hybrid', priority: 'balanced', days: [0, 1, 3, 5], experience: 'intermediate', setup: 'gym', fiveK: 1500, baselines: {}, startDate: S1, firstDay: null, swaps: {} }
  const b1 = { sex: 'male' as const, age: 30, heightCm: 180, weightKg: 88, goalKg: 82 }
  const ready = (extra: FuelState = {}): FuelState => ({ goalSet: S1, health: { flags: [], date: S1 }, checkIns: [{ date: S1, kg: 88, yes: false }], ...extra })
  const wl = fuelLoads(ex1, 1)
  const ivDay = wl.items.find((x) => x.id === 'intervals')!.day!, faDay = wl.items.find((x) => x.id === 'full_a')!.day!
  const longWk = { ...wl, items: wl.items.map((x) => (x.id === 'intervals' ? { ...x, min: 105 } : x)) } // 1h45 of running that day
  const at = (d: number) => iso(dateOf(S1, 1, d))
  const big = fuelTarget(b1, ex1, 1, [], [], ready({ frozen: longWk, today: at(ivDay) }))
  const rest = fuelTarget(b1, ex1, 1, [], [], ready({ frozen: longWk, today: at(2) }))
  const plain = fuelTarget(b1, ex1, 1, [], [], ready({ frozen: wl, today: at(2) }))
  ok('NUT-03: the plain week has no big day and a cut', plain.training!.heavyDays.length === 0 && plain.direction === 'lose' && plain.raw!.deficit > 0, plain.training!.heavyDays)
  ok('NUT-03: a day with 1h45 of running: no cut, the target is maintenance', big.kcal === big.maintenance && big.kcal! > rest.kcal!, [big.kcal, big.maintenance, rest.kcal])
  ok('NUT-03: the card says why', big.lines[1] === 'Big training day: no cut today, you eat at maintenance to fuel it.', big.lines)
  ok('NUT-03: the why sheet names the other days\' number', big.why.includes(`Today is a big training day: no cut. Other days: ${(rest.maintenance! - rest.kcal!).toLocaleString('en-US')} kcal less, so about ${rest.kcal!.toLocaleString('en-US')} kcal.`), big.why)
  ok('NUT-03: other days keep the same cut, nothing moved to them', rest.kcal === plain.kcal && rest.raw!.deficit === plain.raw!.deficit, [rest.kcal, plain.kcal])
  ok('NUT-03: protein stays on the cut rate on the big day', big.proteinG === rest.proteinG && big.direction === 'lose')
  ok('NUT-03 / NUT-14: the expected loss counts the 6 cut days only', Math.abs(big.raw!.expectedKgPerWeek - plain.raw!.expectedKgPerWeek * 6 / 7) < 1e-9, [big.raw!.expectedKgPerWeek, plain.raw!.expectedKgPerWeek])
  ok('NUT-17: the tip says no cut that day', big.tips[0] === `${DAY_LONG_T[ivDay]}, 1h45 run: eat a carb-rich snack before and refuel after. No cut that day: you eat at maintenance.`, big.tips)
  const twoWk = { ...wl, items: [...wl.items, { ...wl.items.find((x) => x.id === 'easy')!, day: faDay }] }
  const two = fuelTarget(b1, ex1, 1, [], [], ready({ frozen: twoWk, today: at(faDay) }))
  ok('NUT-03: 2 sessions on one day is a big day too', two.kcal === two.maintenance && two.tips[0] === `${DAY_LONG_T[faDay]}, 2 sessions: eat a carb-rich snack before and refuel after. No cut that day: you eat at maintenance.`, [two.kcal, two.maintenance, two.tips])
  const live = fuelTarget(b1, ex1, 1, [], [], ready({ frozen: wl, today: at(ivDay) }))
  ok('NUT-04: the big days come from the week frozen on Monday', live.kcal === plain.kcal && live.training!.heavyDays.length === 0)
  const keep = fuelTarget({ ...b1, goalKg: 88 }, ex1, 1, [], [], ready({ frozen: longWk, today: at(ivDay) }))
  const keepRest = fuelTarget({ ...b1, goalKg: 88 }, ex1, 1, [], [], ready({ frozen: longWk, today: at(2) }))
  ok('NUT-17: at maintenance the number does not move and the tip says so', keep.kcal === keepRest.kcal && keep.tips[0].endsWith('refuel after. Your daily number stays the same.') && keep.lines[1] !== big.lines[1], [keep.kcal, keepRest.kcal, keep.tips])
}

// Running, races and week (18 Dec 2026)
import { walkBridge as walkBridgeT, walkRunSec as walkRunSecT, WALK_STAGES as WALK_STAGES_T } from '../src/engine/coach'
{
  const nw: Profile = { ...base, block4: 0 } // 4-week blocks from week 0: deloads in weeks 3, 7, 11
  // ---- COU-20: run-walk graduation bridge ----
  const rw: Profile = { ...nw, runBase: false, fiveK: null }
  const wsec = (st: number) => { const [r, wk, n] = WALK_STAGES_T[st]; return 600 + n * r + (n - 1) * wk }
  // 16 comfortable run-walks, 2 per stage, 4 a week in weeks 0 to 3: stage 8 done on Saturday of week 3
  const walks: Log[] = Array.from({ length: 16 }, (_, i) => ({ ...run(Math.floor(i / 4), [0, 1, 3, 5][i % 4], 'easy', 0, 3, 5), durationSec: wsec(Math.floor(i / 2)), key: `rw${i}`, stage: Math.floor(i / 2) }) as RunLog)
  ok('COU-20 guard: a stage 8 run-walk counts 30 min of running', walkRunSecT(walks[15] as RunLog) === 1800 && walkRunSecT({ ...(walks[15] as RunLog), durationSec: 600 + 3 * 900 + 2 * 60 } as RunLog) === 1800, walkRunSecT(walks[15] as RunLog))
  ok('COU-20 bridge: weeks 4 to 7 after stage 8 in week 3 (its rest reads as week 1)', walkStage(rw, walks) == null && walkBridgeT(rw, walks, 3) === 1 && walkBridgeT(rw, walks, 4) === 1 && walkBridgeT(rw, walks, 7) === 4 && walkBridgeT(rw, walks, 8) == null && walkBridgeT({ ...rw, runBase: true }, walks, 4) == null)
  const e4 = runPlan(rw, 'easy', 4, walks), i4 = runPlan(rw, 'intervals', 4, walks)
  ok('COU-20 bridge week 1: the easy run is 30 min non-stop', e4.totalMin === 30 && e4.walk == null, [e4.totalMin, e4.notes])
  ok('COU-20 bridge: no quality, an easy run with 4 strides and the reason', i4.type === 'easy' && i4.steps.filter((x) => x.label.startsWith('Stride')).length === 4 && !!i4.notes?.some((n) => n.k === 'walk' && n.text.startsWith('Week 1 of 4 after run-walk')), [i4.type, i4.notes])
  ok('COU-20 bridge: no quality for a beginner either, nor in week 4', runPlan({ ...rw, experience: 'beginner' }, 'intervals', 5, walks).type === 'easy' && runPlan(rw, 'intervals', 6, walks).type === 'easy')
  const w4: Log[] = [...walks, run(4, 0, 'easy', 30, 4, 5), run(4, 3, 'intervals', 30, 4, 5, { easy: true })]
  const e5 = runPlan(rw, 'easy', 5, w4)
  ok('COU-20 bridge week 2: the run grows 10% through the single-run guard (30 to 33 min)', e5.totalMin === 33 && !!e5.notes?.some((n) => n.k === 'cap' && n.text.includes('10% longer')), [e5.totalMin, e5.notes])
  ok('COU-20 after the bridge: the quality run is back (no bridge note)', !runPlan(rw, 'intervals', 9, w4).notes?.some((n) => n.k === 'walk'))
  ok('COU-12: a run-walk log now counts in the single-run guard', runPlan({ ...rw, runBase: true }, 'easy', 4, walks).totalMin <= 33, runPlan({ ...rw, runBase: true }, 'easy', 4, walks).totalMin)

  // ---- CMP-11: recovery by race distance (race on Sunday of week 12) ----
  const R = 12
  const rp = (kind: RaceKind): Profile => ({ ...nw, days: [0, 1, 2, 3, 4], race: { kind, date: dIso(R, 6) } })
  const easyAfter = (kind: RaceKind, w: number) => runPlan(rp(kind), 'easy', w, [])
  const noRace: Profile = { ...nw, days: [0, 1, 2, 3, 4] }
  // without the race, week 15 would be the 8-week deload: the compare profile took its deload in week 11 instead
  const easyNo = (w: number) => runPlan({ ...noRace, deloads: [{ w: 11, why: 'x' }] }, 'easy', w, []).totalMin
  const near5 = (x: number, y: number) => Math.abs(x - y) <= 5
  const k5 = rp('5k')
  ok('CMP-11 5K: the week after, runs 20% shorter', near5(easyAfter('5k', R + 1).totalMin, easyNo(R + 1) * 0.8) && !!easyAfter('5k', R + 1).notes?.some((n) => n.text.startsWith('Week after your race: 20% less running.')), [easyAfter('5k', R + 1).totalMin, easyNo(R + 1)])
  const q5 = (d: number) => runPlan(k5, 'intervals', R + 1, [], { day: d, easyMin: 240 })
  ok('CMP-11 5K: day 1 an easy run, day 3 easy with 4 strides, day 5 the quality run', q5(0).type === 'easy' && !q5(0).steps.some((x) => x.label.startsWith('Stride')) && q5(2).type === 'easy' && q5(2).steps.some((x) => x.label.startsWith('Stride')) && q5(4).type === 'intervals', [q5(0).notes, q5(2).notes, q5(4).type])
  ok('CMP-11 5K: lifting normal the week after', plannedExercises(k5, 'full_a', R + 1)[0].sets === plannedExercises(noRace, 'full_a', R + 1)[0].sets)
  const k10 = rp('10k')
  ok('CMP-11 10K: as before, runs 40% shorter, no quality, nothing 2 weeks after', near5(easyAfter('10k', R + 1).totalMin, easyNo(R + 1) * 0.6) && runPlan(k10, 'intervals', R + 1, []).type === 'easy' && PL.afterRace(k10, R + 2) == null)
  const hm = rp('half')
  const hw = weekPlan(hm, R + 1, undefined, [])
  const legDays = hw.filter((x) => x.kind === 'strength' && (x.id === 'full_a' || x.id === 'full_b' || x.id === 'lower')).map((x) => x.day)
  ok('CMP-11 half: no leg session in the 2 days after the race (Monday, Tuesday)', legDays.every((d) => d == null || d >= 2), hw.map((x) => [x.id, x.day]))
  const moved = hw.find((x) => x.notes?.some((n) => n.text.startsWith('Moved from')))
  ok('CMP-11 half: a leg session moved out says why', !!moved, hw.map((x) => [x.id, x.day, x.notes]))
  const fa = np(plannedExercises(hm, 'full_a', R + 1)), fa0 = np(plannedExercises(noRace, 'full_a', R + 1))
  ok('CMP-11 half: leg moves 1 set lighter the week after, upper body unchanged', fa[0].sets === fa0[0].sets - 1 && fa[1].sets === fa0[1].sets && !fa[0].lighter, [fa.map((e) => e.sets), fa0.map((e) => e.sets)])
  ok('CMP-11 half: 2 weeks after, runs 20% shorter, threshold or sub-threshold only', near5(easyAfter('half', R + 2).totalMin, easyNo(R + 2) * 0.8) && Array.from({ length: 6 }, (_, k) => qualityKindT({ ...hm, race: { kind: 'half', date: dIso(R + k, 6) } }, R + k + 2)).every((q) => q === 'thr' || q === 'sub' || q === 'sub10'))
  ok('CMP-11 HYROX, ATHX, DEKA recover like a half marathon', ['hyrox', 'athx', 'deka-fit'].every((k) => PL.afterRace(rp(k as RaceKind), R + 2)?.q === 'thr' && PL.afterRace(rp(k as RaceKind), R + 1)?.rule.noLegs === 2))
  const mr = rp('marathon')
  const mw = weekPlan(mr, R + 1, undefined, [])
  ok('CMP-11 marathon: no leg session in the 3 days after the race', mw.filter((x) => x.kind === 'strength').every((x) => x.day == null || x.day >= 3), mw.map((x) => [x.id, x.day]))
  ok('CMP-11 marathon: runs 60%, 40%, then 20% shorter', near5(easyAfter('marathon', R + 1).totalMin, easyNo(R + 1) * 0.4) && near5(easyAfter('marathon', R + 2).totalMin, easyNo(R + 2) * 0.6) && near5(easyAfter('marathon', R + 3).totalMin, easyNo(R + 3) * 0.8) && PL.afterRace(mr, R + 4) == null, [1, 2, 3].map((k) => [easyAfter('marathon', R + k).totalMin, easyNo(R + k)]))
  const m2 = runPlan(mr, 'intervals', R + 2, [], { easyMin: 240 })
  ok('CMP-11 marathon: week+2 strides only, week+3 sub-threshold only', m2.type === 'easy' && m2.steps.some((x) => x.label.startsWith('Stride')) && ['sub', 'sub10'].includes(qualityKindT(mr, R + 3)))
  const mfa = np(plannedExercises(mr, 'full_a', R + 1))
  ok('CMP-11 marathon: leg moves 1 set lighter at 90% load the week after', mfa[0].sets === fa0[0].sets - 1 && mfa[0].lighter === 0.9 && !mfa[1].lighter)
  const sqLog: Log[] = [{ type: 'strength', key: 'm1', week: R - 3, sessionId: 'full_a', date: dIso(R - 3, 0), durationSec: 3600, exercises: [{ exId: mfa[0].exId, rpe: 8, sets: [100, 100, 100].map((x) => ({ w: x, r: 6, done: true })) }] }]
  const sg9 = suggest(mr, sqLog, mfa[0], R + 1), sgN = suggest(mr, sqLog, { ...mfa[0], lighter: undefined }, R + 1)
  ok('CMP-11 marathon: the suggested load is 90% of the usual one, with the reason', sgN.weight != null && sg9.weight === gridOf(exById(mfa[0].exId), 'kg').round(sgN.weight * 0.9) && sg9.why.startsWith('Week after your race'), [sg9, sgN.weight])
  const after90: Log[] = [...sqLog, { ...(sqLog[0] as StrengthLog), key: 'm2', week: R + 1, date: dIso(R + 1, 4), exercises: [{ exId: mfa[0].exId, rpe: 6, sets: [90, 90].map((x) => ({ w: x, r: 6, done: true })) }] }]
  const back = suggest(mr, after90, np(plannedExercises(mr, 'full_a', R + 4))[0], R + 4)
  ok('CMP-11 marathon: the 90% week never lowers the next loads', (back.weight ?? 0) >= 100, back)
  // weekly cap: 200 min in the last build week, light weeks after it
  const capLogs: Log[] = [[R - 2, 70], [R - 1, 35], [R, 20], [R + 1, 20]].flatMap(([k, m]) => [0, 2, 4].map((d) => run(k, d, d === 4 ? 'long' : 'easy', m, m / 6, 5, { key: `c${k}${d}` })))
  const capNote = (p: Profile, w: number) => weekPlan(p, w, undefined, capLogs).flatMap((x) => x.notes ?? []).find((n) => n.k === 'cap' && n.text.startsWith('Run time capped'))
  ok('CMP-11 cap: after a 10K the cap reads the last build week, so it no longer drags', !capNote(k10, R + 2), capNote(k10, R + 2)?.text)

  // ---- SEM-07 / SEM-11: easy run and legs on a shared day ----
  const rf: Profile = { ...nw, priority: 'run', days: [0, 1, 2, 3, 4] } // full A, easy, intervals, long, full B
  const fDay = weekPlan(rf, 1, undefined, []).find((x) => x.id === 'full_a')!.day!
  const same = (p: Profile, id: 'easy' | 'long') => weekPlan(p, 1, { assign: { [id]: fDay }, note: '', seen: true }, []).filter((x) => x.day === fDay)
  const bEasy = same({ ...nw, days: [0, 1, 2, 3, 4] }, 'easy')
  ok('SEM-07 balanced: an easy run on a leg day comes after the lift', bEasy.map((x) => x.kind).join() === 'strength,run' && !!bEasy[0].notes?.some((n) => n.text === 'Lift first, then your easy run right after, or later today.'), bEasy.map((x) => [x.id, x.notes]))
  const rEasy = same(rf, 'easy')
  ok('SEM-07 running first: an easy run before legs goes first, 30 min at most', rEasy.map((x) => x.kind).join() === 'run,strength' && rEasy[0].durationMin <= 30 && !!rEasy[0].notes?.some((n) => n.text.startsWith('Easy run first, 30 min at most')), rEasy.map((x) => [x.id, x.durationMin, x.notes]))
  const rLong = same(rf, 'long')
  ok('SEM-07: the long run keeps run first, lift 6 hours later', rLong[0].kind === 'run' && !!rLong[0].notes?.some((n) => n.text === '2 sessions today: run first, lift at least 6 hours later.'), rLong.map((x) => [x.id, x.notes]))
  const ex1: Profile = { ...nw, extraRuns: { n: 1, from: 0 } }
  const exDay = weekPlan(ex1, 1, undefined, []).find((x) => x.id === 'easy_b')!
  const exLift = weekPlan(ex1, 1, undefined, []).find((x) => x.kind === 'strength' && x.day === exDay.day)
  ok('SEM-11: an added run after a lift reads "Lift first", never "Upper body today"', !exLift || (!!exLift.notes?.some((n) => n.text.startsWith('Lift first')) && !exDay.why.startsWith('Upper body')), [exDay.day, exDay.why, exLift?.notes])

  // ---- SEM-05: back-to-back leg days ----
  const we: Profile = { ...nw, mode: 'strength', days: [5, 6] }
  const ww = weekPlan(we, 1, undefined, [])
  const second = ww.find((x) => x.day === 6)!, first = ww.find((x) => x.day === 5)!
  const tplLunge = second.exercises.find((e) => e.slot === 'full_b.3')
  ok('SEM-05 weekend only: the day after legs, lunges become a core or upper body move', second.id === 'full_b' && !!tplLunge && !['lunge', 'squat', 'hinge'].includes(exById(tplLunge.exId).pattern), [second.id, tplLunge && exById(tplLunge.exId).pattern])
  ok('SEM-05: its main lift keeps its sets, no load increase (hold), with the reason', second.exercises[0].main && second.exercises[0].hold === 'legs' && second.exercises[0].sets === plannedExercises(we, 'full_b', 1)[0].sets && !!second.notes?.some((n) => n.text.startsWith('Legs yesterday too:')), second.notes)
  // Dec 18, 2026: a held move says why in the plan's words, never "you said you feel off today" without a check-in
  const m0 = second.exercises[0]
  const heldLog: StrengthLog = { ...sq(0, 5, 60, [8, 8, 8], 7), exercises: [{ exId: m0.exId, rpe: 7, sets: [8, 8, 8].map((r) => ({ w: 60, r, done: true })) }] }
  const whyOf = (hold: true | 'legs' | 'race') => suggest(we, [heldLog], { ...m0, repMin: 6, repMax: 8, hold }, 1).why
  ok('hold copy: legs yesterday says so, never a check-in', whyOf('legs').startsWith('Legs yesterday too:') && !whyOf('legs').includes('feel off'), whyOf('legs'))
  ok('hold copy: race weeks wait until after the race', whyOf('race').startsWith('Race soon:') && whyOf('race').includes('after your race') && !whyOf('race').includes('feel off'), whyOf('race'))
  ok('hold copy: a readiness hold keeps what she said', whyOf(true).includes('you said you feel off today'), whyOf(true))
  ok('SEM-05: the first leg day is unchanged', !first.exercises.some((e) => e.hold) && !first.notes?.some((n) => n.text.startsWith('Legs yesterday')))
  const spreadW = weekPlan({ ...nw, mode: 'strength', days: [0, 2, 4] }, 1, undefined, [])
  ok('SEM-05: no back-to-back legs, no change', !spreadW.some((x) => x.exercises.some((e) => e.hold)))

  // ---- SEM-01 / SEM-04: 2 training days with a race ----
  const two: Profile = { ...nw, days: [1, 4], race: { kind: 'half', date: dIso(30, 6) } }
  const tw = weekPlan(two, 1, undefined, [])
  const dayOf = (id: string) => tw.find((x) => x.id === id)?.day
  ok('SEM-01 2 days with a race: full A, full B, each with an easy run the same day', sessionsFor(two).join() === 'full_a,full_b,easy,easy_b' && dayOf('easy') === dayOf('full_a') && dayOf('easy_b') === dayOf('full_b') && dayOf('full_a') != null, tw.map((x) => [x.id, x.day]))
  const er = tw.find((x) => x.id === 'easy')!, fl = tw.find((x) => x.id === 'full_a')!
  ok('SEM-01 2 days: the run starts at 20 min, right after the lift', er.durationMin === 20 && er.run!.type === 'easy' && er.why.startsWith('Easy run right after full body A') && !!fl.notes?.some((n) => n.text === 'Lift first, then your easy run right after, or later today.'), [er.durationMin, er.why, fl.notes])
  ok('SEM-01 2 days: no race, no planned race, or a strength meet: no run', sessionsFor({ ...nw, days: [1, 4] }).join() === 'full_a,full_b' && sessionsFor({ ...nw, days: [1, 4], race: { kind: 'powerlifting', date: dIso(30, 6) } }).join() === 'full_a,full_b')
  ok('SEM-01 2 days: a planned race (no date yet) adds the runs too', sessionsFor({ ...nw, days: [1, 4], plannedRace: '10k' }).length === 4)
  ok('SEM-01 2 days: the run grows with the blocks, from 20 min', PL.liftRunMins(two, 0) === 20 && PL.liftRunMins(two, 9) > PL.liftRunMins(two, 1), [PL.liftRunMins(two, 0), PL.liftRunMins(two, 9)])
  const ran: Log[] = [run(0, 1, 'easy', 20, 3, 5), run(0, 4, 'easy', 20, 3, 5, { sessionId: 'easy_b', key: '0:easy_b' })]
  const g2 = runPlan(two, 'easy', 2, ran)
  ok('SEM-01 2 days: it grows under the single-run guard (20 to 22 min)', g2.totalMin <= 22, [g2.totalMin, g2.notes])
  const rfTwo = weekPlan({ ...two, priority: 'run' }, 1, undefined, []).find((x) => x.id === 'full_a')!
  ok('SEM-01 2 days, running first: still lift first, the run after', !!rfTwo.notes?.some((n) => n.text.startsWith('Lift first')), rfTwo.notes)
  const mp: Profile = { ...two, priority: 'run', race: { kind: 'half', date: dIso(3, 6) } }
  const mpw = weekPlan(mp, 1, undefined, [])
  ok('SEM-04 2 days, maintenance phase: 1 full body with its run, the other run on the free day', mpw.filter((x) => x.kind === 'strength').length === 1 && mpw.filter((x) => x.kind === 'run' && x.day != null).length === 2 && new Set(mpw.filter((x) => x.day != null).map((x) => x.day)).size === 2, mpw.map((x) => [x.id, x.day]))
  ok('SEM-01 2 days: no added-run offer', PL.extraRunOffer(two, 6, []) == null)
}

// ==== Pain and profiles (18 Dec 2026) ====
import { painTrack, easingPain, postpartum, asksBaby, syncCare, newBaby } from '../src/engine/coach'
{
  // Dates from today, all in weeks 5 to 8 of base (no deload week)
  const at = (n: number) => iso(addDays(today, n))
  const wkOf = (n: number) => weekIndexOf(start, parseIso(at(n)))
  const sqAt = (n: number, kg: number, reps: number[], rpe = 8, pain?: ('knee' | 'shoulder')[]): StrengthLog => ({ type: 'strength', key: `sq${n}`, week: wkOf(n), sessionId: 'lower', date: at(n), durationSec: 3600, exercises: [{ exId: 'back-squat', rpe, sets: reps.map((r) => ({ w: kg, r, done: true })) }], ...(pain ? { pain } : {}) })
  const benchAt = (n: number): StrengthLog => ({ type: 'strength', key: `bn${n}`, week: wkOf(n), sessionId: 'upper', date: at(n), durationSec: 3600, exercises: [{ exId: 'bench', rpe: 7, sets: [{ w: 60, r: 8, done: true }] }] })
  const puAt = (n: number, reps: number, pain?: 'shoulder'): StrengthLog => ({ type: 'strength', key: `pu${n}`, week: wkOf(n), sessionId: 'upper', date: at(n), durationSec: 1800, exercises: [{ exId: 'push-up', rpe: 7, sets: [reps, reps, reps].map((r) => ({ w: 0, r, done: true })) }], ...(pain ? { pain: [pain] } : {}) })
  const runAt = (n: number, min = 60, extra: Partial<RunLog> = {}): RunLog => ({ type: 'run', key: `r${n}${extra.stage ?? ''}`, week: wkOf(n), sessionId: 'easy', date: at(n), durationSec: min * 60, distanceKm: min / 6, rpe: 4, ...extra })
  const SQ = { slot: 'x', exId: 'back-squat', sets: 4, repMin: 6, repMax: 8, rest: 150, main: true }

  // ---- 1. Pain zone release (SEC-02, SEC-05) ----
  const kneeSq = sqAt(-12, 100, [8, 8, 8, 8], 8, ['knee'])
  ok('SEC-02: 2 bench sessions do not load the knee, the knee stays protected', activePain([kneeSq, benchAt(-10), benchAt(-8)], at(-7)).includes('knee'))
  const freed: Log[] = [kneeSq, benchAt(-10), runAt(-6), runAt(-5)]
  ok('SEC-02: 2 runs load the knee and release it', !activePain(freed, at(-5)).includes('knee'))
  ok('SEC-02: 7-day step after the release, then full', easingPain(freed, at(-5)).includes('knee') && easingPain(freed, at(2)).includes('knee') && !easingPain(freed, at(3)).includes('knee'))
  const old: Log[] = [sqAt(-15, 100, [8, 8, 8, 8], 8, ['knee'])]
  ok('SEC-02: 10 days with no loaded session still protect, day 11 goes to the 7-day step, not straight to full', activePain(old, at(-5)).includes('knee') && !activePain(old, at(-4)).includes('knee') && easingPain(old, at(-4)).includes('knee') && easingPain(old, at(2)).includes('knee') && !easingPain(old, at(3)).includes('knee'))
  // Runs in the 7-day step: x0.85, intervals keep their pace with 25% fewer reps
  const calm: Log[] = [{ ...kneeSq, pain: undefined }, benchAt(-10), runAt(-6), runAt(-5)]
  const e0 = runPlan(base, 'easy', W, calm), e1 = runPlan(base, 'easy', W, freed)
  ok('SEC-05: easy run x0.85 in the 7-day step, with its note', e1.totalMin === Math.max(10, Math.round((e0.totalMin * 0.85) / 5) * 5) && e1.totalMin < e0.totalMin && !!e1.notes?.some((n) => n.k === 'pain' && n.text.includes('pain-free again') && n.text.includes('15% shorter')), [e0.totalMin, e1.totalMin, e1.notes])
  const reps = (r: ReturnType<typeof runPlan>) => r.steps.filter((x) => x.kind === 'run').length
  const i0 = runPlan(base, 'intervals', W, calm), i1 = runPlan(base, 'intervals', W, freed)
  const want = Math.max(1, Math.min(reps(i0) - 1, Math.round(reps(i0) * 0.75)))
  ok('SEC-05: intervals stay intervals in the 7-day step, 25% fewer reps, 1 fewer at least, same pace', i0.type === 'intervals' && i1.type === 'intervals' && reps(i1) === want && reps(i1) < reps(i0) && i1.steps.find((x) => x.kind === 'run')!.pace === i0.steps.find((x) => x.kind === 'run')!.pace, [reps(i0), reps(i1), i1.notes])
  ok('SEC-05: an active knee still turns intervals into an easy run', runPlan(base, 'intervals', W, [kneeSq]).type === 'easy')
  // Moves that load the zone: 90% of the pre-pain load in the 7-day step
  const lowE = plannedExercises(baseLU, 'lower', W, freed).find((e) => e.exId === 'back-squat')
  ok('SEC-02: the squat carries the 7-day step', !!lowE?.back?.ease && lowE.back.zone === 'knee', lowE)
  ok('SEC-02: squat at 90% of the pain-free 100 kg (90 kg) in the 7-day step', !!lowE && suggest(baseLU, freed, lowE, W).weight === 90 && suggest(baseLU, freed, lowE, W).tag === 'protect', lowE && suggest(baseLU, freed, lowE, W))
  ok('SEC-02: the session says the move is at 90% until the step ends', weekPlan(baseLU, W, undefined, freed).some((s) => s.notes?.some((n) => n.text.includes('is pain-free again: Back Squat at 90%'))))
  // Relapse within 14 days of the release: physio banner on the 2nd report
  const rel: Log[] = [sqAt(-20, 100, [8, 8, 8, 8], 8, ['knee']), runAt(-19), runAt(-18), runAt(-10, 60, { pain: ['knee'] })]
  ok('SEC-06: the same zone back 8 days after its release shows the physio banner at once', recurringPain(rel, at(0)).includes('knee') && painTrack(rel, at(0)).find((t) => t.zone === 'knee')!.relapse === at(-10), recurringPain(rel, at(0)))
  const late: Log[] = [sqAt(-20, 100, [8, 8, 8, 8], 8, ['knee']), runAt(-19), runAt(-18), runAt(-2, 60, { pain: ['knee'] })]
  ok('SEC-06: back 16 days after its release, 2 reports: no banner yet', !recurringPain(late, at(0)).includes('knee'), recurringPain(late, at(0)))

  // ---- 2. The pain cut never stacks (SEC-04, MUS-13) ----
  const stack: Log[] = [sqAt(-12, 100, [8, 8, 8, 8], 8, ['knee']), sqAt(-8, 80, [6, 6, 6, 6], 7), sqAt(-4, 80, [6, 6, 6, 6], 7, ['knee'])]
  const st = suggest(baseLU, stack, { ...SQ, pain: 'knee' }, W)
  ok('SEC-04: protect load = 80% of the last pain-free 100 kg (80 kg), never 80% of 80 (64)', st.weight === 80 && st.tag === 'protect' && st.why.includes('pain-free 100 kg'), st)
  const bar = suggest(baseLU, [sqAt(-12, 20, [8, 8, 8, 8], 8, ['knee'])], { ...SQ, pain: 'knee' }, W)
  ok('SEC-04: never under the start weight (empty bar 20 kg, not 15)', bar.weight === 20, bar)
  const PU = { slot: 'x', exId: 'push-up', sets: 3, repMin: 10, repMax: 20, rest: 60, main: false }
  const bw = suggest(base, [puAt(-12, 12, 'shoulder'), puAt(-8, 10)], { ...PU, pain: 'shoulder' }, W)
  ok('SEC-04: body weight, 80% of the last pain-free 12 reps (10), never 80% of the protected 10 (8)', bw.reps === 10 && bw.tag === 'protect', bw)
  // The 2-step return: 90% in the 7-day step and the 1st session after it, then 100%, each after RPE 8 or less
  const pre = [sqAt(-20, 100, [8, 8, 8, 8], 8, ['knee']), sqAt(-16, 80, [6, 6, 6, 6], 7)]
  const bk = (ease: boolean) => ({ zone: 'knee' as const, since: at(-20), end: at(-14), ease })
  ok('MUS-13: the zone cleared, the 1st session on the move after the step: 90% (90 kg)', suggest(baseLU, pre, { ...SQ, back: bk(false) }, W).weight === 90)
  const in90 = [...pre, sqAt(-10, 90, [6, 6, 6, 6], 8)]
  const s100 = suggest(baseLU, in90, { ...SQ, back: bk(false) }, W)
  ok('MUS-13: after a 90% session at RPE 8: back to 100 kg, tag Load up', s100.weight === 100 && s100.tag === 'up', s100)
  const hard = suggest(baseLU, [...pre, sqAt(-10, 90, [6, 6, 6, 6], 9)], { ...SQ, back: bk(false) }, W)
  ok('MUS-13: after a 90% session at RPE 9: the usual rules from 90 kg, no jump to 100', hard.weight === 90 && hard.tag !== 'up', hard)
  ok('MUS-13: both steps done: the usual rules', suggest(baseLU, [...in90, sqAt(-5, 100, [8, 8, 8, 8], 8)], { ...SQ, back: bk(false) }, W).weight === 105)
  const dl = suggest(baseLU, pre, { ...SQ, back: bk(true), deload: true, deloadEarly: true }, W)
  ok('MUS-13: an early deload in the step takes 80% of the pain-free 100 kg (80), not 80% of the protected 80', dl.weight === 80 && dl.tag === 'deload', dl)
  const dp = suggest(baseLU, pre, { ...SQ, back: bk(true), deload: true }, W)
  ok('MUS-13 / CHG-03: a planned deload in the step keeps the step load (90 kg), half the sets come from the plan', dp.weight === 90, dp)
  const bwBack = suggest(base, [puAt(-20, 12, 'shoulder'), puAt(-16, 10)], { ...PU, back: { zone: 'shoulder', since: at(-20), end: at(-14), ease: false } }, W)
  ok('MUS-16: body weight climbs back the same way: 90% of 12 reps (11)', bwBack.reps === 11, bwBack)

  // ---- 3. Pregnancy, birth, age 60+ (SEC-09, SEC-10) ----
  const preg: Profile = { ...baseLU, care: { pregnant: true } }
  const top8 = [sqAt(-5, 100, [8, 8, 8, 8], 8)]
  ok('SEC-09: not pregnant, all reps at RPE 8: load up', suggest(baseLU, top8, SQ, W).tag === 'up')
  const ph = suggest(preg, top8, SQ, W)
  ok('SEC-09: pregnant, all reps at RPE 8: same 100 kg, tag hold', ph.weight === 100 && ph.tag === 'hold' && ph.why.includes('Pregnancy'), ph)
  ok('SEC-09: pregnant, all reps at RPE 7.5: load up', suggest(preg, [sqAt(-5, 100, [8, 8, 8, 8], 7.5)], SQ, W).tag === 'up')
  ok('SEC-09: pregnant, push-ups at RPE 8: same reps', suggest({ ...base, care: { pregnant: true } }, [puAt(-5, 12)].map((l) => ({ ...l, exercises: l.exercises.map((e) => ({ ...e, rpe: 8 })) })), PU, W).reps === 12)
  const pb: Profile = { ...base, care: { pregnant: true } }
  const iv = runPlan(pb, 'intervals', W, [])
  ok('SEC-09: pregnant intervals become controlled efforts, no pace, talk test', iv.type === 'intervals' && iv.name === 'Controlled efforts' && iv.steps.filter((x) => x.kind === 'run').every((x) => x.pace == null && x.zone === 3 && x.effort.includes('short sentence')) && !!iv.notes?.some((n) => n.text.startsWith('Pregnancy')), iv)
  ok('SEC-09: the strength session says effort 7 out of 10 at most', weekPlan(preg, W, undefined, []).filter((s) => s.kind === 'strength').every((s) => s.notes?.some((n) => n.text.startsWith('Pregnancy: effort 7 out of 10'))))
  const hx: Profile = { ...base, block4: 0, race: { kind: 'hyrox', date: iso(dateOf(start, 12, 5)) } }
  const labels = (p: Profile) => [5, 6].flatMap((w) => runPlan(p, 'intervals', w, []).steps.map((x) => x.label))
  ok('SEC-09: pregnant HYROX: no burpee broad jumps in the stations', labels(hx).includes('Burpee broad jumps') && !labels({ ...hx, care: { pregnant: true } }).includes('Burpee broad jumps'), labels({ ...hx, care: { pregnant: true } }))
  ok('SEC-09, SEC-10: weekly run growth +10%, +5% from 60, +0% pregnant', runRateT(base, 1000) === 1.1 && runRateT({ ...base, body: { sex: 'female', age: 62, heightCm: 165, weightKg: 60 } }, 1000) === 1.05 && runRateT(pb, 1000) === 1)
  const capLogs: Log[] = [run(W - 1, 3, 'easy', 30, 5, 4), run(W - 1, 6, 'easy', 30, 5, 4, { key: 'cap2' })]
  const capNote = weekPlan(pb, W, undefined, capLogs).flatMap((s) => s.notes ?? []).find((n) => n.k === 'cap' && n.text.startsWith('Run time capped'))
  ok('SEC-09: pregnant, the weekly cap holds the recent week and says why', !!capNote && capNote.text.includes('During pregnancy'), capNote)
  // Breastfeeding, baby born in the last 12 weeks: run-walk from stage 1, the pelvic-health line
  const pp: Profile = { ...base, care: { nursing: true, baby: { yes: true, at: at(-10) } } }
  ok('SEC-09: baby yes: run-walk from stage 1, even for a runner', walkStage(pp, [], at(0)) === 0 && walkStage(base, [], at(0)) === null)
  const ppRun = runPlan(pp, 'easy', W, [])
  ok('SEC-09: the run-walk says the pelvic-health line', ppRun.walk === 0 && !!ppRun.notes?.some((n) => n.text.includes('pelvic health physical therapist')), ppRun.notes)
  const before: Log[] = []
  for (let s = 0; s < 8; s++) before.push(runAt(-40 + s * 2, 25, { stage: s, key: `b${s}a` }), runAt(-39 + s * 2, 25, { stage: s, key: `b${s}b` }))
  ok('SEC-09: run-walks before her answer do not count: stage 1 again', walkStage(pp, before, at(0)) === 0)
  const after: Log[] = []
  for (let s = 0; s < 8; s++) after.push(runAt(-9 + s, 25, { stage: s, key: `a${s}a` }), runAt(-9 + s, 25, { stage: s, key: `a${s}b` }))
  ok('SEC-09: graduated after her answer: normal runs', walkStage(pp, after, at(0)) === null)
  const lapsed: Profile = { ...base, care: { nursing: true, baby: { yes: true, at: at(-100) } } }
  ok('SEC-09: 12 weeks after the answer with no run-walk: normal runs, no pelvic line', postpartum(lapsed, [], at(0)) === null && !newBaby(lapsed, at(0)) && walkStage(lapsed, [], at(0)) === null)
  ok('SEC-09: run-walk started in the 12 weeks continues until graduation', walkStage(lapsed, [runAt(-95, 20, { stage: 0 })], at(0)) === 0)
  ok('SEC-09: baby no: normal runs', walkStage({ ...base, care: { nursing: true, baby: { yes: false, at: at(-10) } } }, [], at(0)) === null)
  ok('SEC-09: the baby question: breastfeeding ticked, not answered, hybrid only', asksBaby({ ...base, care: { nursing: true } }) && !asksBaby(pp) && !asksBaby({ ...base, mode: 'strength', care: { nursing: true } }) && !asksBaby(base))
  // Profile.care follows the health screen, stays local
  const s0: AppState = { version: 1, profile: { ...base, body: { sex: 'female', age: 31, heightCm: 165, weightKg: 60 } }, logs: [], weeks: {}, skipped: {} }
  const s1 = syncCare({ ...s0, nutrition: { health: { flags: ['pregnant', 'breastfeeding'], date: at(0) } } })
  ok('SEC-09: pregnancy and breastfeeding ticked reach Profile.care', !!s1.profile!.care?.pregnant && !!s1.profile!.care?.nursing)
  ok('SEC-09: no change, same state', syncCare(s1) === s1)
  const s2 = syncCare({ ...s1, profile: { ...s1.profile!, care: { ...s1.profile!.care, baby: { yes: true, at: at(0) } } }, nutrition: { health: { flags: [], date: at(0) } } })
  ok('SEC-09: flags cleared: care keeps only the baby answer', !s2.profile!.care?.pregnant && !s2.profile!.care?.nursing && s2.profile!.care?.baby?.yes === true, s2.profile!.care)
  const sm = syncCare({ ...s0, profile: { ...s0.profile!, body: { ...s0.profile!.body!, sex: 'male' } }, nutrition: { health: { flags: ['pregnant'], date: at(0) } } })
  ok('SEC-09: the male formula never gets pregnancy care', !sm.profile!.care)
  ok('SEC-09: support metadata ignores Profile.care', JSON.stringify(metadataOf(s1)) === JSON.stringify(metadataOf(s0)))
}


// ==================== Load, fatigue and illness (18 Dec 2026) ====================
// Founder-validated changes: planned deload keeps the weights (CHG-03), one bad day no longer brings the deload forward
// (CHG-06), a late early deload keeps next week's calendar deload (CHG-06/07), "Still tired" (CHG-16), sick (SEC-16)
// and the comeback ramp from 7 days off (CHG-11).
import * as CO18 from '../src/engine/coach'
import { READINESS as READY18, SICK_MAX_MIN as SICK_MAX18 } from '../src/engine/adapt'
{
  const b4: Profile = { ...base, block4: 0, deloadNeed: [3, 7, 11].map((w) => ({ w, why: 'x' })) } // 4-week blocks from week 0, deload needed in weeks 3, 7, 11 (0-based)
  const day = (w: number, d: number) => dIso(w, d)
  const tiredLog = (w: number, d: number, r: 'tired' | 'sore' = 'tired'): RunLog => run(w, d, 'easy', 30, 5, 5, { key: `${w}:easy:${d}`, readiness: r })

  // A. Planned deload: half the sets, same weights, work reps kept, 3 reps left. Early deload: 80%, 4 left
  ok('18 Dec A: DELOAD planned keeps loads at 3 reps left, early 80% at 4 left', PL.DELOAD.load === 1 && PL.DELOAD.rir === 3 && PL.DELOAD.loadEarly === 0.8 && PL.DELOAD.rirEarly === 4)
  const cal = plannedExercises(b4, 'full_a', 3, [])
  const er = plannedExercises({ ...b4, deloads: [{ w: 6, why: 'x' }] }, 'full_a', 6, [])
  ok('18 Dec A: a calendar deload is planned (no deloadEarly), a fatigue deload is early', cal.every((e) => e.deload && !e.deloadEarly) && er.every((e) => e.deload && e.deloadEarly), [cal[0], er[0]])
  const lg = [sq(2, 0, 100, [8, 8, 8, 8])]
  const sgP = suggest(b4, lg, { ...cal[0], exId: 'back-squat' }, 3)
  ok('18 Dec A: planned deload squat 100 kg x 8 stays 100 kg x 8, half the sets, 3 or more left', sgP.weight === 100 && sgP.reps === 8 && sgP.sets === cal[0].sets && /3 or more reps left/.test(sgP.why), sgP)
  const sgE = suggest(b4, lg, { ...cal[0], exId: 'back-squat', deloadEarly: true }, 3)
  ok('18 Dec A: early deload squat 100 kg goes to 80 kg, 4 or more left', sgE.weight === 80 && /4 or more reps left/.test(sgE.why), sgE)
  // After a planned deload, a move met only in that deload comes back at the same weight (no 20% to add back)
  const only = (w: number): StrengthLog => ({ ...sq(w, 1, 60, [8, 8]), exercises: [{ exId: 'hack-squat', rpe: 6, sets: [{ w: 60, r: 8, done: true }, { w: 60, r: 8, done: true }] }] })
  const FS = { slot: 'lower.0', exId: 'hack-squat', sets: 4, repMin: 6, repMax: 8, rest: 150, main: true }
  const afterP = suggest(b4, [only(3)], FS, 4)
  const afterE = suggest({ ...b4, deloads: [{ w: 3, why: 'x' }] }, [only(3)], FS, 4)
  ok('18 Dec A: back from a planned deload at the deload weight, from an early one plus the 20%', afterP.weight === 60 && afterE.weight === 75, [afterP, afterE])
  const strNotes = weekPlan(b4, 3, undefined, []).flatMap((x) => x.notes ?? []).map((n) => n.text)
  ok('18 Dec A: planned deload notes say same weights, never 80%', strNotes.some((t) => /same weights, 3 reps left/.test(t)) && !strNotes.some((t) => /80%/.test(t)), strNotes)
  ok('18 Dec A: the glossary says same weights', /same weights/.test(GLOSSARY.find((t) => t.k === 'deload')!.def))

  // B. One bad day never brings the deload forward
  const sameDay: Log[] = [tiredLog(5, 1), { ...tiredLog(5, 1), key: '5:x' }, { ...tiredLog(5, 1), key: '5:y' }]
  const f1 = fatigue(sameDay, day(5, 2))
  ok('18 Dec B: 3 tired check-ins on one day count as 1 signal', f1.score === 1 && f1.days === 1 && !CO18.fatigueDue(f1), f1)
  // week 6: the 2 weeks before it hold no deload, so the guard lets the check run
  const oneDay: Log[] = [sq(6, 1, 100, [5, 5, 5, 5], 9.5, { readiness: 'tired' }), run(6, 1, 'easy', 30, 5, 8)]
  const f2 = fatigue(oneDay, day(6, 2))
  ok('18 Dec B: 3 signals from one day (hard lift, tired, hard run) do not bring the deload forward', f2.score === 3 && f2.days === 1 && !CO18.fatigueDue(f2) && PL.fatigueDeload(b4, 6, oneDay, day(6, 2), 3) === null, f2)
  const twoDays: Log[] = [...oneDay, tiredLog(6, 2)]
  const f3 = fatigue(twoDays, day(6, 2))
  ok('18 Dec B: signals from 2 different days do', f3.score === 4 && f3.days === 2 && CO18.fatigueDue(f3) && PL.fatigueDeload(b4, 6, twoDays, day(6, 2), 3)?.w === 6, f3)

  // C. A late early deload keeps next week's calendar deload
  const sat = day(2, 5)
  const wk3: Log[] = [sq(2, 0, 100, [5, 5, 5, 5], 9.5, { readiness: 'tired' }), tiredLog(2, 2), tiredLog(2, 5)]
  const eSat = PL.fatigueDeload(b4, 2, wk3, sat, 1)
  const pSat: Profile = { ...b4, deloads: eSat ? [eSat] : [] }
  ok('18 Dec C: a Saturday trigger in week 3 with 1 session left saves left 1', !!eSat && eSat.w === 2 && eSat.left === 1 && eSat.at === sat, eSat)
  ok('18 Dec C: ...and week 4 stays a full calendar deload inside the block', deloadWeek(pSat, 2) && deloadWeek(pSat, 3) && PL.deloadKind(pSat, 3) === 'planned' && weekPlan(pSat, 3, undefined, wk3).every((x) => x.deload), [deloadWeek(pSat, 3), PL.deloadKind(pSat, 3)])
  ok('18 Dec C: 2 sessions left still keeps it, 3 left eats it as before', deloadWeek({ ...b4, deloads: [{ w: 2, why: 'x', left: 2 }] }, 3) && !deloadWeek({ ...b4, deloads: [{ w: 2, why: 'x', left: 3 }] }, 3) && !deloadWeek({ ...b4, deloads: [{ w: 2, why: 'x' }] }, 3))
  ok('18 Dec C: no early deload right after the kept calendar one (2-week guard)', PL.fatigueDeload(pSat, 4, [...wk3, tiredLog(4, 1), tiredLog(4, 2), tiredLog(4, 3)], day(4, 3), 2) === null)

  // 19 Dec: the calendar deload runs only when needed (a signal in the 2 weeks before it), else after 8 weeks of loading
  const ad: Profile = { ...base, block4: 0 }
  ok('19 Dec deload: no signal, week 4 trains and week 8 is the deload (8 weeks max)', PL.DELOAD_MAX === 8 && !deloadWeek(ad, 3) && deloadWeek(ad, 7) && !deloadWeek(ad, 11) && deloadWeek(ad, 15))
  const climb = [sq(1, 0, 100, [5, 5, 5]), sq(2, 0, 102.5, [5, 5, 5]), sq(2, 3, 105, [5, 5, 5])]
  ok('19 Dec deload: steady progress gives no need', PL.deloadNeedDue(ad, 3, climb) === null && PL.deloadSignals(ad, climb, dIso(3, 0)) === null)
  const n1 = PL.deloadNeedDue(ad, 3, [tiredLog(2, 1), tiredLog(2, 4, 'sore')])
  ok('19 Dec deload: 2 tired or sore days in the week before make week 4 a deload', n1?.w === 3 && /2 tired or sore check-ins/.test(n1.why) && deloadWeek({ ...ad, deloadNeed: [n1] }, 3), n1)
  const n2 = PL.deloadNeedDue(ad, 3, [sq(1, 0, 100, [6, 6, 6]), sq(2, 0, 100, [5, 5, 5]), sq(2, 3, 100, [4, 4, 4])])
  ok('19 Dec deload: a lift going down 2 sessions in a row is a need', /went down 2 sessions in a row/.test(n2?.why ?? ''), n2)
  const n3 = PL.deloadNeedDue(ad, 3, [sq(2, 0, 100, [5, 5, 5], 7), sq(2, 3, 100, [5, 5, 5], 8.5)])
  ok('19 Dec deload: the same weight feeling 1 RPE harder is a need', /felt harder at the same weight/.test(n3?.why ?? ''), n3)
  ok('19 Dec deload: a signal older than 2 weeks counts for nothing', PL.deloadNeedDue(ad, 3, [tiredLog(0, 1), tiredLog(0, 2)]) === null)
  ok('19 Dec deload: no change once the week has a log', PL.deloadNeedDue(ad, 3, [tiredLog(2, 1), tiredLog(2, 4), sq(3, 0, 100, [5, 5, 5])]) === null)
  const raced: Profile = { ...ad, race: { kind: '10k', date: dIso(5, 6) } }
  ok('19 Dec deload: race weeks count as the deload, the 8 weeks start again after them', !deloadWeek(raced, 7) && !deloadWeek(raced, 11), [7, 11].map((w) => deloadWeek(raced, w)))
  ok('19 Dec deload: from 60 and in pregnancy, every 4th week stays', deloadWeek({ ...ad, body: { ...ad.body!, age: 62 } } as Profile, 3) && deloadWeek({ ...ad, care: { pregnant: true } } as Profile, 3))
  ok('19 Dec deload: 5-week blocks keep their 5th week', deloadWeek(base, 14) && !deloadWeek(base, 13))
  ok('19 Dec deload: the target week is a deload', deloadWeek({ ...ad, target: makeTarget(ad, 'heavier', 12, ad.startDate) }, 11))

  // 19 Dec B: a new rep range keeps the gain: the max counts the reps left, the new load leaves 2, never under her last
  // load in that range when the max allows it with 1 left
  const SQ = (repMin: number, repMax: number) => ({ slot: 'lower.0', exId: 'back-squat', sets: 4, repMin, repMax, rest: 150, main: true })
  const toVol = suggest(ad, [sq(2, 0, 100, [5, 5, 5, 5])], SQ(6, 8), 4)
  ok('19 Dec B: 100 kg x 5 at RPE 8 becomes 95 kg for 8 reps (was 90)', toVol.weight === 95 && toVol.tag === 'start', toVol)
  const back = suggest(ad, [sq(2, 0, 95, [5, 5, 5, 5]), sq(6, 0, 90, [8, 8, 8, 8], 9)], SQ(4, 6), 8)
  ok('19 Dec B: back to 4 to 6 reps from 90 kg x 8 at RPE 9, the 95 kg of the last 4 to 6 block stays (was 90)', back.weight === 95, back)

  // 19 Dec C: a beginner's main lift goes up each week in the first 12 weeks while every set is done at RPE 8 or less
  const nb: Profile = { ...ad, experience: 'beginner' }
  const lp1 = suggest(nb, [sq(2, 0, 40, [8, 8, 8])], SQ(8, 10), 3)
  ok('19 Dec C: beginner squat 40 kg x 8 at RPE 8 goes up the next week', lp1.tag === 'up' && lp1.weight! > 40 && lp1.reps === 8, lp1)
  ok('19 Dec C: once a week at most: a 2nd session the same week chases reps', suggest(nb, [sq(3, 0, 45, [8, 8, 8])], SQ(8, 10), 3).tag === 'reps')
  ok('19 Dec C: RPE 9 or a missed rep keeps the weight', suggest(nb, [sq(2, 0, 40, [8, 8, 8], 9)], SQ(8, 10), 3).tag !== 'up' && suggest(nb, [sq(2, 0, 40, [8, 8, 7])], SQ(8, 10), 3).tag !== 'up')
  ok('19 Dec C: from week 13, and for an intermediate, double progression as before', suggest(nb, [sq(12, 0, 40, [8, 8, 8])], SQ(8, 10), 13).tag === 'reps' && suggest(ad, [sq(2, 0, 40, [8, 8, 8])], SQ(8, 10), 3).tag === 'reps' && suggest(nb, [sq(2, 0, 40, [8, 8, 8])], { ...SQ(8, 10), main: false }, 3).tag === 'reps')

  // 19 Dec, responder audit: an easy session jumps the load (from the estimated max, 10% at most), a light barbell
  // climbs 2.5 kg at a time from RPE 7.5, and noise never calls a deload
  const easy = suggest(ad, [sq(2, 0, 80, [6, 6, 6, 6], 5)], SQ(6, 8), 3)
  ok('19 Dec R: 80 kg x 6 at RPE 5 jumps to 85 kg (was 80 kg x 7), 10% at most', easy.tag === 'up' && easy.weight === 85 && easy.reps === 6 && /felt easy/.test(easy.why), easy)
  const top7 = suggest(ad, [sq(2, 0, 100, [8, 8, 8, 8], 5)], SQ(6, 8), 3)
  ok('19 Dec R: 100 kg x 8 at RPE 5 goes to 110 kg x 6 (2 left at 6 reps, the 10% cap)', top7.weight === 110 && top7.why.startsWith('Up to 110 kg'), top7)
  ok('19 Dec R: RPE 7.5 chases reps as before', suggest(ad, [sq(2, 0, 80, [6, 6, 6, 6], 7.5)], SQ(6, 8), 3).tag === 'reps')
  const lite = suggest(ad, [sq(2, 0, 40, [8, 8, 8, 8], 8)], SQ(6, 8), 3)
  ok('19 Dec R: a 40 kg squat at the top of the range, RPE 8, goes up 2.5 kg (5 kg is 12.5%)', lite.weight === 42.5 && lite.why.startsWith('+2.5 kg'), lite)
  ok('19 Dec R: from 67.5 kg, or at RPE 7, the full 5 kg step', suggest(ad, [sq(2, 0, 70, [8, 8, 8, 8], 8)], SQ(6, 8), 3).weight === 75 && suggest(ad, [sq(2, 0, 40, [8, 8, 8, 8], 7)], SQ(6, 8), 3).weight! >= 45)
  ok('19 Dec R: 1 more rep at the same weight, 1 RPE higher, is no deload signal', PL.deloadSignals(ad, [sq(2, 0, 100, [5, 5, 5], 7), sq(2, 3, 100, [6, 6, 6], 8)], dIso(3, 0)) === null)
  ok('19 Dec R: 2 small dips (under 3% in all) are no deload signal', PL.deloadSignals(ad, [sq(1, 0, 100, [6, 6, 6]), sq(2, 0, 99, [6, 6, 6]), sq(2, 3, 98, [6, 6, 6])], dIso(3, 0)) === null)

  // D. Still tired: 4 tired or sore check-ins on different days within 14 days, or 2 in the week right after a deload
  const four: Log[] = [tiredLog(5, 0), tiredLog(5, 2, 'sore'), tiredLog(5, 4), tiredLog(6, 0)]
  const st = PL.stillTiredDue(b4, four, day(6, 0))
  ok('18 Dec D: 4 tired or sore check-ins on 4 days in 14 days fire Still tired', st?.why === 'streak' && st.n === 4, st)
  ok('18 Dec D: 3 days do not, nor 4 check-ins on 2 days', PL.stillTiredDue(b4, four.slice(0, 3), day(6, 0)) === null && PL.stillTiredDue(b4, [tiredLog(5, 0), { ...tiredLog(5, 0), key: 'a' }, tiredLog(5, 2), { ...tiredLog(5, 2), key: 'b' }], day(6, 0)) === null)
  ok('18 Dec D: check-ins older than 14 days do not count', PL.stillTiredDue(b4, [tiredLog(3, 0), ...four.slice(1)], day(6, 0)) === null)
  ok('18 Dec D: the same streak never fires twice', PL.stillTiredDue({ ...b4, stillTired: { on: day(6, 0), n: 4, why: 'streak' } }, four, day(6, 1)) === null)
  const post: Log[] = [tiredLog(8, 0), tiredLog(8, 2)] // week 8 follows the week 7 calendar deload
  ok('18 Dec D: 2 check-ins in the week right after a deload fire it', PL.stillTiredDue(b4, post, day(8, 3))?.why === 'deload' && PL.stillTiredDue(b4, post.slice(0, 1), day(8, 3)) === null && PL.stillTiredDue(b4, [tiredLog(6, 0), tiredLog(6, 2)], day(6, 3)) === null)
  // Effect: 7 easy days from the day it fired. No load increase, intervals become an easy run
  const now = iso(today)
  const pT: Profile = { ...base, stillTired: { on: now, n: 4, why: 'streak' } }
  const eo = CO18.easyOnly(pT, now)
  ok('18 Dec D: 7 easy days, until 6 days after it fired', eo?.why === 'tired' && eo.until === iso(addDays(today, 6)) && CO18.easyOnly(pT, iso(addDays(today, 7))) === null, eo)
  const ivN = runPlan(base, 'intervals', W, [])
  const ivT = runPlan(pT, 'intervals', W, [])
  ok('18 Dec D: intervals become an easy run, and say why', ivN.type === 'intervals' && ivT.type === 'easy' && !!ivT.notes?.some((n) => n.k === 'hold' && /felt tired for a while/.test(n.text)), [ivN.type, ivT.type, ivT.notes])
  const exT = plannedExercises(pT, 'full_a', W, [])
  const upLog = sq(W - 1, 0, 100, [8, 8, 8, 8], 7)
  const sgT = suggest(pT, [upLog], { ...exT[0], exId: 'back-squat', repMin: 6, repMax: 8 }, W)
  ok('18 Dec D: no load increase on easy days, the why says so', exT.every((e) => e.hold === 'easy') && sgT.weight === 100 && sgT.tag === 'hold' && /^Easy days/.test(sgT.why), sgT)
  const wkT = weekPlan(pT, W, undefined, [])
  ok('18 Dec D: strength sessions note the easy days', wkT.filter((x) => x.kind === 'strength').every((x) => x.notes?.some((n) => n.k === 'hold' && /Easy days until/.test(n.text))))
  // Even in the 2 weeks after a deload (no early deload possible then): intervals still run easy
  const pG: Profile = { ...b4, stillTired: { on: day(8, 0), n: 2, why: 'deload' } }
  ok('18 Dec D: it applies right after a deload too', CO18.easyOnly(pG, day(8, 3))?.why === 'tired')

  // E. Sick: a 4th check-in answer, one question
  ok('18 Dec E: check-in has 4 answers, Sick last', READY18.length === 4 && READY18[3].k === 'sick' && READY18[3].label === 'Sick')
  const wkN = weekPlan(base, W, undefined, [])
  const strS = wkN.find((x) => x.kind === 'strength')!
  const aS = adaptSession(base, strS, 'sick', [])
  ok('18 Dec E: above the neck only, lifting: 30 min at most, 2 sets at most, no load increase', aS.durationMin <= SICK_MAX18 && aS.exercises.length >= 1 && aS.exercises.every((e) => e.hold && e.sets <= 2) && aS.readiness === 'sick' && /RPE 6 or below/.test(aS.adjustNote ?? ''), [aS.durationMin, aS.exercises.map((e) => e.sets)])
  const ivS = adaptSession(base, wkN.find((x) => x.id === 'intervals')!, 'sick', [])
  ok('18 Dec E: above the neck only, intervals: an easy run of 30 min at most', ivS.title === 'Easy run' && ivS.run!.type === 'easy' && ivS.run!.totalMin <= SICK_MAX18 && /no intervals today/.test(ivS.adjustNote ?? ''), [ivS.title, ivS.run!.totalMin])
  const longS = wkN.find((x) => x.id === 'long')
  if (longS) { const aL = adaptSession(base, longS, 'sick', []); ok('18 Dec E: above the neck only, a long run is cut to 30 min', aL.run!.totalMin <= SICK_MAX18 && aL.durationMin === aL.run!.totalMin, aL.run!.totalMin) }
  // Fever or chest symptoms: sessions pause from that day until the symptom-free day
  const pS: Profile = { ...base, sick: { from: day(W, 0) } }
  const wkS = weekPlan(pS, W, undefined, [])
  ok('18 Dec E: sick from Monday, every session of the week is paused, never missed', wkS.every((x) => x.day == null && x.sick && /Paused while you are sick/.test(x.why)) && !reconcile(pS, W, 6, undefined, [], []), wkS.map((x) => [x.id, x.day]))
  ok('18 Dec E: sessions after the week stay paused too while she is sick', weekPlan(pS, W + 1, undefined, []).every((x) => x.day == null && x.sick))
  const pB: Profile = { ...base, sick: { from: day(W, 0), to: day(W, 3) } }
  const wkB = weekPlan(pB, W, undefined, [])
  ok('18 Dec E: feeling better Thursday: Monday to Wednesday stay paused, Thursday on runs', wkB.some((x) => x.sick) && wkB.some((x) => !x.sick) && wkB.filter((x) => !x.sick).every((x) => x.day != null && x.day >= 3), wkB.map((x) => [x.id, x.day, !!x.sick]))
  // Back: as many easy days as days sick, 2 at least
  ok('18 Dec E: 3 days sick: 3 easy days from the symptom-free day', CO18.easyOnly(pB, day(W, 3))?.until === day(W, 5) && CO18.easyOnly(pB, day(W, 6)) === null)
  ok('18 Dec E: 1 day sick: 2 easy days at least', CO18.easyOnly({ sick: { from: day(W, 0), to: day(W, 1) } }, day(W, 2))?.until === day(W, 2) && CO18.easyOnly({ sick: { from: day(W, 0), to: day(W, 1) } }, day(W, 3)) === null)
  ok('18 Dec E: while paused, every day is easy-only', CO18.easyOnly(pS, day(W, 4))?.why === 'sick' && CO18.sickPaused(pS, day(W, 4)) && !CO18.sickPaused(pB, day(W, 3)))
  // Comeback ramp from 7 days off: gap of 8 days between sessions; a weekly session on the same day never counts
  const at = (d: number) => iso(addDays(today, -d))
  const cbLog = (d: number): StrengthLog => ({ ...sq(W - 2, 0, 100, [8, 8, 8, 8]), date: at(d), key: `cb${d}`, week: weekIndexOf(start, addDays(today, -d)) })
  const cb8 = comeback(base, [cbLog(8)], W)
  ok('18 Dec E: 7 full days off: 1 comeback week at 90% loads, 80% runs, intervals kept', !!cb8 && cb8.strength === 0.9 && cb8.run === 0.8 && cb8.weeks === 1 && !cb8.noIntervals, cb8)
  ok('18 Dec E: a session a week on the same day (gap 7) is no comeback, 12 days still the 80% row', comeback(base, [cbLog(7)], W) === null && comeback(base, [cbLog(12)], W)?.strength === 0.8)
  const thr = runPlan(base, 'intervals', W, [cbLog(9)])
  ok('18 Dec E: the first quality run after 7 days off is a threshold run with 1 fewer rep', thr.type === 'intervals' && thr.name === 'Threshold run' && !!thr.notes?.some((n) => /First quality run after your break/.test(n.text)), [thr.name, thr.notes])
  const qDone: RunLog = { ...run(W, 0, 'intervals', 45, 8, 8), date: at(1), week: weekIndexOf(start, addDays(today, -1)) }
  ok('18 Dec E: once a quality run is logged, the rotation is back', !CO18.firstQualityBack([cbLog(9), qDone], now) && CO18.firstQualityBack([cbLog(9)], now) && !CO18.firstQualityBack([cbLog(13)], now))
}

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
