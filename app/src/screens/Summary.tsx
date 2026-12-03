import { Icon, Why } from '../ui/kit'
import { byId } from '../data/exercises'
import { suggest, TAG_LABEL } from '../engine/progress'
import { plannedExercises, runPlan, sessionsFor, isDeload } from '../engine/plan'
import { fmtClock, fmtPace } from '../engine/dates'
import type { Log, PlannedSession } from '../engine/types'
import { useStore } from '../store'

export function Summary({ log, session, prs, onClose }: { log: Log; session: PlannedSession; prs: string[]; onClose: () => void }) {
  const { s } = useStore()
  const p = s.profile!
  const logs = [...s.logs.filter((l) => l.key !== log.key), log]
  const doneThisWeek = logs.filter((l) => l.week === session.week).length
  const planned = sessionsFor(p).length
  const nextW = session.week + 1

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
          const nextPes = plannedExercises(p, session.id, nextW)
          return (
            <>
              <div className="stat-grid stagger">
                <div className="stat"><div className="num">{fmtClock(log.durationSec)}</div><div className="tiny dim mt-8">Time</div></div>
                <div className="stat"><div className="num">{vol >= 1000 ? `${(vol / 1000).toFixed(1)}t` : `${Math.round(vol)}`}</div><div className="tiny dim mt-8">{vol >= 1000 ? 'Volume' : 'Kg moved'}</div></div>
                <div className="stat"><div className="num">{sets}</div><div className="tiny dim mt-8">Sets</div></div>
              </div>
              {prs.length > 0 && (
                <div className="card glow stack gap-8">
                  <span className="eyebrow" style={{ color: 'var(--lime)' }}>New bests</span>
                  {prs.map((id) => <div key={id} className="row gap-8"><Icon n="trophy" s={18} /><span style={{ fontWeight: 700 }}>{byId(id).name}</span></div>)}
                </div>
              )}
              <div className="stack gap-8">
                <span className="display d-s">Next {session.title.toLowerCase()}</span>
                <p className="small muted">Built from what you just logged. {isDeload(nextW) ? 'Next week is your deload.' : ''}</p>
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
                          <span className="small muted">{sg.why}</span>
                          <span className={`chip ${sg.tag === 'up' ? 'lime-o' : sg.tag === 'down' ? 'red' : sg.tag === 'deload' ? 'blue' : 'cyan'}`} style={{ alignSelf: 'flex-start', marginTop: 4 }}>{TAG_LABEL[sg.tag]}</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </>
          )
        })() : (() => {
          const nr = runPlan(p, session.id, nextW)
          return (
            <>
              <div className="stat-grid stagger">
                <div className="stat"><div className="num">{log.distanceKm.toFixed(1)}</div><div className="tiny dim mt-8">Km</div></div>
                <div className="stat"><div className="num">{fmtClock(log.durationSec)}</div><div className="tiny dim mt-8">Time</div></div>
                <div className="stat"><div className="num">{log.distanceKm > 0 ? fmtPace(log.durationSec / log.distanceKm) : '–'}</div><div className="tiny dim mt-8">Avg /km</div></div>
              </div>
              <div className="stack gap-8">
                <span className="display d-s">Next {session.title.toLowerCase()}</span>
                <div className="card stack gap-8">
                  <span className="num lime" style={{ fontSize: 22 }}>{nr.summary}</span>
                  <span className="small muted">{nr.paceWhy}</span>
                </div>
              </div>
            </>
          )
        })()}

        <Why tone="lime" icon="heart">Recovery starts now: protein within 2 hours and 7 to 9 hours of sleep turn this session into progress.</Why>
      </div>
      <div className="player-foot"><button className="btn primary" onClick={onClose}>Done</button></div>
    </div>
  )
}
