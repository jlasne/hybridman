// Analytics tests (docs/analytics.md): the allowlist keeps every body, health, food, weight, check-in and training number
// on the phone, screen names stay stable, and the opt-out stops sending at once. Run: npm run test:analytics
import { ARMS, EVENTS, MASK, ONBOARDING_STEPS, stepOf, SCREENS, SCREEN_EVENT, clean, gate, isScreen, superProps, maskAttribute, posthogConfig, topOf, type ScreenName } from '../src/engine/analytics'
import { parsePartners, partnerTag, BUNDLED, KNOWN_PARTNERS } from '../src/data/partners'
import { OFF_KEY, makeAnalytics, type AnalyticsClient, type KeyStore } from '../src/analytics'

let pass = 0, fail = 0
const ok = (name: string, cond: boolean, info: unknown = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + JSON.stringify(info)}`) }

// ---------- The allowlist: sensitive values never pass ----------
{
  ok('a listed event with listed values passes', JSON.stringify(clean('session_completed', { session_type: 'run' })) === '{"session_type":"run"}')
  ok('no props is fine', JSON.stringify(clean('run_logged')) === '{}')
  ok('an unknown event is dropped', clean('weight_logged', {}) === null)
  ok('a prototype key is not an event', clean('toString', {}) === null && clean('__proto__', {}) === null)
  // The hard rule, one by one: each of these would carry a number or free text off the phone
  const leaks: [string, Record<string, unknown>][] = [
    ['run_logged', { distance_km: 5 }],
    ['run_logged', { pace: '5:00' }],
    ['session_completed', { session_type: 'strength', load_kg: 100 }],
    ['session_completed', { session_type: 'strength', sets: 12 }],
    ['session_started', { session_type: 'strength', readiness: 'tired' }],
    ['onboarding_completed', { plan_mode: 'hybrid', weight_kg: 82 }],
    ['onboarding_completed', { plan_mode: 'hybrid', goal_kg: 75 }],
    ['onboarding_completed', { plan_mode: 'hybrid', name: 'Sam' }],
    ['onboarding_step_viewed', { step: 'weight', value: 82 }],
    ['onboarding_step_viewed', { step: 82 }],
    ['onboarding_step_viewed', { step: 'Sam' }],
    ['paywall_viewed', { placement: 'signup', goal_label: 'HYROX' }],
    ['paywall_viewed', { placement: 'signup', weeks: 13 }],
    ['paywall_viewed', { placement: 'signup', arm: 'cheap' }],
    ['purchase_completed', { plan: 'yearly', price: 199 }],
    ['purchase_completed', { plan: 199 }],
    ['backup_exported', { from: 'profile', sessions: 40 }],
    ['support_opened', { from: 'today', email: 'a@b.c' }],
    ['session_completed', { session_type: 'strength', calories: 2400 }],
    ['session_completed', { session_type: 'strength', protein_g: 160 }],
    ['session_completed', { session_type: 'strength', body_fat: '18%' }],
    ['session_completed', { session_type: { kind: 'run', km: 5 } }],
    ['session_completed', { session_type: ['run'] }],
    ['session_completed', { session_type: true }],
  ]
  for (const [e, p] of leaks) ok(`dropped: ${e} ${JSON.stringify(p)}`, clean(e, p) === null)
  // No event takes a number anywhere: every allowed value is one of a few fixed words
  const vals = Object.values(EVENTS).flatMap((spec) => Object.values(spec).flat())
  ok('every allowed value is a word, never a digit', vals.every((v) => typeof v === 'string' && /^[a-z_]+$/.test(v)), vals.filter((v) => !/^[a-z_]+$/.test(v)))
  // No key name hints at a body, food or training value
  const keys = Object.values(EVENTS).flatMap((spec) => Object.keys(spec))
  const bad = /weight|kg|lb|body|fat|height|age|kcal|calor|protein|food|meal|check|load|rep|set|pace|distance|time|hr|heart|name|date|max|goal|label|week/i
  ok('no allowed key names a sensitive value', !keys.some((k) => bad.test(k)), keys.filter((k) => bad.test(k)))
  ok('the 3 price arms and in_app', ARMS.join() === 'control,annual_higher,monthly_higher,in_app')
  ok('onboarding steps are ids, 13 of them', ONBOARDING_STEPS.length === 13 && ONBOARDING_STEPS.every((s) => /^[a-z]+$/.test(s)))
  // Which body steps are asked depends on the answers (age, a lose or gain goal, a planned cut): they all send 'body'
  const body = ['sex', 'age', 'height', 'weight', 'goaldir', 'goalkg', 'health', 'checkin']
  ok('onboarding: every body step sends body', body.every((x) => stepOf(x) === 'body'))
  ok('onboarding: no answer-dependent step id is listed', !body.some((x) => (ONBOARDING_STEPS as readonly string[]).includes(x)))
  ok('onboarding: the other steps keep their id, all listed', ['welcome', 'goal', 'source', 'reveal'].every((x) => stepOf(x) === x && clean('onboarding_step_viewed', { step: stepOf(x) }) !== null))
  ok('onboarding: a body step passes the allowlist as body', clean('onboarding_step_viewed', { step: stepOf('goalkg') })?.step === 'body' && clean('onboarding_step_viewed', { step: 'goalkg' }) === null)
}

// ---------- gate (before_send): the last check before PostHog sends ----------
{
  const cr = (event: string, properties: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ event, properties, ...extra })
  ok('gate: a listed event keeps PostHog $ props', gate(cr('run_logged', { $os: 'Android', $session_id: 'x' }))?.properties.$os === 'Android')
  ok('gate: an extra key of ours is dropped', gate(cr('run_logged', { distance_km: 5, $os: 'iOS' })) === null)
  ok('gate: autocapture is dropped', gate(cr('$autocapture', { $el_text: '82 kg' })) === null)
  ok('gate: an exception is dropped', gate(cr('$exception', { $exception_message: 'weight 82' })) === null)
  ok('gate: identify is dropped', gate(cr('$identify', { $set: { name: 'Sam' } })) === null)
  ok('gate: $set on a listed event is removed', (() => { const r = gate(cr('run_logged', { $set: { w: 82 } }, { $set: { w: 82 }, $set_once: { a: 1 } })); return !!r && !('$set' in r) && !('$set_once' in r) && !('$set' in r.properties) })())
  ok('gate: a listed screen passes', gate(cr(SCREEN_EVENT, { $screen_name: 'today', $os: 'Android' })) !== null)
  ok('gate: an unknown screen is dropped', gate(cr(SCREEN_EVENT, { $screen_name: 'weight_82kg' })) === null)
  ok('gate: a screen with our own extra key is dropped', gate(cr(SCREEN_EVENT, { $screen_name: 'today', weight: 82 })) === null)
  ok('gate: replay snapshots pass', gate(cr('$snapshot', { $snapshot_data: [] })) !== null)
  ok('gate: null stays null', gate(null) === null)
  ok('gate: platform and version pass on an event', (() => { const r = gate(cr('run_logged', { platform: 'ios', app_version: '1.8.0' })); return r?.properties.platform === 'ios' && r?.properties.app_version === '1.8.0' })())
  ok('gate: platform and version pass on a screen', gate(cr(SCREEN_EVENT, { $screen_name: 'today', platform: 'android', app_version: '1.8.0' })) !== null)
  ok('gate: a bad version is removed, the event stays', (() => { const r = gate(cr('run_logged', { app_version: '82 kg' })); return !!r && !('app_version' in r.properties) })())
  ok('gate: a bad platform is removed, the event stays', (() => { const r = gate(cr('app_opened', { platform: 'Sam' })); return !!r && !('platform' in r.properties) })())
  ok('superProps: the build values', JSON.stringify(superProps('ios', '1.8.0')) === '{"platform":"ios","app_version":"1.8.0"}')
  ok('superProps: anything else is left out', JSON.stringify(superProps('windows', 'dev')) === '{}')
}

// ---------- Screen names: stable ----------
{
  // A rename breaks the PostHog charts: this list changes only on purpose (and docs/analytics.md with it)
  const expected = 'onboarding,guide,paywall,today,program,dashboard,fuel,offers,profile,exercise,session_preview,program_library,program_detail,food,weight,performance,workout,run_session,session_summary,share,sheet_checkin,sheet_max_ask,sheet_plan_rules,sheet_glossary,sheet_start_over,sheet_demo,sheet_hr_setup,sheet_restore,sheet_health,sheet_delete_body,sheet_coach,sheet_goal,sheet_weigh_day,sheet_weigh_check,sheet_weigh_tune,sheet_fuel_why,sheet_fuel_history,sheet_goals_edit,sheet_progress_guide,sheet_fuel_health,sheet_fuel_check,sheet_session_type,sheet_locked'
  ok('screen names are the documented list', SCREENS.join() === expected, SCREENS.join())
  ok('screen names are unique snake_case', new Set(SCREENS).size === SCREENS.length && SCREENS.every((s) => /^[a-z_]+$/.test(s)))
  ok('the 3 tabs match App.tsx tab keys', (['today', 'program', 'dashboard'] as const).every((t) => isScreen(t)))
  ok('isScreen rejects anything else', !isScreen('Today') && !isScreen('') && !isScreen(3))
  const st: { id: number; name: ScreenName }[] = [{ id: 1, name: 'today' }, { id: 3, name: 'food' }, { id: 2, name: 'profile' }]
  ok('topOf: the layer opened last', topOf(st) === 'food')
  ok('topOf: empty is null', topOf([]) === null)
}

// ---------- Session replay attributes: labels and data-driven styles are masked ----------
{
  ok('replay: an aria-label is masked', maskAttribute('aria-label', 'Today, 2 unread support replies') === MASK)
  ok('replay: a dial label is masked', maskAttribute('aria-label', '0.5 kg less') === MASK)
  ok('replay: title, alt, placeholder, value, data-* are masked', ['title', 'alt', 'placeholder', 'value', 'data-kg', 'aria-valuenow', 'aria-valuetext', 'content'].every((n) => maskAttribute(n, '82') === MASK))
  ok('replay: class and role stay (layout)', maskAttribute('class', 'pill-tab big') === 'pill-tab big' && maskAttribute('role', 'switch') === 'switch')
  // A picked answer must record like any other: the cards keep a fixed order, so a state would show which one
  ok('replay: a selected health card records like an unselected one',
    maskAttribute('class', 'answer-card on') === maskAttribute('class', 'answer-card') && maskAttribute('aria-checked', 'true') === maskAttribute('aria-checked', 'false'))
  ok('replay: selection state attributes are masked', ['aria-checked', 'aria-pressed', 'aria-selected', 'aria-current'].every((n) => maskAttribute(n, 'true') === MASK))
  ok('replay: state and value classes are dropped', maskAttribute('class', 'wk cur past nu-none red lb') === 'wk', maskAttribute('class', 'wk cur past nu-none red lb'))
  ok('replay: an engine value in a custom property is dropped', maskAttribute('style', '--k: 0.82; color: var(--ink)') === 'color: var(--ink)')
  ok('replay: a size or position is dropped', maskAttribute('style', 'width: 73%; transform: scaleX(0.4); display: flex') === 'display: flex')
  ok('replay: any number in a style value is dropped', maskAttribute('style', 'padding: 0; gap: 12px; text-align: center') === 'text-align: center')
  ok('replay: a hex color stays', maskAttribute('style', 'color: #0C0D0E') === 'color: #0C0D0E')
  ok('replay: a link loses its query', maskAttribute('href', 'https://x.example/a?w=82') === 'https://x.example/a')
}

// ---------- Config: off without a key, off in tests ----------
{
  ok('no key: off', posthogConfig({}) === null && posthogConfig({ VITE_POSTHOG_KEY: '  ' }) === null)
  ok('a key: on, US host by default', posthogConfig({ VITE_POSTHOG_KEY: 'phc_x' })?.host === 'https://us.i.posthog.com')
  ok('the EU host when set', posthogConfig({ VITE_POSTHOG_KEY: 'phc_x', VITE_POSTHOG_HOST: 'https://eu.i.posthog.com' })?.host === 'https://eu.i.posthog.com')
  ok('a host that is not plain https falls back', posthogConfig({ VITE_POSTHOG_KEY: 'phc_x', VITE_POSTHOG_HOST: 'http://evil.example/x' })?.host === 'https://us.i.posthog.com')
  ok('test mode: off even with a key', posthogConfig({ VITE_POSTHOG_KEY: 'phc_x', MODE: 'test' }) === null)
}

// ---------- The client: queue, opt-out, no key ----------
const fake = () => {
  const sent: [string, Record<string, unknown> | undefined][] = []
  const calls: string[] = []
  const c: AnalyticsClient = {
    capture: (e, p) => { sent.push([e, p]) }, // records everything: the opt-out must be ours, not the SDK's
    opt_out_capturing: () => { calls.push('out') },
    opt_in_capturing: () => { calls.push('in') },
    stopSessionRecording: () => { calls.push('stopRec') },
    startSessionRecording: () => { calls.push('startRec') },
  }
  return { c, sent, calls }
}
// posthog-js keeps its own opt-out across launches (localStorage)
const fakeOptedOut = () => {
  const f = fake()
  let out = true
  f.c.has_opted_out_capturing = () => out
  const inner = f.c.opt_in_capturing
  f.c.opt_in_capturing = () => { out = false; inner() }
  return f
}
const mem = (init: Record<string, string> = {}): KeyStore & { m: Record<string, string> } => {
  const m = { ...init }
  return { m, get: (k) => m[k] ?? null, set: (k, v) => { if (v == null) delete m[k]; else m[k] = v } }
}
const CFG = { key: 'phc_test', host: 'https://us.i.posthog.com' }

async function clientTests() {
  {
    const f = fake(); let loads = 0
    const a = makeAnalytics(null, mem(), async () => { loads++; return f.c })
    await a.init()
    a.track('run_logged'); a.screen('today')
    ok('no key: nothing loads, nothing is sent', loads === 0 && f.sent.length === 0 && !a.configured())
  }
  {
    const f = fake()
    const a = makeAnalytics(CFG, mem(), async () => f.c)
    a.screen('today'); a.track('session_started', { session_type: 'strength' })
    ok('before load: queued, not sent', f.sent.length === 0)
    await a.init()
    ok('after load: the queue goes out in order', f.sent.map((x) => x[0]).join() === '$screen,session_started', f.sent)
    ok('a screen view carries only its name', JSON.stringify(f.sent[0][1]) === '{"$screen_name":"today"}')
    ok('a sensitive prop is refused and not sent', a.track('run_logged', { distance_km: 5 }) === false && f.sent.length === 2)
    a.setSharing(false)
    ok('opt-out: PostHog opted out and replay stopped', f.calls.includes('out') && f.calls.includes('stopRec'))
    a.track('run_logged'); a.screen('food')
    ok('opt-out: nothing more is sent', f.sent.length === 2, f.sent)
    ok('opt-out: kept on this phone', a.sharing() === false)
    a.setSharing(true)
    a.track('run_logged')
    ok('opt back in: sending again', f.calls.includes('in') && f.sent.length === 3)
  }
  {
    const f = fake(); let loads = 0
    const a = makeAnalytics(CFG, mem({ [OFF_KEY]: '1' }), async () => { loads++; return f.c })
    await a.init()
    a.track('run_logged')
    ok('opted out at launch: PostHog never loads', loads === 0 && f.sent.length === 0)
    a.setSharing(true)
    await a.init()
    a.track('run_logged')
    ok('turned on later: loads and sends', loads === 1 && f.sent.length === 1)
  }
  {
    const f = fake()
    const a = makeAnalytics(CFG, mem(), async () => f.c)
    a.track('run_logged')
    a.setSharing(false) // off before the SDK finished loading: the queue goes
    await a.init()
    ok('opt-out before load: queued events are dropped', f.sent.length === 0)
  }
  {
    // Turned off in an earlier launch, back on now: the SDK still holds its own opt-out, so init must opt in
    const f = fakeOptedOut()
    const a = makeAnalytics(CFG, mem(), async () => f.c)
    await a.init()
    ok('back on after a relaunch: PostHog is opted in again', f.calls.includes('in') && f.calls.includes('startRec'), f.calls)
    const g = fake()
    const b = makeAnalytics(CFG, mem(), async () => g.c)
    await b.init()
    ok('never opted out: no extra opt-in', !g.calls.includes('in'))
  }
  {
    const a = makeAnalytics(CFG, mem(), async () => { throw new Error('offline') })
    a.track('run_logged')
    await a.init()
    ok('a failed load never throws', true)
  }
}

// ---------- Partners tab: the claim event and the remote list ----------
{
  ok('partners: a known brand passes the allowlist', clean('offer_claimed', { partner: partnerTag('wolaco') })?.partner === 'wolaco')
  ok('partners: a brand added later reads other', partnerTag('new_brand') === 'other' && clean('offer_claimed', { partner: partnerTag('new_brand') }) !== null)
  ok('partners: the analytics list matches the app list', EVENTS.offer_claimed.partner.join() === KNOWN_PARTNERS.join())
  ok('partners: every bundled brand is known', BUNDLED.every((p) => partnerTag(p.id) === p.id))
  ok('partners: the bundled list parses', parsePartners({ partners: BUNDLED })?.length === BUNDLED.length)
  ok('partners: a plain http link rejects the list', parsePartners({ partners: [{ ...BUNDLED[0], url: 'http://x.com' }] }) === null)
  ok('partners: a missing code rejects the list', parsePartners({ partners: [{ ...BUNDLED[0], code: '' }] }) === null)
  ok('partners: a bad id rejects the list', parsePartners({ partners: [{ ...BUNDLED[0], id: 'Liquid Energy' }] }) === null)
  ok('partners: no list is null', parsePartners({}) === null && parsePartners(null) === null)
}

clientTests().then(() => {
  console.log(`\n${pass} passed, ${fail} failed`)
  if (fail) process.exit(1)
})
