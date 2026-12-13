// Paywall tests (v1.8, docs/paywall.md): the outcome numbers come from the engine (samples spec section 0), the prices
// follow Google Play's rules, access and the founder flag. Run: npm run test:paywall
import { dream, outcome, laterMonday, projectedRows, weeksDays, weightGoal } from '../src/engine/outcome'
import { DISPLAY_PRODUCTS, hasAccess, money, perMonth, renewLine, savePercent, stubProvider, type Product } from '../src/billing'
import { weekPlan } from '../src/engine/plan'
import { projection, sourceAsk, SOURCE_ASK } from '../src/engine/onboarding'
import { STOREFRONT, storeOf, storefrontFor } from '../src/engine/storefront'
import { fuelTarget } from '../src/engine/fuel'
import { parseIso } from '../src/engine/dates'
import type { AppState, Profile, StrengthLog } from '../src/engine/types'
import { PLACEMENT, ONBOARDING_VERSION, accessFromStatus, paywallParams, registerOutcome, superwallKey, userAttributes, wallLog, willPresent } from '../src/engine/superwall'
import { superwallProvider, type SuperwallApi } from '../src/superwall'
import { afterReveal, builtLine, finePrint, freshSignup, launchWall, PAYWALL_V2_FROM, numbersGiven, openDue, sessionLocked, FREE_SESSIONS, signupOwed, signupWallDue, subLine, type Seg } from '../src/engine/paywallCopy'

let pass = 0, fail = 0
const ok = (name: string, cond: boolean, info: unknown = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + JSON.stringify(info)}`) }

// Sam (spec section 0): hybrid balanced, Mon Tue Thu Sat, 5 km in 25:00, HYROX on Sat, Mar 6, 2027, signs up Mon, Dec 7
const sam = (o: Partial<Profile> = {}): Profile => ({
  name: 'Sam', mode: 'hybrid', priority: 'balanced', days: [0, 1, 3, 5], experience: 'intermediate', setup: 'gym', fiveK: 1500,
  baselines: {}, startDate: '2026-12-07', firstDay: null, swaps: {}, race: { kind: 'hyrox', date: '2027-03-06' }, ...o,
})
const state = (p: Profile, o: Partial<AppState> = {}): AppState => ({ version: 1, profile: p, logs: [], weeks: {}, skipped: {}, ...o })

// ---------- Race: the sign-up day ----------
{
  const o = outcome(state(sam()), '2026-12-07')!
  ok('race: shape and label', o.shape === 'race' && o.label === 'HYROX', o)
  // v1.8: full body A and B (every muscle group twice a week); full B drops 2 days before the race
  ok('race: 13 weeks, 50 sessions, 2 deloads', o.weeks === 13 && o.sessions === 50 && o.deloads.length === 2, { w: o.weeks, s: o.sessions, d: o.deloads })
  // v1.8 beta 12: 4-week blocks, every 4th week is the deload
  ok('race: deloads on Dec 28 and Jan 25', o.deloads.map((x) => x.date).join() === '2026-12-28,2027-01-25', o.deloads)
  ok('race: race block from Jan 4, taper from Feb 22', o.blockFrom === '2027-01-04' && o.taperFrom === '2027-02-22' && o.hasTaper, [o.blockFrom, o.taperFrom])
  ok('race: 4 sessions a week', o.perWeek === 4, o.perWeek)
  ok('race: last cell is the race week', o.cells[o.cells.length - 1].kind === 'end' && o.cells.length === 13)
  ok('race: session 1 is today, Full body A', o.next?.date === '2026-12-07' && o.next.title === 'Full body A', o.next)
  ok('race: later start Jan 4 after the holidays: 9 weeks, 34 sessions, 1 deload, no build phase',
    !!o.later && o.later.date === '2027-01-04' && o.later.holidays && o.later.weeks === 9 && o.later.sessions === 34 && o.later.deloads === 1 && o.later.noBuild, o.later)
  ok('race: 89 days to go', o.daysLeft === 89, o.daysLeft)
}
// Timeline phases, cell by cell: build x4 (week 5 is a deload in the race block), block, deload, block, taper, race
{
  const o = outcome(state(sam()), '2026-12-07')!
  const want = ['build', 'build', 'build', 'deload', 'block', 'block', 'block', 'deload', 'block', 'block', 'block', 'taper', 'end']
  ok('race: phases match the engine run', o.cells.map((c) => c.kind).join() === want.join(), o.cells.map((c) => c.kind))
}

// ---------- Race: app open on Wed, Dec 9, nothing logged (01e) ----------
{
  const o = outcome(state(sam()), '2026-12-09')!
  ok('reopen: 48 sessions to Mar 6 (Mon and Tue are past)', o.sessions === 48 && o.pastThisWeek === 2 && o.thisWeekTotal === 4, { s: o.sessions, p: o.pastThisWeek })
  ok('reopen: 12 weeks and 3 days', weeksDays(o.daysLeft) === '12 weeks and 3 days', weeksDays(o.daysLeft))
  ok('reopen: next session Thu, Full body B', o.next?.date === '2026-12-10' && o.next.title === 'Full body B', o.next)
}
// A logged session is not counted again
{
  const p = sam()
  const todaySess = weekPlan(p, 0, undefined, []).find((x) => x.day === 0)!
  const log: StrengthLog = { type: 'strength', key: todaySess.key, week: 0, sessionId: todaySess.id, date: '2026-12-07', durationSec: 3000, exercises: [] }
  const o = outcome(state(p, { logs: [log] }), '2026-12-07')!
  ok('logged: today done -> 49 sessions left, next is Tue', o.sessions === 49 && o.next?.date === '2026-12-08' && o.pastThisWeek === 1, { s: o.sessions, n: o.next })
}

// ---------- Later start: only when it costs 1 week and 3 sessions ----------
{
  const o = outcome(state(sam({ startDate: '2027-02-22', race: { kind: 'hyrox', date: '2027-03-06' } })), '2027-02-22')!
  ok('late sign-up: a later start of 1 week and 2 sessions still shows (rule: it costs at least 1 week and 3 sessions)', o.later?.weeks === 1 && o.later.sessions === 2, o.later)
  ok('late sign-up: no taper left is fine', o.weeks === 2, o.weeks)
}
ok('laterMonday: December -> first Monday of January', laterMonday('2026-12-07').date === '2027-01-04' && laterMonday('2026-12-07').holidays)
ok('laterMonday: Jan 1 on a Monday stays Jan 1', laterMonday('2017-12-12').date === '2018-01-01')
ok('laterMonday: other months -> next Monday', laterMonday('2027-03-10').date === '2027-03-15' && !laterMonday('2027-03-10').holidays)

// ---------- Target and no anchor ----------
{
  const p = sam({ race: null, target: { kind: 'heavier', weeks: 10, date: '2027-02-14' } })
  const o = outcome(state(p), '2026-12-07')!
  ok('target: shape, end and 10 weeks', o.shape === 'target' && o.end === '2027-02-14' && o.weeks === 10, { s: o.shape, w: o.weeks })
  ok('target: last cell is the target week', o.cells[o.cells.length - 1].kind === 'end')
  ok('target: no race block', o.blockFrom === null && !o.cells.some((c) => c.kind === 'block'))
}
{
  const p = sam({ race: null, baselines: { squat: 117, bench: 95, deadlift: 150 } })
  const o = outcome(state(p), '2026-12-07')!
  ok('block: shape, block 1 to Jan 3', o.shape === 'block' && o.block === 1 && o.end === '2027-01-03', { s: o.shape, e: o.end })
  ok('block: 16 sessions in block 1, deload Dec 28', o.sessions === 16 && o.deloads[0]?.date === '2026-12-28', { s: o.sessions, d: o.deloads })
  ok('block: block 2 is sets of 4 to 6 (strength block)', o.nextBlockReps === 'sets of 4 to 6', o.nextBlockReps)
  ok('block: first week has up to 3 rows', o.first.length > 0 && o.first.length <= 3, o.first)
  const squat = o.first.find((r) => /back squat/i.test(r.title))
  ok('block: back squat load comes from the 117 kg max', !!squat && squat.value != null && squat.unit === 'kg' && /117 kg max/.test(squat.sub), o.first)
  const run = o.first.find((r) => r.kind === 'run')
  ok('block: a run row carries a pace from the 5 km time', !!run && /\/km/.test(run.unit ?? ''), o.first)
  // Imperial pass, lane 2: the same row in miles, the target pace on 5 s steps
  const runMi = outcome(state({ ...p, units: { height: 'ftin', weight: 'lb', load: 'lb', distance: 'mi' } }), '2026-12-07')!.first.find((r) => r.kind === 'run')
  ok('block, imperial: the run row pace is per mile, on 5 s steps', !!runMi && runMi.unit === '/mi' && /^\d+:\d[05]$/.test(runMi.value ?? '') && runMi.best === run?.best, [runMi, run])
}
{
  // A new member before the numbers guide: no load is shown (the light default would change after the guide)
  const p = sam({ race: null })
  const o = outcome(state(p), '2026-12-07')!
  ok('block, no numbers: no strength load shown', o.first.filter((r) => r.kind === 'strength').every((r) => r.value == null), o.first)
}
{
  // Strength only: a race is kept for later and does not train, so the outcome is the block
  const o = outcome(state(sam({ mode: 'strength', priority: undefined })), '2026-12-07')!
  ok('strength only with a race date: block shape', o.shape === 'block', o.shape)
}
ok('no profile: null', outcome({ version: 1, profile: null, logs: [], weeks: {}, skipped: {} }, '2026-12-07') === null)

// ---------- Paywall v2: the proof card, built from the maxes she just typed ----------
const segs = (x: Seg[]) => x.map((y) => y.t).join('')
const MAXES = { 'back-squat': { w: 100, r: 6, date: '2026-12-07' }, bench: { w: 80, r: 6, date: '2026-12-07' }, deadlift: { w: 130, r: 5, date: '2026-12-07' } }
{
  const p = sam({ maxes: MAXES, run: '30+', guided: '2026-12-07', firstDay: 0 })
  const o = outcome(state(p), '2026-12-07')!
  ok('v2: first rows filled for a race too', o.shape === 'race' && o.first.length > 0 && o.first.length <= 3, o.first)
  const sq = o.first.find((r) => r.name === 'Back Squat')
  ok('v2: squat row: her best and the load it sets', !!sq && sq.best === 'Your best: 100 kg × 6' && sq.value != null && sq.unit === 'kg' && /^× \d/.test(sq.reps ?? ''), sq)
  ok('v2: squat load is below her best set', !!sq && Number(sq.value) < 100 && Number(sq.value) > 50, sq?.value)
  const run = o.first.find((r) => r.kind === 'run')
  ok('v2: run row: from her 5 km time', !!run && run.best === 'From your 5K: 25:00' && /\d:\d\d/.test(run.value ?? ''), run)
  ok('v2: every row carries its session title and minutes', o.first.every((r) => !!r.session && r.minutes > 0), o.first)
  ok('v2: numbers given: 3 lifts and a 5 km time', numbersGiven(p).lifts === 3 && numbersGiven(p).fiveK)
  ok('v2: built line', segs(builtLine(p)) === 'Built from your 3 maxes and your 5K time.', segs(builtLine(p)))
  ok('v2: built line, one max', segs(builtLine({ ...p, maxes: { bench: MAXES.bench }, fiveK: null })) === 'Built from your max.')
  ok('v2: built line, nothing given', segs(builtLine({ ...p, maxes: {}, fiveK: null })) === 'Built from your answers.')
  ok('v2: built line, "I don\'t know" is not a number', numbersGiven({ ...p, maxes: {}, maxSkip: { 'back-squat': true }, fiveK: null }).lifts === 0)
  ok('v2: sub line, race', segs(subLine(o, p)) === '13 weeks, 50 sessions, 2 deloads. Built from your 3 maxes and your 5K time.', segs(subLine(o, p)))
}
{
  const p = sam({ race: null, maxes: MAXES })
  const o = outcome(state(p), '2026-12-07')!
  ok('v2: block sub line', segs(subLine(o, p)).startsWith(`${o.weeks} weeks. Built from your 3 maxes`), segs(subLine(o, p)))
}
{
  // Strength only: no run row in the proof card's source rows that carries a pace from a 5 km time
  const p = sam({ mode: 'strength', priority: undefined, race: null, fiveK: null, maxes: MAXES })
  const o = outcome(state(p), '2026-12-07')!
  ok('v2: strength only: lift rows with loads', o.first.length > 0 && o.first.every((r) => r.kind === 'strength') && o.first.some((r) => r.best && r.value), o.first)
}
// ---------- Paywall v3: the dream (her goal, her date, her numbers projected) ----------
{
  const KG = { height: 'cm' as const, weight: 'kg' as const, load: 'kg' as const, distance: 'km' as const }, LB = { height: 'ftin' as const, weight: 'lb' as const, load: 'lb' as const, distance: 'mi' as const }
  const BODY = { sex: 'male' as const, age: 31, heightCm: 180, weightKg: 88, goalKg: 82 }
  const NUT = { goalSet: '2026-12-07', goalStartKg: 88, weightDate: '2026-12-07', health: { flags: [], date: '2026-12-07' }, checkIns: [{ date: '2026-12-07', kg: 88, yes: false }], log: true }
  const D = (p: Profile, o: Partial<AppState> = {}, today = '2026-12-07') => { const st = state(p, o); return dream(st, outcome(st, today)!, today) }
  const g = (p: Partial<Profile>) => sam({ maxes: MAXES, units: KG, guided: '2026-12-07', ...p })
  const hasEm = (x: string) => /\u2014/.test(x)
  const all = (d: ReturnType<typeof dream>) => [d.eyebrow, d.lead, d.em, segs(d.sub), d.goal, ...d.rows.flatMap((r) => [r.label, r.tag, r.now, r.goal, r.alt ?? ''])].join(' ')
  const lifts = (d: ReturnType<typeof dream>) => d.rows.filter((r) => r.key === 'lift')
  const SO = { race: null, mode: 'strength' as const, priority: undefined, fiveK: null }

  // Race (HYROX): cross the finish line on her date. A mostly-running race lists the 5 km first
  const hy = D(g({}))
  ok('dream race: "Sam, cross the HYROX finish line", Mar 6', hy.shape === 'race' && hy.lead === 'Sam, cross the HYROX finish line' && hy.em === 'Mar 6' && hy.eyebrow === 'Your finish line' && hy.goal === 'HYROX' && hy.icon === 'trophy' && hy.curve === 'ease', hy)
  ok('dream race: taper sub line from the plan (2 weeks)', segs(hy.sub) === 'Every week builds to race day. The last 2 weeks taper so you start rested.', segs(hy.sub))
  const fk = hy.rows.find((r) => r.key === 'fiveK')
  ok('dream race: 5 km 25:00 -> 24:10, projected, first', !!fk && fk.now === '25:00' && fk.goal === '24:10' && fk.tag === 'projected' && hy.rows[0].key === 'fiveK', hy.rows)
  ok('dream race: the hybrid squat gain (120 -> 122.5, 2%) is under 3%: no lift row', !lifts(hy).length, hy.rows)
  ok('dream race: the footnote shows (projected rows)', hy.projected)
  ok('dream race: no name', D(g({ name: '' })).lead === 'Cross the HYROX finish line')
  ok('dream race: DEKA STRONG (no running) keeps the lift first', (() => { const r = D(g({ mode: 'hybrid', priority: 'strength', race: { kind: 'deka-strong', date: '2027-03-06' } })).rows; return !r.length || r[0].key === 'lift' || !r.some((x) => x.key === 'lift') })())
  // Run races: the 5 km first, "half marathon" spelled out
  const tk = D(g({ race: { kind: '10k', date: '2027-02-27' } }))
  ok('dream 10 km: finish line, Feb 27, 5 km first', tk.lead === 'Sam, cross the 10K finish line' && tk.em === 'Feb 27' && tk.rows[0].key === 'fiveK', [tk.lead, tk.rows.map((r) => r.key)])
  const hm = D(g({ race: { kind: 'half', date: '2027-04-11' }, priority: 'run' }))
  ok('dream half: "half marathon finish line", running first holds the lift (no lift row)', hm.lead === 'Sam, cross the half marathon finish line' && hm.em === 'Apr 11' && !lifts(hm).length, hm)
  ok('dream race: a race more than 300 days away carries its year', D(g({ race: { kind: 'hyrox', date: '2028-03-04' } })).em === 'Mar 4, 2028')
  ok('dream race: a past race date falls back (no race headline)', D(g({ race: { kind: 'hyrox', date: '2026-11-28' } })).shape !== 'race')
  { const rd = D(g({ race: { kind: 'hyrox', date: '2026-12-07' } })); ok('dream race today: no rows, no crash', rd.rows.length === 0, rd) }

  // Projections stay conservative: never past week 12, lifts rounded down, times rounded up, small gains hidden
  const p12 = projectedRows(g({ race: null }), [], '2026-12-07', '2027-03-01')
  const p40 = projectedRows(g({ race: null }), [], '2026-12-07', '2027-09-30')
  ok('dream projection: held flat after week 12 (no extrapolation)', JSON.stringify(p12) === JSON.stringify(p40), [p12, p40])
  ok('dream projection: 5 km time on 5 s steps', p12.filter((r) => r.key === 'fiveK').every((r) => Number(r.goal.split(':')[1]) % 5 === 0), p12)
  for (const [nm, q] of [['strength only', g(SO)], ['hybrid strength', g({ race: null, priority: 'strength' })], ['hybrid balanced', g({ race: null })], ['beginner', g({ ...SO, experience: 'beginner' })]] as [string, Profile][]) {
    // Never above the onboarding graph's own week-12 number (its end is rounded to the nearest step, ours down)
    const panel = projection(q).find((x) => x.kind === 'lift')!
    const r = projectedRows(q, [], '2026-12-07', '2027-03-01').find((x) => x.key === 'lift')
    ok(`dream projection, ${nm}: at or under the 12-week graph's lift target, 2.5 kg steps, a 3% gain at least`,
      !r || (Number(r.goal) <= panel.target && Number(r.goal) % 2.5 === 0 && Number(r.goal) - Number(r.now) >= 0.03 * Number(r.now) - 1e-9), [r, panel.target])
  }
  ok('dream projection: today gives nothing (no gain, no row)', projectedRows(g({ race: null }), [], '2026-12-07', '2026-12-07').length === 0)
  ok('dream projection: no numbers, no rows', projectedRows(g({ race: null, maxes: {}, fiveK: null }), [], '2026-12-07', '2027-02-28').length === 0)
  // A logged set above the guide's max lifts the start (an existing member). 0 reps left: the Forge estimate reads as Epley
  const heavy: StrengthLog = { type: 'strength', key: 'x', week: 0, sessionId: 'lower', date: '2026-12-07', durationSec: 3000, exercises: [{ exId: 'back-squat', rpe: 10, sets: [{ w: 120, r: 5, done: true }] }] } as never
  const pl = projectedRows(g(SO), [heavy], '2026-12-07', '2027-02-28').find((r) => r.key === 'lift')
  ok('dream projection: starts from the best logged set', !!pl && pl.now === '140', pl)
  // lb: "now" is what she typed (to the lb), the gain rounds down to 5 lb and never reads larger than the kg gain
  for (const [nm, q] of [['strength only', g({ ...SO, units: LB })], ['strength only, 265 lb x 1 typed', g({ ...SO, units: LB, maxes: { ...MAXES, 'back-squat': { w: 120.2, r: 1, date: '2026-12-07' } } })], ['HYROX', g({ units: LB, priority: 'strength' })]] as [string, Profile][]) {
    const lbRows = projectedRows(q, [], '2026-12-07', '2027-03-01').filter((r) => r.key === 'lift')
    const kgRows = projectedRows({ ...q, units: KG }, [], '2026-12-07', '2027-03-01').filter((r) => r.key === 'lift')
    ok(`dream lb, ${nm}: now is the kg start in lb, the lb gain at most the kg gain x 2.2046, 5 lb steps`, lbRows.every((r, i) => {
      const k = kgRows[i]
      return !!k && Number(r.now) === Math.round(Number(k.now) * 2.20462) && Number(r.goal) - Number(r.now) <= (Number(k.goal) - Number(k.now)) * 2.2046 + 1e-9 && (Number(r.goal) - Number(r.now)) % 5 === 0 && r.alt == null
    }), [lbRows, kgRows])
  }
  ok('dream units: lift rows follow the LOAD unit, not the body unit (lb body, kg loads -> kg rows)', projectedRows(g({ ...SO, units: { ...LB, load: 'kg' } }), [], '2026-12-07', '2027-03-01').filter((r) => r.key === 'lift').every((r) => r.unit === 'kg') && projectedRows(g({ ...SO, units: { ...KG, load: 'lb' } }), [], '2026-12-07', '2027-03-01').filter((r) => r.key === 'lift').every((r) => r.unit === 'lb'))
  ok('dream lb: 265 lb typed reads 265', projectedRows(g({ ...SO, units: LB, maxes: { 'back-squat': { w: 120.2, r: 1, date: '2026-12-07' } } }), [], '2026-12-07', '2027-03-01').find((r) => r.key === 'lift')?.now === '265')
  // Run-walk: the slow side of the graph's range, a whole stage, tagged projected
  {
    const rw = sam({ race: null, units: KG, fiveK: null, runBase: false })
    const panel = projection(rw).find((x) => x.kind === 'nonstop')!
    const r = projectedRows(rw, [], '2026-12-07', '2027-02-01').find((x) => x.key === 'nonstop')
    const weeks = Math.floor(56 / 7)
    ok('dream run-walk: the slow range at whole weeks, projected', !!r && Number(r.goal) === Math.floor(panel.lowPts![weeks].v) && r.tag === 'projected' && r.projected, [r, panel.lowPts])
  }

  // Weight goal: her goal weight by about the nutrition engine's month, the average pace in the sub line
  const wst = state(g({ race: null, body: BODY }), { nutrition: NUT as never })
  const wl = D(g({ race: null, body: BODY }), { nutrition: NUT as never })
  const wg = weightGoal(wst, '2026-12-07')!
  ok('dream weight: "Sam, 82 kg by about" + the plan month, straight line', wl.shape === 'weight' && wl.lead === 'Sam, 82 kg by about' && wl.em === wg.month && wl.eyebrow === 'Your goal weight, on plan pace' && wl.dir === 'down' && wl.icon === 'target' && wl.curve === 'straight', wl)
  ok('dream weight: first row is the weight, "about <month>"', wl.rows[0].key === 'weight' && wl.rows[0].now === '88' && wl.rows[0].goal === '82' && wl.rows[0].tag === `about ${wg.month}`, wl.rows[0])
  ok('dream weight: sub line, 6 kg down, the pace and its share of her weight', /^6 kg down at about \d(\.\d)? kg a week\. That is about \d(\.\d)?% of your weight a week\.$/.test(segs(wl.sub)), segs(wl.sub))
  ok('dream weight: the month is the nutrition engine\'s and the date falls in it', wg.month === fuelTarget(wst, '2026-12-07')!.target.goalMonth && parseIso(wg.date).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) === wg.month, [wg.month, wg.date])
  ok('dream weight: the share of her weight matches the pace', Math.abs(parseFloat(wg.pct) - (parseFloat(wg.pace) / 88) * 100) <= 0.1, [wg.pct, wg.pace])
  ok('dream weight, a cut: no lift row (the projection does not model a deficit), the 5 km stays', !lifts(wl).length && wl.rows.some((r) => r.key === 'fiveK'), wl.rows)
  const gain = D(g({ race: null, body: { ...BODY, weightKg: 70, goalKg: 76 } }), { nutrition: { ...NUT, goalStartKg: 70, checkIns: [{ date: '2026-12-07', kg: 70, yes: false }] } as never })
  ok('dream weight gain: up, the pace and its share', gain.shape === 'weight' && gain.dir === 'up' && /^6 kg up at about .* a week\. That is about .*% of your weight a week\.$/.test(segs(gain.sub)), segs(gain.sub))
  const wlb = D(g({ race: null, body: BODY, units: LB }), { nutrition: NUT as never })
  ok('dream lb member: "181 lb by about", weight row in lb, no lift row in a cut', wlb.lead === 'Sam, 181 lb by about' && wlb.rows[0].unit === 'lb' && wlb.rows[0].now === '194' && !lifts(wlb).length, wlb)
  ok('dream lb strength only: "a 280 lb squat on plan by", no kg underneath', (() => { const d = D(g({ ...SO, units: LB })); return d.lead === 'Sam, a 280 lb squat on plan by' && d.rows[0].alt == null })())
  ok('dream weight: hidden behind the safety gates (eating disorder flag)', D(g({ race: null, body: BODY }), { nutrition: { ...NUT, health: { flags: ['eating-disorder'], date: '2026-12-07' } } as never }).shape !== 'weight')
  ok('dream weight: the eating disorder flag also drops the row on a race card', !D(g({ body: BODY }), { nutrition: { ...NUT, health: { flags: ['eating-disorder'], date: '2026-12-07' } } as never }).rows.some((r) => r.key === 'weight'))
  ok('dream weight: no check-in, no weight row', !D(g({ race: null, body: BODY }), { nutrition: { ...NUT, checkIns: [] } as never }).rows.some((r) => r.key === 'weight'))
  ok('dream weight: goal equal to her weight, no weight shape', D(g({ race: null, body: { ...BODY, goalKg: 88 } }), { nutrition: NUT as never }).shape !== 'weight')
  ok('dream weight: no goal weight, no weight row', !D(g({ race: null, body: { ...BODY, goalKg: undefined } }), { nutrition: NUT as never }).rows.some((r) => r.key === 'weight'))
  {
    // A race card that ends before the goal date: the weight on race day, from the engine, rounded toward the start
    const hw = D(g({ body: BODY }), { nutrition: NUT as never })
    const w = hw.rows.find((r) => r.key === 'weight')
    ok('dream race + weight: the headline stays the race, the weight row reads race day', hw.shape === 'race' && !!w && w.tag === 'on plan by Mar 6' && Number(w.goal) > 82 && Number(w.goal) < 88 && Number(w.goal) % 0.5 === 0, w)
    ok('dream race + weight, a cut: no lift row', !lifts(hw).length, hw.rows)
    ok('dream weight: a card that ends after the goal date keeps the goal row', wg.at(wg.date) === wg.row && wg.at('2028-01-01') === wg.row)
  }

  // Strength only: the projected squat by week 12
  const so = D(g({ ...SO, name: 'Alex' }))
  ok('dream strength only: "Alex, a 127.5 kg squat on plan by Feb 28", projected', so.shape === 'projection' && so.lead === 'Alex, a 127.5 kg squat on plan by' && so.em === 'Feb 28' && so.eyebrow === 'Your numbers, projected' && so.rows.every((r) => r.key === 'lift'), so)
  ok('dream strength only with a HYROX date kept for later: no race headline', D(g({ mode: 'strength', priority: undefined, fiveK: null })).shape === 'projection')
  // Targets
  const th = D(g({ race: null, target: { kind: 'heavier', weeks: 10, date: '2027-02-14' } }))
  ok('dream target: "Sam, heavier lifts by Feb 14", flag', th.shape === 'target' && th.lead === 'Sam, heavier lifts by' && th.em === 'Feb 14' && th.icon === 'flag' && th.goal === 'Lift heavier', th)
  const tc = D(g({ race: null, maxes: {}, fiveK: null, target: { kind: 'consistent', weeks: 10, date: '2027-02-14' } }))
  ok('dream target consistent: "Sam, N sessions done by", on plan', /^Sam, \d+ sessions done by$/.test(tc.lead) && tc.rows[0]?.key === 'sessions' && tc.rows[0].tag === 'on plan' && tc.curve === 'straight', tc)
  const tf = D(g({ race: null, target: { kind: 'fat', weeks: 15, date: '2027-03-21' } }))
  ok('dream target fat, no goal weight: framed as her goal', tf.lead === 'Sam, your goal: leaner by' && tf.em === 'Mar 21' && /^\d+ weeks of training aimed at it\.$/.test(segs(tf.sub)), [tf.lead, segs(tf.sub)])
  ok('dream target muscle: "your goal: more muscle by"', D(g({ race: null, target: { kind: 'muscle', weeks: 15, date: '2027-03-21' } })).lead === 'Sam, your goal: more muscle by')
  ok('dream target fat + a goal weight: the weight leads', D(g({ race: null, body: BODY, target: { kind: 'fat', weeks: 10, date: '2027-02-14' } }), { nutrition: NUT as never }).shape === 'weight')
  ok('dream target: a past target date falls back', D(g({ race: null, target: { kind: 'heavier', weeks: 10, date: '2026-11-29' } })).shape !== 'target')
  // Meets and shows (countdown only: no meet peaking or show prep yet)
  const mt = D(g({ ...SO, race: { kind: 'powerlifting', date: '2027-04-10' } }))
  ok('dream meet: "Sam, a 127.5 kg squat by meet day", Apr 10, projected', mt.shape === 'meet' && mt.lead === 'Sam, a 127.5 kg squat by meet day' && mt.em === 'Apr 10' && mt.eyebrow === 'Your meet day, projected' && segs(mt.sub) === 'Your lifts build block by block, from your own maxes.', mt)
  const sh = D(g({ race: { kind: 'physique', date: '2027-04-10' } }))
  ok('dream show: "Sam, your show day", eyebrow "Your goal", no lift rows', sh.lead === 'Sam, your show day' && sh.eyebrow === 'Your goal' && !lifts(sh).length && /counted down to show day\.$/.test(segs(sh.sub)), sh)
  ok('dream show + goal weight: the weight row only', (() => { const d = D(g({ race: { kind: 'physique', date: '2027-04-10' }, body: BODY }), { nutrition: NUT as never }); return d.rows.length === 1 && d.rows[0].key === 'weight' })())
  {
    // A weight class the safe pace cannot make by the meet: no weight row
    const st = state(g({ ...SO, race: { kind: 'powerlifting', date: '2026-12-28' }, body: { ...BODY, goalKg: 78 } }), { nutrition: { ...NUT, makeWeight: true } as never })
    const w = weightGoal(st, '2026-12-07')
    const d = dream(st, outcome(st, '2026-12-07')!, '2026-12-07')
    ok('dream meet, makeWeight not reachable: no weight row', !w || w.meetOk || !d.rows.some((r) => r.key === 'weight'), [w?.meetOk, d.rows])
  }
  // Block fallback: nothing to project
  const bl = D(sam({ race: null, units: KG, fiveK: null }))
  ok('dream block: "your first 16 sessions done by Jan 3", plan data only', bl.shape === 'block' && bl.lead === 'Sam, your first 16 sessions done by' && bl.em === 'Jan 3' && bl.rows.length === 1 && bl.rows[0].tag === 'on plan' && !bl.projected && bl.curve === 'straight', bl)
  ok('dream block: sub names her days once, no session count', segs(bl.sub) === 'Your first block, built around your 4 days. Your numbers start here.', segs(bl.sub))
  {
    const rw = sam({ race: null, units: KG, fiveK: null, runBase: false })
    const d = D(rw)
    const want = projectedRows(rw, [], '2026-12-07', d.end).find((r) => r.key === 'nonstop')
    const got = d.rows.find((r) => r.key === 'nonstop')
    ok('dream block, run-walk: the row is read at the block end the card shows', (!want && !got) || (!!want && !!got && got.goal === want.goal), [got, want, d.end])
  }
  ok('dream block: an old save (no body, units or maxes) gives the block', D(sam({ race: null, fiveK: null })).shape === 'block')
  // App open (an existing member on Wed): same finish line
  const op = D(g({}), {}, '2026-12-09')
  ok('dream open: same finish line on Wed', op.shape === 'race' && op.lead === 'Sam, cross the HYROX finish line' && op.em === 'Mar 6')
  const later = D(sam({ race: null, units: KG, fiveK: null, startDate: '2026-11-02' }), {}, '2026-12-07')
  ok('dream open, block 2: "block 2 done by", no first-sessions row', later.lead === 'Sam, block 2 done by' && !later.rows.some((r) => r.key === 'sessions'), later)
  // Copy rules on every shape
  const shapes = [hy, tk, hm, wl, gain, wlb, so, th, tc, tf, mt, sh, bl, op, later]
  ok('dream copy: no em dash anywhere', shapes.every((d) => !hasEm(all(d))))
  ok('dream copy: every row is labeled projected, on plan or about', shapes.every((d) => d.rows.every((r) => /^(projected|on plan|on plan by .+|about .+)$/.test(r.tag))))
  ok('dream copy: never more than 3 rows', shapes.every((d) => d.rows.length <= 3))
  ok('dream copy: no guarantee words', shapes.every((d) => !/\b(guarantee|will be|promise)\b/i.test(all(d))))
}
ok('v2: fine print, stub', finePrint(false, true, renewLine(DISPLAY_PRODUCTS[0])) === 'Subscriptions open later. Your plan is free for now.')
ok('v2: fine print, live and skippable', finePrint(true, true, renewLine(DISPLAY_PRODUCTS[0])) === '$199.00 today, then every year until you cancel. Cancel anytime in Google Play.')
ok('v2: fine print, live and required', finePrint(true, false, renewLine(DISPLAY_PRODUCTS[1])) === 'Hybridman needs a subscription. $29.99 today, then every month until you cancel. Cancel anytime in Google Play.')

// ---------- The store in words (engine/storefront.ts): App Store on iOS, Google Play on Android and the web ----------
{
  const ios = storefrontFor('ios'), and = storefrontFor('android'), web = storefrontFor('web')
  ok('store: iOS is Apple, Android and the web are Google Play', storeOf('ios') === 'apple' && storeOf('android') === 'google' && storeOf('web') === 'google')
  ok('store: iOS words', ios.the === 'the App Store' && ios.The === 'The App Store' && ios.account === 'Apple Account' && ios.cancelIn === 'your iPhone Settings')
  ok('store: Android words unchanged', and.the === 'Google Play' && and.The === 'Google Play' && and.account === 'Google account' && web === and)
  ok('store: manage links', ios.manageUrl === 'https://apps.apple.com/account/subscriptions' && and.manageUrl === 'https://play.google.com/store/account/subscriptions?package=app.hybridman.muscles')
  ok('store: fine print on iOS names Settings, never Google', finePrint(true, true, renewLine(DISPLAY_PRODUCTS[0]), ios.cancelIn) === '$199.00 today, then every year until you cancel. Cancel anytime in your iPhone Settings.')
  ok('store: fine print on Android unchanged', finePrint(true, false, renewLine(DISPLAY_PRODUCTS[1]), and.cancelIn) === 'Hybridman needs a subscription. $29.99 today, then every month until you cancel. Cancel anytime in Google Play.')
  ok('store: no Google word in the iOS strings, no Apple word in the Android ones', !/google|play/i.test(Object.values(ios).filter((v) => !v.startsWith('http')).join(' ')) && !/apple|app store|iphone/i.test(Object.values(and).filter((v) => !v.startsWith('http')).join(' ')))
  ok('store: no em dash', !Object.values(STOREFRONT).some((f) => Object.values(f).some((v) => v.includes('\u2014'))))
  ok('store: onboarding chips, iOS drops Google Play and keeps App Store', !sourceAsk('ios').includes('store') && sourceAsk('ios').includes('appstore') && sourceAsk('ios')[sourceAsk('ios').length - 1] === 'other' && sourceAsk('ios').length === 9)
  ok('store: onboarding chips, Android and the web keep the v1.8 list', sourceAsk('android') === SOURCE_ASK && sourceAsk('web') === SOURCE_ASK)
}

// ---------- Paywall v2: when it shows (the flow) ----------
ok('flow: after the reveal, the guide comes first when it has questions', afterReveal(true, true) === 'guide' && afterReveal(true, false) === 'guide')
ok('flow: nothing to ask: the paywall at once, else Today', afterReveal(false, true) === 'wall' && afterReveal(false, false) === 'today')
ok('flow: the sign-up paywall is owed until it shows once', signupWallDue(true, undefined) && signupWallDue(true, {}) && !signupWallDue(true, { first: '2026-12-07' }))
ok('flow: never owed with the founder flag or access', !signupWallDue(false, undefined))
ok('flow: end of first run: preview shows it even once seen', signupOwed({ fresh: true, preview: true, wallDue: false, log: { first: '2026-12-06' } }))
ok('flow: end of first run: never for an older member, even with preview', !signupOwed({ fresh: false, preview: true, wallDue: true, log: undefined }))
ok('flow: end of first run: nothing with access or the founder flag and no preview', !signupOwed({ fresh: true, preview: false, wallDue: false, log: undefined }))
ok('flow: end of first run: owed once, then not', signupOwed({ fresh: true, preview: false, wallDue: true, log: undefined }) && !signupOwed({ fresh: true, preview: false, wallDue: true, log: { first: '2026-12-06' } }))
ok('flow: preview after the reveal opens the paywall when the guide has nothing to ask', afterReveal(false, true) === 'wall')
const L = (o: Partial<Parameters<typeof launchWall>[0]>) => launchWall({ profile: true, preview: false, wallDue: true, openDue: true, log: { first: '2026-12-01', shown: '2026-12-01' }, needsSetup: false, fresh: false, skippable: true, ...o })
ok('flow: launch, existing member: the app-open paywall', L({}) === 'open')
ok('flow: launch, a new sign-up mid-guide: nothing (hers follows the guide)', L({ log: undefined, needsSetup: true, fresh: true }) === null)
ok('flow: launch, an old member with the guide still to do: the app-open paywall', L({ log: undefined, needsSetup: true, fresh: false }) === 'open')
ok('flow: launch, a new sign-up mid-guide once it cannot be skipped: the guide, never the paywall first', L({ log: undefined, needsSetup: true, fresh: true, skippable: false }) === 'guide')
ok('flow: launch, killed on the first-session screen: the sign-up version (still the last screen before Today)', L({ log: undefined, fresh: true }) === 'signup' && L({ log: undefined, fresh: true, openDue: false }) === 'signup')
ok('flow: launch, killed on the first-session screen with access or the founder flag: nothing', L({ log: undefined, fresh: true, wallDue: false }) === null)
ok('flow: launch, preview flag mid-guide: waits for the guide', L({ preview: true, log: undefined, needsSetup: true, fresh: true }) === null && L({ preview: true, needsSetup: true, fresh: true }) === null && L({ preview: true, needsSetup: true, fresh: true, skippable: false }) === 'guide')
ok('flow: launch, preview flag after the guide: the sign-up version', L({ preview: true, fresh: true }) === 'signup')
ok('flow: launch, an old member with the preview flag mid-guide: the sign-up version', L({ preview: true, needsSetup: true, fresh: false }) === 'signup')
ok('flow: launch, a new sign-up who already saw it: the normal open rule', L({ needsSetup: true, fresh: true }) === 'open' && L({ needsSetup: true, fresh: true, openDue: false }) === null)
ok('flow: fresh sign-up: onboarded on or after v2, nothing logged', freshSignup({ signup: { v: 3, at: PAYWALL_V2_FROM } as never }, 0) && !freshSignup({ signup: { v: 3, at: PAYWALL_V2_FROM } as never }, 1))
ok('flow: not fresh: onboarded before v2, or no signup record (old saves)', !freshSignup({ signup: { v: 3, at: '2026-11-20' } as never }, 0) && !freshSignup({}, 0) && !freshSignup(null, 0))
ok('flow: launch, a member who never saw it and needs no guide: the app-open paywall (old saves)', L({ log: undefined }) === 'open')
ok('flow: launch, not due today: nothing', L({ openDue: false }) === null && L({ wallDue: false }) === null)
ok('flow: launch, preview flag: the sign-up version', L({ preview: true, wallDue: false }) === 'signup')
ok('flow: launch, no profile: nothing', L({ profile: false, preview: true }) === null)
ok('flow: open cadence while skippable: every 7 days', openDue(undefined, '2026-12-07', true) && !openDue('2026-12-01', '2026-12-07', true) && openDue('2026-11-30', '2026-12-07', true))
ok('flow: open cadence with real billing: once a day', openDue('2026-12-06', '2026-12-07', false) && !openDue('2026-12-07', '2026-12-07', false))

// ---------- Prices (Google Play) ----------
const [Y, M] = DISPLAY_PRODUCTS
ok('display prices: $199.00/year and $29.99/month', Y.price === '$199.00' && Y.micros === 199_000_000 && Y.period === 'year' && M.price === '$29.99' && M.period === 'month')
ok('per month: $16.58, rounded down', perMonth(Y) === '$16.58', perMonth(Y))
ok('12 x per month never exceeds the yearly price', Math.floor(Y.micros / 12 / 10_000) * 12 <= Y.micros / 10_000)
ok('save 44% against 12 x $29.99 = $359.88', savePercent(Y, M) === 44, savePercent(Y, M))
ok('save hidden across currencies', savePercent(Y, { ...M, currency: 'EUR' }) === null)
const cheapM: Product = { ...M, micros: 15_000_000, price: '$15.00' }
ok('save hidden when yearly is not cheaper', savePercent(Y, cheapM) === null)
ok('fine print follows the plan', renewLine(Y) === '$199.00 today, then every year until you cancel.' && renewLine(M) === '$29.99 today, then every month until you cancel.')
ok('money formats euros', money(19_990_000, 'EUR') === '€19.99', money(19_990_000, 'EUR'))

// ---------- Access and the stub ----------
ok('no access without a record', !hasAccess('2026-12-07', null))
ok('access until the end plus 7 offline days', hasAccess('2027-01-14', { active: true, plan: 'monthly', expiresAt: '2027-01-07', lastCheckedAt: '2026-12-07', source: 'play' }))
ok('no access after the offline grace', !hasAccess('2027-01-15', { active: true, plan: 'monthly', expiresAt: '2027-01-07', lastCheckedAt: '2026-12-07', source: 'play' }))
ok('founder access never ends', hasAccess('2030-01-01', { active: true, plan: null, expiresAt: null, lastCheckedAt: '2026-12-07', source: 'founder' }))
ok('inactive record: no access', !hasAccess('2026-12-07', { active: false, plan: null, expiresAt: null, lastCheckedAt: '2026-12-07', source: 'play' }))

async function asyncTests() {
  ok('stub: not live', stubProvider.live === false)
  ok('stub: purchase is unavailable', (await stubProvider.purchase('yearly')) === 'unavailable')
  ok('stub: restore is a no-op', (await stubProvider.restore()) === 'unavailable')
  ok('stub: no access', (await stubProvider.access()) === null)
  ok('stub: lists the 2 plans', (await stubProvider.products()).length === 2)
}
// ---------- Superwall (docs/paywall.md "Superwall setup") ----------
{
  ok('superwall: no key, no provider (android)', superwallKey('android', {}) === null)
  ok('superwall: blank key, no provider', superwallKey('android', { VITE_SUPERWALL_ANDROID_KEY: '  ' }) === null)
  ok('superwall: android key on android only', superwallKey('android', { VITE_SUPERWALL_ANDROID_KEY: 'pk_a', VITE_SUPERWALL_IOS_KEY: 'pk_i' }) === 'pk_a')
  ok('superwall: ios key on ios only', superwallKey('ios', { VITE_SUPERWALL_ANDROID_KEY: 'pk_a', VITE_SUPERWALL_IOS_KEY: 'pk_i' }) === 'pk_i')
  ok('superwall: the android key never configures ios', superwallKey('ios', { VITE_SUPERWALL_ANDROID_KEY: 'pk_a' }) === null)
  ok('superwall: never on the web', superwallKey('web', { VITE_SUPERWALL_ANDROID_KEY: 'pk_a', VITE_SUPERWALL_IOS_KEY: 'pk_i' }) === null)
  const on = accessFromStatus('ACTIVE', '2026-12-07')
  ok('superwall: ACTIVE is pro access, confirmed today', !!on && on.active && on.expiresAt === '2026-12-07' && on.source === 'play', on)
  ok('superwall: ACTIVE keeps access through the offline grace', hasAccess('2026-12-14', on) && !hasAccess('2026-12-15', on))
  const off = accessFromStatus('INACTIVE', '2026-12-07')
  ok('superwall: INACTIVE is no access', !!off && !off.active && !hasAccess('2026-12-07', off), off)
  ok('superwall: UNKNOWN keeps the cache (null)', accessFromStatus('UNKNOWN', '2026-12-07') === null && accessFromStatus(undefined, '2026-12-07') === null)
  ok('superwall: only PAYWALL presents', willPresent('PAYWALL') && !['HOLDOUT', 'NO_AUDIENCE_MATCH', 'PLACEMENT_NOT_FOUND', 'PAYWALL_NOT_AVAILABLE', undefined].some((t) => willPresent(t)))
  ok('superwall: register results', registerOutcome('PURCHASED') === 'purchased' && registerOutcome('RESTORED') === 'restored' && registerOutcome('CANCELLED') === 'declined')
  ok('superwall: placements', PLACEMENT.signup === 'onboarding_end' && PLACEMENT.open === 'app_open')

  // The allowlist: what the Superwall paywall may know. Sam has maxes, a 5 km time, a body record and a name: none leaves.
  const rich = sam({ baselines: { squat: 140, bench: 100, deadlift: 180 }, body: { sex: 'male', age: 34, heightCm: 180, weightKg: 88, goalKg: 82 } })
  const o = outcome(state(rich), '2026-12-07')!
  const pp = paywallParams(rich, o)
  ok('superwall params: race, HYROX, 13 weeks, 4 a week', pp.goal_kind === 'race' && pp.goal_label === 'HYROX' && pp.weeks === 13 && pp.sessions_per_week === 4 && pp.plan_mode === 'hybrid', pp)
  ok('superwall params: exactly 6 keys', Object.keys(pp).sort().join() === 'free_session,goal_kind,goal_label,plan_mode,sessions_per_week,weeks', Object.keys(pp))
  ok('superwall params: free session ahead by default, used at the gate', pp.free_session === 1 && paywallParams(rich, o, false).free_session === 0)
  {
    const base = { live: true, hidden: false, access: false, logged: 1, resume: false }
    ok('gate: free session used, no subscription -> locked', sessionLocked(base) && FREE_SESSIONS === 1)
    ok('gate: the first session is free', !sessionLocked({ ...base, logged: 0 }))
    ok('gate: a subscriber is never locked', !sessionLocked({ ...base, access: true }))
    ok('gate: a draft or reopened session stays open', !sessionLocked({ ...base, resume: true }))
    ok('gate: no live store (stub) or the founder flag never locks', !sessionLocked({ ...base, live: false }) && !sessionLocked({ ...base, hidden: true }))
    ok('gate: its own placement', PLACEMENT.gate === 'session_gate')
  }
  const flat = JSON.stringify(pp)
  ok('superwall params: no name, date, max, 5 km time or weight', !/Sam|2027|140|100|180|1500|25:00|88|82/.test(flat), flat)
  const fat = sam({ race: null, target: { kind: 'fat', weeks: 10, date: '2027-03-07' } as Profile['target'] })
  const pf = paywallParams(fat, outcome(state(fat), '2026-12-07'))
  ok('superwall params: a body goal stays private', pf.goal_label === '' && !JSON.stringify(pf).includes('fat'), pf)
  const lift = sam({ race: null, target: { kind: 'heavier', weeks: 10, date: '2027-03-07' } as Profile['target'] })
  ok('superwall params: a training target is named', paywallParams(lift, outcome(state(lift), '2026-12-07')).goal_label === 'Lift heavier')
  ok('superwall params: no outcome reads as a block', paywallParams(sam(), null).goal_kind === 'block' && paywallParams(sam(), null).weeks === 1)
  const show = sam({ race: { kind: 'physique', date: '2027-03-06' } })
  const ps = paywallParams(show, outcome(state(show), '2026-12-07'))
  ok('superwall params: a physique show reads as a plain block', ps.goal_kind === 'block' && ps.goal_label === '', ps)
  // The paywall log after a placement (StoreWall.tsx): only a paywall that really showed counts
  const prev = { first: '2026-11-30', shown: '2026-11-30', views: 1 }
  ok('wall log: nothing to show leaves the log alone (the sign-up paywall stays owed)', wallLog('skipped', undefined, '2026-12-07') === null && wallLog('skipped', prev, '2026-12-07') === null)
  ok('wall log: an error leaves the log alone', wallLog('error', undefined, '2026-12-07') === null)
  const lp = wallLog('purchased', undefined, '2026-12-07')
  ok('wall log: a purchase counts a first view, no skip', lp?.first === '2026-12-07' && lp.shown === '2026-12-07' && lp.views === 1 && lp.skips == null, lp)
  const lr = wallLog('restored', prev, '2026-12-07')
  ok('wall log: a restore keeps the first day, adds a view', lr?.first === '2026-11-30' && lr.shown === '2026-12-07' && lr.views === 2 && lr.skips == null, lr)
  const ld = wallLog('declined', { ...prev, skips: 1, lastSkip: '2026-11-30' }, '2026-12-07')
  ok('wall log: a close counts a view and a skip', ld?.views === 2 && ld.skips === 2 && ld.lastSkip === '2026-12-07' && ld.first === '2026-11-30', ld)
  ok('wall log: a fresh sign-up seen once is no longer owed', signupWallDue(true, wallLog('declined', undefined, '2026-12-07') ?? undefined) === false && signupWallDue(true, wallLog('skipped', undefined, '2026-12-07') ?? undefined) === true)
  const ua = userAttributes(rich)
  ok('superwall attributes: plan mode and onboarding version only', JSON.stringify(ua) === JSON.stringify({ plan_mode: 'hybrid', onboarding_version: ONBOARDING_VERSION }), ua)
}

/** A fake plugin: records every call, answers what the test sets. */
function fakeApi(o: { status?: string[]; presentation?: string; result?: string; restoreFails?: boolean; onListen?: (fire: (s: string) => void) => void } = {}) {
  const calls: { m: string; a?: unknown }[] = []
  const statuses = [...(o.status ?? ['INACTIVE'])]
  const api: SuperwallApi = {
    configure: async (a) => { calls.push({ m: 'configure', a }) },
    register: async (a) => { calls.push({ m: 'register', a }); return { result: o.result ?? 'CANCELLED' } },
    getPresentationResult: async (a) => { calls.push({ m: 'getPresentationResult', a }); return { type: o.presentation ?? 'PAYWALL' } },
    restorePurchases: async () => { calls.push({ m: 'restorePurchases' }); if (o.restoreFails) throw new Error('no store') },
    getSubscriptionStatus: async () => { calls.push({ m: 'getSubscriptionStatus' }); return { status: statuses.length > 1 ? statuses.shift()! : statuses[0] } },
    setUserAttributes: async (a) => { calls.push({ m: 'setUserAttributes', a }) },
    addListener: async (_e, fn) => { o.onListen?.((st) => fn({ status: st })); return { remove: async () => {} } },
  }
  return { api, calls }
}

async function superwallTests() {
  const now = () => '2026-12-07'
  {
    const { api, calls } = fakeApi({ presentation: 'NO_AUDIENCE_MATCH' })
    const r = await superwallProvider(api, now).present(PLACEMENT.signup)
    ok('provider: nothing to show is skipped, register never runs', r === 'skipped' && !calls.some((c) => c.m === 'register'), calls)
  }
  {
    const { api, calls } = fakeApi({ result: 'CANCELLED' })
    const r = await superwallProvider(api, now).present(PLACEMENT.signup, { goal_kind: 'race' })
    const reg = calls.find((c) => c.m === 'register')?.a as { placement: string; params: Record<string, unknown> }
    ok('provider: a close is declined, on onboarding_end with its params', r === 'declined' && reg.placement === 'onboarding_end' && reg.params.goal_kind === 'race', calls)
  }
  {
    const { api } = fakeApi({ result: 'PURCHASED', status: ['ACTIVE'] })
    ok('provider: a purchase is purchased', (await superwallProvider(api, now).present(PLACEMENT.signup)) === 'purchased')
  }
  {
    const { api } = fakeApi({ status: ['ACTIVE'] })
    const a = await superwallProvider(api, now).access()
    ok('provider: access from an ACTIVE status', !!a?.active, a)
  }
  {
    const { api } = fakeApi({ status: ['INACTIVE'] })
    ok('provider: restore with nothing active is none', (await superwallProvider(api, now).restore()) === 'none')
  }
  {
    const { api, calls } = fakeApi({ status: ['ACTIVE'] })
    ok('provider: restore through the plugin', (await superwallProvider(api, now).restore()) === 'restored' && calls.some((c) => c.m === 'restorePurchases'))
  }
  {
    const { api } = fakeApi({ restoreFails: true })
    ok('provider: a failed restore is an error', (await superwallProvider(api, now).restore()) === 'error')
  }
  {
    // The store answers between the listener and the first read: the change is not missed (no 4 s wait)
    const { api } = fakeApi({ status: ['UNKNOWN'], onListen: (fire) => { fire('ACTIVE') } })
    const t0 = Date.now()
    const a = await superwallProvider(api, now).access()
    ok('provider: a status that lands before the first read is kept', !!a?.active && Date.now() - t0 < 1000, a)
  }
  {
    const { api } = fakeApi()
    const p = superwallProvider(api, now)
    ok('provider: live, named superwall, lists the 2 display plans', p.live && p.name === 'superwall' && (await p.products()).length === 2)
  }
}

asyncTests().then(superwallTests).then(() => {
  console.log(`\n${pass} passed, ${fail} failed`)
  if (fail) process.exitCode = 1
})
