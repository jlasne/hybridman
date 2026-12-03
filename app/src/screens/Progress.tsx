import { useMemo, useState } from 'react'
import { Icon } from '../ui/kit'
import { byId } from '../data/exercises'
import { e1rm, history } from '../engine/progress'
import { fmtPace } from '../engine/dates'
import { sessionsFor } from '../engine/plan'
import type { RunLog, StrengthLog } from '../engine/types'
import { currentWeek, useStore } from '../store'

export default function Progress() {
  const { s } = useStore()
  const p = s.profile!
  const cw = currentWeek(p)
  const str = s.logs.filter((l): l is StrengthLog => l.type === 'strength')
  const runs = s.logs.filter((l): l is RunLog => l.type === 'run')
  const lifted = useMemo(() => {
    const ids = new Map<string, number>()
    for (const l of str) for (const e of l.exercises) if (byId(e.exId).loadType === 'weight') ids.set(e.exId, (ids.get(e.exId) ?? 0) + 1)
    return [...ids.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  }, [str])
  const [sel, setSel] = useState<string | null>(null)
  const exId = sel ?? lifted[0]
  const planned = sessionsFor(p).length
  const weeks = Array.from({ length: 6 }, (_, k) => cw - 5 + k).filter((w) => w >= 0)

  if (!s.logs.length) return (
    <div className="screen">
      <div className="top"><span className="display d-l">Progress</span></div>
      <div className="card hero-card stack gap-12" style={{ minHeight: 260, justifyContent: 'center' }}>
        <div className="lanes"><i /><i /><i /></div>
        <h2 className="display d-l">Your progress starts with session 1</h2>
        <p className="muted small">Log one session and you’ll see your loads, your bests and your consistency here.</p>
      </div>
    </div>
  )

  const hist = exId ? history(s.logs, exId) : []
  const pts = hist.map((h) => Math.max(...h.log.sets.map((x) => e1rm(x.w, x.r))))
  const tops = hist.map((h) => Math.max(...h.log.sets.map((x) => x.w)))
  const totalKm = runs.reduce((a, r) => a + r.distanceKm, 0)
  const easyRuns = runs.filter((r) => r.sessionId !== 'intervals' && r.distanceKm > 0)
  const avgEasy = easyRuns.length ? easyRuns.reduce((a, r) => a + r.durationSec / r.distanceKm, 0) / easyRuns.length : 0

  return (
    <div className="screen">
      <div className="top"><span className="display d-l">Progress</span></div>
      <div className="stack gap-16 stagger">
        <div className="stat-grid">
          <div className="stat"><div className="num lime">{s.logs.length}</div><div className="tiny dim mt-8">Sessions</div></div>
          <div className="stat"><div className="num">{str.reduce((a, l) => a + l.exercises.reduce((b, e) => b + e.sets.length, 0), 0)}</div><div className="tiny dim mt-8">Sets</div></div>
          <div className="stat"><div className="num cyan">{p.mode === 'hybrid' ? totalKm.toFixed(0) : (str.reduce((a, l) => a + l.exercises.reduce((b, e) => b + e.sets.reduce((c, x) => c + x.w * x.r, 0), 0), 0) / 1000).toFixed(1)}</div><div className="tiny dim mt-8">{p.mode === 'hybrid' ? 'Km run' : 'Tonnes'}</div></div>
        </div>

        <div className="card stack gap-12">
          <div className="row between"><span className="display d-xs">Consistency</span><span className="small muted">sessions per week</span></div>
          <div className="bars">
            {weeks.map((w) => {
              const n = s.logs.filter((l) => l.week === w).length
              return (
                <div key={w}>
                  <span className="tiny" style={{ color: n >= planned ? 'var(--lime)' : 'var(--gray)' }}>{n}</span>
                  <div className={`bar ${n >= planned ? 'full' : n ? 'part' : ''}`} style={{ height: `${Math.max(4, (n / planned) * 80)}%` }} />
                  <span className="tiny dim">{w === cw ? 'Now' : `W${w + 1}`}</span>
                </div>
              )
            })}
          </div>
        </div>

        {lifted.length > 0 && (
          <div className="card stack gap-12">
            <span className="display d-xs">Strength</span>
            <div className="hscroll">{lifted.map((id) => <button key={id} className={`chip ${id === exId ? 'on' : ''}`} onClick={() => setSel(id)}>{byId(id).name}</button>)}</div>
            {pts.length > 0 && (
              <>
                <div className="row between" style={{ alignItems: 'flex-end' }}>
                  <div className="stack"><span className="small muted">Estimated max</span><span className="num" style={{ fontSize: 34 }}>{Math.round(pts[pts.length - 1])} <span className="small muted">kg</span></span></div>
                  {pts.length > 1 && <span className={`chip ${pts[pts.length - 1] >= pts[0] ? 'lime-o' : 'red'}`}>{pts[pts.length - 1] >= pts[0] ? '+' : ''}{(pts[pts.length - 1] - pts[0]).toFixed(1)} kg since start</span>}
                </div>
                <LineChart values={pts} />
                <div className="row between small muted"><span>Top set: {tops[tops.length - 1]} kg</span><span>{pts.length} sessions</span></div>
              </>
            )}
          </div>
        )}

        {p.mode === 'hybrid' && (
          <div className="card stack gap-12">
            <span className="display d-xs">Running</span>
            <div className="bars" style={{ height: 90 }}>
              {weeks.map((w) => {
                const km = runs.filter((r) => r.week === w).reduce((a, r) => a + r.distanceKm, 0)
                const max = Math.max(1, ...weeks.map((ww) => runs.filter((r) => r.week === ww).reduce((a, r) => a + r.distanceKm, 0)))
                return (
                  <div key={w}><span className="tiny" style={{ color: 'var(--cyan)' }}>{km ? km.toFixed(0) : ''}</span><div className="bar" style={{ height: `${Math.max(4, (km / max) * 80)}%`, background: km ? 'var(--cyan)' : undefined }} /><span className="tiny dim">{w === cw ? 'Now' : `W${w + 1}`}</span></div>
                )
              })}
            </div>
            <div className="row between small"><span className="muted">Average easy pace</span><span className="num">{avgEasy ? `${fmtPace(avgEasy)} /km` : '–'}</span></div>
          </div>
        )}

        <div className="stack gap-8">
          <span className="display d-s">Best lifts</span>
          <div className="list">
            {lifted.slice(0, 6).map((id) => {
              const h = history(s.logs, id)
              let best = { w: 0, r: 0, e: 0 }
              for (const x of h) for (const st of x.log.sets) { const e = e1rm(st.w, st.r); if (e > best.e) best = { w: st.w, r: st.r, e } }
              return (
                <div key={id} className="li">
                  <Icon n="trophy" s={18} />
                  <span className="grow" style={{ fontWeight: 700 }}>{byId(id).name}</span>
                  <span className="num">{best.w} kg × {best.r}</span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

function LineChart({ values }: { values: number[] }) {
  const W = 320, H = 110, pad = 8
  if (values.length < 2) return <div className="small dim">One more session to draw the trend.</div>
  const min = Math.min(...values) * 0.98, max = Math.max(...values) * 1.02
  const x = (i: number) => pad + (i / (values.length - 1)) * (W - pad * 2)
  const y = (v: number) => H - pad - ((v - min) / (max - min || 1)) * (H - pad * 2)
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} aria-label="Estimated max trend">
      <defs>
        <linearGradient id="lg" x1="0" x2="1"><stop offset="0" stopColor="#E0FBAC" /><stop offset=".5" stopColor="#24C7D6" /><stop offset="1" stopColor="#0099FF" /></linearGradient>
        <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#24C7D6" stopOpacity=".25" /><stop offset="1" stopColor="#24C7D6" stopOpacity="0" /></linearGradient>
      </defs>
      <path d={`${d} L${x(values.length - 1)},${H} L${x(0)},${H} Z`} fill="url(#fill)" />
      <path d={d} fill="none" stroke="url(#lg)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={i === values.length - 1 ? 4.5 : 2.5} fill={i === values.length - 1 ? '#E0FBAC' : '#24C7D6'} />)}
    </svg>
  )
}
