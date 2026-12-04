import { Icon, Why, Gloss } from '../ui/kit'
import { CoachNotes } from '../ui/CoachNotes'
import { byId } from '../data/exercises'
import { suggest, TAG_LABEL } from '../engine/progress'
import { DAY_LONG, fmtClock, fmtPace } from '../engine/dates'
import type { PlannedSession } from '../engine/types'
import { useStore } from '../store'

export function SessionPreview({ s: sess, onStart, startLabel }: { s: PlannedSession; onStart?: () => void; startLabel?: string }) {
  const { s } = useStore()
  const p = s.profile!
  const log = s.logs.find((l) => l.key === sess.key)
  const done = !!log
  return (
    <div className="stack gap-12">
      <span className="eyebrow">{sess.day != null ? DAY_LONG[sess.day] : 'Not scheduled'} · {sess.durationMin} min</span>
      <h3 className="display d-l">{sess.title}</h3>
      <Why>{sess.why}</Why>
      {!done && <CoachNotes notes={sess.notes} />}
      {log ? (
        <>
          <div className="stat-grid">
            <div className="stat"><div className="num">{fmtClock(log.durationSec)}</div><div className="tiny dim mt-8">Time</div></div>
            {log.type === 'run'
              ? <><div className="stat"><div className="num cyan">{log.distanceKm.toFixed(1)}</div><div className="tiny dim mt-8">Km</div></div><div className="stat"><div className="num">{log.distanceKm ? fmtPace(log.durationSec / log.distanceKm) : '–'}</div><div className="tiny dim mt-8">Pace /km</div></div></>
              : <><div className="stat"><div className="num">{log.exercises.reduce((a, e) => a + e.sets.length, 0)}</div><div className="tiny dim mt-8">Sets</div></div><div className="stat"><div className="num lime">{(log.exercises.reduce((a, e) => a + e.sets.reduce((b, x) => b + x.w * x.r, 0), 0) / 1000).toFixed(1)}t</div><div className="tiny dim mt-8">Volume</div></div></>}
          </div>
          {log.type === 'strength' && (
            <div className="list">
              {log.exercises.map((e) => (
                <div key={e.exId} className="li" style={{ alignItems: 'flex-start' }}>
                  <div className="grow stack gap-4">
                    <div className="row between gap-8"><span style={{ fontWeight: 700 }}>{byId(e.exId).name}</span><span className="small muted">RPE {e.rpe}</span></div>
                    <span className="num small muted">{e.sets.map((x) => x.w ? `${x.w}×${x.r}` : `${x.r}`).join('  ·  ')}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : sess.kind === 'strength' ? (
        <div className="list">
          {sess.exercises.map((pe) => {
            const sg = suggest(p, s.logs, pe, sess.week)
            const ex = byId(pe.exId)
            return (
              <div key={pe.slot} className="li" style={{ alignItems: 'flex-start' }}>
                <div className="ex-thumb" style={{ width: 40, height: 40 }}>{ex.poster ? <img src={ex.poster} alt="" /> : <Icon n="dumbbell" s={18} />}</div>
                <div className="grow stack gap-4">
                  <div className="row between gap-8"><span style={{ fontWeight: 700 }}>{ex.name}</span>
                    <span className="num small" style={{ whiteSpace: 'nowrap' }}>{sg.weight != null ? `${sg.weight} kg · ` : ''}{sg.sets}×{sg.reps}{ex.loadType === 'time' ? 's' : ''}</span></div>
                  <span className="small muted"><Gloss text={sg.why} /></span>
                  <span className={`chip ${sg.tag === 'up' ? 'lime-o' : sg.tag === 'down' ? 'red' : sg.tag === 'deload' ? 'blue' : 'cyan'}`} style={{ alignSelf: 'flex-start' }}>{TAG_LABEL[sg.tag]}</span>
                </div>
              </div>
            )
          })}
        </div>
      ) : sess.run && (
        <>
          <div className="card row between"><span className="num lime" style={{ fontSize: 22 }}>{sess.run.summary}</span><span className="muted small">{sess.run.distanceKm} km</span></div>
          <p className="small muted"><Gloss text={sess.run.paceWhy} /></p>
          <ul className="step-list">
            {sess.run.steps.slice(0, 7).map((st, k) => (
              <li key={k}><span className={`step-bar ${st.kind}`} /><span className="grow">{st.label}</span><span className="num small">{st.distanceM ? `${st.distanceM} m` : fmtClock(st.durationSec ?? 0)}{st.pace ? <span className="dim"> · {fmtPace(st.pace)}</span> : null}</span></li>
            ))}
            {sess.run.steps.length > 7 && <li className="small dim">+ {sess.run.steps.length - 7} more steps</li>}
          </ul>
        </>
      )}
      {onStart && !done && <button className="btn lime mt-8" onClick={onStart}><Icon n="play" s={16} /> {startLabel ?? 'Start session'}</button>}
      {done && <div className="chip on" style={{ alignSelf: 'flex-start' }}><Icon n="check" s={12} w={3} /> Done</div>}
    </div>
  )
}
