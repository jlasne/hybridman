// Dashboard (v1.7, spec 6 and 14, design 5.3, 7.4, 7.5; v1.8 declutter): the competition countdown, the target, her
// numbers as tiles (sessions, time, streak, best lifts, 5 km, distance), consistency, then the explorer, the weekly
// reviews and her metrics. Every number comes from her logs, her plan or her own answers. A tile with no number yet
// stays hidden (streak and consistency until week 1 ends, the time trained until the first log); the block week lives
// on Program. Starred metrics are full cards, the others one row each. One lime element at most: "Add your HYROX date" when a competition has no date yet, else the daily fuel card's
// health question or check-in button (ui/FuelCard.tsx, under the countdown and the target).
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Icon, Qty, Sheet, Stepper, Why, haptic, type IconName } from '../ui/kit'
import { UnitChip } from '../ui/UnitChip'
import { EXERCISES, byId } from '../data/exercises'
import { history, knownMax } from '../engine/progress'
import { addDays, dateOf, fmtClock, fmtDay, fmtDur, fmtShort, iso, parseIso, todayLocal, weekIndexOf } from '../engine/dates'
import { planFor, program, sessionsFor, targetLift, targetWeek, weekFocus, weekPlan } from '../engine/plan'
import { RACES, best, better, defaultMetrics, fiveKFrom, fmtDelta, fmtValue, isAuto, newEntry, newMetric, parseTime, raceLabel, series, unitOf } from '../engine/metrics'
import { RACE_FAMILY, RACE_LABEL, RACE_TRAINS, TARGET_LABEL, daysBetween } from '../engine/coach'
import { SAME, countdown, pendingRace, targetEffect, type Anchor, type Countdown } from '../engine/target'
import { mainLifts, upcomingSessions } from '../engine/guide'
import { distanceBests, liftSeries, loggedExercises } from '../engine/perf'
import type { AppState, Log, PlannedSession, Profile, RaceKind, RunLog, TrackedMetric } from '../engine/types'
import { FOCUS_MAX, focusEffect, focusOf, guessExercise } from '../engine/focus'
import Performance from './Performance'
import { pastReviews, VERDICT_LABEL } from '../engine/review'
import { WeekReviewCard } from '../ui/WeekReviewCard'
import { FuelCard } from '../ui/FuelCard'
import Food from './Food'
import Weight from './Weight'
import { foodMode, weighGate } from '../engine/food'
import { fuelTarget } from '../engine/fuel'
import { barsHeader, weightSummary } from '../engine/weight'
import { ADDED_STEP_OF, LB_PER_KG, distFrom, distIn, distNum, distUnitOf, loadFrom, loadIn, loadNum, loadUnitOf, paceLabel, paceNum, unitsOf, type DistUnit, type LoadUnit } from '../engine/units'
import { currentWeek, useStore } from '../store'
import { useBack } from '../back'
import './dashboard.css'

/** The family glyph of a competition: a flag for hybrid races, the runner, the barbell (a grip for streetlifting), a medal. */
const raceIcon = (k: RaceKind): IconName => (RACE_FAMILY[k] === 'hybrid' ? 'flag' : RACE_FAMILY[k] === 'run' ? 'run' : RACE_FAMILY[k] === 'physique' ? 'physique' : k === 'streetlifting' ? 'fist' : 'lift')
/** A duration as a big number: "45" min under an hour, else "3h45" (engine/dates.ts fmtDur), rounded to 5 min. */
const durQty = (min: number): { v: ReactNode; u?: string } => (min < 60 ? { v: Math.round(min), u: 'min' } : { v: fmtDur(min, 5) })
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
/** Days, weeks or "Today" for a countdown number: days under 2 weeks, else weeks. */
const left = (days: number, unit: string): { v: ReactNode; u?: string } => (days === 0 ? { v: 'Today' } : days < 14 ? { v: days, u: `${days === 1 ? 'day' : 'days'}${unit}` } : { v: Math.floor(days / 7), u: `weeks${unit}` })

/** onProfile: opens Profile at "Your body" (App.tsx), for the calorie card's body numbers and goal. */
export default function Progress({ onProfile }: { onProfile: () => void }) {
  const { s, d } = useStore()
  const p = s.profile!
  const cw = currentWeek(p)
  const metrics = s.metrics ?? defaultMetrics(p)
  const setMetrics = (m: TrackedMetric[]) => d({ t: 'metrics', m })
  const [add, setAdd] = useState(false)
  const [logFor, setLogFor] = useState<TrackedMetric | null>(null)
  const [open, setOpen] = useState<TrackedMetric | null>(null)
  const [star, setStar] = useState<TrackedMetric | null>(null)
  const [perf, setPerf] = useState(false)
  const [food, setFood] = useState(false) // v1.8: the food journal (screens/Food.tsx)
  const [weight, setWeight] = useState(false) // v1.8: the weekly weigh-ins (screens/Weight.tsx)
  const [rev, setRev] = useState(false)
  const [dateFor, setDateFor] = useState<RaceKind | null>(null)
  const reviews = pastReviews(s, cw)
  const focusIds = (p.focus ?? []).map((f) => f.metricId)
  const setFocus = (ids: string[], ms = metrics) => d({ t: 'patch', p: { focus: ids.flatMap((id) => { const m = ms.find((x) => x.id === id); const f = m && focusOf(m, ms, p); return f ? [f] : [] }).slice(0, FOCUS_MAX) } })
  const toggleStar = (m: TrackedMetric) => { haptic.pick(); if (focusIds.includes(m.id)) setFocus(focusIds.filter((x) => x !== m.id)); else setStar(m) }

  const cd = countdown(p)
  const pend = pendingRace(p)
  const plannedIn = (w: number) => weekPlan(p, w, s.weeks[w], s.logs).filter((x) => x.day != null).length || sessionsFor(planFor(p, w)).length
  const weekLogs = (w: number) => s.logs.filter((l) => l.week === w)
  const du = distUnitOf(p)
  const runKm = (w: number) => weekLogs(w).filter((l): l is RunLog => l.type === 'run').reduce((a, r) => a + r.distanceKm, 0)
  const weeks = Array.from({ length: 8 }, (_, k) => cw - 7 + k).filter((w) => w >= 0)
  const pct = (w: number) => Math.min(1, weekLogs(w).length / plannedIn(w))
  const past = weeks.filter((w) => w < cw)
  const consistency = past.length ? Math.round((past.reduce((a, w) => a + pct(w), 0) / past.length) * 100) : null
  const upcoming = useMemo(() => upcomingSessions(p, s.logs, s.weeks), [p, s.logs, s.weeks])

  return (
    <div className="screen dash ph-no-capture">
      <div className="top"><span className="display dash-title">Dashboard</span></div>
      <div className="dash-body stagger">
        {cd?.anchor.kind === 'race' && <RaceTile p={p} cd={cd} logs={s.logs} />}
        {pend && <PendingRace p={p} kind={pend} onAdd={() => { haptic.hit(); setDateFor(pend) }} />}
        {p.target && <TargetTile s={s} p={p} cw={cw} />}
        {/* The daily calorie and protein target (ui/FuelCard.tsx, engine/fuel.ts), under the countdown and the target.
            Its button takes the lime only when "Add the date" is not on screen. Body numbers stay on the phone. */}
        <FuelCard lime={!pend} onProfile={onProfile} onFood={() => setFood(true)} onWeight={() => setWeight(true)} />
        <WeightTile s={s} onOpen={() => { haptic.tap(); setWeight(true) }} />

        <span className="dash-h">Your stats</span>
        <StatTiles s={s} p={p} cw={cw} plannedIn={plannedIn} upcoming={upcoming} />

        {/* Consistency needs one finished week: before that it would only say when it fills */}
        {consistency != null && <div className="tile dash-cons">
          <div className="row between gap-12">
            <span className="tile-title">Consistency</span>
            <Qty v={consistency} u="%" size="s" />
          </div>
          <span className="tile-sub">Planned sessions done, last {plural(past.length, 'week')}</span>
          {weeks.some((w) => weekLogs(w).length > 0) && <>
            <div className="bars">
              {weeks.map((w) => {
                const n = weekLogs(w).length
                const planned = plannedIn(w)
                return (
                  <div key={w}>
                    <span className={`tiny ${n >= planned ? '' : 'dim'}`}>{n}</span>
                    <div className={`bar ${n >= planned ? 'full' : n ? 'part' : ''}`} style={{ height: `${Math.max(4, Math.min(1, n / planned) * 80)}%` }} />
                    <span className="tiny dim">{w === cw ? 'Now' : `W${w + 1}`}</span>
                  </div>
                )
              })}
            </div>
            {p.mode === 'hybrid' && weeks.some((w) => runKm(w) > 0) && (
              <div className="dash-runbars">
                <div className="row between"><span className="tile-title">Weekly running</span><span className="tile-sub">{du}</span></div>
                <div className="bars" style={{ height: 70 }}>
                  {weeks.map((w) => {
                    const km = runKm(w)
                    const max = Math.max(1, ...weeks.map(runKm))
                    return <div key={w}><span className="tiny" style={{ color: 'var(--cyan)' }}>{km ? distIn(km, du).toFixed(0) : ''}</span><div className="bar" style={{ height: `${Math.max(4, (km / max) * 80)}%`, background: km ? 'var(--cyan)' : undefined }} /><span className="tiny dim">{w === cw ? 'Now' : `W${w + 1}`}</span></div>
                  })}
                </div>
              </div>
            )}
          </>}
        </div>}

        {/* the explorer and the reviews show once there is something in them (stat tiles say when it fills) */}
        {(s.logs.length > 0 || reviews.length > 0) && <div className="tile-grid">
          {s.logs.length > 0 && <PerfTile s={s} wide={!reviews.length} onOpen={() => { haptic.tap(); setPerf(true) }} />}
          {reviews.length > 0 && (
            <button className="tile dash-link" onClick={() => { haptic.tap(); setRev(true) }}>
              <img className="avatar" src="/media/diogo-avatar.jpg" alt="" />
              <span className="tile-title">Weekly reviews</span>
              <span className="tile-sub">{plural(reviews.length, 'week')} · last {VERDICT_LABEL[reviews[0].verdict].toLowerCase()}</span>
            </button>
          )}
        </div>}

        <div className="dash-h-row">
          <span className="dash-h">Your metrics</span>
          <span className="tile-sub">Star up to {FOCUS_MAX} to train them more.</span>
        </div>
        {metrics.filter((m) => focusIds.includes(m.id)).map((m) => <MetricCard key={m.id} m={m} all={metrics} upcoming={upcoming} starred onStar={() => toggleStar(m)} onLog={() => setLogFor(m)} onOpen={() => setOpen(m)} />)}
        {metrics.some((m) => !focusIds.includes(m.id)) && (
          <div className="tile dash-mrows">
            {metrics.filter((m) => !focusIds.includes(m.id)).map((m) => <MetricRow key={m.id} m={m} all={metrics} upcoming={upcoming} onStar={() => toggleStar(m)} onLog={() => setLogFor(m)} onOpen={() => setOpen(m)} />)}
          </div>
        )}
        <button className="add-metric" onClick={() => { haptic.tap(); setAdd(true) }}><Icon n="plus" s={16} /> Add a metric</button>
      </div>

      {perf && <Performance onClose={() => setPerf(false)} />}
      {food && <Food onClose={() => setFood(false)} />}
      {weight && <Weight onClose={() => setWeight(false)} />}
      <Sheet open={!!dateFor} onClose={() => setDateFor(null)}>
        {dateFor && <RaceDateSheet p={p} kind={dateFor} cw={cw} onSave={(date) => {
          d({ t: 'patch', p: { race: { kind: dateFor, date }, plannedRace: undefined } })
          haptic.win(); setDateFor(null)
        }} />}
      </Sheet>
      <Sheet open={rev} onClose={() => setRev(false)}>
        <div className="stack gap-12">
          <span className="eyebrow">Diogo’s method, your numbers</span>
          <h3 className="display d-m">Your weekly reviews</h3>
          <div className="stack gap-12" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
            {reviews.map((r) => <WeekReviewCard key={r.week} r={r} compact />)}
          </div>
        </div>
      </Sheet>
      <Sheet open={add} onClose={() => setAdd(false)}>
        <AddMetric existing={metrics} onAdd={(m) => { setMetrics([...metrics, m]); setAdd(false); haptic.win() }} />
      </Sheet>
      <Sheet open={!!logFor} onClose={() => setLogFor(null)}>
        {logFor && <LogResult m={logFor} onSave={(v, updatePaces) => {
          d({ t: 'entry', e: newEntry(logFor.id, iso(todayLocal()), v) })
          if (!s.metrics) setMetrics(metrics)
          if (updatePaces && logFor.distanceKm) d({ t: 'patch', p: { fiveK: fiveKFrom(v, logFor.distanceKm) } })
          haptic.win(); setLogFor(null)
        }} />}
      </Sheet>
      <Sheet open={!!open} onClose={() => setOpen(null)}>
        {open && <MetricDetail m={open} all={metrics} onRemove={() => { const rest = metrics.filter((x) => x.id !== open.id && !(x.kind === 'total' && x.parts?.length === 1 && x.parts[0] === open.id)); setMetrics(rest); if (focusIds.includes(open.id)) setFocus(focusIds.filter((x) => x !== open.id), rest); setOpen(null) }} />}
      </Sheet>
      <Sheet open={!!star} onClose={() => setStar(null)}>
        {star && <FocusSheet m={star} all={metrics} full={focusIds.length >= FOCUS_MAX}
          onLink={(exId) => { const ms = metrics.map((x) => (x.id === star.id ? { ...x, linkEx: exId } : x)); setMetrics(ms); setStar(ms.find((x) => x.id === star.id)!) }}
          onConfirm={() => { setFocus([...focusIds, star.id]); haptic.win(); setStar(null) }} />}
      </Sheet>
    </div>
  )
}

// ---------------------------------------------------------------- Competition and target
/** The plan's Monday of week w, short: "Jan 4". */
const monday = (p: Profile, w: number) => fmtShort(dateOf(p.startDate, Math.max(0, w), 0))

/** What the date does to her plan, in 1 line with her dates. Meets and shows keep a countdown only. */
function raceLine(p: Profile, a: Extract<Anchor, { kind: 'race' }>, cd: Countdown, logs: Log[]): string {
  if (!a.trains) return SAME
  const w = cd.weekOf - 1
  if (cd.phase === 'build') {
    return (p.priority ?? 'balanced') === 'strength'
      ? `Strength first until the taper on ${monday(p, a.week - 1)}.`
      : `Race block from ${monday(p, a.week - 8)}, 8 weeks out. Taper from ${monday(p, a.week - 1)}.`
  }
  if (cd.phase === 'after') return weekFocus(p, w, logs).find((x) => x.startsWith('Week after')) ?? program(p, w, logs).line
  return program(p, w, logs).line
}

function RaceTile({ p, cd, logs }: { p: Profile; cd: Countdown; logs: Log[] }) {
  const a = cd.anchor as Extract<Anchor, { kind: 'race' }>
  const n = cd.days < 0 ? { v: -cd.days, u: cd.days === -1 ? 'day ago' : 'days ago' } : left(cd.days, '')
  const fill = `${Math.min(100, Math.round((cd.weekOf / cd.totalWeeks) * 100))}%`
  return (
    <div className="tile countdown dash-cd">
      <div className="cd-top">
        <div className="stack">
          <span className="cd-name">{a.label}</span>
          <span className="tile-sub">{fmtDay(a.date)}</span>
        </div>
        <span className="ico-circle sm"><Icon n={raceIcon(a.race)} s={18} /></span>
      </div>
      <Qty v={n.v} u={n.u} size="l" />
      <div className="cd-track" style={{ '--p': fill } as CSSProperties} />
      <Why>{cd.phaseLabel && cd.phase !== 'build' ? <><b className="dash-phase">{cd.phaseLabel}.</b> </> : null}{raceLine(p, a, cd, logs)}</Why>
    </div>
  )
}

/** "No date yet" in onboarding: the one next action on this screen. */
function PendingRace({ p, kind, onAdd }: { p: Profile; kind: RaceKind; onAdd: () => void }) {
  const trains = p.mode === 'hybrid' && RACE_TRAINS[kind]
  return (
    <div className="tile dash-pending">
      <div className="row gap-12">
        <span className="ico-circle"><Icon n={raceIcon(kind)} s={24} /></span>
        <span className="grow stack">
          <span className="tile-title">Add your {RACE_LABEL[kind]} date</span>
          <span className="tile-sub">{trains ? 'The 2 weeks before it get lighter.' : 'A countdown here. Your training stays the same.'}</span>
        </span>
      </div>
      <button className="btn lime" onClick={onAdd}>Add the date</button>
    </div>
  )
}

function RaceDateSheet({ p, kind, cw, onSave }: { p: Profile; kind: RaceKind; cw: number; onSave: (date: string) => void }) {
  const today = todayLocal()
  const min = iso(addDays(today, 1)), max = iso(addDays(today, 365))
  const [date, setDate] = useState('')
  const ok = !!date && date >= min && date <= max
  const away = ok ? Math.max(0, Math.floor(daysBetween(iso(today), date) / 7)) : 0
  const N = ok ? weekIndexOf(p.startDate, parseIso(date)) + 1 : 0 // the plan week of the race, 1-based
  const trains = p.mode === 'hybrid' && RACE_TRAINS[kind]
  const effect = !trains ? SAME : N - 1 <= cw + 1 ? 'Your plan gets lighter from this week.' : `Weeks ${N - 1} and ${N} get lighter.`
  return (
    <div className="stack gap-12">
      <span className="eyebrow">Competition</span>
      <h3 className="display d-m">Your {RACE_LABEL[kind]} date</h3>
      <input className="text-input" type="date" min={min} max={max} value={date} aria-label={`${RACE_LABEL[kind]} date`} onChange={(e) => setDate(e.target.value)} />
      {date && !ok && <p className="small" style={{ color: 'var(--red)' }}>Pick a date between tomorrow and {fmtDay(max)}.</p>}
      {ok && <p className="small muted"><b style={{ color: 'var(--ink)' }}>{away <= 1 ? (away === 0 ? 'This week.' : '1 week away.') : `${away} weeks away.`}</b> {effect}</p>}
      <button className="btn lime" disabled={!ok} onClick={() => onSave(date)}>Save the date</button>
    </div>
  )
}

/** The best estimated max on a lift: her logs first, else her starting number. kg and gain: whole numbers in her load
 *  unit (the field keeps its old name). */
function liftBest(s: AppState, p: Profile, exId: string): { kg: number; gain: number; since: string | null; n: number } | null {
  const u = (x: number) => (loadUnitOf(p) === 'lb' ? x * LB_PER_KG : x)
  const pts = liftSeries(s.logs, exId).filter((x) => x.e1rm > 0)
  if (pts.length) return { kg: Math.round(u(Math.max(...pts.map((x) => x.e1rm)))), gain: Math.round(u(pts[pts.length - 1].e1rm) - u(pts[0].e1rm)), since: pts[0].date, n: pts.length }
  const k = knownMax(p, exId)
  return k ? { kg: Math.round(u(k.orm)), gain: 0, since: null, n: 0 } : null
}

/** The best 5 km: runs within 10% of 5 km and logged results, else her starting time. */
function fiveKBest(s: AppState, p: Profile): { sec: number; from: 'log' | 'start' } | null {
  // her logged "5 km time" results live on the default metrics when she never edited the list (s.metrics unset)
  const five = distanceBests({ ...s, metrics: s.metrics ?? defaultMetrics(p) }).find((x) => x.km === 5)
  if (five?.points.length) return { sec: Math.min(...five.points.map((x) => x.time)), from: 'log' }
  return p.fiveK ? { sec: p.fiveK, from: 'start' } : null
}

function TargetTile({ s, p, cw }: { s: AppState; p: Profile; cw: number }) {
  const t = p.target!
  const days = daysBetween(iso(todayLocal()), t.date)
  const eff = useMemo(() => targetEffect(p, t.kind), [p, t.kind])
  if (days < 0) return null
  const tw = targetWeek(p) ?? cw
  const n = left(days, ' left')
  const fill = `${Math.min(100, Math.round(((cw + 1) / (tw + 1)) * 100))}%`
  // Her number today, when the target has one: the lift's estimated max, the 5 km, the longest run
  // Her number today, when it has moved since the start: the lift, the 5 km, the longest run. Else what the target does.
  let now: ReactNode = null
  if (t.kind === 'heavier') {
    const ex = targetLift(p), b = ex ? liftBest(s, p, ex) : null
    if (ex && b && b.gain > 0) now = <>{byId(ex).name} now <b>{b.kg} {loadUnitOf(p)}</b>, +{b.gain} {loadUnitOf(p)} since {fmtShort(b.since!)}.</>
  } else if (t.kind === 'faster') {
    const b = fiveKBest(s, p)
    if (b?.from === 'log') now = <>5K now <b>{fmtClock(b.sec)}</b>, {paceNum(b.sec / 5, distUnitOf(p))} {paceLabel(distUnitOf(p))}.</>
  } else if (t.kind === 'longer') {
    const runs = s.logs.filter((l): l is RunLog => l.type === 'run')
    if (runs.length) now = <>Longest run so far <b>{fmtDur(Math.max(...runs.map((r) => r.durationSec)) / 60)}</b>.</>
  }
  return (
    <div className="tile countdown dash-target">
      <div className="cd-top">
        <div className="stack">
          <span className="cd-name">{TARGET_LABEL[t.kind]}</span>
          <span className="tile-sub">by {fmtDay(t.date)}</span>
        </div>
        <span className="ico-circle sm"><Icon n="target" s={18} /></span>
      </div>
      <Qty v={n.v} u={n.u} size="l" />
      <div className="cd-track" style={{ '--p': fill } as CSSProperties} />
      <Why>{now ?? eff.line}</Why>
    </div>
  )
}

// ---------------------------------------------------------------- Stats
function Stat({ icon, v, u, t, sub, tone, wide }: { icon: IconName; v: ReactNode; u?: string; t: string; sub: ReactNode; tone?: 'blue'; wide?: boolean }) {
  return (
    <div className={`tile stat-tile ${tone ? `tone-${tone}` : ''} ${wide ? 'wide' : ''}`}>
      <Icon n={icon} s={22} />
      <Qty v={v} u={u} size="m" />
      <span className="tile-title">{t}</span>
      <span className="tile-sub">{sub}</span>
    </div>
  )
}

/** When a planned session falls: "today", "tomorrow" or "Wed, Dec 9". */
function whenOf(p: Profile, x: PlannedSession): string {
  const d = iso(dateOf(p.startDate, x.week, x.day ?? 0))
  const today = todayLocal()
  return d === iso(today) ? 'today' : d === iso(addDays(today, 1)) ? 'tomorrow' : fmtDay(d)
}

function StatTiles({ s, p, cw, plannedIn, upcoming }: { s: AppState; p: Profile; cw: number; plannedIn: (w: number) => number; upcoming: PlannedSession[] }) {
  const logs = s.logs
  const hybrid = p.mode === 'hybrid'
  const week = logs.filter((l) => l.week === cw)
  const planned = plannedIn(cw)
  const at = (x: PlannedSession) => whenOf(p, x)
  // Time: all logged minutes, and this week's
  const totalMin = logs.reduce((a, l) => a + l.durationSec, 0) / 60
  const weekMin = week.reduce((a, l) => a + l.durationSec, 0) / 60
  const plannedMin = weekPlan(p, cw, s.weeks[cw], logs).filter((x) => x.day != null).reduce((a, x) => a + x.durationMin, 0)
  // Streak: finished weeks in a row at 75% or more of the plan, newest first
  let streak = 0
  for (let w = cw - 1; w >= 0; w--) { if (logs.filter((l) => l.week === w).length / plannedIn(w) >= 0.75) streak++; else break }
  // Running
  const runs = logs.filter((l): l is RunLog => l.type === 'run')
  const km = runs.reduce((a, r) => a + r.distanceKm, 0)
  const weekKm = runs.filter((r) => r.week === cw).reduce((a, r) => a + r.distanceKm, 0)
  const five = hybrid ? fiveKBest(s, p) : null
  const du = distUnitOf(p)
  const kmU = distIn(km, du)
  // Best lifts: the first 2 weighted main lifts of her week, once she has a number on them
  const known = mainLifts(p, logs).slice(0, 2).map((id) => ({ id, b: liftBest(s, p, id) })).filter((x) => x.b)

  type StatProps = Parameters<typeof Stat>[0] & { k: string }
  const tiles: StatProps[] = [
    // Before the first log: this week's plan and the first session, one tile (no row of zeros)
    logs.length
      ? { k: 'n', icon: 'check', v: logs.length, u: logs.length === 1 ? 'session' : 'sessions', t: 'Sessions done', sub: <>This week <b>{week.length}</b> of {planned}</> }
      : { k: 'n', icon: 'calendar', v: planned, u: planned === 1 ? 'session' : 'sessions', t: 'Planned this week',
        sub: <>{fmtDur(plannedMin, 5)}{upcoming[0] ? <>, your first <b>{at(upcoming[0])}</b></> : null}</> },
    ...(logs.length ? [{ k: 'h', icon: 'clock', ...durQty(totalMin), t: 'Time trained',
      sub: weekMin ? <>This week <b>{fmtDur(weekMin, 5)}</b></> : <>{fmtDur(plannedMin, 5)} planned this week</> } as StatProps] : []),
    // The streak counts finished weeks: hidden in week 1
    ...(cw > 0 ? [{ k: 's', icon: 'flame', v: streak, u: streak === 1 ? 'week' : 'weeks', t: 'Streak', sub: '75% or more of your plan' } as StatProps] : []),
    ...known.map(({ id, b }): StatProps => ({ k: id, icon: 'lift', v: b!.kg, u: loadUnitOf(p), t: byId(id).name,
      sub: b!.n === 0 ? 'Your starting number' : b!.gain > 0 ? <><b>+{b!.gain} {loadUnitOf(p)}</b> since {fmtShort(b!.since!)}</> : 'Estimated max' })),
    ...(five ? [{ k: '5k', icon: 'bolt', v: fmtClock(five.sec), t: '5K best', sub: five.from === 'log' ? <><b>{paceNum(five.sec / 5, du)}</b> {paceLabel(du)}</> : 'Your starting time' } as StatProps] : []),
    ...(hybrid && runs.length ? [{ k: 'km', icon: 'run', v: kmU >= 100 ? Math.round(kmU) : +kmU.toFixed(1), u: du, t: 'Distance run', sub: <>This week <b>{distNum(weekKm, du)}</b> {du}</> } as StatProps] : []),
  ]
  return (
    <div className="stat-grid">
      {/* an odd tile out takes the whole row */}
      {tiles.map(({ k, ...x }, i) => <Stat key={k} {...x} wide={tiles.length % 2 === 1 && i === tiles.length - 1} />)}
    </div>
  )
}

function PerfTile({ s, wide, onOpen }: { s: AppState; wide: boolean; onOpen: () => void }) {
  const ex = loggedExercises(s.logs).length
  const runs = s.logs.filter((l) => l.type === 'run').length
  return (
    <button className={`tile dash-link ${wide ? 'wide' : ''}`} onClick={onOpen}>
      <span className="ico-circle sm"><Icon n="progress" s={18} /></span>
      <span className="tile-title">Your performance</span>
      <span className="tile-sub">{[ex ? plural(ex, 'exercise') : '', runs ? plural(runs, 'run') : ''].filter(Boolean).join(', ') || plural(s.logs.length, 'session')}</span>
    </button>
  )
}

// ---------------------------------------------------------------- Metrics
/** A metric value as a number and its small unit. */
function qtyOf(m: TrackedMetric, v: number, lu: LoadUnit, du: DistUnit): { v: ReactNode; u?: string } {
  const u = unitOf(m)
  if (u === 'kg') return { v: loadNum(v, lu), u: lu }
  if (u === 'time') return { v: fmtClock(v) }
  if (u === 'pace') return { v: paceNum(v, du), u: paceLabel(du) }
  if (u === 'reps') return { v: Math.round(v), u: 'reps' }
  if (u === 'km') return { v: distNum(v, du), u: du }
  return { v: +v.toFixed(1) }
}

function MetricCard({ m, all, upcoming, starred, onStar, onLog, onOpen }: { m: TrackedMetric; all: TrackedMetric[]; upcoming: PlannedSession[]; starred: boolean; onStar: () => void; onLog: () => void; onOpen: () => void }) {
  const { s } = useStore()
  const p = s.profile!
  const f = starred ? focusOf(m, all, p) : null
  const pts = series(m, s, all)
  const last = pts[pts.length - 1]
  const first = pts[0]
  const b = best(m, pts)
  const delta = last && first && pts.length > 1 ? last.value - first.value : null
  const good = delta != null && (better(m) === 'up' ? delta > 0 : delta < 0)
  const sub = m.kind === 'lift' ? (m.measure === 'top' ? 'Heaviest set' : 'Estimated max') : m.kind === 'race' ? `Best ${m.label.replace(' time', '')}` : m.kind === 'z2pace' ? 'Easy runs in zone 2' : m.kind === 'total' ? `Sum of ${m.parts?.length ?? 0} lifts` : 'Your metric'
  // An auto metric with no point yet: the session that fills it, with its date
  const fills = m.kind === 'z2pace' ? upcoming.find((x) => x.run && x.run.type !== 'intervals') : m.kind === 'lift' && m.exId ? upcoming.find((x) => x.exercises.some((e) => e.exId === m.exId)) : null
  const lu = loadUnitOf(p)
  const du = distUnitOf(p)
  const q = last ? qtyOf(m, m.kind === 'race' ? b! : last.value, lu, du) : null
  return (
    <div className={`tile metric-card ${starred ? 'focus-on' : ''}`} onClick={() => { haptic.tap(); onOpen() }}>
      <div className="row between gap-8" style={{ alignItems: 'flex-start' }}>
        <div className="stack grow">
          <span className="tile-title">{m.label}</span>
          <span className="tile-sub">{sub}</span>
        </div>
        <div className="row gap-8">
          {isAuto(m) ? <span className="chip">Auto</span> : <button className="chip lime-o" onClick={(e) => { e.stopPropagation(); haptic.tap(); onLog() }}><Icon n="plus" s={10} /> Log</button>}
          <button className={`star-btn ${starred ? 'on' : ''}`} aria-label={starred ? 'Remove focus' : 'Focus on this metric'} onClick={(e) => { e.stopPropagation(); onStar() }}><Icon n="star" s={16} weight={starred ? 'fill' : undefined} /></button>
        </div>
      </div>
      {f && <span className="dash-focus">Focus · {focusEffect(f, p)[0]}</span>}
      {q ? (
        <>
          <div className="row between gap-8 dash-mval">
            <Qty v={q.v} u={q.u} size="m" />
            {delta != null && delta !== 0 && <span className={`chip ${good ? 'lime-o' : ''}`}>{fmtDelta(m, delta, lu, du)} since {fmtShort(first.date)}</span>}
          </div>
          {m.kind === 'race' && m.distanceKm && <span className="tile-sub">{paceNum(b! / m.distanceKm, du)} {paceLabel(du)} average</span>}
          {pts.length > 1 && <Spark values={pts.map((x) => x.value)} invert={better(m) === 'down'} />}
        </>
      ) : (
        <span className="tile-sub">{isAuto(m) ? (fills ? <>Fills in after {fills.title}, <b>{whenOf(p, fills)}</b>.</> : m.kind === 'z2pace' ? 'Fills in after your next easy run.' : 'Fills in after your next session with this lift.') : 'Tap Log to add your first result.'}</span>
      )}
    </div>
  )
}

/** A metric she follows without a star: one row, its latest value and change, Log and the star. The card opens on tap. */
function MetricRow({ m, all, upcoming, onStar, onLog, onOpen }: { m: TrackedMetric; all: TrackedMetric[]; upcoming: PlannedSession[]; onStar: () => void; onLog: () => void; onOpen: () => void }) {
  const { s } = useStore()
  const p = s.profile!
  const pts = series(m, s, all)
  const last = pts[pts.length - 1]
  const first = pts[0]
  const b = best(m, pts)
  const delta = last && first && pts.length > 1 ? last.value - first.value : null
  const fills = m.kind === 'z2pace' ? upcoming.find((x) => x.run && x.run.type !== 'intervals') : m.kind === 'lift' && m.exId ? upcoming.find((x) => x.exercises.some((e) => e.exId === m.exId)) : null
  const sub: ReactNode = last
    ? <><b>{fmtValue(m, m.kind === 'race' ? b! : last.value, loadUnitOf(p), distUnitOf(p))}</b>{delta ? <>, {fmtDelta(m, delta, loadUnitOf(p), distUnitOf(p))} since {fmtShort(first.date)}</> : null}</>
    : isAuto(m) ? (fills ? <>After {fills.title}, {whenOf(p, fills)}</> : 'After your next session') : 'No result yet'
  return (
    <div className="li dash-mrow" role="button" tabIndex={0} onClick={() => { haptic.tap(); onOpen() }}>
      <span className="grow stack"><span className="tile-title">{m.label}</span><span className="tile-sub">{sub}</span></span>
      {!isAuto(m) && <button className="chip lime-o" onClick={(e) => { e.stopPropagation(); haptic.tap(); onLog() }}><Icon n="plus" s={10} /> Log</button>}
      <button className="star-btn" aria-label="Focus on this metric" onClick={(e) => { e.stopPropagation(); onStar() }}><Icon n="star" s={16} /></button>
    </div>
  )
}

export function Spark({ values, invert }: { values: number[]; invert?: boolean }) {
  const W = 320, H = 56, pad = 5
  const min = Math.min(...values), max = Math.max(...values)
  const x = (i: number) => pad + (i / (values.length - 1)) * (W - pad * 2)
  const y = (v: number) => { const t = (v - min) / (max - min || 1); return pad + (invert ? t : 1 - t) * (H - pad * 2) }
  const dd = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} aria-hidden>
      <defs><linearGradient id="sg" x1="0" x2="1"><stop offset="0" stopColor="#E0FBAC" /><stop offset=".5" stopColor="#24C7D6" /><stop offset="1" stopColor="#0099FF" /></linearGradient></defs>
      <path d={dd} fill="none" stroke="url(#sg)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r="4" fill="#E0FBAC" />
    </svg>
  )
}

type Preset = { k: string; t: string; s: string; make?: () => Omit<TrackedMetric, 'id'> }

function AddMetric({ existing, onAdd }: { existing: TrackedMetric[]; onAdd: (m: TrackedMetric) => void }) {
  const { s } = useStore()
  const [step, setStep] = useState<null | 'lift' | 'total' | 'custom' | 'race'>(null)
  const [measure, setMeasure] = useState<'e1rm' | 'top'>('e1rm')
  const [parts, setParts] = useState<string[]>([])
  const [name, setName] = useState('')
  const [unit, setUnit] = useState<TrackedMetric['unit']>('kg')
  const [dir, setDir] = useState<'up' | 'down'>('up')
  // The other distance is asked in her unit (15 km or 10 mi first) and stored in km
  const du = distUnitOf(s.profile)
  const [raceKm, setRaceKm] = useState<number | null>(du === 'mi' ? 10 : 15)
  // v1.8 beta 11: the race distance as she typed it. A unit switch shows it converted; Add saves what she typed (5 km
  // stays "5K time" at 5 km, never 3.1 mi = 4.99 km).
  const [raceTyped, setRaceTyped] = useState<{ v: number; u: DistUnit } | null>(null)
  const has = (pred: (m: TrackedMetric) => boolean) => existing.some(pred)
  // Android Back inside the sheet: back to the list of metric types first, then the sheet closes
  useBack(step !== null, () => setStep(null))

  if (step === 'lift') {
    const lifted = new Set(s.logs.flatMap((l) => (l.type === 'strength' ? l.exercises.map((e) => e.exId) : [])))
    const list = EXERCISES.filter((e) => e.loadType === 'weight').sort((a, b) => Number(lifted.has(b.id)) - Number(lifted.has(a.id)))
    return (
      <div className="stack gap-12">
        <h3 className="display d-m">Which lift?</h3>
        <div className="seg">
          <button className={measure === 'e1rm' ? 'on' : ''} onClick={() => { haptic.pick(); setMeasure('e1rm') }}>Estimated max</button>
          <button className={measure === 'top' ? 'on' : ''} onClick={() => { haptic.pick(); setMeasure('top') }}>Heaviest set</button>
        </div>
        <p className="tiny dim">{measure === 'e1rm' ? 'Estimated 1 rep max from your best set: progress shows even when you train with 8 to 10 reps.' : 'The heaviest weight you moved, whatever the reps.'}</p>
        <div className="list" style={{ maxHeight: 340, overflowY: 'auto' }}>
          {list.map((e) => (
            <button key={e.id} className="li" onClick={() => onAdd(newMetric({ kind: 'lift', label: e.name, exId: e.id, measure }))}>
              <span className="grow" style={{ fontWeight: 700 }}>{e.name}</span>
              {lifted.has(e.id) && <span className="chip">{history(s.logs, e.id).length} sessions</span>}
            </button>
          ))}
        </div>
      </div>
    )
  }
  if (step === 'total') {
    const kgMetrics = existing.filter((m) => unitOf(m) === 'kg' && m.kind !== 'total')
    return (
      <div className="stack gap-12">
        <h3 className="display d-m">Total of lifts</h3>
        <p className="small muted">Pick the lifts that make your total. A powerlifting total is squat, bench and deadlift. A streetlifting total adds your 4 lifts: add them first as lifts or as your own metrics in {loadUnitOf(s.profile)}.</p>
        {kgMetrics.length < 2 ? <Why tone="warn" icon="warn">Add at least 2 lifts in {loadUnitOf(s.profile)} first.</Why> : (
          <div className="list">
            {kgMetrics.map((m) => (
              <button key={m.id} className="li" onClick={() => { haptic.pick(); setParts(parts.includes(m.id) ? parts.filter((x) => x !== m.id) : [...parts, m.id]) }}>
                <span className="grow" style={{ fontWeight: 700 }}>{m.label}</span>
                <span className={`tick-box ${parts.includes(m.id) ? 'on' : ''}`}>{parts.includes(m.id) && <Icon n="check" s={12} w={3} />}</span>
              </button>
            ))}
          </div>
        )}
        <input className="text-input" placeholder="Name, e.g. Streetlifting total" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn lime" disabled={parts.length < 2} onClick={() => onAdd(newMetric({ kind: 'total', label: name.trim() || 'Total', parts }))}>Add total</button>
      </div>
    )
  }
  if (step === 'race') {
    return (
      <div className="stack gap-12">
        <h3 className="display d-m">Other distance</h3>
        <div className="row between"><span className="muted u-lbl">Distance <UnitChip dim="distance" onSwitch={(nu) => {
          if (raceKm == null) return
          const t = raceTyped ?? { v: raceKm, u: du }
          setRaceTyped(t)
          setRaceKm(t.u === nu ? t.v : distNum(distFrom(t.v, t.u), nu))
        }} /></span><div style={{ width: 160 }}><Stepper value={raceKm} step={1} decimals={1} onChange={(v) => { setRaceTyped(null); setRaceKm(v) }} /></div></div>
        <button className="btn lime" disabled={!raceKm} onClick={() => { const t = raceTyped ?? { v: raceKm!, u: du }; onAdd(newMetric({ kind: 'race', label: raceLabel(t.v, t.u), distanceKm: distFrom(t.v, t.u) })) }}>Add</button>
      </div>
    )
  }
  if (step === 'custom') {
    return (
      <div className="stack gap-12">
        <h3 className="display d-m">Your own metric</h3>
        <input className="text-input" placeholder="Name, e.g. Weighted pull-up" value={name} onChange={(e) => setName(e.target.value)} />
        <span className="small muted">Unit</span>
        <div className="seg">
          {/* 'kg' and 'km' are the stored ids of a weight and a distance metric (values in kg and km); the buttons show her units */}
          {(['kg', 'reps', 'time', 'km', 'other'] as const).map((u) => <button key={u} className={unit === u ? 'on' : ''} onClick={() => { haptic.pick(); setUnit(u); setDir(u === 'time' ? 'down' : 'up') }}>{u === 'kg' ? loadUnitOf(s.profile) : u === 'km' ? du : u}</button>)}
        </div>
        {unit === 'kg' && <span className="small muted u-lbl">Weights in <UnitChip dim="load" /></span>}
        {unit === 'km' && <span className="small muted u-lbl">Distances in <UnitChip dim="distance" /></span>}
        <span className="small muted">Progress means</span>
        <div className="seg">
          <button className={dir === 'up' ? 'on' : ''} onClick={() => { haptic.pick(); setDir('up') }}>Higher is better</button>
          <button className={dir === 'down' ? 'on' : ''} onClick={() => { haptic.pick(); setDir('down') }}>Lower is better</button>
        </div>
        <button className="btn lime" disabled={!name.trim()} onClick={() => onAdd(newMetric({ kind: 'custom', label: name.trim(), unit, better: dir, ...(guessExercise(name) ? { linkEx: guessExercise(name)! } : {}) }))}>Add metric</button>
        {guessExercise(name) && <p className="tiny dim">Linked to {byId(guessExercise(name)!).name}: star it later to train it more.</p>}
      </div>
    )
  }

  const groups: [string, Preset[]][] = [
    ['Strength', [
      { k: 'lift', t: 'A lift', s: 'Estimated max or heaviest set, from your sessions' },
      { k: 'total', t: 'Total of lifts', s: 'Powerlifting or streetlifting total' },
    ]],
    ['Running', [
      ...RACES.filter((r) => !has((m) => m.kind === 'race' && m.distanceKm === r.km)).map((r) => ({ k: `race${r.km}`, t: `${r.label} time`, s: 'Your race or time-trial results', make: () => ({ kind: 'race' as const, label: `${r.label} time`, distanceKm: r.km }) })),
      ...(!has((m) => m.kind === 'z2pace') ? [{ k: 'z2', t: 'Zone 2 pace', s: 'Your easy pace at the same heart rate. It drops as your base grows.', make: () => ({ kind: 'z2pace' as const, label: 'Zone 2 pace' }) }] : []),
      { k: 'race', t: 'Other distance', s: 'Any distance you race' },
    ]],
    ['Hybrid', [
      ...(!has((m) => m.label === 'Hyrox time') ? [{ k: 'hyrox', t: 'Hyrox time', s: 'Your race results, Open or Pro', make: () => ({ kind: 'custom' as const, label: 'Hyrox time', unit: 'time' as const, better: 'down' as const }) }] : []),
    ]],
    ['Anything else', [{ k: 'custom', t: 'Your own metric', s: 'Weighted pull-up, body weight, plank time…' }]],
  ]
  return (
    <div className="stack gap-12">
      <span className="eyebrow">Your metrics</span>
      <h3 className="display d-m">What do you want to follow?</h3>
      {groups.filter(([, items]) => items.length).map(([g, items]) => (
        <div key={g} className="stack gap-8">
          <span className="tiny dim">{g}</span>
          <div className="list">
            {items.map((it) => (
              <button key={it.k} className="li" onClick={() => it.make ? onAdd(newMetric(it.make())) : setStep(it.k as 'lift')}>
                <div className="grow stack"><span style={{ fontWeight: 700 }}>{it.t}</span><span className="small muted">{it.s}</span></div>
                <Icon n={it.make ? 'plus' : 'chevron'} s={16} />
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function LogResult({ m, onSave }: { m: TrackedMetric; onSave: (v: number, updatePaces: boolean) => void }) {
  const { s } = useStore()
  const u = unitOf(m)
  const lu = loadUnitOf(s.profile)
  const du = distUnitOf(s.profile)
  const [txt, setTxt] = useState('')
  const [num, setNum] = useState<number | null>(null)
  // v1.8 beta 11: the kg or km of her last typed number. A unit switch shows it converted and saves it exact (100 kg read
  // in lb and back saves 100 kg, not 100.02). Typing again clears it.
  const [exact, setExact] = useState<number | null>(null)
  const [upd, setUpd] = useState(true)
  // A weight metric: typed in her unit, stored in kg (exact, so 225 lb reads back 225)
  // A distance metric: typed in km or mi, stored in km
  const v = u === 'time' ? parseTime(txt) : (u === 'kg' || u === 'km') && num != null && exact != null ? exact : u === 'kg' && num != null ? loadFrom(num, lu) : u === 'km' && num != null ? distFrom(num, du) : num
  const hybrid = s.profile?.mode === 'hybrid' && m.kind === 'race' && m.distanceKm
  return (
    <div className="stack gap-12">
      <span className="eyebrow">Log a result · today</span>
      <h3 className="display d-m">{m.label}</h3>
      {u === 'time'
        ? <input className="text-input num" inputMode="numeric" placeholder={m.distanceKm && m.distanceKm > 20 ? 'h:mm:ss, e.g. 1:52:30' : 'mm:ss, e.g. 24:45'} value={txt} onChange={(e) => setTxt(e.target.value)} autoFocus />
        : u === 'kg' || u === 'km' ? (
          // A weight or distance result: kg or lb, km or mi on the spot (app-wide); a typed number converts
          <div className="row gap-12">
            <div className="grow"><Stepper value={num} step={u === 'kg' ? ADDED_STEP_OF[lu] : 1} decimals={1} placeholder={u === 'kg' ? lu : du} onChange={(x) => { setExact(null); setNum(x) }} /></div>
            {u === 'kg'
              ? <UnitChip dim="load" onSwitch={(nu) => { if (num == null) return; const base = exact ?? loadFrom(num, lu); setExact(base); setNum(+loadIn(base, nu).toFixed(1)) }} />
              : <UnitChip dim="distance" onSwitch={(nu) => { if (num == null) return; const base = exact ?? distFrom(num, du); setExact(base); setNum(distNum(base, nu)) }} />}
          </div>
        ) : <Stepper value={num} step={1} decimals={1} placeholder={u} onChange={setNum} />}
      {v && m.distanceKm ? <span className="small muted">{paceNum(v / m.distanceKm, du)} {paceLabel(du)} average</span> : null}
      {hybrid && v ? (
        <button className="li" style={{ borderRadius: 14, border: '1px solid var(--stroke)' }} onClick={() => { haptic.pick(); setUpd(!upd) }}>
          <div className="grow stack"><span style={{ fontWeight: 700 }}>Update my run paces</span><span className="small muted">Easy, long and interval paces follow your new level (5K equivalent {fmtClock(fiveKFrom(v, m.distanceKm!))}).</span></div>
          <span className={`tick-box ${upd ? 'on' : ''}`}>{upd && <Icon n="check" s={12} w={3} />}</span>
        </button>
      ) : null}
      <button className="btn lime" disabled={!v} onClick={() => onSave(v!, !!hybrid && upd)}>Save result</button>
    </div>
  )
}

function MetricDetail({ m, all, onRemove }: { m: TrackedMetric; all: TrackedMetric[]; onRemove: () => void }) {
  const { s, d } = useStore()
  const pts = series(m, s, all)
  const entries = (s.entries ?? []).filter((e) => e.metricId === m.id)
  return (
    <div className="stack gap-12">
      <span className="eyebrow">{isAuto(m) ? 'Filled from your sessions' : 'Your results'}</span>
      <h3 className="display d-m">{m.label}</h3>
      {m.kind === 'lift' && m.exId && <p className="small muted">{byId(m.exId).name}: {m.measure === 'top' ? 'heaviest set of each session.' : 'estimated 1 rep max from the best set of each session.'}</p>}
      {pts.length ? (
        <div className="list" style={{ maxHeight: 300, overflowY: 'auto' }}>
          {[...pts].reverse().map((x, i) => {
            const e = entries.find((en) => en.date === x.date && en.value === x.value)
            return (
              <div key={i} className="li">
                <span className="grow small muted">{fmtDay(x.date)}</span>
                <span className="num">{fmtValue(m, x.value, loadUnitOf(s.profile), distUnitOf(s.profile))}</span>
                {e && <button className="icon-btn" style={{ width: 30, height: 30 }} aria-label="Delete" onClick={() => d({ t: 'entryDel', id: e.id })}><Icon n="close" s={12} /></button>}
              </div>
            )
          })}
        </div>
      ) : <p className="small muted">No data yet.</p>}
      <button className="btn ghost" style={{ color: 'var(--red)' }} onClick={onRemove}>Stop following this metric</button>
    </div>
  )
}

function FocusSheet({ m, all, full, onLink, onConfirm }: { m: TrackedMetric; all: TrackedMetric[]; full: boolean; onLink: (exId: string) => void; onConfirm: () => void }) {
  const { s } = useStore()
  const p = s.profile!
  const f = focusOf(m, all, p)
  if (full) return (
    <div className="stack gap-12">
      <span className="eyebrow">Focus</span>
      <h3 className="display d-m">{FOCUS_MAX} focus metrics max</h3>
      <p className="small muted">Remove the star from one of your metrics, then pick this one. Two at a time keeps your plan balanced.</p>
    </div>
  )
  if (!f) {
    if (m.kind === 'custom') {
      const list = EXERCISES.filter((e) => e.loadType !== 'time' || e.id === 'plank')
      return (
        <div className="stack gap-12">
          <span className="eyebrow">Focus · {m.label}</span>
          <h3 className="display d-m">Which exercise does it measure?</h3>
          <p className="small muted">Pick it and your sessions train it more.</p>
          <div className="list" style={{ maxHeight: 320, overflowY: 'auto' }}>
            {list.map((e) => <button key={e.id} className="li" onClick={() => { haptic.tap(); onLink(e.id) }}><span className="grow" style={{ fontWeight: 700 }}>{e.name}</span><Icon n="chevron" s={14} /></button>)}
          </div>
        </div>
      )
    }
    return (
      <div className="stack gap-12">
        <span className="eyebrow">Focus · {m.label}</span>
        <h3 className="display d-m">Tracked only</h3>
        <p className="small muted">Your plan has no running, so this metric stays a number to follow. Switch to Strength + running in Profile to train it.</p>
      </div>
    )
  }
  const lines = focusEffect(f, p)
  return (
    <div className="stack gap-12">
      <span className="eyebrow">Focus · {m.label}</span>
      <h3 className="display d-m">Train it more</h3>
      <p className="small muted">A starred metric changes your sessions:</p>
      <div className="stack gap-8">{lines.map((l, i) => <div key={i} className="row gap-8" style={{ alignItems: 'flex-start' }}><span className="lime"><Icon n="check" s={16} w={3} /></span><span className="small">{l}</span></div>)}</div>
      <Why icon="info">Extra work stays under 10% of your week, and pauses on deload and race weeks. The rest of your plan stays the same.</Why>
      <button className="btn lime" onClick={onConfirm}><Icon n="star" s={16} /> Focus on it</button>
    </div>
  )
}

/** v1.8, the weight and deficit tile: the trend and, with a goal, the last 4 weeks from the scale. Shown once weekly
 *  weigh-ins are on and 2 weigh-ins exist; hidden whenever the journal's gate is closed (engine/food.ts weighGate).
 *  Numbers in white and grey: no "ahead", "behind", red or green. Opens the weigh-in screen. */
function WeightTile({ s, onOpen }: { s: AppState; onOpen: () => void }) {
  const today = iso(todayLocal())
  const sum = useMemo(() => weightSummary(s, today), [s.profile, s.nutrition, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const head = useMemo(() => barsHeader(s, today), [s.profile, s.nutrition, today]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!s.nutrition?.log || weighGate(s, today) !== 'ok' || sum.points.length < 2 || !sum.last) return null
  const lb = unitsOf(s.profile).weight === 'lb'
  const U = lb ? 'lb' : 'kg'
  const show = (kg: number) => (Math.round((lb ? kg * LB_PER_KG : kg) * 10) / 10).toFixed(1)
  const ch = sum.change ?? 0
  const pts = sum.points.slice(-10)
  const lo = Math.min(...pts.map((x) => x.trend)), hi = Math.max(...pts.map((x) => x.trend))
  const W = 120, H = 36
  const path = pts.map((x, i) => `${i ? 'L' : 'M'}${((i / Math.max(1, pts.length - 1)) * W).toFixed(1)},${(4 + (1 - (x.trend - lo) / Math.max(0.1, hi - lo)) * (H - 8)).toFixed(1)}`).join(' ')
  const t = fuelTarget(s, today)
  const kcalOk = !!t && foodMode(t.target) !== 'protein' && foodMode(t.target) != null
  return (
    <button type="button" className="tile dash-weight dash-link" onClick={onOpen}>
      <div className="row between gap-12">
        <span className="tile-title">Weight trend</span>
        <Icon n="chevron" s={16} />
      </div>
      <div className="row between gap-12" style={{ alignItems: 'flex-end' }}>
        <div className="stack gap-4">
          <Qty v={show(sum.last.trend)} u={U} />
          <span className="tile-sub">{show(Math.abs(ch))} {U} {ch > 0 ? 'up' : 'down'} since {fmtShort(sum.since!)}</span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ width: W }} aria-hidden><path d={path} fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </div>
      {head && kcalOk && <span className="tile-sub">From your scale, last 4 weeks: about {Math.abs(head.scale).toLocaleString('en-US')} kcal a day {(head.scale >= 0) === (head.dir === 'lose') ? 'under' : 'above'} maintenance.{head.plan != null ? ` Plan: ${head.plan.toLocaleString('en-US')}.` : ''}</span>}
    </button>
  )
}
