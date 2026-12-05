// What the member actually did in a session: every set, every km, as logged.
import { byId } from '../data/exercises'
import { META } from '../engine/plan'
import { ZONES } from '../engine/coach'
import { fmtClock, fmtDate, fmtPace, parseIso } from '../engine/dates'
import type { Log } from '../engine/types'

const EFFORT: Record<number, string> = { 6: '4 reps left', 7: '3 reps left', 8: '2 reps left', 9: '1 rep left', 10: 'Max effort' }
const FEEL: Record<string, string> = { ready: 'Ready', tired: 'Tired', sore: 'Sore or in pain' }

/** One line that sums up a logged session. */
export function logSummary(l: Log): string {
  if (l.type === 'run') return `${l.distanceKm.toFixed(1)} km · ${fmtClock(l.durationSec)}${l.distanceKm > 0 ? ` · ${fmtPace(l.durationSec / l.distanceKm)} /km` : ''}`
  const sets = l.exercises.reduce((a, e) => a + e.sets.length, 0)
  const kg = l.exercises.reduce((a, e) => a + e.sets.reduce((b, x) => b + x.w * x.r, 0), 0)
  return `${l.exercises.length} ${l.exercises.length === 1 ? 'exercise' : 'exercises'} · ${sets} ${sets === 1 ? 'set' : 'sets'}${kg ? ` · ${kg >= 1000 ? `${(kg / 1000).toFixed(1)}\u00a0t` : `${Math.round(kg).toLocaleString('en-US')}\u00a0kg`}\u00a0moved` : ''}`
}

export function LogDetail({ log }: { log: Log }) {
  return (
    <div className="stack gap-12">
      <span className="eyebrow">{fmtDate(parseIso(log.date))} · done</span>
      <h3 className="display d-m">{META[log.sessionId].title}</h3>
      <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
        <span className="chip">{fmtClock(log.durationSec)}</span>
        {log.readiness && <span className="chip">Felt: {FEEL[log.readiness]}</span>}
        {log.pain?.map((z) => <span key={z} className="chip red">Pain: {ZONES.find((x) => x.k === z)?.label}</span>)}
      </div>
      {log.type === 'strength' ? (
        <div className="list" style={{ maxHeight: '55vh', overflowY: 'auto' }}>
          {log.exercises.map((e) => {
            const ex = byId(e.exId)
            const unit = ex.loadType === 'time' ? 's' : ''
            return (
              <div key={e.exId} className="li" style={{ alignItems: 'flex-start' }}>
                <div className="stack gap-8 grow">
                  <div className="row between gap-8"><span style={{ fontWeight: 700 }}>{ex.name}</span><span className="tiny dim">{EFFORT[e.rpe] ?? `Effort ${e.rpe}/10`}</span></div>
                  <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
                    {e.sets.map((x, k) => <span key={k} className="chip num">{x.w > 0 ? `${x.w} kg × ${x.r}` : `${x.r}${unit}`}</span>)}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="stat-grid">
          <div className="stat"><div className="num">{log.distanceKm.toFixed(1)}</div><div className="tiny dim mt-8">Km</div></div>
          <div className="stat"><div className="num">{log.distanceKm > 0 ? fmtPace(log.durationSec / log.distanceKm) : '–'}</div><div className="tiny dim mt-8">Avg /km</div></div>
          <div className="stat"><div className="num">{log.avgHr ?? log.rpe}</div><div className="tiny dim mt-8">{log.avgHr ? 'Avg bpm' : 'Effort /10'}</div></div>
        </div>
      )}
    </div>
  )
}
