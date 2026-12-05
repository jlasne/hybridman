// Paywall (v1.8, docs/paywall.md; samples 01, 01b, 01c, 01d, 01e). Built and skippable: billing is a stub (billing.ts),
// so "Continue free for now" passes it and is recorded (AppState.paywall). Nobody is ever blocked.
// Step 1 is the member's outcome, from the engine only (engine/outcome.ts): sessions, dates, deloads, race or target.
// Step 2 is the 2 plans, Google Play compliant: the billed amount is the big price, the monthly equivalent is small and
// white, the fine print follows the selected plan. At app open (why 'open') step 1 is the compact 01e screen.
// No fake reviews, timers or scarcity. The one loss line is about training time only.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Icon, Sheet, haptic } from '../ui/kit'
import { useStore } from '../store'
import { leaveApp, useBack } from '../back'
import { fmtDay, fmtDur, fmtShort, iso, parseIso, todayLocal } from '../engine/dates'
import { outcome, weeksDays, type Cell, type Outcome } from '../engine/outcome'
import { deleteBodyPatch, fuelTarget } from '../engine/fuel'
import { fmtWeight, unitsOf } from '../engine/units'
import { saveBackup } from '../native'
import { openSupport, supportAvailable } from '../support'
import {
  DISPLAY_PRODUCTS, PAYWALL_SKIPPABLE, PRIVACY_URL, TERMS_URL, billing, perMonth, renewLine, saveAccess, savePercent,
  type PlanId, type Product,
} from '../billing'
import './paywall.css'

export type PaywallExit = 'skip' | 'purchased' | 'restored'
type Why = 'signup' | 'open'

/** 400 ms after a step change before the purchase button takes a tap (spec rule 16). */
const TAP_GUARD_MS = 400

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** "Sam, x" or "X" when the name is empty. */
const named = (name: string, rest: string) => (name ? `${name}, ${rest}` : cap(rest))

export default function Paywall({ why, onDone }: { why: Why; onDone: (how: PaywallExit) => void }) {
  const { s, d } = useStore()
  const today = iso(todayLocal())
  const o = useMemo(() => outcome(s, today), [s.profile, s.logs, s.weeks, today]) // eslint-disable-line
  const [step, setStep] = useState<1 | 2>(1)
  const [plan, setPlan] = useState<PlanId>('yearly')
  const [products, setProducts] = useState<Product[]>(DISPLAY_PRODUCTS)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [delOpen, setDelOpen] = useState(false)
  const [soon, setSoon] = useState(false) // "Start my plan" tapped while subscriptions are not on sale: the note shows
  const shownAt = useRef(0) // set when the screen mounts and at each step change (the tap guard)
  const log = s.paywall ?? {}

  // One view a day at most is counted (App opens it once a day at app open). No outcome (no profile): the paywall never
  // holds the next step, and no view is counted (review L9)
  useEffect(() => {
    if (!o) { onDone('skip'); return }
    shownAt.current = performance.now()
    const p = s.paywall ?? {}
    d({ t: 'set', patch: { paywall: { ...p, first: p.first ?? today, shown: today, views: (p.views ?? 0) + 1 } } })
    billing().products().then((xs) => { if (xs.length) setProducts(xs) }).catch(() => {})
  }, []) // eslint-disable-line

  const skip = (extra: { tries?: number } = {}) => {
    haptic.tap()
    d({ t: 'set', patch: { paywall: { ...log, skips: (log.skips ?? 0) + 1, lastSkip: today, ...(extra.tries ? { tries: (log.tries ?? 0) + extra.tries } : {}) } } })
    onDone('skip')
  }
  const toStep = (n: 1 | 2) => {
    shownAt.current = performance.now()
    setNote(null)
    if (n === 2) d({ t: 'set', patch: { paywall: { ...log, plans: (log.plans ?? 0) + 1 } } })
    setStep(n)
  }
  // Android Back: plans -> outcome; on the outcome it is the same as "Continue free for now" (nothing is blocked).
  // Once the paywall is not skippable, Back on the outcome leaves the app, as on the home screen.
  useBack(!delOpen, () => (step === 2 ? toStep(1) : PAYWALL_SKIPPABLE ? skip() : leaveApp()))

  const yearly = products.find((p) => p.plan === 'yearly')
  const monthly = products.find((p) => p.plan === 'monthly')
  const chosen = (plan === 'yearly' ? yearly : monthly) ?? products[0]

  const buy = async () => {
    if (busy || performance.now() - shownAt.current < TAP_GUARD_MS) return
    haptic.hit()
    setBusy(true)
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
  const live = billing().live

  return (
    <div className="pw" role="dialog" aria-modal="true" aria-label={step === 1 ? 'Your plan' : 'Choose a plan'}>
      <div className={`pw-in ${step === 2 ? 'plans' : why === 'open' ? 'reopen' : 'out'}`} key={step}>
        {step === 2
          ? <Plans o={o} s={s} yearly={yearly} monthly={monthly} chosen={chosen} plan={plan} setPlan={(x) => { haptic.pick(); setPlan(x) }}
              live={live} note={note} busy={busy} soon={soon} onBack={() => { haptic.tap(); toStep(1) }} onBuy={soon ? () => skip() : buy} onRestore={restore} onSkip={() => skip()} />
          : why === 'open'
            ? <Reopen o={o} today={today} logged={s.logs.length} yearly={yearly} monthly={monthly} note={note} onRestore={restore} onPlans={() => { haptic.hit(); toStep(2) }} onSkip={() => skip()}
                onExport={async () => { haptic.tap(); if (await saveBackup(s)) { haptic.win(); d({ t: 'set', patch: { lastBackup: today } }) } }}
                onDelete={s.profile?.body || s.nutrition ? () => { haptic.tap(); setDelOpen(true) } : null}
                onHelp={supportAvailable ? () => { haptic.tap(); openSupport() } : null} />
            : <OutcomeStep o={o} s={s} note={note} onRestore={restore} onNext={() => { haptic.hit(); toStep(2) }} onSkip={() => skip()} />}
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

// ---------------------------------------------------------------- Pieces
function Bar({ left, mid, right }: { left?: ReactNode; mid?: ReactNode; right?: ReactNode }) {
  return <div className="pw-bar">{left ?? <span className="pw-sp" />}{mid ?? <span />}{right ?? <span className="pw-sp" />}</div>
}
const Steps = ({ n }: { n: 1 | 2 }) => <div className="pw-steps" role="img" aria-label={`Step ${n} of 2`}><i className="on" /><i className={n === 2 ? 'on' : ''} /></div>
const RestoreBtn = ({ onClick }: { onClick: () => void }) => <button className="pw-restore" onClick={onClick}>Restore</button>
const Skip = ({ onClick }: { onClick: () => void }) => <button className="pw-skip" onClick={onClick}>Continue free for now</button>
const Note = ({ text }: { text: string | null }) => (text ? <p className="pw-note" role="status">{text}</p> : null)

/** Title with its one serif word or phrase (design rule 5). */
const Title = ({ lead, em, tail, className = '' }: { lead: string; em: string; tail?: string; className?: string }) => (
  <h1 className={`pw-h1 ${className}`}>{lead} <em>{em}</em>{tail ? <> {tail}</> : null}</h1>
)

/** Timeline label text: up to 4 labels, placed so none overlap at 360 px (about 6.3 px a character, 290 px of track). */
interface Lbl { at: number; b: string; s: string; right?: boolean }
function placeLabels(cells: Cell[], o: Outcome, first: { b: string; s: string }): Lbl[] {
  const n = cells.length
  const width = (l: { b: string; s: string }) => (Math.max(l.b.length, l.s.length) * 6.3 + 6) / 290 * 100
  const end: Lbl = o.shape === 'block'
    ? { at: 100, b: 'Block ends', s: fmtShort(o.end), right: true }
    : { at: 100, b: o.shape === 'race' ? 'Race' : 'Target', s: fmtShort(o.end), right: true }
  const out: Lbl[] = [{ at: 0, ...first }]
  const mids: Lbl[] = []
  const idx = (iso: string | null) => (iso ? cells.findIndex((c) => c.monday === iso) : -1)
  const bi = idx(o.blockFrom)
  if (bi > 0) mids.push({ at: (bi / n) * 100, b: 'Race block', s: fmtShort(o.blockFrom!) })
  const dl = o.deloads.filter((x) => idx(x.date) > 0)
  if (dl.length) { const last = dl[dl.length - 1]; mids.push({ at: (idx(last.date) / n) * 100, b: 'Deload', s: fmtShort(last.date) }) }
  let edge = width(out[0])
  const endStart = 100 - width(end)
  for (const m of mids.sort((a, b) => a.at - b.at)) {
    if (m.at >= edge + 2 && m.at + width(m) <= endStart - 2) { out.push(m); edge = m.at + width(m) }
  }
  if (n > 1) out.push(end)
  return out
}

function Timeline({ o, first }: { o: Outcome; first: { b: string; s: string } }) {
  const n = o.cells.length
  const labels = placeLabels(o.cells, o, first)
  return (
    <>
      <div className={`pw-tl ${n > 20 ? 'dense' : ''}`} style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}
        aria-label={`${plural(n, 'week')}: ${o.deloads.length ? plural(o.deloads.length, 'deload') : 'no deload'}${o.shape === 'race' ? `, ${o.label} on ${fmtDay(o.end)}` : ''}`}>
        {o.cells.map((c, i) => (
          <i key={c.w} className={`${c.kind} ${i === 0 ? 'now' : ''}`}>{c.kind === 'end' && n <= 20 && <Icon n="flag" s={12} />}</i>
        ))}
      </div>
      <div className="pw-tl-l">
        {labels.map((l) => (
          <span key={l.b} style={l.right ? { right: 0, textAlign: 'right' } : { left: `${l.at}%` }}><b>{l.b}</b>{l.s}</span>
        ))}
      </div>
    </>
  )
}

const dayWord = (date: string, today: string) => {
  if (date === today) return 'today'
  const t = parseIso(today), x = parseIso(date)
  const diff = Math.round((x.getTime() - t.getTime()) / 86400000)
  if (diff === 1) return 'tomorrow'
  return x.toLocaleDateString('en-US', { weekday: diff < 7 ? 'short' : undefined, month: diff < 7 ? undefined : 'short', day: diff < 7 ? undefined : 'numeric' })
}

/** The goal-weight row, only when the nutrition safety rules allow it (spec rule 6): a target with a goal month, not
 *  excluded, no helpline. Else null and a training row shows instead. */
function goalRow(s: ReturnType<typeof useStore>['s'], today: string): { t: string; sub: string } | null {
  const f = fuelTarget(s, today)
  const goal = s.profile?.body?.goalKg
  if (!f || !goal || f.target.excluded || f.target.helpline || !f.target.goalMonth) return null
  return { t: `Goal ${fmtWeight(goal, unitsOf(s.profile))}. Plan pace: about ${f.target.goalMonth}`, sub: 'A plan estimate. Weekly weigh-ins fine-tune it.' }
}
/** Daily calories and the food journal are open to this member (benefit row 3, spec rule 15). */
function fuelOpen(s: ReturnType<typeof useStore>['s'], today: string): boolean {
  const f = fuelTarget(s, today)
  return !!f && !f.target.excluded && !f.target.helpline
}

function sessionSub(o: Outcome): string {
  const n = o.next!
  return `${n.title}, ${n.summary}, about ${fmtDur(n.minutes)}`
}

/** The loss card's second line, from the later-start engine run. */
function laterLine(o: Outcome, short = false): ReactNode {
  const l = o.later
  if (!l) return null
  const when = short ? `Start on ${fmtShort(l.date)} instead` : l.holidays ? `Start after the holidays, on ${fmtShort(l.date)}` : `Start next Monday, ${fmtShort(l.date)}`
  const extra = [!short && l.deloads ? plural(l.deloads, 'deload') : '', l.noBuild ? 'no build phase' : ''].filter(Boolean)
  return <>{when}: <b>{plural(l.weeks, 'week')}, {plural(l.sessions, 'session')}</b>{extra.length ? `${extra.length > 1 ? ', ' : ' and '}${extra.join(' and ')}` : ''}.</>
}

function LossCard({ o, short = false }: { o: Outcome; short?: boolean }) {
  // While the paywall can be skipped, waiting costs nothing: the free plan keeps every session (review U1)
  if (PAYWALL_SKIPPABLE) return null
  if (o.shape === 'block') {
    return (
      <div className="pw-loss">
        <div className="t">Loads move only from the sets you log.</div>
        <div className="s">Each week you wait is <b>{plural(o.perWeek, 'session')}</b> the coach learns nothing from.</div>
      </div>
    )
  }
  return (
    <div className="pw-loss">
      <div className="t">Each week you wait is {plural(o.perWeek, 'session')} fewer before {fmtShort(o.end)}.</div>
      {o.later && <div className="s">{laterLine(o, short)}</div>}
    </div>
  )
}

// ---------------------------------------------------------------- Step 1 at sign-up (01, 01d)
function OutcomeStep({ o, s, note, onRestore, onNext, onSkip }: { o: Outcome; s: ReturnType<typeof useStore>['s']; note: string | null; onRestore: () => void; onNext: () => void; onSkip: () => void }) {
  const today = iso(todayLocal())
  const goal = o.shape !== 'block' ? goalRow(s, today) : null
  const nd = o.next ? dayWord(o.next.date, today) : null
  const deloadTxt = o.deloads.length ? plural(o.deloads.length, 'deload') : ''
  return (
    <>
      <Bar left={PAYWALL_SKIPPABLE ? <button className="icon-btn pw-back" onClick={onSkip} aria-label="Back"><Icon n="back" s={18} /></button> : undefined}
        mid={<Steps n={1} />} right={<RestoreBtn onClick={onRestore} />} />
      <div className="pw-eyebrow">Your plan is built</div>
      {o.shape === 'block'
        ? <Title lead={named(o.name, `block ${o.block} is loaded to`)} em={fmtShort(o.end)} />
        : o.shape === 'race' && o.hasTaper
          ? <Title lead={named(o.name, 'trained and tapered by')} em={fmtDay(o.end)} />
          : <Title lead={named(o.name, `${plural(o.sessions, 'session')} to`)} em={fmtDay(o.end)} />}

      {o.shape === 'block' ? (
        <>
          {o.first.length > 0 && (
            <div className="tile pw-tile">
              <div className="pw-row-h"><span className="tile-title">Your first week, planned</span><span className="pw-meta">from your answers</span></div>
              {o.first.map((r) => (
                <div className="pw-load" key={r.date + r.title}>
                  <span className="ico-circle sm"><Icon n={r.kind === 'run' ? 'run' : 'dumbbell'} s={18} /></span>
                  <span className="grow"><span className="t">{r.title}</span><span className="s">{r.sub}</span></span>
                  <span className="v">{r.value != null ? <>{r.value}{r.unit === 'kg' ? ' kg' : r.unit}</> : null}<small>{cap(dayWord(r.date, today))}</small></span>
                </div>
              ))}
            </div>
          )}
          <div className="pw-strip">
            <div><span className="v">{o.sessions}</span><span className="k">sessions in block {o.block}</span></div>
            {o.deloads[0] && <><span className="vr" /><div><span className="v">{fmtShort(o.deloads[0].date)}</span><span className="k">deload week</span></div></>}
            {o.nextBlockReps && <><span className="vr" /><div><span className="v">{fmtShort(iso(new Date(parseIso(o.end).getTime() + 86400000)))}</span><span className="k">block {o.block + 1}: {o.nextBlockReps}</span></div></>}
          </div>
          <LossCard o={o} />
          <p className="pw-life">{fmtShort(o.end)}: <b>{plural(o.sessions, 'session')}</b> in, and block {o.block + 1} starts from your real numbers.</p>
        </>
      ) : (
        <>
          <div className="tile pw-tile">
            <div className="pw-row-h">
              <span className="tile-title">Your {plural(o.weeks, 'week')} to {o.label}</span>
              <span className="pw-tag"><Icon n="flag" s={12} />{fmtShort(o.end)}</span>
            </div>
            <Timeline o={o} first={{ b: 'Today', s: fmtShort(today) }} />
            <div className="pw-nums">
              <div><span className="num">{o.sessions}</span><span className="k">sessions planned</span></div>
              <div><span className="num">{o.perWeek}</span><span className="k">sessions a week</span></div>
              <div><span className="num">{o.deloads.length}</span><span className="k">deload weeks</span></div>
            </div>
          </div>
          <div className="tile pw-tile pw-rows">
            {o.next && (
              <div className="pw-wk">
                <span className="ico-circle sm"><Icon n={o.next.kind === 'run' ? 'run' : 'dumbbell'} s={18} /></span>
                <span className="grow"><span className="tile-title">Session 1: {nd}</span><span className="tile-sub">{sessionSub(o)}</span></span>
              </div>
            )}
            {goal ? (
              <div className="pw-wk">
                <span className="ico-circle sm"><Icon n="target" s={18} /></span>
                <span className="grow"><span className="tile-title">{goal.t}</span><span className="tile-sub">{goal.sub}</span></span>
              </div>
            ) : o.shape === 'race' && o.blockFrom ? (
              <div className="pw-wk">
                <span className="ico-circle sm"><Icon n="flag" s={18} /></span>
                <span className="grow"><span className="tile-title">Race block from {fmtShort(o.blockFrom)}</span><span className="tile-sub">{o.taperFrom ? `Taper from ${fmtShort(o.taperFrom)}, ${o.label} on ${fmtShort(o.end)}.` : `${o.label} on ${fmtShort(o.end)}.`}</span></span>
              </div>
            ) : o.shape === 'target' && o.cells.length > 1 ? (
              <div className="pw-wk">
                <span className="ico-circle sm"><Icon n="deload" s={18} /></span>
                <span className="grow"><span className="tile-title">Target week from {fmtShort(o.cells[o.cells.length - 1].monday)}</span><span className="tile-sub">A lighter week, so you test fresh on {fmtShort(o.end)}.</span></span>
              </div>
            ) : null}
          </div>
          <LossCard o={o} />
          <p className="pw-life">
            {o.shape === 'race'
              ? <>{fmtShort(o.end)}, start line: <b>{plural(o.sessions, 'session')}{o.hasTaper ? `${deloadTxt ? `, ${deloadTxt}` : ''} and a taper` : deloadTxt ? ` and ${deloadTxt}` : ''}</b> behind you.</>
              : <>{fmtShort(o.end)}: <b>{plural(o.sessions, 'session')}{deloadTxt ? ` and ${deloadTxt}` : ''}</b> behind you.</>}
          </p>
        </>
      )}

      <div className="pw-foot">
        <Note text={note} />
        <button className="btn lime" onClick={onNext}>Continue</button>
        <p className="pw-fine center">Prices on the next screen.</p>
        {PAYWALL_SKIPPABLE && <Skip onClick={onSkip} />}
      </div>
    </>
  )
}

// ---------------------------------------------------------------- Step 1 at app open (01e)
function Reopen({ o, today, logged, yearly, monthly, note, onRestore, onPlans, onSkip, onExport, onDelete, onHelp }: {
  o: Outcome; today: string; logged: number; yearly?: Product; monthly?: Product; note: string | null
  onRestore: () => void; onPlans: () => void; onSkip: () => void; onExport: () => void; onDelete: (() => void) | null; onHelp: (() => void) | null
}) {
  const left = o.thisWeekTotal - o.pastThisWeek
  const n = o.next
  const to = o.shape === 'block' ? `the end of block ${o.block}` : o.label
  return (
    <>
      <Bar mid={<span className="pw-date">{fmtDay(today)}</span>} right={<RestoreBtn onClick={onRestore} />} />
      <div className="pw-eyebrow">Your plan is saved</div>
      <Title lead={named(o.name, `${plural(o.sessions, 'session')} to`)} em={fmtShort(o.end)} />
      <p className="pw-sub">{cap(weeksDays(Math.max(0, o.daysLeft)))} to {to}.{n ? ` Your next session is ${dayWord(n.date, today)}: ${n.title}.` : ''}</p>
      <div className="tile pw-tile">
        <div className="pw-row-h"><span className="tile-title">Your {plural(o.weeks, 'week')}</span>{o.pastThisWeek > 0 && <span className="pw-meta">{plural(o.pastThisWeek, 'session')} already past</span>}</div>
        <Timeline o={o} first={{ b: 'This week', s: o.thisWeekTotal ? `${left} of ${o.thisWeekTotal} left` : 'rest week' }} />
      </div>
      <LossCard o={o} short />
      <div className="pw-foot">
        <Note text={note} />
        <button className="btn lime" onClick={onPlans}>See plans</button>
        {yearly && monthly && <p className="pw-fine center">{yearly.price} a year or {monthly.price} a month. {logged > 0 ? `Your plan and your ${plural(logged, 'logged session')} are kept.` : 'Your plan is kept.'}</p>}
        {PAYWALL_SKIPPABLE && <Skip onClick={onSkip} />}
        <div className="pw-safe">
          <button onClick={onExport}><Icon n="download" s={14} />Export backup</button>
          {onDelete && <button onClick={onDelete}><Icon n="trash" s={14} />Delete body data</button>}
          {onHelp && <button onClick={onHelp}><Icon n="chat" s={14} />Get help</button>}
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- Step 2: the plans (01b, 01c)
function Plans({ o, s, yearly, monthly, chosen, plan, setPlan, live, note, busy, soon, onBack, onBuy, onRestore, onSkip }: {
  o: Outcome; s: ReturnType<typeof useStore>['s']; yearly?: Product; monthly?: Product; chosen: Product; plan: PlanId; setPlan: (p: PlanId) => void
  live: boolean; note: string | null; busy: boolean; soon: boolean; onBack: () => void; onBuy: () => void; onRestore: () => void; onSkip: () => void
}) {
  const today = iso(todayLocal())
  const p = s.profile!
  const save = savePercent(yearly, monthly)
  const hybrid = p.mode === 'hybrid'
  const n = o.next
  const what = o.shape === 'race' ? (o.label === 'HYROX' ? 'HYROX run and strength plan' : `${o.label} plan`) : hybrid ? 'run and strength plan' : 'strength plan'
  const keeps = ['sets', 'deloads', hybrid ? 'run paces' : '', o.shape === 'race' && o.hasTaper ? 'the taper' : ''].filter(Boolean)
  const keepTxt = keeps.length > 1 ? `${keeps.slice(0, -1).join(', ')} and ${keeps[keeps.length - 1]}` : keeps[0]
  return (
    <>
      <Bar left={<button className="icon-btn pw-back" onClick={onBack} aria-label="Back to your plan"><Icon n="back" s={18} /></button>} mid={<Steps n={2} />} />
      {o.shape === 'block'
        ? <Title lead="Start" em={`block ${o.block}`} tail="today" className="mt" />
        : <Title lead="Start your" em={plural(o.weeks, 'week')} tail="today" className="mt" />}
      <div className="pw-strip">
        <div><span className="v">{n ? cap(dayWord(n.date, today)) : 'Today'}</span><span className="k">{n ? `Session 1, ${n.title}` : 'Your plan'}</span></div><span className="vr" />
        <div><span className="v">{o.sessions}</span><span className="k">sessions planned</span></div><span className="vr" />
        <div><span className="v">{fmtShort(o.end)}</span><span className="k">{o.shape === 'race' ? `${o.label}${o.hasTaper ? ', tapered' : ''}` : o.shape === 'target' ? 'target week' : `end of block ${o.block}`}</span></div>
      </div>
      <ul className="pw-gets">
        <li><span className="ck"><Icon n="check" s={13} /></span><span><b>Your {what}</b>{o.shape === 'race' ? ` to ${fmtShort(o.end)}` : ''}, adjusted every session from what you log</span></li>
        <li><span className="ck"><Icon n="check" s={13} /></span><span><b>Loads that move</b> with every set. The coach keeps {keepTxt}</span></li>
        {fuelOpen(s, today)
          ? <li><span className="ck"><Icon n="check" s={13} /></span><span><b>Daily calories and protein</b>, a food journal and weekly weigh-ins</span></li>
          : <li><span className="ck"><Icon n="check" s={13} /></span><span><b>Pain swaps and readiness checks</b> adjust each session</span></li>}
      </ul>
      <div className="pw-plans" role="radiogroup" aria-label="Plans">
        {yearly && (
          <button className={`pw-plan ${plan === 'yearly' ? 'on' : ''}`} role="radio" aria-checked={plan === 'yearly'} onClick={() => setPlan('yearly')}>
            {save != null && <span className="pw-save">Save {save}%</span>}
            <span className="radio">{plan === 'yearly' && <Icon n="check" s={14} />}</span>
            <span className="pn-w"><span className="pn">Yearly</span><span className="pd">12 months of coaching</span></span>
            <span className="price"><span className="big">{yearly.price}<small>/year</small></span><span className="eq">{perMonth(yearly)}/mo, billed yearly</span></span>
          </button>
        )}
        {monthly && (
          <button className={`pw-plan ${plan === 'monthly' ? 'on' : ''}`} role="radio" aria-checked={plan === 'monthly'} onClick={() => setPlan('monthly')}>
            <span className="radio">{plan === 'monthly' && <Icon n="check" s={14} />}</span>
            <span className="pn-w"><span className="pn">Monthly</span><span className="pd">Month to month</span></span>
            <span className="price"><span className="big">{monthly.price}<small>/month</small></span></span>
          </button>
        )}
      </div>
      <div className="pw-foot tight">
        <Note text={note} />
        <button className="btn lime" onClick={onBuy} disabled={busy}>{soon ? 'Continue free for now' : 'Start my plan'}</button>
        {live
          ? <p className="pw-fine center"><b>Hybridman needs a subscription.</b> <b>{renewLine(chosen)}</b> Cancel anytime in Google Play: you keep access until the paid period ends. Your training and body data stay on this phone.</p>
          // Billing is off: no charge line ("$239.88 today") until subscriptions are on sale (review U2)
          : <p className="pw-fine center">{soon ? null : <><b>Subscriptions open later.</b> Your plan is free for now. </>}Your training and body data stay on this phone.</p>}
        <div className="pw-links">
          <button onClick={onRestore}>Restore purchases</button>
          <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" onClick={() => haptic.tap()}>Terms</a>
          <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" onClick={() => haptic.tap()}>Privacy</a>
        </div>
        {PAYWALL_SKIPPABLE && !soon && <Skip onClick={onSkip} />}
      </div>
    </>
  )
}
