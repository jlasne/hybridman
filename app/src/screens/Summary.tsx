import { useState } from 'react'
import { Icon, haptic, Gloss } from '../ui/kit'
import { byId } from '../data/exercises'
import { suggest, TAG_LABEL } from '../engine/progress'
import { deloadWeek, sessionsFor, weekPlan } from '../engine/plan'
import { ZONES } from '../engine/coach'
import { fmtClock, fmtPace } from '../engine/dates'
import type { BodyZone, Log, PlannedSession } from '../engine/types'
import { useStore } from '../store'
import { better, defaultMetrics, fmtDelta, fmtValue, series } from '../engine/metrics'

export function Summary({ log, session, prs, onClose }: { log: Log; session: PlannedSession; prs: string[]; onClose: () => void }) {
  const { s, d } = useStore()
  const p = s.profile!
  const [pain, setPain] = useState<BodyZone[]>(log.pain ?? [])
  const cur = { ...log, ...(pain.length ? { pain } : { pain: undefined }) } as Log
  const logs = [...s.logs.filter((l) => l.key !== log.key), cur]
  const togglePain = (z: BodyZone | null) => {
    haptic.tap()
    const next = z == null ? [] : pain.includes(z) ? pain.filter((x) => x !== z) : [...pain, z]
    setPain(next)
    d({ t: 'log', log: { ...log, pain: next.length ? next : undefined } as Log })
  }
  const doneThisWeek = logs.filter((l) => l.week === session.week).length
  const planned = sessionsFor(p).length
  const nextW = session.week + 1
  const nextSess = weekPlan(p, nextW, s.weeks[nextW], logs).find((x) => x.id === session.id)
  // Progress feeling: every metric this session moved, against the previous value
  const all = s.metrics ?? defaultMetrics(p)
  const focusIds = (p.focus ?? []).map((f) => f.metricId)
  const moved = all.flatMap((m) => {
    if (m.kind !== 'lift' && m.kind !== 'z2pace' && m.kind !== 'total') return []
    const pts = series(m, { ...s, logs }, all)
    const last = pts[pts.length - 1]
    if (!last || last.date !== log.date) return []
    const prev = [...pts].reverse().find((x) => x.date < log.date)
    return [{ m, value: last.value, delta: prev ? last.value - prev.value : null, focus: focusIds.includes(m.id) }]
  }).sort((a, b) => Number(b.focus) - Number(a.focus) || Number(b.delta != null && b.delta !== 0) - Number(a.delta != null && a.delta !== 0))
  // 3 lines at most: new bests first, then starred metrics, then what moved
  const covered = new Set(moved.map((x) => x.m.exId).filter(Boolean))
  const extraPrs = prs.filter((id) => !covered.has(id)).slice(0, 2)
  const shown = moved.slice(0, 3 - extraPrs.length)
  const [showNext, setShowNext] = useState(false)

  return (
    <div className="player">
      <div className="player-body stack gap-16" style={{ paddingTop: 'calc(var(--top) + 28px)' }}>
        <div className="stack gap-12 stagger" style={{ alignItems: 'center', textAlign: 'center' }}>
          <div className="burst"><div><Icon n="check" s={30} w={3} /></div></div>
          <span className="eyebrow">{session.title} · done</span>
          <h1 className="display d-xl"><span className="sheen">{p.name ? `Nice work, ${p.name}` : 'Nice work'}</span></h1>
          <p className="muted">{doneThisWeek} of {planned} sessions this week{doneThisWeek >= planned ? ': week complete.' : '.'}</p>
        </div>

        {log.type === 'strength' ? (() => {
          const vol = log.exercises.reduce((a, e) => a + e.sets.reduce((b, x) => b + x.w * x.r, 0), 0)
          const sets = log.exercises.reduce((a, e) => a + e.sets.length, 0)
          const nextPes = nextSess?.exercises ?? []
          return (
            <>
              <div className="stat-grid stagger">
                <div className="stat"><div className="num">{fmtClock(log.durationSec)}</div><div className="tiny dim mt-8">Time</div></div>
                <div className="stat"><div className="num">{vol >= 1000 ? `${(vol / 1000).toFixed(1)}t` : `${Math.round(vol)}`}</div><div className="tiny dim mt-8">{vol >= 1000 ? 'Volume' : 'Kg moved'}</div></div>
                <div className="stat"><div className="num">{sets}</div><div className="tiny dim mt-8">Sets</div></div>
              </div>
              {nextPes.length > 0 && <button className="card tight row between press" onClick={() => setShowNext(!showNext)}>
                <div className="stack" style={{ textAlign: 'left' }}><span style={{ fontWeight: 700 }}>Next {session.title.toLowerCase()}</span><span className="small muted">Built from what you just logged{deloadWeek(p, nextW) ? ', deload week' : ''}</span></div>
                <span style={{ display: 'flex', transform: showNext ? 'rotate(90deg)' : undefined }}><Icon n="chevron" s={16} /></span>
              </button>}
              {showNext && <div className="stack gap-8">
                <div className="list">
                  {nextPes.map((pe) => {
                    const sg = suggest(p, logs, pe, nextW)
                    const ex = byId(pe.exId)
                    return (
                      <div key={pe.slot} className="li" style={{ alignItems: 'flex-start' }}>
                        <div className="stack gap-4 grow">
                          <div className="row between gap-8">
                            <span style={{ fontWeight: 700 }}>{ex.name}</span>
                            <span className="num lime" style={{ whiteSpace: 'nowrap' }}>{sg.weight != null ? `${sg.weight} kg` : ''} {sg.sets}×{sg.reps}{ex.loadType === 'time' ? 's' : ''}</span>
                          </div>
                          <span className="small muted"><Gloss text={sg.why} /></span>
                          <span className={`chip ${sg.tag === 'up' ? 'lime-o' : sg.tag === 'down' ? 'red' : sg.tag === 'deload' ? 'blue' : 'cyan'}`} style={{ alignSelf: 'flex-start', marginTop: 4 }}>{TAG_LABEL[sg.tag]}</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>}
            </>
          )
        })() : (() => {
          const nr = nextSess?.run
          return (
            <>
              <div className="stat-grid stagger">
                <div className="stat"><div className="num">{log.distanceKm.toFixed(1)}</div><div className="tiny dim mt-8">Km</div></div>
                <div className="stat"><div className="num">{fmtClock(log.durationSec)}</div><div className="tiny dim mt-8">Time</div></div>
                <div className="stat"><div className="num">{log.distanceKm > 0 ? fmtPace(log.durationSec / log.distanceKm) : '–'}</div><div className="tiny dim mt-8">Avg /km</div></div>
              </div>
              {nr && <div className="stack gap-8">
                <span className="display d-s">Next {nextSess!.title.toLowerCase()}</span>
                <div className="card stack gap-8">
                  <span className="num lime" style={{ fontSize: 22 }}>{nr.summary}</span>
                  <span className="small muted"><Gloss text={nr.paceWhy} /></span>
                </div>
              </div>}
            </>
          )
        })()}

        {(shown.length > 0 || extraPrs.length > 0) && (
          <div className="card stack gap-8">
            <span className="eyebrow" style={{ color: 'var(--lime)' }}>Your numbers today</span>
            {extraPrs.map((id) => <div key={id} className="row between gap-8"><span style={{ fontWeight: 700 }}>{byId(id).name}</span><span className="row gap-8 tiny lime"><Icon n="trophy" s={14} /><span>New best</span></span></div>)}
            {shown.map(({ m, value, delta, focus }) => {
              const good = delta != null && (better(m) === 'up' ? delta > 0 : delta < 0)
              return (
                <div key={m.id} className="row between gap-8">
                  <div className="stack"><span style={{ fontWeight: 700 }}>{focus ? '★ ' : ''}{m.label}</span><span className="tiny dim">{m.kind === 'z2pace' ? 'Zone 2 pace' : m.kind === 'total' ? 'Total' : 'Estimated max'}</span></div>
                  <div className="stack" style={{ alignItems: 'flex-end' }}>
                    <span className="num">{fmtValue(m, value)}</span>
                    <span className={`tiny ${good ? 'lime' : 'dim'}`}>{delta == null ? 'First value: your baseline' : delta === 0 ? 'Same as last time' : `${fmtDelta(m, delta)} vs last time`}</span>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <div className="card stack gap-12">
          <div className="stack gap-4">
            <span className="display d-xs">Any pain during the session?</span>
            <span className="small muted">Optional. The plan protects the zone until 2 sessions in a row are pain-free.</span>
          </div>
          <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
            <button className={`chip ${pain.length ? '' : 'on'}`} onClick={() => togglePain(null)}>No pain</button>
            {ZONES.map((z) => <button key={z.k} className={`chip ${pain.includes(z.k) ? 'red' : ''}`} onClick={() => togglePain(z.k)}>{z.label}</button>)}
          </div>
          {pain.length > 0 && <p className="small" style={{ color: '#ffb4ad' }}>Noted. Your next sessions swap or lighten the moves that load it. Sharp pain, swelling or pain at rest: see a physio.</p>}
        </div>
      </div>
      <div className="player-foot"><button className="btn primary" onClick={onClose}>Done</button></div>
    </div>
  )
}
