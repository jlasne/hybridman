// Tests for the Progress screen's engine (src/engine/goals.ts): goals, race estimates, flat lifts, interference, easy runs.
// Run: npm run test:goals
import { autoGoal, easyView, goalView, hardRunsNearLegs, interference, raceFromRuns, runMark } from '../src/engine/goals'
import { forgeLine } from '../src/engine/forge'
import type { AppState, Log, Profile, RunLog, StrengthLog, TrackedMetric } from '../src/engine/types'

let pass = 0, fail = 0
const ok = (name: string, cond: boolean, info: unknown = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + JSON.stringify(info)}`) }
const p: Profile = { name: 'T', mode: 'hybrid', days: [0, 2, 4], experience: 'intermediate', setup: 'gym', fiveK: 1500, baselines: {}, startDate: '2026-09-07', firstDay: null, swaps: {}, hr: { age: 30 } } as Profile
const day = (k: number) => { const d = new Date(2026, 8, 7 + k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const lift = (k: number, w: number, r = 5, sid: StrengthLog['sessionId'] = 'lower'): StrengthLog => ({ type: 'strength', key: `s${k}`, week: Math.floor(k / 7), sessionId: sid, date: day(k), durationSec: 3600, exercises: [{ exId: 'back-squat', rpe: 8, sets: [{ w, r, done: true }] as never }] })
const run = (k: number, km: number, sec: number, o: Partial<RunLog> = {}): RunLog => ({ type: 'run', key: `r${k}`, week: Math.floor(k / 7), sessionId: 'easy', date: day(k), durationSec: sec, distanceKm: km, rpe: 4, ...o })
const st = (logs: Log[]): AppState => ({ profile: p, logs, weeks: {}, skipped: {} } as unknown as AppState)
const sq: TrackedMetric = { id: 'sq', kind: 'lift', label: 'Squat', exId: 'back-squat', measure: 'e1rm' }
const k5: TrackedMetric = { id: 'k5', kind: 'race', label: '5K time', distanceKm: 5 }

ok('auto goal: a lift +8% to 2.5 kg', autoGoal(sq, 100) === 107.5, autoGoal(sq, 100))
ok('auto goal: a race time -5% to 5 s', autoGoal(k5, 1500) === 1425, autoGoal(k5, 1500))
ok('one value: still learning', goalView(sq, st([lift(0, 100)]), [sq], p, day(1)).learning)
{
  const logs = Array.from({ length: 10 }, (_, i) => lift(i * 7, 100 + i * 2.5))
  const g = goalView(sq, st(logs), [sq], p, day(64))
  ok('rising squat: not flat, a date for the goal', !g.learning && !g.stuck && !!g.eta && g.rate > 0, g)
  // Forge current max (founder, Dec 13, 2026): the weighted average of recent sets, 2 reps left counted
  ok('today is the best of the last 3 weeks', Math.abs(g.v - forgeLine(p, logs, 'back-squat').at(-1)!.v) < 0.1, g.v)
  ok('the goal is the stored one when set', goalView({ ...sq, goal: 200 }, st(logs), [sq], p, day(64)).goal === 200)
}
{
  const logs = [...Array.from({ length: 5 }, (_, i) => lift(i * 7, 100 + i * 5)), ...Array.from({ length: 5 }, (_, i) => lift(35 + i * 7, 110))]
  const g = goalView(sq, st(logs), [sq], p, day(64))
  ok('a squat flat for 4 weeks is stuck, no date', g.stuck && g.flatWeeks >= 3 && g.eta == null, g)
}
ok('race estimate from a 6 km run: Riegel to 5 km', raceFromRuns([run(1, 6, 1800)], 5)[0].value === Math.round(1800 * Math.pow(5 / 6, 1.06)))
ok('a 2 km run gives no 5 km estimate', raceFromRuns([run(1, 2, 600)], 5).length === 0)
ok('an easy run at RPE 7 reads too fast', runMark(run(1, 6, 2200, { rpe: 7 }), p) === 'F')
ok('intervals read hard as planned', runMark(run(1, 6, 1800, { sessionId: 'intervals', rpe: 8 }), p) === 'H')
{
  const logs: Log[] = [lift(10, 100), run(9, 6, 1800, { sessionId: 'intervals', rpe: 8 }), lift(17, 100), run(16, 5, 1500, { rpe: 7 })]
  ok('hard runs the day before leg day count', hardRunsNearLegs(logs, day(20)) === 2, hardRunsNearLegs(logs, day(20)))
  const flat = [...Array.from({ length: 5 }, (_, i) => lift(i * 7, 100 + i * 5)), ...Array.from({ length: 5 }, (_, i) => lift(35 + i * 7, 110))]
  const hard = [run(48, 6, 1800, { sessionId: 'intervals', rpe: 8 }), run(55, 6, 1800, { sessionId: 'intervals', rpe: 8 })]
  const all = [...flat, ...hard]
  const v = [goalView(sq, st(all), [sq], p, day(64))]
  ok('a flat squat with 2 hard runs before leg day: interference', !!interference(v, all, p, day(64)))
  ok('strength-only members never see it', !interference(v, all, { ...p, mode: 'strength' }, day(64)))
  ok('no hard runs near leg day: no interference', !interference([goalView(sq, st(flat), [sq], p, day(64))], flat, p, day(64)))
}
{
  const e = easyView(st([run(1, 6, 2220), run(3, 6, 2200)]), p, day(5))
  ok('easy runs: learning under 3 easy runs', e.learning && e.need === 1, e)
  const e2 = easyView(st([run(1, 6, 2220), run(3, 6, 2200), run(5, 6, 2190), run(8, 6, 2160, { sessionId: 'intervals', rpe: 8 }), run(10, 6, 2100, { rpe: 7 })]), p, day(12))
  ok('easy runs: 3 of 5 easy, 1 hard, 1 too fast', !e2.learning && e2.easy === 3 && e2.runs.join('') === 'EEEHF', e2.runs)
}
console.log(`\ngoals: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
