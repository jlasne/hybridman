// Performance explorer: pick an exercise, a heart-rate zone or a distance, filter the period,
// read the evolution and export the data.
import { useMemo, useState } from 'react'
import { Icon, Why, haptic } from '../ui/kit'
import { byId, PATTERN_LABEL, type Pattern } from '../data/exercises'
import { addDays, fmtClock, fmtPace, iso, parseIso, todayLocal } from '../engine/dates'
import { ZONE_INFO, zoneText } from '../engine/hr'
import { distanceBests, liftSeries, loggedExercises, runsWithoutHr, zonePaces, type LiftMeasure } from '../engine/perf'
import { exportCsv } from '../native'
import { useStore } from '../store'
import { useBack } from '../back'

type View = 'lifts' | 'zones' | 'distances'
type Period = 28 | 91 | 365 | 0
type Pt = { date: string; value: number }
const PERIODS: [Period, string][] = [[28, '4 weeks'], [91, '3 months'], [365, '1 year'], [0, 'All']]
const short = (d: string) => parseIso(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const since = (p: Period) => (p ? iso(addDays(todayLocal(), -p)) : '')

export default function Performance({ onClose }: { onClose: () => void }) {
  const { s } = useStore()
  const p = s.profile!
  const [view, setView] = useState<View>('lifts')
  const [period, setPeriod] = useState<Period>(91)
  const [ex, setEx] = useState<string | null>(null)
  // Header back and Android Back: the exercise first, then the list, then Progress
  const back = () => (ex ? setEx(null) : onClose())
  useBack(true, back)
  const views: [View, string][] = p.mode === 'hybrid' ? [['lifts', 'Exercises'], ['zones', 'Heart rate'], ['distances', 'Distances']] : [['lifts', 'Exercises']]
  return (
    <div className="player">
      <div className="player-top">
        <button className="icon-btn" onClick={() => { haptic.tap(); back() }} aria-label="Back"><Icon n="back" s={18} /></button>
        <span className="display d-s">{ex ? byId(ex).name : 'Your performance'}</span>
      </div>
      <div className="player-body stack gap-16">
        {!ex && views.length > 1 && <div className="seg">{views.map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => { haptic.pick(); setView(k) }}>{l}</button>)}</div>}
        {(ex || view !== 'lifts') && <Periods v={period} set={setPeriod} />}
        {ex ? <LiftDetail exId={ex} period={period} /> : view === 'lifts' ? <Lifts onOpen={setEx} /> : view === 'zones' ? <Zones period={period} /> : <Distances period={period} />}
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
  const [q, setQ] = useState('')
  const [pat, setPat] = useState<Pattern | null>(null)
  const all = useMemo(() => loggedExercises(s.logs), [s.logs])
  if (!all.length) return <Why icon="info">Every exercise you log shows up here, with its estimated max, heaviest set and volume over time.</Why>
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
          const pts = liftSeries(s.logs, exId)
          const w = byId(exId).loadType === 'weight'
          const v = (x: (typeof pts)[number]) => (w ? x.e1rm : x.reps)
          const ch = pts.length > 1 ? v(pts[pts.length - 1]) - v(pts[0]) : 0
          return (
            <button key={exId} className="li" onClick={() => { haptic.tap(); onOpen(exId) }}>
              <div className="grow stack gap-4">
                <span style={{ fontWeight: 700 }}>{byId(exId).name}</span>
                <span className="small muted">{sessions} session{sessions > 1 ? 's' : ''} · last {short(last)}</span>
              </div>
              <div className="stack" style={{ alignItems: 'flex-end' }}>
                <span className="num small">{v(pts[pts.length - 1])}{w ? ' kg' : byId(exId).loadType === 'time' ? ' s' : ' reps'}</span>
                {ch !== 0 && <span className={`small ${ch > 0 ? 'lime' : 'dim'}`}>{ch > 0 ? '+' : '−'}{+Math.abs(ch).toFixed(1)}{w ? ' kg' : byId(exId).loadType === 'time' ? ' s' : ' reps'} since start</span>}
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

function LiftDetail({ exId, period }: { exId: string; period: Period }) {
  const { s } = useStore()
  const weighted = byId(exId).loadType === 'weight'
  const timed = byId(exId).loadType === 'time'
  const [m, setM] = useState<LiftMeasure>(weighted ? 'e1rm' : 'reps')
  const all = liftSeries(s.logs, exId)
  const rows = all.filter((x) => x.date >= since(period))
  const pts = rows.map((x) => ({ date: x.date, value: x[m] }))
  const unit = m === 'reps' ? (timed ? ' s' : ' reps') : ' kg'
  const fmt = (v: number) => `${+v.toFixed(1)}${unit}`
  const opts: [LiftMeasure, string][] = weighted ? [['e1rm', 'Est. max'], ['top', 'Heaviest'], ['volume', 'Volume'], ['reps', 'Reps']] : [['reps', timed ? 'Total time' : 'Total reps']]
  const help: Record<LiftMeasure, string> = {
    e1rm: 'Estimated max: the weight you could lift once, from your best set. The fairest way to compare sessions.',
    top: 'Heaviest set: the most weight you put on the bar that day.',
    volume: 'Volume: kg × reps over all sets. It shows how much work you did.',
    reps: timed ? 'Total time held over all sets.' : 'Total reps over all sets.',
  }
  return (
    <>
      {opts.length > 1 && <div className="seg">{opts.map(([k, l]) => <button key={k} className={m === k ? 'on' : ''} onClick={() => { haptic.pick(); setM(k) }}>{l}</button>)}</div>}
      <p className="tiny dim">{help[m]}</p>
      <Stats pts={pts} fmt={fmt} fmtD={fmt} />
      <div className="card"><Chart pts={pts} fmt={fmt} /></div>
      {rows.length > 0 && <div className="list">
        {[...rows].reverse().map((x, k) => (
          <div key={k} className="li">
            <span className="small muted" style={{ width: 64 }}>{short(x.date)}</span>
            <span className="grow small">Best set {x.best}{weighted ? '' : timed ? ' s' : ' reps'}</span>
            <span className="num small">{fmt(x[m])}</span>
          </div>
        ))}
      </div>}
      <ExportBtn name={byId(exId).name} header={['date', 'estimated_max_kg', 'heaviest_kg', 'volume_kg', 'total_reps', 'best_set']} rows={rows.map((x) => [x.date, x.e1rm, x.top, x.volume, x.reps, x.best])} />
    </>
  )
}

// ---------- Heart-rate zones ----------
type ZoneMeasure = 'pace' | 'bpm' | 'km'
function Zones({ period }: { period: Period }) {
  const { s } = useStore()
  const p = s.profile!
  const data = zonePaces(p.hr, s.logs)
  const [zone, setZone] = useState<number | null>(null)
  const [m, setM] = useState<ZoneMeasure>('pace')
  const noHr = runsWithoutHr(s.logs)
  if (!p.hr) return <Why icon="heart">Set your heart-rate zones in your profile to see your pace in each zone. Faster pace at the same heart rate means your engine is growing.</Why>
  if (!data.length) return <Why icon="heart">Log your average heart rate when you finish a run: your zones fill in here.</Why>
  const cur = data.find((x) => x.zone === zone) ?? data.find((x) => x.zone === 2) ?? data[0]
  const rows = cur.points.filter((x) => x.date >= since(period))
  const pts = rows.map((x) => ({ date: x.date, value: x[m] }))
  const fmt = (v: number) => (m === 'pace' ? `${fmtPace(v)} /km` : m === 'bpm' ? `${Math.round(v)} bpm` : `${+v.toFixed(1)} km`)
  const fmtD = (v: number) => (m === 'pace' ? `${fmtClock(v)} /km` : m === 'bpm' ? `${Math.round(v)} bpm` : `${+v.toFixed(1)} km`)
  return (
    <>
      <div className="hscroll">{data.map((z) => <button key={z.zone} className={`chip ${cur.zone === z.zone ? 'on' : ''}`} onClick={() => { haptic.pick(); setZone(z.zone) }}>Z{z.zone} · {ZONE_INFO[z.zone].name}</button>)}</div>
      <div className="seg">{([['pace', 'Pace'], ['bpm', 'Heart rate'], ['km', 'Distance']] as [ZoneMeasure, string][]).map(([k, l]) => <button key={k} className={m === k ? 'on' : ''} onClick={() => { haptic.pick(); setM(k) }}>{l}</button>)}</div>
      <p className="tiny dim">Zone {cur.zone}: {zoneText(p.hr, cur.zone)}. {m === 'pace' ? 'A faster pace in the same zone means your fitness is growing.' : m === 'bpm' ? 'Average heart rate of each run in this zone.' : 'Distance of each run in this zone.'}</p>
      <Stats pts={pts} fmt={fmt} fmtD={fmtD} lowerIsBetter={m === 'pace'} />
      <div className="card"><Chart pts={pts} fmt={fmt} lowerIsBetter={m === 'pace'} /></div>
      {rows.length > 0 && <div className="list">
        {[...rows].reverse().map((x, k) => (
          <div key={k} className="li">
            <span className="small muted" style={{ width: 64 }}>{short(x.date)}</span>
            <span className="grow small">{x.km.toFixed(1)} km · {x.bpm} bpm</span>
            <span className="num small">{fmtPace(x.pace)} /km</span>
          </div>
        ))}
      </div>}
      <ExportBtn name={`zone ${cur.zone}`} header={['date', 'zone', 'distance_km', 'pace_sec_per_km', 'pace', 'avg_bpm']} rows={rows.map((x) => [x.date, cur.zone, x.km, x.pace, fmtPace(x.pace), x.bpm])} />
      {noHr > 0 && <p className="tiny dim">{noHr} run{noHr > 1 ? 's' : ''} without heart rate left out.</p>}
    </>
  )
}

// ---------- Distances ----------
function Distances({ period }: { period: Period }) {
  const { s } = useStore()
  const data = distanceBests(s)
  const [km, setKm] = useState<number | null>(null)
  if (!data.length) return <Why icon="run">Each run lands on its closest distance: 5 km, 10 km, half marathon and more. Race results you log in Progress count too.</Why>
  const cur = data.find((x) => x.km === km) ?? data.find((x) => x.km === 5) ?? data[0]
  const rows = cur.points.filter((x) => x.date >= since(period))
  const pts = rows.map((x) => ({ date: x.date, value: x.time }))
  return (
    <>
      <div className="hscroll">{data.map((d) => <button key={d.km} className={`chip ${cur.km === d.km ? 'on' : ''}`} onClick={() => { haptic.pick(); setKm(d.km) }}>{d.label} · {d.points.length}</button>)}</div>
      <p className="tiny dim">Runs within 10% of {cur.label} count, with the time scaled to the exact distance. Race results count too.</p>
      <Stats pts={pts} fmt={fmtClock} fmtD={fmtClock} lowerIsBetter />
      <div className="card"><Chart pts={pts} fmt={fmtClock} lowerIsBetter /></div>
      {rows.length > 0 && <div className="list">
        {[...rows].reverse().map((x, k) => (
          <div key={k} className="li">
            <span className="small muted" style={{ width: 64 }}>{short(x.date)}</span>
            <span className="grow small">{fmtPace(x.pace)} /km{x.source === 'race' ? ' · race' : ''}</span>
            <span className="num small">{fmtClock(x.time)}</span>
          </div>
        ))}
      </div>}
      <ExportBtn name={cur.label} header={['date', 'distance', 'time_sec', 'time', 'pace', 'source']} rows={rows.map((x) => [x.date, cur.label, x.time, fmtClock(x.time), fmtPace(x.pace), x.source])} />
    </>
  )
}
