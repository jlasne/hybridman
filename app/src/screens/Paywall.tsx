// Paywall v2 (docs/paywall.md). One screen: Diogo's photo, the member's plan built from the numbers she just typed, what
// happens next, then a sticky sheet with the 2 plans, the one lime button, the fine print and the skip. Built and
// skippable: billing is a stub (billing.ts), so "Continue free for now" passes it and is recorded (AppState.paywall).
// Sign-up (why 'signup'): opens after the numbers guide's last answer, so the proof card shows her own maxes and the loads
// they produce. App open (why 'open'): the same frame, compact, with the safety tools.
// Google Play: the billed amount is the big price, the monthly equivalent is small and white, the fine print follows the
// chosen plan. No fake reviews, ratings, member counts, timers, scarcity or trial: every number is the member's own.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Icon, Sheet, haptic } from '../ui/kit'
import { useStore } from '../store'
import { leaveApp, useBack } from '../back'
import { fmtDay, fmtDur, iso, todayLocal } from '../engine/dates'
import { outcome, weeksDays, type FirstRow, type Outcome } from '../engine/outcome'
import { dayCol, finePrint, subLine, timelineNodes, titleParts, type Seg, type TimeNode } from '../engine/paywallCopy'
import { deleteBodyPatch, fuelTarget } from '../engine/fuel'
import { fmtWeight, kgToLb, unitsOf } from '../engine/units'
import { saveBackup } from '../native'
import { openSupport, supportAvailable } from '../support'
import {
  DISPLAY_PRODUCTS, PAYWALL_SKIPPABLE, PRIVACY_URL, TERMS_URL, billing, money, perMonth, renewLine, saveAccess, savePercent,
  type PlanId, type Product,
} from '../billing'
import './paywall.css'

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
const reducedMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false } }
const Segs = ({ segs }: { segs: Seg[] }) => <>{segs.map((x, i) => (x.b ? <b key={i}>{x.t}</b> : <span key={i}>{x.t}</span>))}</>

export default function Paywall({ why, onDone }: { why: Why; onDone: (how: PaywallExit) => void }) {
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
    const t = loadPrices()
    return () => window.clearTimeout(t)
  }, []) // eslint-disable-line

  const skip = (extra: { tries?: number } = {}) => {
    haptic.tap()
    d({ t: 'set', patch: { paywall: { ...log, skips: (log.skips ?? 0) + 1, lastSkip: today, ...(extra.tries ? { tries: (log.tries ?? 0) + extra.tries } : {}) } } })
    onDone('skip')
  }
  // Android Back: the same as "Continue free for now" while it can be skipped (nothing is blocked); once it cannot, it
  // leaves the app, as on the home screen. An open sheet closes first (it holds its own Back).
  useBack(!delOpen, () => (PAYWALL_SKIPPABLE ? skip() : leaveApp()))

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
    const r = await billing().purchase(chosen.plan).catch(() => 'error' as const)
    setBusy(false)
    if (r === 'purchased') { saveAccess({ active: true, plan: chosen.plan, expiresAt: null, lastCheckedAt: today, source: 'play' }); haptic.win(); onDone('purchased'); return }
    if (r === 'pending') { setNote('Payment pending. Your plan opens as soon as Google Play confirms it.'); return }
    if (r === 'cancelled') return
    // Not on sale yet (the stub): the tap counts as interest, a note says the plan is free for now, and the button turns
    // into "Continue free for now" (never a silent close that could read as a payment, review U2)
    if (r === 'unavailable' && PAYWALL_SKIPPABLE) {
      d({ t: 'set', patch: { paywall: { ...log, tries: (log.tries ?? 0) + 1 } } })
      setNote('Subscriptions open later. Your plan is free for now.'); setSoon(true); return
    }
    setNote('Google Play did not answer. Check your connection and try again.')
  }
  const restore = async () => {
    haptic.tap()
    const r = await billing().restore().catch(() => 'error' as const)
    if (r === 'restored') { haptic.win(); onDone('restored'); return }
    setNote(r === 'unavailable' ? 'Nothing to restore yet: subscriptions are not on sale.' : r === 'none' ? 'No subscription found on this Google account.' : 'Google Play did not answer. Check your connection and try again.')
  }

  if (!o) return null
  const open = why === 'open'
  const cta = busy ? 'Opening Google Play' : live && !loaded ? (slow ? 'Try again' : 'Loading prices') : soon ? 'Continue free for now' : 'Start my plan'
  const shownNote = note ?? (live && !loaded && slow ? 'Prices did not load. Check your connection.' : null)
  const fine = live && !loaded ? null : !live && soon ? null : finePrint(live, PAYWALL_SKIPPABLE, renewLine(chosen))

  return (
    <div className={`pwl ${open ? 'open' : 'signup'}`} role="dialog" aria-modal="true" aria-label="Your plan">
      <div className={`pwl-top ${scrolled ? 'on' : ''}`} aria-hidden="true" />
      <div className="pwl-scroll" onScroll={(e) => { const y = e.currentTarget.scrollTop > (open ? 110 : 190); if (y !== scrolled) setScrolled(y) }}>
        <div className="pwl-hero" aria-hidden="true">
          <img src={COACH_PHOTO} alt="" />
          {!open && <span className="pwl-chip">Programmed by Coach Diogo</span>}
        </div>
        <div className="pwl-body">
          {open
            ? <OpenBody o={o} s={s} today={today}
                onExport={async () => { haptic.tap(); if (await saveBackup(s)) { haptic.win(); d({ t: 'set', patch: { lastBackup: today } }) } }}
                onDelete={s.profile?.body || s.nutrition ? () => { haptic.tap(); setDelOpen(true) } : null}
                onHelp={supportAvailable ? () => { haptic.tap(); openSupport() } : null} />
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
/** A number that counts up once (900 ms, ease-out cubic, from 300 ms). Reduced motion: the final value at once. */
function CountUp({ to, dec = 0 }: { to: number; dec?: number }) {
  const [v, setV] = useState(() => (reducedMotion() ? to : 0))
  useEffect(() => {
    if (reducedMotion()) { setV(to); return }
    let raf = 0
    const t0 = performance.now() + 300
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 900))
      setV(to * (1 - Math.pow(1 - k, 3)))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [to])
  return <>{v.toFixed(dec)}</>
}

function Title({ o, className = '' }: { o: Outcome; className?: string }) {
  const t = titleParts(o)
  return <h1 className={`pwl-h1 ${className}`}>{t.lead} <em>{t.em}</em></h1>
}

/** The goal-weight line, only when the nutrition safety rules allow it (spec rule 6): a target with a goal month, not
 *  excluded, no helpline. */
function goalLine(s: St, today: string): string | null {
  const f = fuelTarget(s, today)
  const goal = s.profile?.body?.goalKg
  if (!f || !goal || f.target.excluded || f.target.helpline || !f.target.goalMonth) return null
  return `Goal ${fmtWeight(goal, unitsOf(s.profile))}. Plan pace: about ${f.target.goalMonth}. A plan estimate.`
}

/** The third "Included" line, by the nutrition gates (spec rule 15). */
function fuelTick(s: St, today: string): ReactNode {
  const f = fuelTarget(s, today)
  if (!f || f.target.excluded || f.target.helpline) return 'Pain swaps and readiness checks'
  const t = f.target
  if (!t.kcalHidden && t.kcal != null && t.proteinG) return <><b>{t.kcal.toLocaleString('en-US')} kcal</b> and <b>{Math.round(t.proteinG)} g protein</b> a day, from your goal</>
  return 'Daily calories and protein, from your goal'
}

/** "What happens next": a vertical track, one node a step. The track draws when it comes into view. */
function Timeline({ nodes, goal, title, i0 }: { nodes: TimeNode[]; goal?: string | null; title: string; i0: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(() => reducedMotion())
  useEffect(() => {
    if (seen || !ref.current) return
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect() } }, { threshold: 0.2 })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [seen])
  return (
    <section className="pwl-card pwl-next pwl-rise" style={I(i0)} aria-label={title}>
      <h2 className="pwl-card-h"><span>{title}</span></h2>
      <div ref={ref} className={`pwl-tl ${seen ? 'in' : ''}`}>
        <ol>
          {nodes.map((n, i) => (
            <li key={n.key} className={`pwl-node ${n.kind}`} style={I(i)}>
              <span className="when">{n.when}</span>
              <span className="dot" aria-hidden="true">{n.kind === 'end' && <Icon n="flag" s={11} />}</span>
              <span className="what"><Segs segs={n.text} /></span>
            </li>
          ))}
        </ol>
      </div>
      {goal && <p className="pwl-goal"><Icon n="target" s={14} />{goal}</p>}
    </section>
  )
}

/** One row of the proof card: what she gave, and what it sets for her week. Every row says its day. Loads stay in kg,
 *  the lifting unit of the guide and the workout; an lb member also sees her own unit, as in the guide. */
function ProofRow({ r, today, proof, lb }: { r: FirstRow; today: string; proof: boolean; lb: boolean }) {
  const run = r.kind === 'run'
  const num = r.value != null && r.kind === 'strength' ? Number(r.value) : null
  const showVal = proof && r.value != null && !!r.best
  const day = cap(dayCol(r.date, today))
  const sub = showVal ? `${r.best}${lb && num != null ? ` · load ${kgToLb(num)} lb` : ''}` : `${day} · about ${fmtDur(r.minutes)}`
  return (
    <div className={`pwl-prow ${run ? 'run' : ''}`}>
      <span className="txt">
        <span className="t">{showVal ? r.name : r.session}</span>
        <span className="s">{sub}</span>
      </span>
      {showVal && (
        <span className="v">
          <span className="n">{num != null ? <CountUp to={num} dec={Number.isInteger(num) ? 0 : 1} /> : r.value}<small>{run ? ' /km' : r.perHand ? ' kg / hand' : ' kg'}</small></span>
          <span className="x">{run ? `${day} · ${fmtDur(r.minutes)}` : `${day} · ${r.reps}`}</span>
        </span>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- sign-up body
function SignupBody({ o, s, today }: { o: Outcome; s: St; today: string }) {
  const p = s.profile!
  const rows = o.first.filter((r) => p.mode !== 'strength' || r.kind === 'strength')
  const proof = rows.some((r) => r.best && r.value != null)
  const shown = proof ? rows.filter((r) => r.best && r.value != null) : rows
  return (
    <>
      <header className="pwl-head">
        <span className="pwl-eyebrow pwl-rise" style={I(0)}>Your plan is ready</span>
        <span className="pwl-rise" style={I(1)}><Title o={o} /></span>
        <p className="pwl-sub pwl-rise" style={I(2)}><Segs segs={subLine(o, p)} /></p>
      </header>
      {shown.length > 0 && (
        <section className="pwl-card pwl-proof pwl-rise" style={I(3)} aria-label={proof ? 'Built from your numbers' : 'Your first week'}>
          <h2 className="pwl-card-h"><span>{proof ? 'Built from your numbers' : 'Your first week'}</span>{proof && <span className="m">Next 7 days</span>}</h2>
          {shown.map((r, i) => <ProofRow key={r.date + r.session + i} r={r} today={today} proof={proof} lb={unitsOf(p).weight === 'lb'} />)}
          {!proof && <p className="pwl-proof-f">You find your load in set 1. The coach takes it from there.</p>}
        </section>
      )}
      <Timeline nodes={timelineNodes(o, today, 'signup', fmtDur)} goal={goalLine(s, today)} title="What happens next" i0={4} />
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
  const to = o.shape === 'block' ? `the end of block ${o.block}` : o.label
  const logged = s.logs.length
  return (
    <>
      <header className="pwl-head">
        <span className="pwl-eyebrow pwl-rise" style={I(0)}>{fmtDay(today)} · Your plan is saved</span>
        <span className="pwl-rise" style={I(1)}><h1 className="pwl-h1">{o.name ? `${o.name}, ` : ''}{plural(o.sessions, 'session')} to <em>{titleParts(o).em}</em></h1></span>
        <p className="pwl-sub pwl-rise" style={I(2)}>
          <b>{cap(weeksDays(Math.max(0, o.daysLeft)))}</b> to {to}.{n ? <> Next session {dayCol(n.date, today).toLowerCase() === 'today' ? 'today' : dayCol(n.date, today)}: <b>{n.title}</b>.</> : null}
        </p>
      </header>
      <Timeline nodes={timelineNodes(o, today, 'open', fmtDur)} title="Your plan" i0={3} />
      <p className="pwl-kept pwl-rise" style={I(4)}>{logged > 0 ? <>Your plan and your <b>{plural(logged, 'logged session')}</b> are kept.</> : 'Your plan is kept.'}</p>
      <div className="pwl-safe pwl-rise" style={I(5)}>
        <button onClick={onExport}><Icon n="download" s={14} />Export backup</button>
        {onDelete && <button onClick={onDelete}><Icon n="trash" s={14} />Delete body data</button>}
        {onHelp && <button onClick={onHelp}><Icon n="chat" s={14} />Get help</button>}
      </div>
    </>
  )
}
