// Tests for the coach's block story (src/engine/blockStory.ts): every case reads true to the plan.
// Run: npm run test:block
import { blockStory } from '../src/engine/blockStory'
import type { Profile } from '../src/engine/types'

let pass = 0, fail = 0
const ok = (name: string, cond: boolean, info: unknown = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + JSON.stringify(info)}`) }
const start = '2026-09-07'
const base = { name: 'T', mode: 'strength', days: [0, 2, 4], experience: 'intermediate', setup: 'gym', fiveK: 1500, baselines: { squat: 120, bench: 90, deadlift: 150 }, startDate: start, firstDay: null, swaps: {}, hr: { age: 30 } } as unknown as Profile
const hy = (o: Partial<Profile>): Profile => ({ ...base, mode: 'hybrid', days: [0, 1, 3, 5], ...o }) as Profile
const show = process.argv.includes('--show')
const s = (name: string, p: Profile, w: number) => { const x = blockStory(p, w, []); if (show) console.log(`\n=== ${name}\n${JSON.stringify(x, null, 1)}`); return x }

{
  const x = s('lifting, volume block', base, 1)
  ok('volume block: build muscle', /muscle/i.test(x.goal), x.goal)
  ok('4 weeks, week 2 is now', x.weeks.length === 4 && x.weeks[1].now && x.kicker === 'Block 1 · week 2 of 4', x.kicker)
  ok('week 4 is the easy week with half the sets', x.weeks[3].easy && x.weeks[3].tag === 'Easy week' && x.weeks[3].lift !== x.weeks[0].lift, x.weeks[3])
  ok('no running line for a lifter', x.weeks.every((k) => k.run == null) && x.hold == null)
  ok('next block turns muscle into strength', /strength/.test(x.next ?? ''), x.next)
}
{
  const x = s('lifting, strength block', base, 5)
  ok('strength block: get stronger, fewer reps', /stronger/i.test(x.goal) && /4–6|3–5|4 to 6/.test(JSON.stringify(x)), x)
}
{
  const x = s('beginner', { ...base, experience: 'beginner' } as Profile, 0)
  ok('beginner: learn the lifts', /Learn/.test(x.goal) && /reaches/.test(x.how), x.goal)
}
{
  const x = s('hybrid strength first', hy({ priority: 'strength' }), 1)
  ok('strength first: running holds', /running holds/.test(x.goal) && /Running in maintenance/.test(x.hold ?? ''), x)
  ok('runs shown each week', x.weeks.every((k) => k.run != null), x.weeks)
}
{
  const x = s('hybrid running first', hy({ priority: 'run' }), 1)
  ok('running first: lifting in maintenance, runs grow', /strength holds/.test(x.goal) && /Lifting in maintenance/.test(x.hold ?? '') && x.grow.some((g) => /Long run|Easy pace/.test(g)), x)
}
{
  const x = s('hybrid balanced', hy({ priority: 'balanced' }), 0)
  ok('balanced: both grow, nothing held', /stronger and fitter/.test(x.goal) && x.hold == null && x.grow.length >= 2, x)
}
{
  const race = { kind: 'half', date: '2026-11-22' } as Profile['race']
  const x = s('race block', hy({ priority: 'balanced', race }), 6)
  ok('race block: race in N weeks, lifting holds', /Get ready for your/.test(x.goal) && /Lifting in maintenance/.test(x.hold ?? ''), x)
  const t = s('taper', hy({ priority: 'balanced', race }), 9)
  ok('taper: arrive fresh', /fresh/.test(t.goal) && t.weeks.some((k) => k.tag === 'Taper' || k.tag === 'Race week'), t)
}
{
  const x = s('early deload', { ...base, deloads: [{ w: 1, why: 'tired', at: '2026-09-15' }] } as unknown as Profile, 1)
  ok('an early deload says why', x.weeks[1].easy && /Brought forward/.test(x.weeks[1].line), x.weeks[1])
}
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
