// Scenario tests for the coaching engine. Run: npm run test:coach
// Each test is one rule from docs/coaching-engine.md, checked with simulated history.
import { weekPlan, runPlan, plannedExercises, sessionsFor, baseMins, deloadWeek, reconcile, program, weekFocus, sessionFocus } from '../src/engine/plan'
import { guessExercise } from '../src/engine/focus'
import { suggest, warmupFor, e1rm, startFrom, knownMax, maxesToAsk } from '../src/engine/progress'
import { GLOSSARY } from '../src/data/glossary'
import { comeback, fatigue, walkStage, activePain, learnedEasyPace, intervalTune, recurringPain, weeksToRace } from '../src/engine/coach'
import { projection, inferExperience, rateLevel, loadProjection, graphLift } from '../src/engine/onboarding'
import { iso, addDays, mondayOf, todayLocal, weekIndexOf, dateOf, parseIso, weekday } from '../src/engine/dates'
import { guideSteps, needsSetup, liftAnswer, runAnswer, fiveKAnswer, guidePatch, liftPreview, type GuideStep } from '../src/engine/guide'
import { targetDate, targetChoices, targetEffect, makeTarget, anchorOf, countdown, pendingRace, SAME } from '../src/engine/target'
import { targetFocus, enduranceRun } from '../src/engine/plan'
import type { Profile, Log, StrengthLog, RunLog, RaceKind, Signup, TargetKind } from '../src/engine/types'

let pass = 0, fail = 0
const ok = (name: string, cond: boolean, info: unknown = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + JSON.stringify(info)}`) }

const today = todayLocal()
const start = iso(addDays(mondayOf(today), -7 * 8)) // week 8 is the current week
const W = weekIndexOf(start, today)
const base: Profile = { name: 'T', mode: 'hybrid', days: [0, 1, 3, 5], experience: 'intermediate', setup: 'gym', fiveK: 1500, baselines: { squat: 120, bench: 90, deadlift: 150 }, startDate: start, firstDay: null, swaps: {}, hr: { age: 30 } }
const dIso = (w: number, d: number) => iso(dateOf(start, w, d))
const sq = (w: number, d: number, weight: number, reps: number[], rpe = 8, extra: Partial<StrengthLog> = {}): StrengthLog => ({ type: 'strength', key: `${w}:lower`, week: w, sessionId: 'lower', date: dIso(w, d), durationSec: 3600, exercises: [{ exId: 'back-squat', rpe, sets: reps.map((r) => ({ w: weight, r, done: true })) }], ...extra })
const run = (w: number, d: number, id: 'easy' | 'long' | 'intervals', min: number, km: number, rpe: number, extra: Partial<RunLog> = {}): RunLog => ({ type: 'run', key: `${w}:${id}`, week: w, sessionId: id, date: dIso(w, d), durationSec: min * 60, distanceKm: km, rpe, ...extra })
const pe = (p: Profile, w: number, logs: Log[], id: 'lower' | 'upper' = 'lower') => plannedExercises(p, id, w, logs)[0]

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
  ok('race block: lifting at maintenance (accessory 2 sets)', plannedExercises(pb, 'lower', W, [])[1].sets === 2, plannedExercises(pb, 'lower', W, [])[1].sets)
}
// 10. Priority
{
  ok('strength first, 4 days: 1 run', sessionsFor({ ...base, priority: 'strength' }).filter((x) => ['easy', 'long', 'intervals'].includes(x)).length === 1)
  ok('running first, 4 days: 3 runs', sessionsFor({ ...base, priority: 'run' }).filter((x) => ['easy', 'long', 'intervals'].includes(x)).length === 3)
  ok('strength first: easy run capped at 35 min', baseMins({ ...base, priority: 'strength' }, 'easy', 18) <= 35)
  ok('running first: no accessories', !plannedExercises({ ...base, priority: 'run', days: [0, 1, 2, 3, 4, 5] }, 'upper', W, []).some((e) => e.exId === 'lateral-raise'))
  ok('balanced: upper has a shoulder raise accessory', plannedExercises(base, 'upper', W, []).some((e) => ['lateral-raise', 'cable-lateral-raise'].includes(e.exId)), plannedExercises(base, 'upper', W, []).map((e) => e.exId))
}
// 11. Warm-up
{
  const wu = warmupFor(100, 2.5, true)
  ok('warm-up for 100 kg: 40x5, 60x3, 80x1', JSON.stringify(wu) === JSON.stringify([{ w: 40, r: 5 }, { w: 60, r: 3 }, { w: 80, r: 1 }]), wu)
  ok('no warm-up under 30 kg', warmupFor(25, 2.5, true).length === 0)
}
// 12. Blocks
{
  const strW = 5 // block 2 = strength block for intermediates
  const m = plannedExercises(base, 'lower', strW, [])[0]
  ok('strength block: main lift 4-6 reps', m.repMin === 4 && m.repMax === 6, [m.repMin, m.repMax])
  const logs: Log[] = [sq(4, 0, 100, [8, 8, 8, 8])]
  const sg = suggest(base, logs, m, strW)
  ok('new rep range: load re-based on estimated max (8 reps at 100 kg -> 6 reps at 100 kg)', sg.weight! >= 100 && sg.tag === 'start' && sg.reps === 6, sg)
  const a0 = plannedExercises(base, 'lower', 0, [])[1].exId, a1 = plannedExercises(base, 'lower', 5, [])[1].exId
  ok('accessory rotates between blocks', a0 !== a1, [a0, a1])
  ok('main lift stays', plannedExercises(base, 'lower', 0, [])[0].exId === plannedExercises(base, 'lower', 5, [])[0].exId)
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
  const bench: Profile = { ...base, focus: [{ metricId: 'm1', label: 'Bench Press', kind: 'lift', exIds: ['bench'] }] }
  const up = plannedExercises(bench, 'upper', F, [])
  const plain = plannedExercises(base, 'upper', F, [])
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
  const dose = (q: Profile, w: number, id: 'lower' | 'full_a' = 'lower') => { const m = plannedExercises(q, id, w, [])[0]; return `${m.sets} sets of ${m.repMin} to ${m.repMax} reps` }
  const vol = program(str, V)
  ok('strength only, volume block: name and the range of every main lift (deadlift 5 to 7)', vol.name === 'Volume block' && vol.line.includes('4 sets of 5 to 8 reps') && vol.line.includes('2.5 min rest'), vol)
  const hv = program(str, S)
  ok('strength only, strength block: 4 sets of 3 to 6 reps, 3 min rest', hv.name === 'Strength block' && hv.line.includes('4 sets of 3 to 6 reps') && hv.line.includes('3 min rest'), hv)
  const beg = program({ ...str, experience: 'beginner' }, S)
  ok('strength only, beginner: 3 sets of 5 to 8 reps, no strength block', beg.name === 'Strength foundation' && beg.line.includes('3 sets of 5 to 8 reps') && beg.line.includes('top of its range'), beg)
  const dl = program(str, D)
  ok('deload week: same name, deload line with the deload sets', dl.name === 'Volume block' && dl.line.startsWith('Deload week') && dl.line.includes(`${plannedExercises(str, 'lower', D, [])[0].sets} sets on main lifts at 90%`) && !/run/i.test(dl.line), dl)
  const bal = program(base, V)
  ok('balanced: name and main-lift dose from the plan', bal.name === 'Balanced hybrid' && bal.line.includes(dose(base, V)) && bal.line.includes('lighter in week 15'), bal)
  const sf: Profile = { ...base, priority: 'strength' }
  const sfp = program(sf, V)
  ok('strength first: easy runs at 35 min or less, as planned', sfp.name === 'Strength first' && sfp.line.includes(dose(sf, V)) && sfp.line.includes('35 min') && baseMins(sf, 'easy', V) <= 35, sfp)
  const rf: Profile = { ...base, priority: 'run' }
  const rfp = program(rf, V), fa = plannedExercises(rf, 'full_a', V, [])
  ok('running first: +5 and +10 min, lifting at maintenance sets from the plan', rfp.name === 'Running first' && rfp.line.includes(`${fa[0].sets} sets on main lifts, ${fa[1].sets} on the rest`) && baseMins(rf, 'easy', V) - baseMins(base, 'easy', V) === 5 && baseMins(rf, 'long', V) - baseMins(base, 'long', V) === 10, rfp)
  const wk = (n: number) => dIso(V + n, 6) // a Sunday race, n weeks after week V
  const rb: Profile = { ...base, days: [0, 1, 2, 3, 5], race: { kind: 'half', date: wk(6) } }
  const rbp = program(rb, V)
  ok('race in 6 weeks, balanced: race block, long run bonus, maintenance', rbp.name === 'Half marathon race block' && rbp.line.includes('Race in 6 weeks') && rbp.line.includes(`Long run this week: ${runPlan(rb, 'long', V, []).totalMin} min`) && rbp.line.includes(`${plannedExercises(rb, 'lower', V, [])[0].sets} sets on main lifts`), rbp)
  const sfr: Profile = { ...sf, race: { kind: 'half', date: wk(6) } }
  ok('race in 6 weeks, strength first: name stays, the countdown is a week event', program(sfr, V).name === 'Strength first' && weekFocus(sfr, V, []).some((x) => x.includes('in 6 weeks')), [program(sfr, V), weekFocus(sfr, V, [])])
  const tp = program({ ...rb, race: { kind: 'half', date: wk(1) } }, V)
  ok('race next week: taper, 30% shorter runs, sets from the plan', tp.name === 'Half marathon taper' && tp.line.includes('30% shorter') && tp.line.includes(`${plannedExercises({ ...rb, race: { kind: 'half', date: wk(1) } }, 'lower', V, [])[0].sets} sets on main lifts`), tp)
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
  const heavyNote = weekPlan(base, 5, undefined, []).find((x) => x.id === 'lower')!.notes!.find((n) => n.k === 'block')
  ok('block notes: the main lift range of that session (6 to 8, then 4 to 6)', !!blockNote && blockNote.text.includes('6 to 8 reps') && !!heavyNote && heavyNote.text.includes('4 to 6 reps'), [blockNote, heavyNote])
  const sess = weekPlan(base, V, undefined, [])
  ok('session line: main lift dose, and minutes in zone 2 for runs', sessionFocus(sess.find((x) => x.id === 'lower')!).includes(dose(base, V)) && /min in zone 2/.test(sessionFocus(sess.find((x) => x.id === 'easy')!)), sess.map(sessionFocus))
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
  const dl = suggest(me, [], pe(me, 4, []), 4)
  ok('deload week: 10% lighter, and the text names the weight shown', dl.weight === 75 && dl.why.startsWith(`Starting at ${dl.weight} kg`), dl)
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
  ok('guide, home hybrid 4 days: squat, bench, running', sig(guideSteps(fresh({ setup: 'home' }), [])) === 'back-squat,bench,run', sig(guideSteps(fresh({ setup: 'home' }), [])))
  ok('guide, gym hybrid 3 days: the deadlift answer starts the RDL', sig(guideSteps(fresh({ days: [0, 2, 4] }), [])) === 'back-squat,deadlift,run', sig(guideSteps(fresh({ days: [0, 2, 4] }), [])))

  // Answers: each screen asked once, then never again
  let q = fresh()
  const steps0 = guideSteps(q, []) as Extract<GuideStep, { k: 'lift' }>[]
  q = { ...q, ...liftAnswer(q, steps0[0], { w: 100, r: 5, date: mon }) }
  q = { ...q, ...liftAnswer(q, steps0[1], null) }
  ok('guide: "I don’t know" skips the whole family', ['bench', 'ohp', 'db-bench', 'db-press', 'barbell-row'].every((id) => q.maxSkip?.[id]), q.maxSkip)
  ok('guide: after 2 lift answers only the running question is left', sig(guideSteps(q, [])) === 'run', sig(guideSteps(q, [])))
  q = { ...q, ...runAnswer('30+') }
  ok('guide: 30 min or more asks the 5 km time next', sig(guideSteps(q, [])) === '5k' && q.runBase === true)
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
    const s1 = suggest(p, [], plannedExercises(p, 'lower', 1)[0], 1)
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

  // Targets: 10, 15 or 20 weeks, each ending on a deload week
  ok('target dates end on the Sunday of a deload week', targetChoices(mon).every((c) => { const w = weekIndexOf(mon, parseIso(c.date)); return w === c.weeks - 1 && deloadWeek(fresh(), w) && weekday(parseIso(c.date)) === 6 }), targetChoices(mon))
  ok('target 10 weeks holds 2 deloads', targetChoices(mon)[0].deloads.join() === '5,10' && targetDate(mon, 10) === iso(addDays(parseIso(mon), 69)))
  const later = targetChoices(start, today) // a target set in week 9 (Profile): the next deload at least 10 weeks away
  ok('a target set mid-plan ends on a later deload week', later[0].week === 19 && deloadWeek(base, later[0].week) && later[0].deloads.join() === '10,15,20' && later.every((c) => c.week - W + 1 >= c.weeks), later)
  const tg = (kind: TargetKind, o: Partial<Profile> = {}) => fresh({ ...o, target: makeTarget(mon, kind, 20) })
  const lower = (p: Profile) => plannedExercises(p, 'lower', 1)
  ok('Lift heavier: the squat goes first with 1 extra set', lower(tg('heavier'))[0].exId === 'back-squat' && lower(tg('heavier'))[0].focus === 'first' && lower(tg('heavier'))[0].sets === lower(fresh())[0].sets + 1, lower(tg('heavier'))[0])
  ok('Run faster: intervals get 1 extra rep', parseInt(runPlan(tg('faster'), 'intervals', 1).summary) === parseInt(runPlan(fresh(), 'intervals', 1).summary) + 1 && !!runPlan(tg('faster'), 'intervals', 1).notes?.some((n) => n.k === 'focus'), [runPlan(fresh(), 'intervals', 1).summary, runPlan(tg('faster'), 'intervals', 1).summary])
  const er = enduranceRun(fresh())
  ok('Run longer: the endurance run is 10% longer, within the caps', runPlan(tg('longer'), er, 1).totalMin > runPlan(fresh(), er, 1).totalMin && runPlan(tg('longer'), er, 1).totalMin <= Math.ceil(runPlan(fresh(), er, 1).totalMin * 1.1 / 5) * 5, [runPlan(fresh(), er, 1).totalMin, runPlan(tg('longer'), er, 1).totalMin])
  for (const k of ['muscle', 'fat', 'consistent'] as TargetKind[]) {
    const same = JSON.stringify(weekPlan(tg(k), 1, undefined, [])) === JSON.stringify(weekPlan(fresh(), 1, undefined, []))
    ok(`${k} target: the training stays the same, and the screen says so`, same && !targetEffect(fresh(), k).trains && targetEffect(fresh(), k).line === SAME)
  }
  ok('target effects name the change with her numbers', /\d/.test(targetEffect(fresh(), 'heavier').line) && /\d/.test(targetEffect(fresh(), 'faster').line) && /\d/.test(targetEffect(fresh(), 'longer').line), ['heavier', 'faster', 'longer'].map((k) => targetEffect(fresh(), k as TargetKind).line))
  ok('a target pauses on deload weeks and stops after its date', lower(tg('heavier')).length > 0 && plannedExercises(tg('heavier'), 'lower', 4)[0].focus === undefined && targetFocus(tg('heavier'), 20) === null && targetFocus(tg('heavier'), 19) !== null)

  // The load graph: horizon from the competition or the target, 8 to 24 weeks, else 12
  const lp = loadProjection(fresh({ target: makeTarget(mon, 'faster', 15) }), [], today)
  const sched = Array.from({ length: 15 }, (_, w) => weekPlan(fresh({ target: makeTarget(mon, 'faster', 15) }), w, undefined, []).filter((x) => x.day != null))
  ok('load graph: a 15-week target draws 15 weeks, its date on the last one, a deload', lp.horizon === 15 && lp.weeks.length === 15 && lp.weeks[14].anchor && lp.weeks[14].deload && lp.weeks[0].week === 1, lp.weeks[14])
  ok('load graph totals: sessions, hours, deloads', lp.totals.sessions === sched.flat().length && lp.totals.hours === Math.round(sched.flat().reduce((a, x) => a + x.durationMin, 0) / 60) && lp.totals.deloads === 3, lp.totals)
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
import type { AppState } from '../src/engine/types'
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

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
