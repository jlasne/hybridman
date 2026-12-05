// Paywall tests (v1.8, docs/paywall.md): the outcome numbers come from the engine (samples spec section 0), the prices
// follow Google Play's rules, access and the founder flag. Run: npm run test:paywall
import { outcome, laterMonday, weeksDays } from '../src/engine/outcome'
import { DISPLAY_PRODUCTS, hasAccess, money, perMonth, renewLine, savePercent, stubProvider, type Product } from '../src/billing'
import { weekPlan } from '../src/engine/plan'
import type { AppState, Profile, StrengthLog } from '../src/engine/types'
import { afterReveal, builtLine, finePrint, freshSignup, launchWall, PAYWALL_V2_FROM, numbersGiven, openDue, signupWallDue, subLine, timelineNodes, titleParts, type Seg } from '../src/engine/paywallCopy'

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
  ok('race: 13 weeks, 51 sessions, 2 deloads', o.weeks === 13 && o.sessions === 51 && o.deloads.length === 2, { w: o.weeks, s: o.sessions, d: o.deloads })
  ok('race: deloads on Jan 4 and Feb 8', o.deloads.map((x) => x.date).join() === '2027-01-04,2027-02-08', o.deloads)
  ok('race: race block from Jan 4, taper from Feb 22', o.blockFrom === '2027-01-04' && o.taperFrom === '2027-02-22' && o.hasTaper, [o.blockFrom, o.taperFrom])
  ok('race: 4 sessions a week', o.perWeek === 4, o.perWeek)
  ok('race: last cell is the race week', o.cells[o.cells.length - 1].kind === 'end' && o.cells.length === 13)
  ok('race: session 1 is today, Lower body', o.next?.date === '2026-12-07' && o.next.title === 'Lower body', o.next)
  ok('race: later start Jan 4 after the holidays: 9 weeks, 35 sessions, 1 deload, no build phase',
    !!o.later && o.later.date === '2027-01-04' && o.later.holidays && o.later.weeks === 9 && o.later.sessions === 35 && o.later.deloads === 1 && o.later.noBuild, o.later)
  ok('race: 89 days to go', o.daysLeft === 89, o.daysLeft)
}
// Timeline phases, cell by cell: build x4 (week 5 is a deload in the race block), block, deload, block, taper, race
{
  const o = outcome(state(sam()), '2026-12-07')!
  const want = ['build', 'build', 'build', 'build', 'deload', 'block', 'block', 'block', 'block', 'deload', 'block', 'taper', 'end']
  ok('race: phases match the engine run', o.cells.map((c) => c.kind).join() === want.join(), o.cells.map((c) => c.kind))
}

// ---------- Race: app open on Wed, Dec 9, nothing logged (01e) ----------
{
  const o = outcome(state(sam()), '2026-12-09')!
  ok('reopen: 49 sessions to Mar 6 (Mon and Tue are past)', o.sessions === 49 && o.pastThisWeek === 2 && o.thisWeekTotal === 4, { s: o.sessions, p: o.pastThisWeek })
  ok('reopen: 12 weeks and 3 days', weeksDays(o.daysLeft) === '12 weeks and 3 days', weeksDays(o.daysLeft))
  ok('reopen: next session Thu, Upper body', o.next?.date === '2026-12-10' && o.next.title === 'Upper body', o.next)
}
// A logged session is not counted again
{
  const p = sam()
  const todaySess = weekPlan(p, 0, undefined, []).find((x) => x.day === 0)!
  const log: StrengthLog = { type: 'strength', key: todaySess.key, week: 0, sessionId: todaySess.id, date: '2026-12-07', durationSec: 3000, exercises: [] }
  const o = outcome(state(p, { logs: [log] }), '2026-12-07')!
  ok('logged: today done -> 50 sessions left, next is Tue', o.sessions === 50 && o.next?.date === '2026-12-08' && o.pastThisWeek === 1, { s: o.sessions, n: o.next })
}

// ---------- Later start: only when it costs 1 week and 3 sessions ----------
{
  const o = outcome(state(sam({ startDate: '2027-02-22', race: { kind: 'hyrox', date: '2027-03-06' } })), '2027-02-22')!
  ok('late sign-up: a later start of 1 week and 3 sessions still shows (rule: at least 1 week and 3 sessions)', o.later?.weeks === 1 && o.later.sessions === 3, o.later)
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
  ok('block: shape, block 1 to Jan 10', o.shape === 'block' && o.block === 1 && o.end === '2027-01-10', { s: o.shape, e: o.end })
  ok('block: 20 sessions in block 1, deload Jan 4', o.sessions === 20 && o.deloads[0]?.date === '2027-01-04', { s: o.sessions, d: o.deloads })
  ok('block: block 2 is sets of 4 to 6 (strength block)', o.nextBlockReps === 'sets of 4 to 6', o.nextBlockReps)
  ok('block: first week has up to 3 rows', o.first.length > 0 && o.first.length <= 3, o.first)
  const squat = o.first.find((r) => /back squat/i.test(r.title))
  ok('block: back squat load comes from the 117 kg max', !!squat && squat.value != null && squat.unit === 'kg' && /117 kg max/.test(squat.sub), o.first)
  const run = o.first.find((r) => r.kind === 'run')
  ok('block: a run row carries a pace from the 5 km time', !!run && /\/km/.test(run.unit ?? ''), o.first)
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
  ok('v2: run row: from her 5 km time', !!run && run.best === 'From your 5 km: 25:00' && /\d:\d\d/.test(run.value ?? ''), run)
  ok('v2: every row carries its session title and minutes', o.first.every((r) => !!r.session && r.minutes > 0), o.first)
  ok('v2: numbers given: 3 lifts and a 5 km time', numbersGiven(p).lifts === 3 && numbersGiven(p).fiveK)
  ok('v2: built line', segs(builtLine(p)) === 'Built from your 3 maxes and your 5 km time.', segs(builtLine(p)))
  ok('v2: built line, one max', segs(builtLine({ ...p, maxes: { bench: MAXES.bench }, fiveK: null })) === 'Built from your max.')
  ok('v2: built line, nothing given', segs(builtLine({ ...p, maxes: {}, fiveK: null })) === 'Built from your answers.')
  ok('v2: built line, "I don\'t know" is not a number', numbersGiven({ ...p, maxes: {}, maxSkip: { 'back-squat': true }, fiveK: null }).lifts === 0)
  ok('v2: title, race with taper', titleParts(o).lead === 'Sam, trained and tapered by' && titleParts(o).em === 'Mar 6', titleParts(o))
  ok('v2: title, no name', titleParts({ ...o, name: '' }).lead === 'Trained and tapered by')
  ok('v2: sub line, race', segs(subLine(o, p)) === '13 weeks, 51 sessions, 2 deloads. Built from your 3 maxes and your 5 km time.', segs(subLine(o, p)))
  const nodes = timelineNodes(o, '2026-12-07', 'signup', (m) => `${m} min`)
  ok('v2: race timeline: today, race block, deload, race day', nodes.map((n) => n.when).join() === 'Today,Jan 4,Feb 8,Mar 6' && nodes.map((n) => n.kind).join() === 'now,next,deload,end', nodes.map((n) => [n.when, n.kind]))
  ok('v2: race timeline: session 1 line', segs(nodes[0].text) === 'Session 1: Lower body, about 60 min', segs(nodes[0].text))
  ok('v2: race timeline: race day with the taper', segs(nodes[3].text) === 'HYROX race day. Taper from Feb 22.', segs(nodes[3].text))
  const openNodes = timelineNodes(outcome(state(p), '2026-12-09')!, '2026-12-09', 'open')
  ok('v2: app open: this week first', segs(openNodes[0].text) === 'This week: 2 of 4 sessions left' && openNodes[0].when === 'Now', segs(openNodes[0].text))
  ok('v2: never more than 4 nodes', nodes.length <= 4 && openNodes.length <= 4)
}
{
  const p = sam({ race: null, target: { kind: 'heavier', weeks: 10, date: '2027-02-14' }, maxes: MAXES })
  const o = outcome(state(p), '2026-12-07')!
  const nodes = timelineNodes(o, '2026-12-07')
  ok('v2: target title', titleParts(o).lead === `Sam, ${o.sessions} sessions to` && titleParts(o).em === 'Feb 14', titleParts(o))
  ok('v2: target timeline ends on the target, with the target week before it', nodes[nodes.length - 1].kind === 'end' && segs(nodes[nodes.length - 1].text) === 'Lift heavier target.' && nodes.some((n) => n.key === 'tweek'), nodes.map((n) => [n.when, segs(n.text)]))
}
{
  const p = sam({ race: null, maxes: MAXES })
  const o = outcome(state(p), '2026-12-07')!
  const nodes = timelineNodes(o, '2026-12-07')
  ok('v2: block title', titleParts(o).lead === 'Sam, 20 sessions ready to' && titleParts(o).em === 'Jan 10', titleParts(o))
  ok('v2: block sub line', segs(subLine(o, p)).startsWith(`${o.weeks} weeks. Built from your 3 maxes`), segs(subLine(o, p)))
  ok('v2: block timeline: today, deload, block end, block 2', nodes.map((n) => n.when).join() === 'Today,Jan 4,Jan 10,Jan 11', nodes.map((n) => n.when))
}
{
  // Strength only: no run row in the proof card's source rows that carries a pace from a 5 km time
  const p = sam({ mode: 'strength', priority: undefined, race: null, fiveK: null, maxes: MAXES })
  const o = outcome(state(p), '2026-12-07')!
  ok('v2: strength only: lift rows with loads', o.first.length > 0 && o.first.every((r) => r.kind === 'strength') && o.first.some((r) => r.best && r.value), o.first)
}
ok('v2: fine print, stub', finePrint(false, true, renewLine(DISPLAY_PRODUCTS[0])) === 'Subscriptions open later. Your plan is free for now.')
ok('v2: fine print, live and skippable', finePrint(true, true, renewLine(DISPLAY_PRODUCTS[0])) === '$199.00 today, then every year until you cancel. Cancel anytime in Google Play.')
ok('v2: fine print, live and required', finePrint(true, false, renewLine(DISPLAY_PRODUCTS[1])) === 'Hybridman needs a subscription. $29.99 today, then every month until you cancel. Cancel anytime in Google Play.')

// ---------- Paywall v2: when it shows (the flow) ----------
ok('flow: after the reveal, the guide comes first when it has questions', afterReveal(true, true) === 'guide' && afterReveal(true, false) === 'guide')
ok('flow: nothing to ask: the paywall at once, else Today', afterReveal(false, true) === 'wall' && afterReveal(false, false) === 'today')
ok('flow: the sign-up paywall is owed until it shows once', signupWallDue(true, undefined) && signupWallDue(true, {}) && !signupWallDue(true, { first: '2026-12-07' }))
ok('flow: never owed with the founder flag or access', !signupWallDue(false, undefined))
const L = (o: Partial<Parameters<typeof launchWall>[0]>) => launchWall({ profile: true, preview: false, wallDue: true, openDue: true, log: { first: '2026-12-01', shown: '2026-12-01' }, needsSetup: false, fresh: false, skippable: true, ...o })
ok('flow: launch, existing member: the app-open paywall', L({}) === 'open')
ok('flow: launch, a new sign-up mid-guide: nothing (hers follows the guide)', L({ log: undefined, needsSetup: true, fresh: true }) === null)
ok('flow: launch, an old member with the guide still to do: the app-open paywall', L({ log: undefined, needsSetup: true, fresh: false }) === 'open')
ok('flow: launch, a new sign-up mid-guide once it cannot be skipped: the sign-up version', L({ log: undefined, needsSetup: true, fresh: true, skippable: false }) === 'signup')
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
asyncTests().then(() => {
  console.log(`\n${pass} passed, ${fail} failed`)
  if (fail) process.exitCode = 1
})
