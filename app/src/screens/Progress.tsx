// Progress (prototype "Your goals", validated Dec 10): Your goals, then Running and strength (hybrid, only when we see
// interference), Easy runs (hybrid) and Recovery. Edit picks which goals show and in which order, and adds others.
// The competition countdown stays on top when there is one; the Performance explorer and the weekly reviews sit as 2
// small links at the end. Every number comes from the member's logs (engine/goals.ts). Styles: fuelz.css (.fz scope).
import { useMemo, useState } from 'react'
import { Sheet, Toast, haptic } from '../ui/kit'
import { addDays, iso, parseIso, todayLocal } from '../engine/dates'
import { blockLen, blockWeek } from '../engine/plan'
import { RACES, defaultMetrics, fiveKFrom, fmtDelta, fmtValue, newEntry, newMetric } from '../engine/metrics'
import { countdown, pendingRace } from '../engine/target'
import { retarget } from '../engine/retarget'
import { loggedExercises } from '../engine/perf'
import { FOCUS_MAX, focusOf } from '../engine/focus'
import { pastReviews, VERDICT_LABEL } from '../engine/review'
import { autoGoal, easyView, goalMetrics, goalView, goodOf, interference, pointsOf, recoveryView, type GoalView } from '../engine/goals'
import { byId } from '../data/exercises'
import type { Priority, TrackedMetric } from '../engine/types'
import { distUnitOf, fmtPaceU, loadUnitOf } from '../engine/units'
import { buildDemo, currentWeek, DEMO_WEEKS, useStore } from '../store'
import { useScreen } from '../analytics'
import Performance from './Performance'
import { WeekReviews } from '../ui/WeekReviews'
import { AddMetric, LogResult, PendingRace, RaceDateSheet, RaceTile } from './ProgressParts'
import './fuelz.css'

const fmtD = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const FOCUS: [Priority, string, string][] = [
  ['strength', 'Strength', 'Your lifts first for 8 to 12 weeks. 2 easy runs a week keep your engine.'],
  ['balanced', 'Both', 'Both progress. Hard runs stay 48 h from leg day, 80% of run time easy.'],
  ['run', 'Running', 'Your runs first. 2 lifts a week keep your strength: same weights, fewer sets.'],
]

// The web preview (VITE_DEMO=1): a one-tap demo history when nothing is measured yet, so the page can be tested
const DEMO = import.meta.env.VITE_DEMO === '1'

export default function Progress() {
  useScreen('dashboard')
  const { s, d } = useStore()
  const p = s.profile!
  const today = iso(todayLocal())
  const cw = currentWeek(p)
  const lu = loadUnitOf(p), du = distUnitOf(p)
  const metrics = s.metrics ?? defaultMetrics(p)
  const setMetrics = (m: TrackedMetric[]) => d({ t: 'metrics', m })
  const [sheet, setSheet] = useState<null | 'edit' | 'guide' | 'rev' | 'add'>(null)
  const [logFor, setLogFor] = useState<TrackedMetric | null>(null)
  const [perf, setPerf] = useState(false)
  const [dateFor, setDateFor] = useState<ReturnType<typeof pendingRace>>(null)
  const [toast, setToast] = useState<string | null>(null)
  const views = useMemo(() => goalMetrics(metrics, p).map((m) => goalView(m, s, metrics, p, today)), [metrics, s, p, today])
  const inter = useMemo(() => interference(views, s.logs, p, today), [views, s.logs, p, today])
  const reviews = pastReviews(s, cw)
  const cd = countdown(p)
  const pend = pendingRace(p)
  const hyb = p.mode === 'hybrid'
  const fv = (m: TrackedMetric, v: number) => fmtValue(m, v, lu, du)
  const fd = (m: TrackedMetric, x: number) => fmtDelta(m, x, lu, du)
  const focusIds = (p.focus ?? []).map((f) => f.metricId)
  const trainMore = (m: TrackedMetric) => {
    const f = focusOf(m, metrics, p)
    if (!f) return
    if (!s.metrics) setMetrics(metrics)
    d({ t: 'patch', p: { focus: [...(p.focus ?? []).filter((x) => x.metricId !== m.id), f].slice(-FOCUS_MAX) } })
    haptic.win(); setToast('✓ Added to your plan')
  }
  const setPriority = (k: Priority) => { d({ t: 'patch', p: { priority: k } }); haptic.win(); setToast('✓ Plan updated') }

  return (
    <>
    {/* The explorer is a full screen of its own: outside .fz, whose Fuel styles would restyle its rows and chips */}
    {perf && <Performance onClose={() => setPerf(false)} />}
    <div className="screen dash fz ph-no-capture">
      <div className="top">
        <h1 className="ttl">Progress <em>week {blockWeek(p, cw) + 1}/{blockLen(p, cw)}</em></h1>
        <div className="tops">
          <button className="guideB pgi" onClick={() => { haptic.tap(); setSheet('guide') }} aria-label="Progress guide"><i>i</i></button>
          <button className="editB" onClick={() => { haptic.tap(); setSheet('edit') }}>Edit</button>
        </div>
      </div>
      {DEMO && (views.every((g) => g.learning) || s.logs.length < 8) && (
        <button className="pg-demo" onClick={() => { d({ t: 'replace', s: buildDemo(p) }); haptic.win(); setToast(`✓ ${DEMO_WEEKS} weeks of demo training loaded`) }}>
          <b>Preview: load {DEMO_WEEKS} weeks of demo training</b><i>›</i>
        </button>
      )}
      {cd?.anchor.kind === 'race' && <div className="pg-cd"><RaceTile p={p} cd={cd} logs={s.logs} /></div>}
      {pend && <div className="pg-cd"><PendingRace p={p} kind={pend} onAdd={() => { haptic.hit(); setDateFor(pend) }} /></div>}

      <Goals views={views} fv={fv} fd={fd} hyb={hyb} priority={p.priority ?? 'balanced'} onPriority={setPriority}
        focusIds={focusIds} onTrain={trainMore} onLog={(m) => setLogFor(m)} interStuck={inter?.lift.m.id ?? null} />
      {inter && <Interference g={inter.lift} other={inter.other} hard={inter.hard} fd={fd} priority={p.priority ?? 'balanced'} onChoose={setPriority} />}
      {hyb && <EasyRuns s={s} today={today} />}
      <Recovery s={s} cw={cw} today={today} />

      {(s.logs.length > 0 || reviews.length > 0) && (
        <div className="pg-links">
          {s.logs.length > 0 && <button onClick={() => { haptic.tap(); setPerf(true) }}><span>📈</span><b>Performance explorer</b><i>›</i></button>}
          {reviews.length > 0 && <button onClick={() => { haptic.tap(); setSheet('rev') }}><span>📝</span><b>Weekly reviews</b><em>last: {VERDICT_LABEL[reviews[0].verdict].toLowerCase()}</em><i>›</i></button>}
        </div>
      )}

      <Sheet open={sheet === 'edit'} onClose={() => setSheet(null)} name="sheet_goals_edit">
        {sheet === 'edit' && <div className="fz"><EditGoals metrics={metrics} views={views} fv={fv} onSave={setMetrics} onMore={() => setSheet('add')} onDone={() => setSheet(null)} /></div>}
      </Sheet>
      <Sheet open={sheet === 'add'} onClose={() => setSheet('edit')}>
        {sheet === 'add' && <AddMetric existing={metrics} onAdd={(m) => {
          const pts = pointsOf(m, s, metrics), v = pts.length ? pts[pts.length - 1].value : null
          setMetrics([...metrics, v != null ? { ...m, goal: autoGoal(m, v) } : m]); haptic.win(); setSheet('edit')
        }} />}
      </Sheet>
      <Sheet open={sheet === 'guide'} onClose={() => setSheet(null)} name="sheet_progress_guide">{sheet === 'guide' && <div className="fz"><Guide /></div>}</Sheet>
      <Sheet open={sheet === 'rev'} onClose={() => setSheet(null)}>
        <WeekReviews reviews={reviews} />
      </Sheet>
      <Sheet open={!!logFor} onClose={() => setLogFor(null)}>
        {logFor && <LogResult m={logFor} onSave={(v, updatePaces) => {
          d({ t: 'entry', e: newEntry(logFor.id, today, v) })
          if (!s.metrics) setMetrics(metrics)
          if (updatePaces && logFor.distanceKm) d({ t: 'patch', p: { fiveK: fiveKFrom(v, logFor.distanceKm) } })
          haptic.win(); setLogFor(null)
        }} />}
      </Sheet>
      <Sheet open={!!dateFor} onClose={() => setDateFor(null)}>
        {dateFor && <RaceDateSheet p={p} kind={dateFor} cw={cw} onSave={(date, lead) => {
          const change = { race: { kind: dateFor, date }, plannedRace: undefined, ...lead }
          // "It's my main goal" changes the priority: the goal-change flow (engine/retarget.ts) ramps it in, as in Profile
          if (lead.priority) { const r = retarget({ profile: p, logs: s.logs }, change); d({ t: 'patch', p: r.patch }); if (r.resetWeek) d({ t: 'week', w: cw, ov: { assign: {}, note: '', seen: true } }) }
          else d({ t: 'patch', p: change })
          haptic.win(); setDateFor(null)
        }} />}
      </Sheet>
      {toast && <Toast msg={toast} onDone={() => setToast(null)} />}
    </div>
    </>
  )
}

// ---------------------------------------------------------------- Your goals
type Fmt = (m: TrackedMetric, v: number) => string
function Goals({ views, fv, fd, hyb, priority, onPriority, focusIds, onTrain, onLog, interStuck }: { views: GoalView[]; fv: Fmt; fd: Fmt; hyb: boolean; priority: Priority; onPriority: (k: Priority) => void; focusIds: string[]; onTrain: (m: TrackedMetric) => void; onLog: (m: TrackedMetric) => void; interStuck: string | null }) {
  const [open, setOpen] = useState<string | null>(null)
  const [focusOpen, setFocusOpen] = useState(false)
  const live = views.filter((g) => !g.learning), ok = live.filter((g) => !g.stuck).length
  const learn = !live.length
  const early = live.length > 0 && live.every((g) => g.blocks.length <= 1)
  const title = learn ? 'Learning you' : ok === live.length ? (early ? 'Off to a good start' : 'All on course') : `${ok} of ${live.length} on course`
  const F = FOCUS.find((x) => x[0] === priority) ?? FOCUS[1]
  return (
    <section className={`card vd vd-${learn ? 'wait' : ok === live.length ? 'good' : 'warn'}`} aria-label="Your goals">
      <div className="row"><span className="eyebrow">Your goals</span>
        {hyb && !learn && <button className="focusB" onClick={() => setFocusOpen(!focusOpen)}>Focus: <b>{F[1]}</b> <i>{focusOpen ? '⌃' : '⌄'}</i></button>}</div>
      <div className="vd-t">{title}</div>
      {hyb && !learn && (
        <div className={`pg-d${focusOpen ? ' open' : ''}`}><div>
          <p className="vd-l" style={{ margin: '0 0 8px' }}>What matters most for the next weeks?</p>
          <div className="ch">{FOCUS.map(([k, t, dd]) => <button key={k} className={priority === k ? 'on' : ''} onClick={() => { setFocusOpen(false); if (k !== priority) onPriority(k) }}><i /><span><b>{t}</b><small>{dd}</small></span></button>)}</div>
        </div></div>
      )}
      {views.map((g) => <GoalRow key={g.m.id} g={g} fv={fv} fd={fd} open={open === g.m.id} onOpen={() => { haptic.tap(); setOpen(open === g.m.id ? null : g.m.id) }}
        focused={focusIds.includes(g.m.id)} onTrain={() => onTrain(g.m)} onLog={() => onLog(g.m)} inter={interStuck === g.m.id} />)}
    </section>
  )
}

function GoalRow({ g, fv, fd, open, onOpen, focused, onTrain, onLog, inter }: { g: GoalView; fv: Fmt; fd: Fmt; open: boolean; onOpen: () => void; focused: boolean; onTrain: () => void; onLog: () => void; inter: boolean }) {
  const m = g.m, time = m.kind === 'race'
  if (g.learning) {
    return (
      <div className="pg"><div className="pg-h"><b>{m.label}</b><span className="pill p-go">Learning</span></div>
        <div className="learn"><span className="dots">{[0, 1].map((i) => <b key={i} className={i < 2 - g.need ? 'on' : ''} />)}</span>
          <span>{time ? `First estimate after ${g.need} more run${g.need > 1 ? 's' : ''} of ${Math.max(3, (m.distanceKm ?? 6) / 2)} km or more` : `First estimate after ${g.need} more session${g.need > 1 ? 's' : ''}`}</span></div>
        {time && <button className="link" onClick={onLog}><span>Log a race result</span></button>}
      </div>
    )
  }
  const pct = Math.max(3, Math.min(97, g.progress * 100))
  const early = g.blocks.length <= 1
  const why = whyOf(g, fv, inter)
  const eta = g.reached ? <b>Goal reached 🎉</b>
    : g.stuck ? <span className="lo">Flat for {g.flatWeeks} weeks · see why</span>
    : <><b>{fd(m, g.gainBlock)}</b> {early ? 'so far' : 'this block'}{g.eta ? <> · goal around <b>{fmtD(g.eta)}</b></> : null}</>
  return (
    <>
      <button className={`pg${g.stuck ? ' warn' : ''}${open ? ' open' : ''}`} onClick={onOpen}>
        <div className="pg-h"><b>{m.label}</b>{early && <span className="tag t-learn">Early read</span>}</div>
        <div className="g-tr"><span className="g-fill" style={{ width: `${pct}%` }} /><span className="g-dot" style={{ left: `${pct}%` }} /></div>
        <div className="g-l"><span><b>{fv(m, g.v)}</b> {time ? 'today' : 'max today'}</span><span>🏁 {fv(m, g.goal)}</span></div>
        <div className="pg-e"><span>{eta}</span><i>›</i></div>
      </button>
      <div className={`pg-d${open ? ' open' : ''}`}><div>
        {open && <Chart g={g} fv={fv} fd={fd} />}
        {why && <div className="why">{why}</div>}
        {g.stuck && !inter && (focused
          ? <div className="do" style={{ marginTop: 8 }}><span className="do-i">✓</span><div><b>Trained more in your plan</b><span>More sets on it each week until it moves again.</span></div></div>
          : <div className="do do-warn"><span className="do-i">→</span><div><b>Train it more</b><span>More sets on it each week. Your plan does the rest.</span></div><button className="btn1" onClick={onTrain}>Add</button></div>)}
        {time && <button className="link" onClick={onLog}><span>Log a race result</span></button>}
      </div></div>
    </>
  )
}

/** A line only when it says something to act on: the 48 h clash, a plateau, a goal reached. How a value is computed stays out. */
function whyOf(g: GoalView, fv: Fmt, inter: boolean): string | null {
  const m = g.m
  if (inter) return 'Your sets feel harder when a hard run came less than 48 h before. See Running and strength below.'
  if (g.stuck) return `Your best is ${fv(m, g.v)}, set ${g.flatWeeks} weeks ago. Your recent sessions have not beaten it.`
  if (g.reached) return 'Goal reached. Tap Edit to set the next one.'
  return null
}

/** The weekly values, one shaded column per block, the goal line, and what each block brought. */
function Chart({ g, fv, fd }: { g: GoalView; fv: Fmt; fd: Fmt }) {
  const pts = g.weekly
  if (pts.length < 2) return null
  const m = g.m, dn = goodOf(m, 1) < 0
  const all = pts.map((x) => x.value).concat(g.goal)
  const pad = (Math.max(...all) - Math.min(...all)) * 0.12 || 1
  const lo = Math.min(...all) - pad * (dn ? 2.6 : 1), hi = Math.max(...all) + pad
  const W = 360, H = 150, n = pts.length
  const x = (i: number) => 4 + (i * (W - 8)) / (n - 1)
  const y = (v: number) => 6 + ((hi - v) / (hi - lo)) * (H - 12)
  const yp = (v: number) => `${Math.max(14, Math.min(86, (y(v) / H) * 100)).toFixed(1)}%`
  const cols: { x0: number; x1: number; i: number }[] = []
  pts.forEach((pt, i) => { const last = cols[cols.length - 1]; if (!last || pts[i - 1].b !== pt.b) cols.push({ x0: i ? (x(i - 1) + x(i)) / 2 : 0, x1: W, i: cols.length }); if (last && pts[i - 1].b !== pt.b) last.x1 = (x(i - 1) + x(i)) / 2 })
  const line = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v.value).toFixed(1)}`).join('')
  const col = (dd: number) => (goodOf(m, dd) > 0 ? 'var(--lime)' : goodOf(m, dd) < 0 ? 'var(--amber)' : 'var(--ink2)')
  return (
    <div className="bk"><div className="bk-fig">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        {cols.map((c) => <rect key={c.i} x={c.x0} y={0} width={c.x1 - c.x0} height={H} fill={c.i % 2 ? 'rgba(255,255,255,.025)' : 'rgba(255,255,255,.055)'} />)}
        <line x1={0} x2={W} y1={y(g.goal)} y2={y(g.goal)} stroke="rgba(255,255,255,.25)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        <path className="draw" pathLength={1} d={line} fill="none" stroke={g.stuck ? 'var(--amber)' : 'var(--lime)'} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="bk-goal" style={{ top: yp(g.goal) }}>🏁 {fv(m, g.goal)}</span>
      <span className={`bk-v${dn ? ' dn' : ''}`} style={{ top: yp(pts[n - 1].value) }}>{fv(m, pts[n - 1].value)}</span>
    </div>
    <div className="bk-row" style={{ gridTemplateColumns: `repeat(${g.blocks.length}, 1fr)` }}>
      {g.blocks.map((b, i) => <div key={b.name} className={b.now ? 'now' : ''} style={{ animationDelay: `${200 + i * 110}ms` }}><span>{b.name}</span><b style={{ color: col(b.d) }}>{fd(m, b.d)}</b></div>)}
    </div></div>
  )
}

// ---------------------------------------------------------------- Running and strength
const CH: [Priority, string, string][] = [
  ['balanced', 'Space them out', 'Recommended. Hard runs 48 h from leg day, 80% of run time easy.'],
  ['run', 'Focus on running', 'Your runs first. Your lift is held: same weights, fewer sets.'],
  ['strength', 'Focus on strength', 'Your lifts first for 8 to 12 weeks. 2 easy runs a week keep your engine.'],
]
function Interference({ g, other, hard, fd, priority, onChoose }: { g: GoalView; other: GoalView | null; hard: number; fd: Fmt; priority: Priority; onChoose: (k: Priority) => void }) {
  const [pick, setPick] = useState<Priority>(priority)
  return (
    <section className="card vd vd-warn" aria-label="Running and strength">
      <span className="eyebrow">Running and strength</span>
      <div className="vd-t">Your {g.m.label.toLowerCase()} stalls after hard runs</div>
      <div className="ev">
        <div className="a"><span>{g.m.label}</span><b>Flat {g.flatWeeks} wks</b></div>
        {other && <div className="l"><span>{other.m.label}</span><b>{fd(other.m, other.gainBlock)}</b></div>}
        <div className="c"><span>Hard runs</span><b>{hard} in 48 h</b></div>
      </div>
      <p className="vd-l" style={{ margin: '-4px 0 12px' }}>Cause: hard runs less than 48 h before leg day, {hard} times in 4 weeks.</p>
      <div className="ch">{CH.map(([k, t, dd]) => <button key={k} className={pick === k ? 'on' : ''} onClick={() => setPick(k)}><i /><span><b>{t}</b><small>{dd}</small></span></button>)}</div>
      <button className="full2" onClick={() => onChoose(pick)}>Apply</button>
    </section>
  )
}

// ---------------------------------------------------------------- Easy runs
const RUN_L = { E: 'Easy', H: 'Hard, as planned', F: 'Too fast for easy' }
function EasyRuns({ s, today }: { s: ReturnType<typeof useStore>['s']; today: string }) {
  const p = s.profile!
  const du = distUnitOf(p)
  const e = easyView(s, p, today)
  const [open, setOpen] = useState(false)
  if (e.learning) {
    return (
      <section className="card vd vd-wait" aria-label="Easy runs">
        <span className="eyebrow">Easy runs</span><div className="eng-m"><b className="sm">Learning your easy pace</b></div>
        <div className="learn"><span className="dots">{[0, 1, 2].map((i) => <b key={i} className={i < 3 - e.need ? 'on' : ''} />)}</span><span>First read after {e.need} more easy run{e.need > 1 ? 's' : ''}</span></div>
      </section>
    )
  }
  const ok = e.easy >= Math.min(4, e.runs.length - 1)
  const m: TrackedMetric = { id: 'z2', kind: 'z2pace', label: 'Easy pace' }
  const g: GoalView = { m, learning: false, need: 0, v: e.pace!, start: e.pace!, goal: e.pace!, auto: true, gainBlock: e.gainBlock, blocks: [], weekly: e.weekly, rate: 0, eta: null, reached: false, flatWeeks: 0, stuck: e.flat, progress: 0 }
  return (
    <section className={`card vd vd-${ok ? 'good' : 'warn'}`} aria-label="Easy runs">
      <button className={`eng${open ? ' open' : ''}`} onClick={() => { haptic.tap(); setOpen(!open) }}>
        <div className="row"><span className="eyebrow">Easy runs</span><i>›</i></div>
        <div className="eng-m"><b>{fmtPaceU(e.pace!, du)}</b>{e.hr && <span>at {e.hr} bpm</span>}
          {e.flat ? <em style={{ color: 'var(--ink2)' }}>Flat 4 weeks</em> : <em style={{ color: e.gainBlock <= 0 ? 'var(--lime)' : 'var(--amber)' }}>{fmtDelta(m, e.gainBlock, 'kg', du)} this block</em>}</div>
        <div className="eng-r"><span className="rd">{e.runs.map((r, i) => <i key={i} className={r} style={{ animationDelay: `${i * 70}ms` }} />)}</span>
          <span style={{ color: ok ? 'var(--ink2)' : 'var(--amber)' }}><b>{e.easy} of {e.runs.length}</b> runs easy · target 4 of 5{ok && <span style={{ color: 'var(--lime)' }}> ✓</span>}</span></div>
      </button>
      {!ok && <p className="vd-l" style={{ margin: '12px 0 0' }}>{e.runs.filter((r) => r === 'F').length} easy runs too fast. Medium runs make you gain less: slow down to talking pace.</p>}
      <div className={`pg-d${open ? ' open' : ''}`}><div>
        {open && e.weekly.length >= 2 && <Chart g={{ ...g, goal: Math.min(...e.weekly.map((x) => x.value)) }} fv={(_, v) => fmtPaceU(v, du)} fd={(_, v) => fmtDelta(m, v, 'kg', du)} />}
        <div className="leg">{(['E', 'H', 'F'] as const).filter((k) => e.runs.includes(k)).map((k) => <span key={k} style={{ ['--c' as string]: `var(--${k === 'E' ? 'lime' : k === 'H' ? 'cyan' : 'amber'})` }}>{RUN_L[k]}</span>)}</div>
        <div className="why">{e.flat ? 'Your base is built. Speed work now moves your race times.' : 'A bigger engine: your race times follow, and you recover faster between sets.'}
          {e.zone && <small>Easy zone {e.zone.lo} to {e.zone.hi} bpm</small>}</div>
      </div></div>
    </section>
  )
}

// ---------------------------------------------------------------- Recovery
function Recovery({ s, cw, today }: { s: ReturnType<typeof useStore>['s']; cw: number; today: string }) {
  const p = s.profile!
  const r = recoveryView(s, p, cw, today)
  const [open, setOpen] = useState(false)
  const W = 360, H = 92, x = (i: number) => 4 + (i * (W - 8)) / 27, y = (v: number) => 4 + ((4 - v) / 4) * (H - 8)
  // the 10-day signal count, smoothed over 3 days so one log does not jump the line
  const L = r.line.map((v, i) => (r.line[Math.max(0, i - 1)] + v + r.line[Math.min(27, i + 1)]) / 3)
  const warn = r.state === 'building'
  if (r.state === 'calm' && !open) {
    const sp = L.map((v, i) => `${i ? 'L' : 'M'}${((i * 80) / 27).toFixed(1)} ${(26 - (v / 4) * 24).toFixed(1)}`).join('')
    return (
      <section className="card vd vd-good rec-mini" aria-label="Recovery">
        <button className="rm" onClick={() => setOpen(true)}><span className="rm-i">✓</span><span className="rm-t"><span className="eyebrow">Recovery</span><b>No fatigue</b><small>Your plan carries on</small></span>
          <svg viewBox="0 0 80 28" width="80" height="28"><path d={sp} fill="none" stroke="var(--lime)" strokeWidth="2" strokeLinecap="round" /></svg><i>›</i></button>
      </section>
    )
  }
  const title = r.state === 'learning' ? 'Learning your normal' : r.state === 'easy' ? 'Easy week on' : warn ? 'Fatigue building' : 'No fatigue'
  const maxLoad = Math.max(60, ...r.load.map((l) => l.s + l.r))
  const line = L.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  const monday = iso(addDays(parseIso(today), ((8 - parseIso(today).getDay()) % 7) || 7))
  return (
    <section className={`card vd vd-${r.state === 'learning' ? 'wait' : warn ? 'warn' : 'good'}`} aria-label="Recovery">
      {r.state === 'calm' && <button className="link rm-x" onClick={() => setOpen(false)}><span>Hide</span> <i style={{ transform: 'rotate(180deg)' }}>⌄</i></button>}
      <span className="eyebrow">Recovery</span><div className="vd-t">{title}</div>
      {r.state !== 'learning' && <>
        <div className="fat"><svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          <rect x="0" y={y(4)} width="100%" height={y(2.5) - y(4)} fill="rgba(255,197,107,.07)" /><rect x="0" y={y(1)} width="100%" height={y(0) - y(1)} fill="rgba(224,251,172,.05)" />
          {r.load.map((l, i) => { const t = l.s + l.r, h = (t / maxLoad) * 30; return t ? <rect key={i} x={x(i) - 3} y={H - h} width="6" height={h} rx="2" fill={l.r > l.s ? 'rgba(36,199,214,.35)' : 'rgba(224,251,172,.22)'} /> : null })}
          <path d={line} fill="none" stroke={warn ? 'var(--amber)' : 'var(--lime)'} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {r.tired.map((t, i) => t ? <circle key={i} cx={x(i)} cy={y(L[i])} r="4" fill="var(--amber)" stroke="var(--card)" strokeWidth="2" /> : null)}
        </svg><div className="fat-z"><span>Tired</span><span>Normal</span><span>Rested</span></div></div>
        <div className="strip-l"><span>4 weeks ago</span><span>Today</span></div>
        {r.tired.some(Boolean) && <div className="leg"><span style={{ ['--c' as string]: 'var(--amber)' }}>Tired or sore check-in</span></div>}
      </>}
      {r.state === 'learning' && <p className="vd-l">Your normal shows after your first 4 sessions.</p>}
      {r.state === 'easy' && <p className="vd-l">{r.early ? `Brought forward: ${r.early.toLowerCase()}. ` : ''}Half the sets, {r.early ? 'loads at 80%' : 'same weights'}{p.mode === 'hybrid' ? ', shorter runs' : ''}. Rested by {fmtD(monday)}, then your plan picks up.</p>}
      {warn && <>
        <div className="sig">{r.reasons.map((t) => <div key={t}><span>•</span>{t[0].toUpperCase() + t.slice(1)} in 10 days</div>)}</div>
        <div className="do do-warn"><span className="do-i">→</span><div><b>{r.due ? 'Your easy week starts early' : r.days < 2 ? '1 more signal on another day and your easy week starts early' : '1 more signal and your easy week starts early'}</b><span>Nothing to do. Your plan handles it.</span></div></div>
      </>}
    </section>
  )
}

// ---------------------------------------------------------------- Edit
function EditGoals({ metrics, views, fv, onSave, onMore, onDone }: { metrics: TrackedMetric[]; views: GoalView[]; fv: Fmt; onSave: (m: TrackedMetric[]) => void; onMore: () => void; onDone: () => void }) {
  const { s } = useStore()
  const p = s.profile!
  const shown = views.map((g) => g.m)
  const [goalOf, setGoalOf] = useState<string | null>(null)
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number; h: number } | null>(null)
  const others = metrics.filter((m) => !shown.includes(m))
  const save = (order: TrackedMetric[]) => onSave([...order, ...others])
  const remove = (id: string) => { if (shown.length > 1) save(shown.filter((m) => m.id !== id)); haptic.pick() }
  const setGoal = (m: TrackedMetric, goal: number) => save(shown.map((x) => (x.id === m.id ? { ...x, goal } : x)))
  // Candidates: lifts already logged, then race distances, not shown yet
  const lifts = loggedExercises(s.logs).map((x) => byId(x.exId)).filter((e) => !!e && e.loadType === 'weight' && !metrics.some((m) => m.kind === 'lift' && m.exId === e.id)).slice(0, 4)
  const races = RACES.filter((r) => r.km <= 21.1 && !metrics.some((m) => m.kind === 'race' && m.distanceKm === r.km))
  const add = (m: TrackedMetric) => {
    const pts = pointsOf(m, s, metrics), v = pts.length ? Math.max(...pts.slice(-3).map((x) => x.value)) : null
    const vv = m.kind === 'race' && pts.length ? Math.min(...pts.slice(-6).map((x) => x.value)) : v
    save([...shown, vv != null ? { ...m, goal: autoGoal(m, vv) } : m]); haptic.win()
  }
  const startDrag = (i: number, e: React.PointerEvent) => {
    e.preventDefault()
    const row = e.currentTarget.closest('.er') as HTMLElement, h = row.offsetHeight, y0 = e.clientY
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => { const dy = ev.clientY - y0; setDrag({ from: i, to: Math.max(0, Math.min(shown.length - 1, i + Math.round(dy / h))), dy, h }) }
    const end = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end)
      setDrag((dd) => { if (dd && dd.to !== dd.from) { const o = [...shown]; const [x] = o.splice(dd.from, 1); o.splice(dd.to, 0, x); save(o); haptic.pick() } return null })
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end)
  }
  const shift = (i: number) => {
    if (!drag || i === drag.from) return 0
    const h = drag.h
    return drag.from < drag.to && i > drag.from && i <= drag.to ? -h : drag.from > drag.to && i < drag.from && i >= drag.to ? h : 0
  }
  const step = (m: TrackedMetric) => (m.kind === 'race' ? 5 : m.kind === 'lift' || m.kind === 'total' ? 2.5 : 1)
  return (
    <div>
      <h3 className="fz-h3">Your <em>goals</em></h3>
      <div className={drag ? 'elist dragging' : 'elist'}>
        {shown.map((m, i) => {
          const g = views.find((x) => x.m.id === m.id)!, goal = m.goal ?? (g.learning ? null : g.goal)
          return (
            <div key={m.id}>
              <div className={`er drag${drag?.from === i ? ' lift' : ''}`} style={{ transform: drag?.from === i ? `translateY(${drag.dy}px)` : shift(i) ? `translateY(${shift(i)}px)` : undefined }}>
                <span className="grip" aria-label={`Drag to reorder ${m.label}`} onPointerDown={(e) => startDrag(i, e)}><i /><i /><i /></span>
                <span>{m.label}</span>
                <button className="eg" onClick={() => setGoalOf(goalOf === m.id ? null : m.id)}>{goal != null ? `🏁 ${fv(m, goal)}` : '🏁 later'}</button>
                <button className="x" onClick={() => remove(m.id)} aria-label={`Remove ${m.label}`} disabled={shown.length <= 1}>−</button>
              </div>
              {goalOf === m.id && goal != null && (
                <div className="estep">
                  <button aria-label="Lower goal" onClick={() => setGoal(m, Math.round((goal - step(m)) * 10) / 10)}>−</button>
                  <b>🏁 {fv(m, goal)}</b>
                  <button aria-label="Raise goal" onClick={() => setGoal(m, Math.round((goal + step(m)) * 10) / 10)}>+</button>
                </div>
              )}
            </div>
          )
        })}
      </div>
      {(lifts.length > 0 || races.length > 0) && <div className="grp">Add a goal</div>}
      {lifts.map((e) => { const m = newMetric({ kind: 'lift', label: e!.name, exId: e!.id, measure: 'e1rm' }); return <div key={e!.id} className="er"><span>{e!.name}</span><button className="p" onClick={() => add(m)} aria-label={`Add ${e!.name}`}>+</button></div> })}
      {p.mode === 'hybrid' && races.map((r) => { const m = newMetric({ kind: 'race', label: `${r.label} time`, distanceKm: r.km }); return <div key={r.km} className="er"><span>{r.label} time</span><button className="p" onClick={() => add(m)} aria-label={`Add ${r.label}`}>+</button></div> })}
      <button className="link" onClick={onMore}><span>Another lift, total or measure</span></button>
      <button className="full2" style={{ marginTop: 16 }} onClick={onDone}>Done</button>
    </div>
  )
}

// ---------------------------------------------------------------- Guide
const PG_GUIDE: [string, string, string, string, string][] = [
  ['max', '🏋️', 'Your max, without testing it', 'Every hard set gives an estimated max: the load (with your body weight on pull-ups and dips) and the reps. Your best of the last 3 weeks is your max today.', 'Epley 1985; Helms 2016'],
  ['run', '🏃', 'Your race times, without racing', 'Your race results count first. Between races, each run of half the distance or more gives an estimate, scaled to the race distance.', 'Riegel 1981; Daniels, Running Formula'],
  ['easy', '🫁', 'Easy runs', 'Easy means you can talk in full sentences. Keep 80% of your run time easy: in the studies, runners with more medium-pace runs gained less. Faster at the same heart rate means a bigger engine.', 'Seiler 2006; Esteve-Lanao 2007; Stöggl and Sperlich 2014'],
  ['fat', '🔋', 'Fatigue', 'Lifting sessions at effort 9.5 or more, easy runs that felt hard, intervals at max effort, tired or sore mornings. One alone is noise. 3 in 10 days bring your easy week forward, on their own.', 'Foster 2001; Saw 2016'],
  ['int', '⚖️', 'Running and strength', 'Running does not cost you muscle or max strength in 43 studies. Power suffers most. The cost grows with running volume and with hard runs close to leg day. So: 48 h between hard legs and hard runs, 80% of run time easy, 1 priority per block.', 'Schumann 2022; Wilson 2012; Robineau 2016'],
  ['goal', '🏁', 'Your goals', 'Each goal starts 8% above your lift max, or 5% under your race time. Tap Edit to change it, reorder your goals or add others. The date is where your pace of the last 6 weeks lands.', 'Coaching practice'],
]
function Guide() {
  const [open, setOpen] = useState<string | null>('max')
  return (
    <div>
      <h3 className="fz-h3">Progress <em>guide</em></h3>
      {PG_GUIDE.map(([k, ic, t, b, src]) => (
        <div key={k} className={`gs${open === k ? ' open' : ''}`}>
          <button className="gs-h" onClick={() => setOpen(open === k ? null : k)}><i>{ic}</i><span><b>{t}</b></span><em>⌄</em></button>
          <div className="gs-b"><div><p className="iyou" style={{ marginTop: 0 }}>{b}</p><p className="isrc">Source: {src}</p></div></div>
        </div>
      ))}
    </div>
  )
}

