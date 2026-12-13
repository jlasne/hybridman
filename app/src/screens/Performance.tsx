// Performance explorer: pick an exercise, a heart-rate zone or a distance, filter the period,
// read the evolution and export the data.
import { useEffect, useMemo, useState } from 'react'
import { Icon, Why, haptic } from '../ui/kit'
import { byId, PATTERN_LABEL, type Pattern } from '../data/exercises'
import { addDays, dateOf, fmtClock, fmtDay, fmtShort, iso, parseIso, todayLocal, weekIndexOf } from '../engine/dates'
import { ZONE_INFO, zoneText } from '../engine/hr'
import { distanceBests, liftSeries, loggedExercises, maxTrend, repBests, repBlocks, repTrend, topTrend, runsWithoutHr, zonePaces, type TrendPoint } from '../engine/perf'
import { blockNum, weekPlan } from '../engine/plan'
import type { Log, Profile } from '../engine/types'
import { exportCsv } from '../native'
import { useStore } from '../store'
import { useBack } from '../back'
import './performance.css'
import { LB_PER_KG, distNum, distUnitOf, loadUnitOf, paceLabel, paceNum, paceSec, type LoadUnit } from '../engine/units'
import { useScreen } from '../analytics'

type View = 'lifts' | 'zones' | 'distances'
type Period = 28 | 91 | 365 | 0
type Pt = { date: string; value: number }
const PERIODS: [Period, string][] = [[28, '4 weeks'], [91, '3 months'], [365, '1 year'], [0, 'All']]
const short = (d: string) => fmtShort(d) // US: "Jan 30"
/** Chart heights by phone height, so a lift screen fits without scrolling (review U8): under 780 px, under 860 px, else. */
const chartH = (tiny: number, mid: number, full: number) => { const h = typeof window === 'undefined' ? 900 : window.innerHeight; return h < 780 ? tiny : h < 860 ? mid : full }
const since = (p: Period) => (p ? iso(addDays(todayLocal(), -p)) : '')

export default function Performance({ onClose }: { onClose: () => void }) {
  useScreen('performance')
  const { s } = useStore()
  const p = s.profile!
  const [view, setView] = useState<View>('lifts')
  const [period, setPeriod] = useState<Period>(91)
  const [ex, setEx] = useState<string | null>(null)
  // Header back and Android Back: the exercise first, then the list, then the Dashboard
  const back = () => (ex ? setEx(null) : onClose())
  useBack(true, back)
  const views: [View, string][] = p.mode === 'hybrid' ? [['lifts', 'Exercises'], ['zones', 'Heart rate'], ['distances', 'Distances']] : [['lifts', 'Exercises']]
  return (
    <div className="player ph-no-capture">
      <div className="player-top">
        <button className="icon-btn" onClick={() => { haptic.tap(); back() }} aria-label="Back"><Icon n="back" s={18} /></button>
        <span className="display d-s">Your performance</span>
      </div>
      <div className={`player-body stack ${ex ? 'gap-12 pf-lift' : 'gap-16'}`}>
        {!ex && views.length > 1 && <div className="seg">{views.map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => { haptic.pick(); setView(k) }}>{l}</button>)}</div>}
        {!ex && view !== 'lifts' && <Periods v={period} set={setPeriod} />}
        {ex ? <LiftDetail exId={ex} /> : view === 'lifts' ? <Lifts onOpen={setEx} /> : view === 'zones' ? <Zones period={period} /> : <Distances period={period} />}
      </div>
    </div>
  )
}

function Periods({ v, set }: { v: Period; set: (p: Period) => void }) {
  return <div className="hscroll">{PERIODS.map(([k, l]) => <button key={k} className={`chip ${v === k ? 'on' : ''}`} onClick={() => { haptic.pick(); set(k) }}>{l}</button>)}</div>
}

/** Line chart with its scale: lowest and highest value, first and last date. */
function Chart({ pts, fmt, lowerIsBetter }: { pts: Pt[]; fmt: (v: number) => string; lowerIsBetter?: boolean }) {
  if (pts.length < 2) return <span className="small muted">{pts.length ? 'One more result in this period and the curve starts.' : 'Nothing logged in this period.'}</span>
  const W = 320, H = 120, pl = 4, pr = 4, pt = 10, pb = 10
  const vals = pts.map((x) => x.value)
  const min = Math.min(...vals), max = Math.max(...vals)
  const t0 = parseIso(pts[0].date).getTime(), t1 = parseIso(pts[pts.length - 1].date).getTime()
  const x = (d: string) => pl + ((parseIso(d).getTime() - t0) / (t1 - t0 || 1)) * (W - pl - pr)
  // better is always up on screen: paces and times are drawn upside down
  const y = (v: number) => { const t = (v - min) / (max - min || 1); return pt + (lowerIsBetter ? t : 1 - t) * (H - pt - pb) }
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const top = lowerIsBetter ? min : max, bottom = lowerIsBetter ? max : min
  return (
    <div className="stack gap-4">
      <div className="row between tiny dim"><span>{fmt(top)}</span><span>{lowerIsBetter ? 'faster' : 'higher'} ↑</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} aria-hidden>
        <defs><linearGradient id="pg" x1="0" x2="1"><stop offset="0" stopColor="#E0FBAC" /><stop offset=".5" stopColor="#24C7D6" /><stop offset="1" stopColor="#0099FF" /></linearGradient></defs>
        <line x1={0} x2={W} y1={pt} y2={pt} stroke="#262626" strokeDasharray="3 4" />
        <line x1={0} x2={W} y1={H - pb} y2={H - pb} stroke="#262626" strokeDasharray="3 4" />
        <path d={d} fill="none" stroke="url(#pg)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {pts.map((p, i) => <circle key={i} cx={x(p.date)} cy={y(p.value)} r={i === pts.length - 1 ? 4 : 2.5} fill={i === pts.length - 1 ? '#E0FBAC' : '#24C7D6'} />)}
      </svg>
      <div className="row between tiny dim"><span>{fmt(bottom)}</span></div>
      <div className="row between tiny dim"><span>{short(pts[0].date)}</span><span>{short(pts[pts.length - 1].date)}</span></div>
    </div>
  )
}

/** First, best, last and change over the period. */
function Stats({ pts, fmt, fmtD, lowerIsBetter }: { pts: Pt[]; fmt: (v: number) => string; fmtD: (v: number) => string; lowerIsBetter?: boolean }) {
  if (!pts.length) return null
  const first = pts[0].value, last = pts[pts.length - 1].value
  const best = lowerIsBetter ? Math.min(...pts.map((x) => x.value)) : Math.max(...pts.map((x) => x.value))
  const ch = last - first
  const good = lowerIsBetter ? ch < 0 : ch > 0
  const pct = first ? Math.round((Math.abs(ch) / first) * 1000) / 10 : 0
  return (
    <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
      <div className="stat"><div className="num" style={{ fontSize: 18 }}>{fmt(last)}</div><div className="tiny dim mt-8">Last</div></div>
      <div className="stat"><div className="num lime" style={{ fontSize: 18 }}>{fmt(best)}</div><div className="tiny dim mt-8">Best</div></div>
      <div className="stat"><div className={`num ${ch === 0 || pts.length < 2 ? '' : good ? '' : 'dim'}`} style={{ fontSize: 18 }}>{pts.length < 2 || ch === 0 ? '=' : `${ch > 0 ? '+' : '−'}${fmtD(Math.abs(ch))}`}</div><div className="tiny dim mt-8">{pts.length < 2 || ch === 0 ? 'Change' : `${good ? 'Better' : 'Lower'} by ${pct}%`}</div></div>
    </div>
  )
}

function ExportBtn({ name, header, rows }: { name: string; header: string[]; rows: (string | number)[][] }) {
  const [done, setDone] = useState(false)
  if (!rows.length) return null
  return (
    <button className="btn ghost sm" onClick={async () => { haptic.tap(); setDone(await exportCsv(name, header, rows)) }}>
      <Icon n="share" s={15} /> {done ? 'Exported' : `Export ${rows.length} result${rows.length > 1 ? 's' : ''} (CSV)`}
    </button>
  )
}

// ---------- Exercises ----------
function Lifts({ onOpen }: { onOpen: (id: string) => void }) {
  const { s } = useStore()
  const lu = loadUnitOf(s.profile)
  const [q, setQ] = useState('')
  const [pat, setPat] = useState<Pattern | null>(null)
  const all = useMemo(() => loggedExercises(s.logs), [s.logs])
  if (!all.length) return <Why icon="info">Log a session: each move shows up here, with its best weight at each rep count and its estimated max.</Why>
  const pats = [...new Set(all.map((x) => byId(x.exId).pattern))]
  const list = all.filter((x) => (!pat || byId(x.exId).pattern === pat) && byId(x.exId).name.toLowerCase().includes(q.toLowerCase()))
  return (
    <>
      <div className="search"><Icon n="search" s={18} /><input placeholder={`Search ${all.length} exercises`} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {pats.length > 1 && <div className="hscroll">
        <button className={`chip ${!pat ? 'on' : ''}`} onClick={() => { haptic.pick(); setPat(null) }}>All</button>
        {pats.map((k) => <button key={k} className={`chip ${pat === k ? 'on' : ''}`} onClick={() => { haptic.pick(); setPat(k) }}>{PATTERN_LABEL[k]}</button>)}
      </div>}
      <div className="list">
        {list.map(({ exId, sessions, last }) => {
          const w = byId(exId).loadType === 'weight'
          // The same line as the lift screen (review F13): from the start number when there is one, whole kg on an estimate
          const h = liftHead(s.profile!, s.logs, exId, w, lu)
          if (!h) return null
          const ch = h.ch
          return (
            <button key={exId} className="li" onClick={() => { haptic.tap(); onOpen(exId) }}>
              <div className="grow stack gap-4">
                <span style={{ fontWeight: 700 }}>{byId(exId).name}</span>
                <span className="small muted">{sessions} session{sessions > 1 ? 's' : ''} · last {short(last)}</span>
              </div>
              <div className="stack" style={{ alignItems: 'flex-end' }}>
                <span className="num small">{h.cur}{w ? ` ${lu}` : byId(exId).loadType === 'time' ? ' s' : ' reps'}</span>
                {ch !== 0 && <span className={`small ${ch > 0 ? 'lime' : 'dim'}`}>{ch > 0 ? '+' : '−'}{w ? fmtKg(Math.abs(ch), lu) : +Math.abs(ch).toFixed(1)}{w ? ` ${lu}` : byId(exId).loadType === 'time' ? ' s' : Math.abs(ch) === 1 ? ' rep' : ' reps'} {h.start ? 'on start number' : 'since start'}</span>}
              </div>
              <Icon n="chevron" s={14} />
            </button>
          )
        })}
        {!list.length && <p className="small muted" style={{ padding: 14 }}>No exercise matches.</p>}
      </div>
    </>
  )
}

/** The headline number of a move and its change, shared by the list and the lift screen: the estimated max (whole kg) from
 *  the start number, else the heaviest set, else the most reps in a set. null: nothing to show. */
function liftHead(p: Profile, logs: Log[], exId: string, weighted: boolean, lu: LoadUnit): { cur: number; ch: number; start: boolean } | null {
  let pts: TrendPoint[] = [], whole = false
  if (weighted) {
    const mt = maxTrend(p, logs, exId)
    if (mt.pts.length) { pts = mt.pts; whole = true } else pts = topTrend(p, logs, exId).pts
    pts = inU(pts, lu)
  } else pts = repTrend(p, logs, exId).pts
  if (!pts.length) {
    const series = liftSeries(logs, exId)
    if (!series.length) return null
    const last = series[series.length - 1]
    return { cur: weighted ? +fmtKg(toU(last.top, lu), lu) : last.most, ch: 0, start: false }
  }
  const r = (v: number) => (whole ? Math.round(v) : v)
  const cur = r(pts[pts.length - 1].v)
  return { cur, ch: pts.length > 1 ? cur - r(pts[0].v) : 0, start: !!pts[0].start }
}

/** The next planned session with this move, in the next 3 weeks: its date, and "Deload" in a deload week. */
function nextWith(p: Profile, logs: Log[], weeks: Record<number, unknown>, exId: string, lastDate?: string): { date: string; deload: boolean } | null {
  const today = iso(todayLocal())
  const from = lastDate && lastDate >= today ? iso(addDays(parseIso(lastDate), 1)) : today // logged today: the next one after
  const cur = Math.max(0, weekIndexOf(p.startDate, todayLocal()))
  const done = new Set(logs.map((l) => l.key))
  for (let w = cur; w < cur + 3; w++) {
    const plan = weekPlan(p, w, (weeks as Record<number, never>)[w], logs).filter((x) => x.day != null && !done.has(x.key)).sort((a, b) => a.day! - b.day!)
    for (const x of plan) {
      const date = iso(dateOf(p.startDate, w, x.day!))
      if (date >= from && x.exercises.some((e) => e.exId === exId)) return { date, deload: !!x.deload }
    }
  }
  return null
}

// ---------- One exercise (v1.8, samples 07 and 07b): best weight by reps and the estimated max for a lift; most reps
// in one set and block vs block for pull-ups, dips and other bodyweight moves. Logged data only, strength in white,
// deloads in blue, no lime (the screen has no next action). Bars start at 0.
/** A load already in her unit: lb on the half-pound grid (as every set reads), kg to 0.1. */
const fmtKg = (v: number, lu: LoadUnit = 'kg') => (lu === 'lb' ? `${Math.round(v * 2) / 2}` : `${+v.toFixed(1)}`)
// Loads come from the engine in kg; every tile converts them to her unit first (engine/units.ts), then formats.
const toU = (kg: number, lu: LoadUnit) => (lu === 'lb' ? kg * LB_PER_KG : kg)
const inU = (pts: TrendPoint[], lu: LoadUnit): TrendPoint[] => (lu === 'lb' ? pts.map((x) => ({ ...x, v: toU(x.v, lu) })) : pts)
/** The header's change line, from the start number or the first session: "+13 kg on your start number", "+2 since Dec 7". */
function deltaText(d: number, unit: string, first: TrendPoint) {
  const what = first.start ? 'your start number' : short(first.date)
  if (Math.abs(d) < 0.05) return `Same as ${what}`
  const lu: LoadUnit = unit.trim() === 'lb' ? 'lb' : 'kg'
  if (d < 0) return `${fmtKg(-d, lu)}${unit} under ${what}`
  return `+${fmtKg(d, lu)}${unit} ${first.start ? 'on' : 'since'} ${what}`
}

/** "+5 kg on last block." / "2.5 kg under last block." / "same as last block." A lower number is a gap, never a warning. */
function vsLast(d: number, lu: LoadUnit) {
  if (Math.abs(d) < 0.05) return <>same as last block.</>
  return d > 0 ? <><b>+{fmtKg(d, lu)} {lu}</b> on last block.</> : <><b>{fmtKg(-d, lu)} {lu}</b> under last block.</>
}

/** "Back Squat" -> BACK + squat: the last word in serif italic (the one human word of the screen). */
function ExTitle({ name }: { name: string }) {
  const parts = name.split(/(?<=[\s-])/)
  if (parts.length < 2) return <h1 className="display pf-title">{name}</h1>
  const last = parts.pop()!
  return <h1 className="display pf-title">{parts.join('')}<span className="serif">{last.toLowerCase()}</span></h1>
}

function LiftDetail({ exId }: { exId: string }) {
  const { s } = useStore()
  const ex = byId(exId)
  const weighted = ex.loadType === 'weight'
  const lu = loadUnitOf(s.profile)
  const all = liftSeries(s.logs, exId, lu, s.profile)
  const last = all[all.length - 1]
  const unit = ex.loadType === 'time' ? ' s' : ' reps'
  const next = useMemo(() => nextWith(s.profile!, s.logs, s.weeks, exId, last?.date), [s.profile, s.logs, s.weeks, exId, last?.date])
  const [list, setList] = useState(false)
  // the chart heights follow the phone's height (chartH): draw again when it changes (a fold, split screen)
  const [, setVh] = useState(0)
  useEffect(() => { const f = () => setVh(window.innerHeight); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f) }, [])
  return (
    <>
      <ExTitle name={ex.name} />
      {weighted ? <><RepBestsTile exId={exId} /><MaxTile exId={exId} /></> : <><RepTrendTile exId={exId} unit={unit} /><RepBlocksTile exId={exId} unit={unit} /></>}
      {/* Last / Next / Sessions (sample 07). The session list sits behind "All sessions", so the screen stays short (review U8) */}
      {last && <div className="tile pf-stats three">
        <div><span className="pf-sub">Last</span><span className="qty q-s"><span className="num">{weighted ? fmtKg(toU(last.set.w, lu), lu) : last.most}</span><span className="u">{weighted ? `${lu} × ${last.set.r}` : unit.trim()}</span></span><span className="pf-sub sm">{fmtDay(last.date)}</span></div>
        <div><span className="pf-sub">Next</span><span className="qty q-s"><span className="num pf-next">{next ? (next.deload ? 'Deload' : short(next.date)) : 'None'}</span></span><span className="pf-sub sm">{next ? (next.deload ? short(next.date) : 'planned') : 'in 3 weeks'}</span></div>
        <div><span className="pf-sub">Sessions</span><span className="qty q-s"><span className="num">{all.length}</span></span><button className="pf-sub sm pf-all" onClick={() => { haptic.tap(); setList((x) => !x) }}>{list ? 'Hide' : 'All sessions'}</button></div>
      </div>}
      {list && <div className="stack gap-4">
        <span className="tile-title">Recent sessions</span>
        <div className="list">
          {[...all].reverse().slice(0, 6).map((x, k) => (
            <div key={k} className="li pf-row">
              <span className="small muted" style={{ width: 56 }}>{short(x.date)}</span>
              <span className="grow small">Best set {x.best}{weighted ? '' : unit}</span>
              <span className="small muted">{weighted ? `${Math.round(toU(x.volume, lu)).toLocaleString('en-US')} ${lu} total` : `${x.reps}${unit} total`}</span>
            </div>
          ))}
        </div>
        {all.length > 6 && <span className="tiny dim">{all.length - 6} older session{all.length > 7 ? 's' : ''} in the export.</span>}
        <ExportBtn name={ex.name} header={['date', `estimated_max_${lu}`, `heaviest_${lu}`, `volume_${lu}`, 'total_reps', 'most_reps_in_a_set', 'best_set']}
          rows={all.map((x) => [x.date, +toU(x.e1rm, lu).toFixed(1), +toU(x.top, lu).toFixed(1), Math.round(toU(x.volume, lu)), x.reps, x.most, x.best])} />
      </div>}
    </>
  )
}

function RepBestsTile({ exId }: { exId: string }) {
  const { s } = useStore()
  const lu = loadUnitOf(s.profile)
  const d0 = repBests(s.profile!, s.logs, exId)
  const cv = (b: { kg: number } | null) => (b ? { ...b, kg: toU(b.kg, lu) } : null)
  const d = d0 && { ...d0, lead: { ...d0.lead, cur: cv(d0.lead.cur), last: cv(d0.lead.last) }, bars: d0.bars.map((b) => ({ ...b, cur: cv(b.cur), last: cv(b.last) })) }
  if (!d) return <div className="tile"><span className="tile-title">Best weight by reps</span><p className="pf-sub mt-4">Log a set with its weight: your best weight at each rep count shows here.</p></div>
  const { lead } = d
  const now = blockNum(s.profile!, weekIndexOf(s.profile!.startDate, todayLocal()))
  const curLabel = d.cur.block === now ? `This block, from ${short(d.cur.from)}` : `${short(d.cur.from)} to ${short(d.cur.to)}`
  const lastLabel = d.last && (d.last.block === d.cur.block - 1 ? 'Last block' : `${short(d.last.from)} to ${short(d.last.to)}`)
  const head = lead.cur ?? lead.last!
  return (
    <div className="tile">
      <div className="row between"><span className="tile-title">Best weight by reps</span>{d.last && <span className="pf-sub">This block vs last</span>}</div>
      <p className="pf-sub mt-4">Best {lead.reps} rep{lead.reps > 1 ? 's' : ''}: <b>{fmtKg(head.kg, lu)} {lu}</b>{lead.cur && lead.last ? <>, {vsLast(lead.cur.kg - lead.last.kg, lu)}</> : '.'}</p>
      <RepChart bars={d.bars} lu={lu} />
      <div className="pf-legend mt-8">
        <span><i className="pf-lg-fill" />{curLabel}</span>
        {d.last ? <span><i className="pf-lg-out" />{lastLabel}</span> : <span>Last block appears after your first deload.</span>}
      </div>
    </div>
  )
}

/** bars: values already in her unit (lu). */
function RepChart({ bars, lu }: { bars: { reps: number; cur: { kg: number } | null; last: { kg: number } | null }[]; lu: LoadUnit }) {
  const W = 322, H = chartH(92, 128, 150), T = 22, B = 30
  const top = Math.max(...bars.flatMap((b) => [b.cur?.kg ?? 0, b.last?.kg ?? 0]))
  const max = top * 1.08 || 1
  const y = (v: number) => T + ((max - v) * (H - T - B)) / max // from 0: heights compare honestly
  const slot = W / bars.length, bw = Math.min(18, slot * 0.3)
  return (
    <svg className="pf-chart mt-8" viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label={bars.map((b) => `${b.reps} reps: ${b.cur ? `${fmtKg(b.cur.kg, lu)} ${lu}` : 'none'}${b.last ? `, last block ${fmtKg(b.last.kg, lu)} ${lu}` : ''}`).join('; ')}>
      {bars.map((b, i) => {
        const cx = slot * i + slot / 2
        const both = b.cur && b.last
        const label = b.cur ?? b.last!
        return (
          <g key={b.reps}>
            {b.last && <rect x={both ? cx - bw - 2 : cx - bw / 2} y={y(b.last.kg)} width={bw} height={Math.max(1, y(0) - y(b.last.kg))} rx={3} fill="none" stroke="#8A8F96" strokeWidth={1.5} />}
            {b.cur && <rect x={both ? cx + 2 : cx - bw / 2} y={y(b.cur.kg)} width={bw} height={Math.max(1, y(0) - y(b.cur.kg))} rx={3} fill="#fff" />}
            <text x={cx} y={y(Math.max(b.cur?.kg ?? 0, b.last?.kg ?? 0)) - 7} textAnchor="middle" className={b.cur ? 'strong' : ''}>{fmtKg(label.kg, lu)}</text>
            <text x={cx} y={H - 12} textAnchor="middle" className="strong">{b.reps}</text>
          </g>
        )
      })}
      <text x={W / 2} y={H - 0.5} textAnchor="middle">reps</text>
      <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="rgba(255,255,255,.25)" />
    </svg>
  )
}

function MaxTile({ exId }: { exId: string }) {
  const { s } = useStore()
  const lu = loadUnitOf(s.profile)
  const mt = maxTrend(s.profile!, s.logs, exId)
  const { deloads, over10 } = mt, pts = inU(mt.pts, lu)
  const left = [over10 ? 'sets with more than 3 reps left' : '', deloads.length ? 'deload weeks' : ''].filter(Boolean).join(' and ')
  if (!pts.length && over10) return <TopTile exId={exId} />
  if (!pts.length) return <div className="tile"><span className="pf-sub">Estimated max</span><p className="pf-sub mt-4">Log a set of 1 to 12 reps with 3 or fewer left: your estimated max starts here.</p></div>
  const cur = pts[pts.length - 1]
  const first = pts[0]
  // An estimate in whole kg or lb (review U22): no decimals that suggest a precision it does not have
  const delta = pts.length > 1 ? deltaText(Math.round(cur.v) - Math.round(first.v), ` ${lu}`, first) : ''
  return (
    <div className="tile">
      <div className="row between" style={{ alignItems: 'flex-end', gap: 12 }}>
        <div className="stack gap-4"><span className="pf-sub">Estimated max</span><span className="qty"><span className="num">{Math.round(cur.v)}</span><span className="u">{lu}</span></span></div>
        {delta && <span className="pf-delta">{delta}</span>}
      </div>
      <TrendChart pts={pts} deloads={deloads} lu={lu} />
      {pts.length < 2 && <p className="pf-sub mt-4">One more session outside a deload week and the line starts.</p>}
      <Legend start={first.start} deload={deloads.length > 0} startText="Your start number" />
      <p className="pf-sub sm mt-8">Estimated from your best set each session, not a tested max.{left ? ` ${left[0].toUpperCase()}${left.slice(1)} are left out.` : ''}</p>
    </div>
  )
}

/** A move only logged over 10 reps: no estimated max (Epley stops at 10), its heaviest set each session instead. */
function TopTile({ exId }: { exId: string }) {
  const { s } = useStore()
  const lu = loadUnitOf(s.profile)
  const tt = topTrend(s.profile!, s.logs, exId)
  const { deloads } = tt, pts = inU(tt.pts, lu)
  if (!pts.length) return null
  const cur = pts[pts.length - 1], first = pts[0]
  return (
    <div className="tile">
      <div className="row between" style={{ alignItems: 'flex-end', gap: 12 }}>
        <div className="stack gap-4"><span className="pf-sub">Heaviest set</span><span className="qty"><span className="num">{fmtKg(cur.v, lu)}</span><span className="u">{lu}</span></span></div>
        {pts.length > 1 && <span className="pf-delta">{deltaText(cur.v - first.v, ` ${lu}`, first)}</span>}
      </div>
      <TrendChart pts={pts} deloads={deloads} lu={lu} />
      {pts.length < 2 && <p className="pf-sub mt-4">One more session outside a deload week and the line starts.</p>}
      <Legend deload={deloads.length > 0} startText="" />
      <p className="pf-sub sm mt-8">Your sets here are over 10 reps, so no estimated max. Log a set of 10 reps or fewer to start one.</p>
    </div>
  )
}

function Legend({ start, deload, startText }: { start?: boolean; deload: boolean; startText: string }) {
  if (!start && !deload) return null
  return (
    <div className="pf-legend mt-8">
      {start && <span><i className="pf-lg-dot" />{startText}</span>}
      {deload && <span><i className="pf-lg-blue" />Deload week, left out</span>}
    </div>
  )
}

/** One point per session on a time axis, a cut axis (a line, not bars), the start number hollow, the best ringed, deload
 *  sessions as blue ticks on the axis. */
function TrendChart({ pts, deloads, step, lu }: { pts: TrendPoint[]; deloads: string[]; step?: number; lu?: LoadUnit }) {
  if (pts.length < 2) return null
  const W = 322, H = chartH(62, 88, 104), T = 12, B = 20, R = 30
  const vals = pts.map((x) => x.v)
  let lo = Math.min(...vals), hi = Math.max(...vals)
  const st = step ?? niceStep((hi - lo) / 3 || Math.max(1, hi * 0.05))
  const ticks: number[] = []
  for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) ticks.push(+v.toFixed(2))
  if (!ticks.length) ticks.push(Math.round(hi / st) * st)
  lo = Math.min(lo, ticks[0]) - st * 0.3; hi = Math.max(hi, ticks[ticks.length - 1]) + st * 0.15
  const dates = [...pts.map((x) => x.date), ...deloads]
  const t0 = Math.min(...dates.map((d) => parseIso(d).getTime())), t1 = Math.max(...dates.map((d) => parseIso(d).getTime()))
  const nudge = pts[0].start && pts[1].date === pts[0].date ? 14 : 0 // a start number dated the first session's day
  const x0 = (d: string) => ((parseIso(d).getTime() - t0) / (t1 - t0 || 1)) * (W - R - 8 - nudge) + 4 + nudge
  const x = (d: string, i = -1) => x0(d) - (i === 0 && nudge ? nudge : 0)
  const y = (v: number) => T + ((hi - v) * (H - T - B)) / (hi - lo || 1)
  const best = pts.reduce((b, p, i) => (p.v >= pts[b].v ? i : b), 0)
  const firstD = dates.reduce((a, b) => (a < b ? a : b)), lastD = dates.reduce((a, b) => (a > b ? a : b))
  const mid = deloads.find((d) => x(d) > 70 && x(d) < W - R - 70)
  return (
    <svg className="pf-chart mt-12" viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label={`From ${fmtKg(pts[0].v, lu)} on ${short(pts[0].date)} to ${fmtKg(pts[pts.length - 1].v, lu)} on ${short(pts[pts.length - 1].date)}`}>
      {ticks.slice(-3).map((v) => <g key={v}><line x1={0} x2={W - R + 4} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,.07)" /><text x={W} y={y(v) + 3.5} textAnchor="end">{fmtKg(v, lu)}</text></g>)}
      <polyline points={pts.map((p, i) => `${x(p.date, i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')} fill="none" stroke="#fff" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {deloads.map((d, i) => <rect key={i} x={x(d) - 5} y={H - B - 1} width={10} height={4} rx={2} fill="#0099FF" />)}
      {pts.map((p, i) => <circle key={i} cx={x(p.date, i)} cy={y(p.v)} r={i === best ? 4.5 : 3} fill={p.start ? '#16181A' : '#fff'} stroke={i === best ? '#16181A' : p.start ? '#fff' : 'none'} strokeWidth={i === best ? 2 : 1.5} />)}
      <circle cx={x(pts[best].date, best)} cy={y(pts[best].v)} r={7.5} fill="none" stroke="#fff" strokeWidth={1} />
      <text x={0} y={H - 3}>{short(firstD)}</text>
      {mid && <text x={x(mid)} y={H - 3} textAnchor="middle">{short(mid)}</text>}
      <text x={W - R + 4} y={H - 3} textAnchor="end">{short(lastD)}</text>
    </svg>
  )
}
function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw))
  const f = raw / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p
}

function RepTrendTile({ exId, unit }: { exId: string; unit: string }) {
  const { s } = useStore()
  const { pts, deloads } = repTrend(s.profile!, s.logs, exId)
  const timed = unit.trim() === 's'
  const title = timed ? 'Longest hold in one set' : 'Most reps in one set'
  if (!pts.length) return <div className="tile"><span className="pf-sub">{title}</span><p className="pf-sub mt-4">Log a session outside a deload week: your {timed ? 'longest hold' : 'most reps in one set'} shows here.</p></div>
  const cur = pts[pts.length - 1], first = pts[0]
  const u = timed ? ' s' : ''
  const delta = pts.length > 1 ? deltaText(cur.v - first.v, u, first) : ''
  return (
    <div className="tile">
      <div className="row between" style={{ alignItems: 'flex-end', gap: 12 }}>
        <div className="stack gap-4"><span className="pf-sub">{title}</span><span className="qty"><span className="num">{cur.v}</span><span className="u">{unit.trim()}</span></span></div>
        {delta && <span className="pf-delta">{delta}</span>}
      </div>
      <TrendChart pts={pts} deloads={deloads} step={niceStep(Math.max(1, (Math.max(...pts.map((p) => p.v)) - Math.min(...pts.map((p) => p.v))) / 2))} />
      {pts.length < 2 && <p className="pf-sub mt-4">One more session outside a deload week and the line starts.</p>}
      <Legend start={first.start} deload={deloads.length > 0} startText={`Start number, ${first.v}`} />
    </div>
  )
}

function RepBlocksTile({ exId, unit }: { exId: string; unit: string }) {
  const { s } = useStore()
  const d = repBlocks(s.profile!, s.logs, exId)
  if (!d) return null
  const now = blockNum(s.profile!, weekIndexOf(s.profile!.startDate, todayLocal()))
  const curLabel = d.cur.block === now ? `This block, from ${short(d.cur.from)}` : `${short(d.cur.from)} to ${short(d.cur.to)}`
  const groups: [string, number, number | null][] = [['Most in a set', d.cur.set, d.last?.set ?? null], ['Most in a session', d.cur.session, d.last?.session ?? null]]
  return (
    <div className="tile">
      <div className="row between"><span className="tile-title">{d.last ? 'This block vs last' : 'This block'}</span><span className="pf-sub">{unit.trim()}</span></div>
      <div className="pf-pairs mt-8">
        {groups.map(([label, c, l]) => <div key={label} className="stack gap-4"><span className="pf-sub">{label}</span><PairChart cur={c} last={l} /></div>)}
      </div>
      <div className="pf-legend mt-8">
        <span><i className="pf-lg-fill" />{curLabel}</span>
        {d.last ? <span><i className="pf-lg-out" />{short(d.last.from)} to {short(d.last.to)}</span> : <span>Last block appears after your first deload.</span>}
      </div>
      {d.last && d.last.sets !== d.cur.sets && <p className="pf-sub sm mt-8">You logged {d.cur.sets} sets a session this block, {d.last.sets} the last one. Bars start at 0.</p>}
    </div>
  )
}

function PairChart({ cur, last }: { cur: number; last: number | null }) {
  const W = 150, H = chartH(74, 100, 120), T = 22, B = 2
  const max = Math.max(cur, last ?? 0) * 1.1 || 1
  const y = (v: number) => T + ((max - v) * (H - T - B)) / max
  const bw = 26
  const xs = last != null ? [W * 0.27, W * 0.73] : [W / 2]
  return (
    <svg className="pf-chart" viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label={`This block ${cur}${last != null ? `, last block ${last}` : ''}`}>
      {last != null && <><rect x={xs[0] - bw / 2} y={y(last)} width={bw} height={Math.max(1, y(0) - y(last))} rx={3} fill="none" stroke="#8A8F96" strokeWidth={1.5} /><text x={xs[0]} y={y(last) - 7} textAnchor="middle">{last}</text></>}
      <rect x={xs[xs.length - 1] - bw / 2} y={y(cur)} width={bw} height={Math.max(1, y(0) - y(cur))} rx={3} fill="#fff" />
      <text x={xs[xs.length - 1]} y={y(cur) - 7} textAnchor="middle" className="strong">{cur}</text>
      <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="rgba(255,255,255,.25)" />
    </svg>
  )
}

// ---------- Heart-rate zones ----------
type ZoneMeasure = 'pace' | 'bpm' | 'km'
function Zones({ period }: { period: Period }) {
  const { s } = useStore()
  const p = s.profile!
  const data = zonePaces(p.hr, s.logs)
  const du = distUnitOf(p) // values stay km and sec per km; labels and the export follow her unit
  const [zone, setZone] = useState<number | null>(null)
  const [m, setM] = useState<ZoneMeasure>('pace')
  const noHr = runsWithoutHr(s.logs)
  if (!p.hr) return <Why icon="heart">Set your heart-rate zones in your profile to see your pace in each zone. Faster pace at the same heart rate means your engine is growing.</Why>
  if (!data.length) return <Why icon="heart">Log your average heart rate when you finish a run: your zones fill in here.</Why>
  const cur = data.find((x) => x.zone === zone) ?? data.find((x) => x.zone === 2) ?? data[0]
  const rows = cur.points.filter((x) => x.date >= since(period))
  const pts = rows.map((x) => ({ date: x.date, value: x[m] }))
  const fmt = (v: number) => (m === 'pace' ? `${paceNum(v, du)} ${paceLabel(du)}` : m === 'bpm' ? `${Math.round(v)} bpm` : `${distNum(v, du)} ${du}`)
  const fmtD = (v: number) => (m === 'pace' ? `${paceNum(Math.abs(v), du)} ${paceLabel(du)}` : m === 'bpm' ? `${Math.round(v)} bpm` : `${distNum(v, du)} ${du}`)
  return (
    <>
      <div className="hscroll">{data.map((z) => <button key={z.zone} className={`chip ${cur.zone === z.zone ? 'on' : ''}`} onClick={() => { haptic.pick(); setZone(z.zone) }}>Z{z.zone} · {ZONE_INFO[z.zone].name}</button>)}</div>
      <div className="seg">{([['pace', 'Pace'], ['bpm', 'Heart rate'], ['km', 'Distance']] as [ZoneMeasure, string][]).map(([k, l]) => <button key={k} className={m === k ? 'on' : ''} onClick={() => { haptic.pick(); setM(k) }}>{l}</button>)}</div>
      <p className="tiny dim">Zone {cur.zone}: {zoneText(p.hr, cur.zone)}. {m === 'pace' ? 'A faster pace in the same zone means your fitness is growing.' : m === 'bpm' ? 'Average heart rate of each run in this zone.' : 'Distance of each run in this zone.'}</p>
      <Stats pts={pts} fmt={fmt} fmtD={fmtD} lowerIsBetter={m === 'pace'} />
      <div className="tile"><Chart pts={pts} fmt={fmt} lowerIsBetter={m === 'pace'} /></div>
      {rows.length > 0 && <div className="list">
        {[...rows].reverse().map((x, k) => (
          <div key={k} className="li">
            <span className="small muted" style={{ width: 64 }}>{short(x.date)}</span>
            <span className="grow small">{distNum(x.km, du).toFixed(1)} {du} · {x.bpm} bpm</span>
            <span className="num small">{paceNum(x.pace, du)} {paceLabel(du)}</span>
          </div>
        ))}
      </div>}
      <ExportBtn name={`zone ${cur.zone}`} header={['date', 'zone', `distance_${du}`, `pace_sec_per_${du}`, 'pace', 'avg_bpm']} rows={rows.map((x) => [x.date, cur.zone, distNum(x.km, du, 2), paceSec(x.pace, du), paceNum(x.pace, du), x.bpm])} />
      {noHr > 0 && <p className="tiny dim">{noHr} run{noHr > 1 ? 's' : ''} without heart rate left out.</p>}
    </>
  )
}

// ---------- Distances ----------
function Distances({ period }: { period: Period }) {
  const { s } = useStore()
  const du = distUnitOf(s.profile)
  const data = distanceBests(s, du)
  const [km, setKm] = useState<number | null>(null)
  if (!data.length) return <Why icon="run">Each run lands on its closest distance: 5K, 10K, half marathon and more. Race results you log in Dashboard count too.</Why>
  const cur = data.find((x) => x.km === km) ?? data.find((x) => x.km === 5) ?? data[0]
  const rows = cur.points.filter((x) => x.date >= since(period))
  const pts = rows.map((x) => ({ date: x.date, value: x.time }))
  return (
    <>
      <div className="hscroll">{data.map((d) => <button key={d.km} className={`chip ${cur.km === d.km ? 'on' : ''}`} onClick={() => { haptic.pick(); setKm(d.km) }}>{d.label} · {d.points.length}</button>)}</div>
      <p className="tiny dim">Runs within 10% of {cur.label} count, with the time scaled to the exact distance. Race results count too.</p>
      <Stats pts={pts} fmt={fmtClock} fmtD={fmtClock} lowerIsBetter />
      <div className="tile"><Chart pts={pts} fmt={fmtClock} lowerIsBetter /></div>
      {rows.length > 0 && <div className="list">
        {[...rows].reverse().map((x, k) => (
          <div key={k} className="li">
            <span className="small muted" style={{ width: 64 }}>{short(x.date)}</span>
            <span className="grow small">{paceNum(x.pace, du)} {paceLabel(du)}{x.source === 'race' ? ' · race' : ''}</span>
            <span className="num small">{fmtClock(x.time)}</span>
          </div>
        ))}
      </div>}
      <ExportBtn name={cur.label} header={['date', 'distance', 'time_sec', 'time', 'pace', 'source']} rows={rows.map((x) => [x.date, cur.label, x.time, fmtClock(x.time), `${paceNum(x.pace, du)} ${paceLabel(du)}`, x.source])} />
    </>
  )
}
