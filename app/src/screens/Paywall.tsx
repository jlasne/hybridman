// Paywall v3 (docs/paywall.md). One screen that sells her finish line: Diogo's photo, her goal and date as the headline,
// a goal card (a line from Today to the goal, her numbers now -> projected), the plan mechanics in one quiet line, then a
// sticky sheet with the 2 plans, the one lime button, the fine print and the skip. Built and
// skippable: billing is a stub (billing.ts), so "Continue free for now" passes it and is recorded (AppState.paywall).
// Sign-up (why 'signup'): the last screen of the first run, after the numbers guide and its first-session screen, right
// before Today, so the projections start from the maxes she just typed. App open (why 'open'): the same frame, compact,
// with the safety tools.
// Store rules (Google Play and the App Store): the billed amount is the big price, the monthly equivalent is small and
// white, the fine print follows the chosen plan. The store's name follows the platform (billing.ts storefront).
// No fake reviews, ratings, member counts, timers, scarcity or trial: every number is the member's own.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Icon, Sheet, haptic } from '../ui/kit'
import { useStore } from '../store'
import { leaveApp, useBack } from '../back'
import { fmtDay, iso, parseIso, todayLocal } from '../engine/dates'
import { dream, outcome, weeksDays, type Dream, type Outcome } from '../engine/outcome'
import { builtLine, dayCol, finePrint, subLine, type Seg } from '../engine/paywallCopy'
import { deleteBodyPatch, fuelTarget } from '../engine/fuel'
import { saveBackup } from '../native'
import { openSupport, supportAvailable } from '../support'
import {
  DISPLAY_PRODUCTS, PAYWALL_SKIPPABLE, PRIVACY_URL, TERMS_URL, billing, money, perMonth, renewLine, saveAccess, savePercent,
  storefront, type PlanId, type Product,
} from '../billing'
import './paywall.css'
import { track, useScreen } from '../analytics'

export type PaywallExit = 'skip' | 'purchased' | 'restored'
type Why = 'signup' | 'open'
type St = ReturnType<typeof useStore>['s']

/** 400 ms after the screen lands before the purchase button takes a tap (spec rule 16). */
const TAP_GUARD_MS = 400
/** A live provider that has not listed its prices after this long: "Prices did not load". */
const PRICE_TIMEOUT_MS = 8000
const COACH_PHOTO = '/media/diogo-coach.jpg'

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const I = (i: number): CSSProperties => ({ ['--i' as string]: i })
const Segs = ({ segs }: { segs: Seg[] }) => <>{segs.map((x, i) => (x.b ? <b key={i}>{x.t}</b> : <span key={i}>{x.t}</span>))}</>

export default function Paywall({ why, onDone }: { why: Why; onDone: (how: PaywallExit) => void }) {
  useScreen('paywall')
  const { s, d } = useStore()
  const today = iso(todayLocal())
  const o = useMemo(() => outcome(s, today), [s.profile, s.logs, s.weeks, today]) // eslint-disable-line
  const live = billing().live
  const [plan, setPlan] = useState<PlanId>('yearly')
  const [products, setProducts] = useState<Product[]>(DISPLAY_PRODUCTS)
  const [loaded, setLoaded] = useState(!live) // the stub shows the display prices at once
  const [slow, setSlow] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [delOpen, setDelOpen] = useState(false)
  const [soon, setSoon] = useState(false) // "Start my plan" tapped while subscriptions are not on sale
  const [scrolled, setScrolled] = useState(false)
  const shownAt = useRef(0)
  const picked = useRef(false) // a plan tile changed in this view (logged once)
  const log = s.paywall ?? {}

  const loadPrices = () => {
    setSlow(false)
    const t = window.setTimeout(() => setSlow(true), PRICE_TIMEOUT_MS)
    billing().products().then((xs) => { if (xs.length) { setProducts(xs); setLoaded(true); window.clearTimeout(t) } }).catch(() => {})
    return t
  }
  // One view is counted each time it shows. No outcome (no profile): the paywall never holds the next step, and no view
  // is counted (review L9)
  useEffect(() => {
    if (!o) { onDone('skip'); return }
    shownAt.current = performance.now()
    const p = s.paywall ?? {}
    d({ t: 'set', patch: { paywall: { ...p, first: p.first ?? today, shown: today, views: (p.views ?? 0) + 1 } } })
    track('paywall_viewed', { placement: why, arm: 'in_app', via: 'app' })
    const t = loadPrices()
    return () => window.clearTimeout(t)
  }, []) // eslint-disable-line

  const skip = (extra: { tries?: number } = {}) => {
    haptic.tap()
    d({ t: 'set', patch: { paywall: { ...log, skips: (log.skips ?? 0) + 1, lastSkip: today, ...(extra.tries ? { tries: (log.tries ?? 0) + extra.tries } : {}) } } })
    track('paywall_skipped', { placement: why, arm: 'in_app', via: 'app' })
    onDone('skip')
  }
  // Android Back: the same as "Continue free for now" while it can be skipped (nothing is blocked); once it cannot, it
  // leaves the app, as on the home screen. The sign-up paywall stays on screen: its own button is the way on (founder
  // test, Dec 16, 2026: the first run is one flow). An open sheet closes first (it holds its own Back).
  useBack(!delOpen, () => (why === 'signup' ? undefined : PAYWALL_SKIPPABLE ? skip() : leaveApp()))

  const yearly = products.find((p) => p.plan === 'yearly')
  const monthly = products.find((p) => p.plan === 'monthly')
  const chosen = (plan === 'yearly' ? yearly : monthly) ?? products[0]
  const pick = (x: PlanId) => {
    if (busy || x === plan) return
    haptic.pick()
    setPlan(x)
    if (!picked.current) { picked.current = true; d({ t: 'set', patch: { paywall: { ...log, plans: (log.plans ?? 0) + 1 } } }) }
  }

  const buy = async () => {
    if (live && !loaded) { if (slow) { haptic.tap(); loadPrices() } return }
    if (busy || performance.now() - shownAt.current < TAP_GUARD_MS) return
    haptic.hit()
    setBusy(true)
    setNote(null)
    track('purchase_started', { plan: chosen.plan, via: 'app' })
    const r = await billing().purchase(chosen.plan).catch(() => 'error' as const)
    setBusy(false)
    if (r === 'purchased' || r === 'cancelled') track(r === 'purchased' ? 'purchase_completed' : 'purchase_cancelled', { plan: chosen.plan, via: 'app' })
    if (r === 'purchased') { saveAccess({ active: true, plan: chosen.plan, expiresAt: null, lastCheckedAt: today, source: 'play' }); haptic.win(); onDone('purchased'); return }
    if (r === 'pending') { setNote(`Payment pending. Your plan opens as soon as ${storefront.the} confirms it.`); return }
    if (r === 'cancelled') return
    // Not on sale yet (the stub): the tap counts as interest, a note says the plan is free for now, and the button turns
    // into "Continue free for now" (never a silent close that could read as a payment, review U2)
    if (r === 'unavailable' && PAYWALL_SKIPPABLE) {
      d({ t: 'set', patch: { paywall: { ...log, tries: (log.tries ?? 0) + 1 } } })
      setNote('Subscriptions open later. Your plan is free for now.'); setSoon(true); return
    }
    setNote(`${storefront.The} did not answer. Check your connection and try again.`)
  }
  const restore = async () => {
    haptic.tap()
    const r = await billing().restore().catch(() => 'error' as const)
    if (r === 'restored') { track('purchase_restored', { via: 'app' }); haptic.win(); onDone('restored'); return }
    setNote(r === 'unavailable' ? 'Nothing to restore yet: subscriptions are not on sale.' : r === 'none' ? `No subscription found on this ${storefront.account}.` : `${storefront.The} did not answer. Check your connection and try again.`)
  }

  if (!o) return null
  const open = why === 'open'
  const rows3 = !open && dream(s, o, today).rows.length >= 3
  const cta = busy ? `Opening ${storefront.the}` : live && !loaded ? (slow ? 'Try again' : 'Loading prices') : soon ? 'Continue free for now' : 'Start my plan'
  const shownNote = note ?? (live && !loaded && slow ? 'Prices did not load. Check your connection.' : null)
  const fine = live && !loaded ? null : !live && soon ? null : finePrint(live, PAYWALL_SKIPPABLE, renewLine(chosen), storefront.cancelIn)

  return (
    <div className={`pwl ${open ? 'open' : 'signup'}${rows3 ? ' rows3' : ''}`} role="dialog" aria-modal="true" aria-label="Your plan">
      <div className={`pwl-top ${scrolled ? 'on' : ''}`} aria-hidden="true" />
      <div className="pwl-scroll" onScroll={(e) => { const y = e.currentTarget.scrollTop > (open ? 110 : 190); if (y !== scrolled) setScrolled(y) }}>
        <div className="pwl-hero" aria-hidden="true">
          <img src={COACH_PHOTO} alt="" />
          {!open && <span className="pwl-chip">Programmed by Coach Diogo</span>}
        </div>
        <div className="pwl-body">
          {open
            ? <OpenBody o={o} s={s} today={today}
                onExport={async () => { haptic.tap(); if (await saveBackup(s)) { track('backup_exported', { from: 'paywall' }); haptic.win(); d({ t: 'set', patch: { lastBackup: today } }) } }}
                onDelete={s.profile?.body || s.nutrition ? () => { haptic.tap(); setDelOpen(true) } : null}
                onHelp={supportAvailable ? () => { haptic.tap(); track('support_opened', { from: 'paywall' }); openSupport() } : null} />
            : <SignupBody o={o} s={s} today={today} />}
          <footer className="pwl-bfoot pwl-rise" style={I(9)}>
            <p>Your training and body data stay on this phone.</p>
            <div className="pwl-links">
              <button onClick={restore}>Restore purchases</button>
              <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" onClick={() => haptic.tap()}>Terms</a>
              <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" onClick={() => haptic.tap()}>Privacy</a>
            </div>
          </footer>
        </div>
      </div>

      <div className="pwl-sheet">
        {!soon && (
          <div className="pwl-plans" role="radiogroup" aria-label="Plans" aria-disabled={busy || undefined}>
            {yearly && <PlanTile p={yearly} on={plan === 'yearly'} onPick={() => pick('yearly')} badge={savePercent(yearly, monthly)} loading={live && !loaded} />}
            {monthly && <PlanTile p={monthly} on={plan === 'monthly'} onPick={() => pick('monthly')} loading={live && !loaded} />}
          </div>
        )}
        <button className="btn lime pwl-cta" onClick={soon ? () => skip() : buy} disabled={busy || (live && !loaded && !slow)}>
          {cta}{!busy && !soon && <span className="pwl-light" aria-hidden="true" />}
        </button>
        {shownNote ? <p className="pwl-note" role="status">{shownNote}</p> : fine && <p className="pwl-fine">{fine}</p>}
        {PAYWALL_SKIPPABLE && !soon && <button className="pwl-skip" onClick={() => skip()}>Continue free for now</button>}
      </div>

      <Sheet open={delOpen} onClose={() => setDelOpen(false)}>
        <div className="stack gap-16">
          <h3 className="display d-m">Delete your body data?</h3>
          <p className="small muted">Your weight, height, age, goal and weigh-ins leave this phone for good. Your plan and your logged sessions stay.</p>
          <button className="btn" style={{ color: 'var(--red)' }} onClick={() => { haptic.tap(); d({ t: 'fuel', patch: deleteBodyPatch(s) }); setDelOpen(false); setNote('Your body data is deleted.') }}>Delete my body data</button>
          <button className="btn ghost" onClick={() => setDelOpen(false)}>Keep it</button>
        </div>
      </Sheet>
    </div>
  )
}

// ---------------------------------------------------------------- the plan tiles
function PlanTile({ p, on, onPick, badge, loading }: { p: Product; on: boolean; onPick: () => void; badge?: number | null; loading: boolean }) {
  const yearly = p.plan === 'yearly'
  return (
    <button className={`pwl-plan ${on ? 'on' : ''}`} role="radio" aria-checked={on} onClick={onPick}>
      {badge != null && <span className="pwl-save">Save {badge}%</span>}
      <span className="pwl-plan-h"><span className="radio">{on && <Icon n="check" s={12} />}</span><span className="pn">{yearly ? 'Yearly' : 'Monthly'}</span></span>
      {loading
        ? <><span className="pwl-bar-ph big" /><span className="pwl-bar-ph" /></>
        : <>
            <span className="big">{p.price}<small>/{p.period}</small></span>
            <span className="eq">{yearly ? `${perMonth(p)}/mo, billed yearly` : `${money(p.micros * 12, p.currency)} a year`}</span>
          </>}
    </button>
  )
}

// ---------------------------------------------------------------- pieces
/** The line's shape: fast early, slower later (the projection's diminishing gains), or straight for a steady pace
 *  (the nutrition engine's weight pace, sessions done). */
const ease = (x: number) => (1 - Math.exp(-2.6 * x)) / (1 - Math.exp(-2.6))
const GW = 300, GH = 80, GX0 = 8, GX1 = 286, GY_LO = 66, GY_HI = 18

/** The goal card: a line from Today to the goal's flag, then her goal metrics, now -> goal. */
function DreamCard({ d, i0, compact }: { d: Dream; i0: number; compact?: boolean }) {
  const N = 28
  const pts = Array.from({ length: N }, (_, i) => {
    const x = i / (N - 1), k = d.curve === 'straight' ? x : ease(x)
    return { x: GX0 + x * (GX1 - GX0), y: d.dir === 'up' ? GY_LO - k * (GY_LO - GY_HI) : GY_HI + k * (GY_LO - GY_HI) }
  })
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
  const area = `${line} L${GX1} ${GH} L${GX0} ${GH} Z`
  const a = pts[0], b = pts[N - 1]
  const pct = (p: { x: number; y: number }): CSSProperties => ({ left: `${(p.x / GW) * 100}%`, top: `${(p.y / GH) * 100}%` })
  const endTxt = d.em
  return (
    <section className={`pwl-card pwl-dream pwl-rise ${compact ? 'compact' : ''}`} style={I(i0)} aria-label={`Today to ${d.goal}, ${endTxt}`}>
      <div className={`pwl-graph ${d.dir}`} aria-hidden="true">
        <svg viewBox={`0 0 ${GW} ${GH}`} preserveAspectRatio="none">
          <defs>
            <linearGradient id="pwl-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--cyan)" stopOpacity=".28" />
              <stop offset="1" stopColor="var(--cyan)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path className="area" d={area} fill="url(#pwl-fill)" />
          <path className="line" d={line} pathLength={1} />
        </svg>
        <span className="start" style={pct(a)} />
        <span className="end" style={pct(b)}><Icon n={d.icon} s={12} /></span>
        <span className={`goal ${d.dir}`} style={pct(b)}>{d.goal}</span>
      </div>
      <div className="pwl-axis" aria-hidden="true"><span>Today</span><b>{endTxt}</b></div>
      {d.rows.length > 0 && (
        <ul className="pwl-rows">
          {d.rows.map((r) => (
            <li key={r.key}>
              <span className="l"><span className="t">{r.label}</span><span className="s">{r.tag}</span></span>
              <span className="v">
                <span className="n"><span className="now">{r.now}</span><Icon n="chevron" s={12} /><b>{r.goal}</b>{r.unit && <small> {r.unit}</small>}</span>
                {r.alt && <span className="alt">{r.alt}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {d.projected && <p className="pwl-foot">{compact ? 'Projected from your own numbers.' : <>Projected at the plan&apos;s pace, from your own numbers.</>}</p>}
    </section>
  )
}

function Title({ d, className = '' }: { d: Dream; className?: string }) {
  return <h1 className={`pwl-h1 ${d.lead.length + d.em.length > 34 ? 'long' : ''} ${className}`}>{d.lead} <em>{d.em}</em></h1>
}

/** The quiet proof line: the plan mechanics, then where the numbers come from. */
function proofLine(o: Outcome, p: NonNullable<St['profile']>): Seg[] {
  if (o.shape !== 'block') return subLine(o, p)
  return [{ t: `${o.perWeek}`, b: true }, { t: ` session${o.perWeek === 1 ? '' : 's'} a week, deloads planned. ` }, ...builtLine(p)]
}

/** The third "Included" line, by the nutrition gates (spec rule 15). */
function fuelTick(s: St, today: string): ReactNode {
  const f = fuelTarget(s, today)
  if (!f || f.target.excluded || f.target.helpline) return 'Pain swaps and readiness checks'
  const t = f.target
  if (!t.kcalHidden && t.kcal != null && t.proteinG) return <><b>{t.kcal.toLocaleString('en-US')} kcal</b> and <b>{Math.round(t.proteinG)} g protein</b> a day, from your goal</>
  return 'Daily calories and protein, from your goal'
}

// ---------------------------------------------------------------- sign-up body
function SignupBody({ o, s, today }: { o: Outcome; s: St; today: string }) {
  const p = s.profile!
  const d = useMemo(() => dream(s, o, today), [o, s.nutrition, today]) // eslint-disable-line
  return (
    <>
      <header className="pwl-head">
        <span className="pwl-eyebrow pwl-rise" style={I(0)}>{d.eyebrow}</span>
        <span className="pwl-rise" style={I(1)}><Title d={d} /></span>
        <p className="pwl-sub pwl-rise" style={I(2)}><Segs segs={d.sub} /></p>
      </header>
      <DreamCard d={d} i0={3} />
      <p className="pwl-proof pwl-rise" style={I(4)}><Segs segs={proofLine(o, p)} /></p>
      <ul className="pwl-incl pwl-rise" style={I(5)} aria-label="Included">
        <li><span className="ck"><Icon n="check" s={12} /></span><span>Loads and paces adjust after every session you log</span></li>
        <li><span className="ck"><Icon n="check" s={12} /></span><span>{o.hasTaper ? 'Deloads and the taper, planned for you' : 'Deloads, planned for you'}</span></li>
        <li><span className="ck"><Icon n="check" s={12} /></span><span>{fuelTick(s, today)}</span></li>
      </ul>
    </>
  )
}

// ---------------------------------------------------------------- app-open body
function OpenBody({ o, s, today, onExport, onDelete, onHelp }: { o: Outcome; s: St; today: string; onExport: () => void; onDelete: (() => void) | null; onHelp: (() => void) | null }) {
  const n = o.next
  const d = useMemo(() => dream(s, o, today), [o, s.nutrition, today]) // eslint-disable-line
  const logged = s.logs.length
  const dated = d.shape === 'race' || d.shape === 'meet' || d.shape === 'target'
  const left = Math.max(0, Math.round((parseIso(d.end).getTime() - parseIso(today).getTime()) / 86400000))
  return (
    <>
      <header className="pwl-head">
        <span className="pwl-eyebrow pwl-rise" style={I(0)}>{fmtDay(today)} · Your plan is saved</span>
        <span className="pwl-rise" style={I(1)}><Title d={d} /></span>
        <p className="pwl-sub pwl-rise" style={I(2)}>
          {dated && (left === 0 ? <><b>Today</b> is the day.</> : <><b>{cap(weeksDays(left))}</b> to go.</>)}{n ? <>{dated ? ' ' : ''}Next session {dayCol(n.date, today).toLowerCase() === 'today' ? 'today' : dayCol(n.date, today)}: <b>{n.title}</b>.</> : null}
        </p>
      </header>
      <DreamCard d={d} i0={3} compact />
      <p className="pwl-kept pwl-rise" style={I(4)}>{logged > 0 ? <>Your plan and your <b>{plural(logged, 'logged session')}</b> are kept.</> : 'Your plan is kept.'}</p>
      <div className="pwl-safe pwl-rise" style={I(5)}>
        <button onClick={onExport}><Icon n="download" s={14} />Export backup</button>
        {onDelete && <button onClick={onDelete}><Icon n="trash" s={14} />Delete body data</button>}
        {onHelp && <button onClick={onHelp}><Icon n="chat" s={14} />Get help</button>}
      </div>
    </>
  )
}
