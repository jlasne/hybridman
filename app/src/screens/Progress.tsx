import { useState } from 'react'
import { Icon, Sheet, Stepper, Why, haptic } from '../ui/kit'
import { EXERCISES, byId } from '../data/exercises'
import { history } from '../engine/progress'
import { fmtClock, fmtDate, iso, parseIso, todayLocal } from '../engine/dates'
import { sessionsFor, weekPlan } from '../engine/plan'
import { RACES, best, better, defaultMetrics, fiveKFrom, fmtDelta, fmtValue, isAuto, newEntry, newMetric, parseTime, series, unitOf } from '../engine/metrics'
import type { RunLog, StrengthLog, TrackedMetric } from '../engine/types'
import { FOCUS_MAX, focusEffect, focusOf, guessExercise } from '../engine/focus'
import Performance from './Performance'
import { pastReviews, VERDICT_LABEL } from '../engine/review'
import { WeekReviewCard } from '../ui/WeekReviewCard'
import { currentWeek, useStore } from '../store'
import { useBack } from '../back'

export default function Progress() {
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
  const [rev, setRev] = useState(false)
  const reviews = pastReviews(s, cw)
  const focusIds = (p.focus ?? []).map((f) => f.metricId)
  const setFocus = (ids: string[], ms = metrics) => d({ t: 'patch', p: { focus: ids.flatMap((id) => { const m = ms.find((x) => x.id === id); const f = m && focusOf(m, ms, p); return f ? [f] : [] }).slice(0, FOCUS_MAX) } })
  const toggleStar = (m: TrackedMetric) => { haptic.pick(); if (focusIds.includes(m.id)) setFocus(focusIds.filter((x) => x !== m.id)); else setStar(m) }

  const plannedIn = (w: number) => weekPlan(p, w, s.weeks[w], s.logs).filter((x) => x.day != null).length || sessionsFor(p).length
  const planned = plannedIn(cw)
  const weekLogs = (w: number) => s.logs.filter((l) => l.week === w)
  const runKm = (w: number) => weekLogs(w).filter((l): l is RunLog => l.type === 'run').reduce((a, r) => a + r.distanceKm, 0)
  const sets = (w: number) => weekLogs(w).filter((l): l is StrengthLog => l.type === 'strength').reduce((a, l) => a + l.exercises.reduce((b, e) => b + e.sets.length, 0), 0)
  const weeks = Array.from({ length: 8 }, (_, k) => cw - 7 + k).filter((w) => w >= 0)
  const past = weeks.filter((w) => w < cw)
  const pct = (w: number) => Math.min(1, weekLogs(w).length / plannedIn(w))
  const consistency = past.length ? Math.round((past.reduce((a, w) => a + pct(w), 0) / past.length) * 100) : null
  let streak = 0
  for (const w of [...past].reverse()) { if (pct(w) >= 0.75) streak++; else break }

  return (
    <div className="screen">
      <div className="top"><span className="display d-l">Progress</span></div>
      <div className="stack gap-16 stagger">

        <div className="stack gap-8">
          <span className="tiny dim" style={{ paddingLeft: 4 }}>This week</span>
          <div className="stat-grid">
            <div className="stat"><div className="num lime">{weekLogs(cw).length}<span className="small muted">/{planned}</span></div><div className="tiny dim mt-8">Sessions</div></div>
            {p.mode === 'hybrid' && <div className="stat"><div className="num cyan">{runKm(cw).toFixed(1)}</div><div className="tiny dim mt-8">Km run</div></div>}
            <div className="stat"><div className="num">{sets(cw)}</div><div className="tiny dim mt-8">Sets lifted</div></div>
            {p.mode !== 'hybrid' && <div className="stat"><div className="num">{consistency ?? '–'}{consistency != null && <span className="small muted">%</span>}</div><div className="tiny dim mt-8">Consistency</div></div>}
          </div>
        </div>

        <div className="card stack gap-12">
          <div className="row between" style={{ alignItems: 'flex-start' }}>
            <div className="stack gap-4">
              <span className="display d-xs">Consistency</span>
              <span className="small muted">{consistency == null ? 'Your first full week sets the baseline.' : streak >= 2 ? `${streak} weeks in a row at 75% or more of your plan.` : `${consistency}% of planned sessions done over ${past.length} week${past.length > 1 ? 's' : ''}.`}</span>
            </div>
            {consistency != null && <span className="num lime" style={{ fontSize: 26 }}>{consistency}%</span>}
          </div>
          {weeks.some((w) => weekLogs(w).length > 0) && <>
          <div className="bars">
            {weeks.map((w) => {
              const n = weekLogs(w).length
              const planned = plannedIn(w)
              return (
                <div key={w}>
                  <span className="tiny" style={{ color: n >= planned ? 'var(--lime)' : 'var(--gray)' }}>{n}</span>
                  <div className={`bar ${n >= planned ? 'full' : n ? 'part' : ''}`} style={{ height: `${Math.max(4, Math.min(1, n / planned) * 80)}%` }} />
                  <span className="tiny dim">{w === cw ? 'Now' : `W${w + 1}`}</span>
                </div>
              )
            })}
          </div>
          {p.mode === 'hybrid' && (
            <div className="stack gap-8" style={{ borderTop: '1px solid var(--stroke)', paddingTop: 12 }}>
              <div className="row between"><span className="small">Weekly run volume</span><span className="small muted">km</span></div>
              <div className="bars" style={{ height: 70 }}>
                {weeks.map((w) => {
                  const km = runKm(w)
                  const max = Math.max(1, ...weeks.map(runKm))
                  return <div key={w}><span className="tiny" style={{ color: 'var(--cyan)' }}>{km ? km.toFixed(0) : ''}</span><div className="bar" style={{ height: `${Math.max(4, (km / max) * 80)}%`, background: km ? 'var(--cyan)' : undefined }} /><span className="tiny dim">{w === cw ? 'Now' : `W${w + 1}`}</span></div>
                })}
              </div>
            </div>
          )}
          </>}
        </div>

        <button className="card row gap-12 press" style={{ textAlign: 'left', color: 'inherit' }} onClick={() => { haptic.tap(); setPerf(true) }}>
          <div className="sess-badge done" style={{ width: 40, height: 40 }}><Icon n="progress" s={19} /></div>
          <div className="grow stack"><span style={{ fontWeight: 700 }}>Your performance</span><span className="small muted">{p.mode === 'hybrid' ? 'Every exercise, heart-rate zone and distance over time' : 'Every exercise over time: max, heaviest set, volume'}</span></div>
          <Icon n="chevron" s={16} />
        </button>

        {reviews.length > 0 && (
          <button className="card row gap-12 press" style={{ textAlign: 'left', color: 'inherit' }} onClick={() => { haptic.tap(); setRev(true) }}>
            <img className="avatar" src="/media/diogo-avatar.jpg" alt="" style={{ width: 40, height: 40 }} />
            <div className="grow stack"><span style={{ fontWeight: 700 }}>Your weekly reviews</span><span className="small muted">{reviews.length} week{reviews.length > 1 ? 's' : ''} · last: {VERDICT_LABEL[reviews[0].verdict].toLowerCase()}</span></div>
            <Icon n="chevron" s={16} />
          </button>
        )}

        <div className="stack gap-8">
          <div className="row between" style={{ paddingLeft: 4 }}>
            <div className="stack"><span className="display d-s">Your metrics</span><span className="tiny dim">Star up to {FOCUS_MAX}: starred metrics shape your sessions</span></div>
          </div>
          {metrics.map((m) => <MetricCard key={m.id} m={m} all={metrics} starred={focusIds.includes(m.id)} onStar={() => toggleStar(m)} onLog={() => setLogFor(m)} onOpen={() => setOpen(m)} />)}
          <button className="add-metric" onClick={() => { haptic.tap(); setAdd(true) }}><Icon n="plus" s={16} /> Add a metric</button>
        </div>
      </div>

      {perf && <Performance onClose={() => setPerf(false)} />}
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

function MetricCard({ m, all, starred, onStar, onLog, onOpen }: { m: TrackedMetric; all: TrackedMetric[]; starred: boolean; onStar: () => void; onLog: () => void; onOpen: () => void }) {
  const { s } = useStore()
  const f = starred && s.profile ? focusOf(m, all, s.profile) : null
  const pts = series(m, s, all)
  const last = pts[pts.length - 1]
  const first = pts[0]
  const b = best(m, pts)
  const delta = last && first && pts.length > 1 ? last.value - first.value : null
  const good = delta != null && (better(m) === 'up' ? delta > 0 : delta < 0)
  const sub = m.kind === 'lift' ? (m.measure === 'top' ? 'Heaviest set' : 'Estimated max') : m.kind === 'race' ? `Best ${m.label.replace(' time', '')}` : m.kind === 'z2pace' ? 'Average pace on easy runs in zone 2' : m.kind === 'total' ? `Sum of ${m.parts?.length ?? 0} lifts` : 'Your metric'
  return (
    <div className={`card stack gap-8 metric-card ${starred ? 'focus-on' : ''}`} onClick={() => { haptic.tap(); onOpen() }}>
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <div className="stack gap-4">
          <span style={{ fontWeight: 700 }}>{m.label}</span>
          <span className="tiny dim">{sub}</span>
        </div>
        <div className="row gap-8">
          {isAuto(m) ? <span className="chip">Auto</span> : <button className="chip lime-o" onClick={(e) => { e.stopPropagation(); haptic.tap(); onLog() }}><Icon n="plus" s={10} /> Log</button>}
          <button className={`star-btn ${starred ? 'on' : ''}`} aria-label={starred ? 'Remove focus' : 'Focus on this metric'} onClick={(e) => { e.stopPropagation(); onStar() }}><Icon n="star" s={16} /></button>
        </div>
      </div>
      {f && s.profile && <span className="tiny lime">Focus · {focusEffect(f, s.profile)[0]}</span>}
      {last ? (
        <>
          <div className="row between" style={{ alignItems: 'flex-end' }}>
            <span className="num" style={{ fontSize: 30 }}>{fmtValue(m, m.kind === 'race' ? b! : last.value)}</span>
            {delta != null && delta !== 0 && <span className={`chip ${good ? 'lime-o' : 'red'}`}>{fmtDelta(m, delta)} since {fmtDate(parseIso(first.date)).split(' ').slice(1).join(' ')}</span>}
          </div>
          {m.kind === 'race' && m.distanceKm && <span className="tiny dim">{fmtClock(b! / m.distanceKm).replace(/^0:/, '')} /km average</span>}
          {pts.length > 1 && <Spark values={pts.map((x) => x.value)} invert={better(m) === 'down'} />}
        </>
      ) : (
        <span className="small muted">{isAuto(m) ? (m.kind === 'z2pace' ? 'Fills itself after your next easy run.' : 'Fills itself after your next session with this lift.') : 'Log your first result to start the line.'}</span>
      )}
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
  const [raceKm, setRaceKm] = useState<number | null>(15)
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
        <p className="small muted">Pick the lifts that make your total. A powerlifting total is squat, bench and deadlift. A streetlifting total adds your 4 lifts: add them first as lifts or as your own metrics in kg.</p>
        {kgMetrics.length < 2 ? <Why tone="warn" icon="warn">Add at least 2 lifts in kg first.</Why> : (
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
        <div className="row between"><span className="muted">Distance (km)</span><div style={{ width: 160 }}><Stepper value={raceKm} step={1} decimals={1} onChange={setRaceKm} /></div></div>
        <button className="btn lime" disabled={!raceKm} onClick={() => onAdd(newMetric({ kind: 'race', label: `${raceKm} km time`, distanceKm: raceKm! }))}>Add</button>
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
          {(['kg', 'reps', 'time', 'km', 'other'] as const).map((u) => <button key={u} className={unit === u ? 'on' : ''} onClick={() => { haptic.pick(); setUnit(u); setDir(u === 'time' ? 'down' : 'up') }}>{u}</button>)}
        </div>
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
  const [txt, setTxt] = useState('')
  const [num, setNum] = useState<number | null>(null)
  const [upd, setUpd] = useState(true)
  const v = u === 'time' ? parseTime(txt) : num
  const hybrid = s.profile?.mode === 'hybrid' && m.kind === 'race' && m.distanceKm
  return (
    <div className="stack gap-12">
      <span className="eyebrow">Log a result · today</span>
      <h3 className="display d-m">{m.label}</h3>
      {u === 'time'
        ? <input className="text-input num" inputMode="numeric" placeholder={m.distanceKm && m.distanceKm > 20 ? 'h:mm:ss, e.g. 1:52:30' : 'mm:ss, e.g. 24:45'} value={txt} onChange={(e) => setTxt(e.target.value)} autoFocus />
        : <Stepper value={num} step={u === 'kg' ? 2.5 : 1} decimals={1} placeholder={u} onChange={setNum} />}
      {v && m.distanceKm ? <span className="small muted">{fmtClock(v / m.distanceKm).replace(/^0:/, '')} /km average</span> : null}
      {hybrid && v ? (
        <button className="li" style={{ borderRadius: 14, border: '1px solid var(--stroke)' }} onClick={() => { haptic.pick(); setUpd(!upd) }}>
          <div className="grow stack"><span style={{ fontWeight: 700 }}>Update my run paces</span><span className="small muted">Easy, long and interval paces follow your new level (5 km equivalent {fmtClock(fiveKFrom(v, m.distanceKm!))}).</span></div>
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
                <span className="grow small muted">{fmtDate(parseIso(x.date))}</span>
                <span className="num">{fmtValue(m, x.value)}</span>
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
