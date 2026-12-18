// What the member actually did in a session: every set, every km (or mile), as logged.
import { byId } from '../data/exercises'
import { META } from '../engine/plan'
import { ZONES } from '../engine/coach'
import { fmtClock, fmtDate, parseIso } from '../engine/dates'
import type { Log } from '../engine/types'
import { distNum, fmtLoad, fmtVolume, paceLabel, paceNum, type DistUnit, type LoadUnit } from '../engine/units'

/** Reps left on the last set, the app's one scale (0 to 5+). A half RPE from an older log reads to the nearest rep. */
const repsLeft = (rpe: number) => { const n = Math.round(10 - rpe); return n >= 5 ? '5+ reps left' : n <= 0 ? '0 reps left' : `${n} rep${n === 1 ? '' : 's'} left` }
const FEEL: Record<string, string> = { ready: 'Ready', tired: 'Tired', sore: 'Sore or in pain', sick: 'Sick, above the neck' }

/** One line that sums up a logged session. */
export function logSummary(l: Log, lu: LoadUnit = 'kg', du: DistUnit = 'km'): string {
  if (l.type === 'run') return `${distNum(l.distanceKm, du).toFixed(1)}\u00a0${du} · ${fmtClock(l.durationSec)}${l.distanceKm > 0 ? ` · ${paceNum(l.durationSec / l.distanceKm, du)}\u00a0${paceLabel(du)}` : ''}`
  const sets = l.exercises.reduce((a, e) => a + e.sets.length, 0)
  const kg = l.exercises.reduce((a, e) => a + e.sets.reduce((b, x) => b + x.w * x.r, 0), 0)
  const vol = fmtVolume(kg, lu)
  return `${l.exercises.length} ${l.exercises.length === 1 ? 'exercise' : 'exercises'} · ${sets} ${sets === 1 ? 'set' : 'sets'}${kg ? ` · ${vol.v}\u00a0${vol.u}\u00a0moved` : ''}`
}

export function LogDetail({ log, lu = 'kg', du = 'km' }: { log: Log; lu?: LoadUnit; du?: DistUnit }) {
  return (
    <div className="stack gap-12">
      <span className="eyebrow">{fmtDate(parseIso(log.date))} · done</span>
      <h3 className="display d-m">{META[log.sessionId].title}</h3>
      <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
        {log.type === 'run' && <span className="chip">{fmtClock(log.durationSec)}</span>}
        {log.readiness && <span className="chip">Felt: {FEEL[log.readiness]}</span>}
        {log.pain?.map((z) => <span key={z} className="chip red">Pain: {ZONES.find((x) => x.k === z)?.label}</span>)}
      </div>
      {log.type === 'strength' ? (
        <div className="list" style={{ maxHeight: '55vh', overflowY: 'auto' }}>
          {log.exercises.map((e) => {
            const ex = byId(e.exId)
            const unit = ex.loadType === 'time' ? ' s' : ''
            return (
              <div key={e.exId} className="li" style={{ alignItems: 'flex-start' }}>
                <div className="stack gap-8 grow">
                  <div className="row between gap-8"><span style={{ fontWeight: 700 }}>{ex.name}</span>{ex.loadType !== 'time' && <span className="tiny dim">{repsLeft(e.rpe)}</span>}</div>
                  <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
                    {e.sets.map((x, k) => <span key={k} className="chip num">{x.w > 0 ? `${fmtLoad(x.w, lu)} × ${x.r}` : `${x.r}${unit}`}</span>)}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="stat-grid">
          <div className="stat"><div className="num">{distNum(log.distanceKm, du).toFixed(1)}</div><div className="tiny dim mt-8">{du === 'mi' ? 'Miles' : 'Km'}</div></div>
          <div className="stat"><div className="num">{log.distanceKm > 0 ? paceNum(log.durationSec / log.distanceKm, du) : '–'}</div><div className="tiny dim mt-8">Avg {paceLabel(du)}</div></div>
          <div className="stat"><div className="num">{log.avgHr ?? log.rpe}</div><div className="tiny dim mt-8">{log.avgHr ? 'Avg bpm' : 'Effort /10'}</div></div>
        </div>
      )}
    </div>
  )
}
