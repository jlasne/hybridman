// A session before it starts (or after it is done): every exercise with its load and why, or the run's steps.
// Opened from Today and from Program's week. The lime button is the sheet's one next action. Before the numbers guide
// is done, it opens the guide instead of the session (App.tsx start), and its label says so.
// v1.8 declutter: no "Main lift" line (the list below shows it), a tag chip only when the load changes.
import { Icon, Qty, Why, Gloss, haptic } from '../ui/kit'
import { CoachNotes } from '../ui/CoachNotes'
import { byId } from '../data/exercises'
import { maxesToAsk, suggest, TAG_LABEL, type Tag } from '../engine/progress'
import { guideFlow, guideSteps } from '../engine/guide'
import { DAY_LONG, dateOf, fmtClock, fmtDur, fmtPace, fmtShort } from '../engine/dates'
import type { PlannedSession } from '../engine/types'
import { useStore } from '../store'

/** Tags the why line already says ("Starting at 85 kg", "First time: pick a weight"): no chip for them. */
const QUIET = new Set<Tag>(['start', 'calibrate'])

export function SessionPreview({ s: sess, onStart, startLabel }: { s: PlannedSession; onStart?: () => void; startLabel?: string }) {
  const { s } = useStore()
  const p = s.profile!
  const log = s.logs.find((l) => l.key === sess.key)
  const done = !!log
  const steps = done ? 0 : guideSteps(p, s.logs).length // the hard gate: the guide comes before session 1
  const asks = steps ? guideFlow(p, s.logs).length : 0 // every guide screen she will see (pull-ups and dips included)
  const ask = done || steps ? [] : maxesToAsk(p, s.logs, sess)
  const when = sess.day != null ? `${DAY_LONG[sess.day]}, ${fmtShort(dateOf(p.startDate, sess.week, sess.day))}` : 'Not scheduled'
  return (
    <div className="stack gap-12 sp">
      <span className="eyebrow">{when} · {fmtDur(sess.durationMin)}</span>
      <h3 className="display d-l">{sess.title}</h3>
      <Why>{sess.why}</Why>
      {ask.length > 0 && <p className="small muted">Before you start, {ask.length > 1 ? `${ask.length} questions set your start weights` : '1 question sets your start weight'} on {ask.map((id) => byId(id).name).join(' and ')}.</p>}
      {!done && <CoachNotes notes={sess.notes} />}
      {log ? (
        <>
          <div className="tile sp-stats">
            <div><Qty v={fmtClock(log.durationSec)} size="m" /><span className="tile-sub">Time</span></div>
            {log.type === 'run' ? <>
              <div><Qty v={log.distanceKm.toFixed(1)} u="km" size="m" /><span className="tile-sub">Distance</span></div>
              {log.distanceKm > 0 && <div><Qty v={fmtPace(log.durationSec / log.distanceKm)} u="/km" size="m" /><span className="tile-sub">Pace</span></div>}
            </> : <>
              <div><Qty v={log.exercises.reduce((a, e) => a + e.sets.length, 0)} u="sets" size="m" /><span className="tile-sub">Work</span></div>
              <div><Qty v={(log.exercises.reduce((a, e) => a + e.sets.reduce((b, x) => b + x.w * x.r, 0), 0) / 1000).toFixed(1)} u="t" size="m" /><span className="tile-sub">Volume</span></div>
            </>}
          </div>
          {log.type === 'strength' && (
            <div className="tile">
              {log.exercises.map((e) => (
                <div key={e.exId} className="li" style={{ alignItems: 'flex-start' }}>
                  <div className="grow stack gap-4">
                    <div className="row between gap-8"><span className="tile-title">{byId(e.exId).name}</span><span className="small muted">RPE {e.rpe}</span></div>
                    <span className="num small muted">{e.sets.map((x) => x.w ? `${x.w}×${x.r}` : `${x.r}`).join('  ·  ')}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : sess.kind === 'strength' ? (
        <div className="tile">
          {sess.exercises.map((pe) => {
            const ex = byId(pe.exId)
            const time = ex.loadType === 'time'
            // Before the guide, a load would only be a placeholder: the answers set it. The sets and reps show.
            if (steps > 0) return (
              <div key={pe.slot} className="li sp-ex sp-gated">
                <div className="ex-thumb">{ex.poster ? <img src={ex.poster} alt="" loading="lazy" /> : <Icon n="dumbbell" s={18} />}</div>
                <span className="grow tile-title">{ex.name}</span>
                <Qty v={pe.sets} x={`${pe.repMin === pe.repMax ? pe.repMin : `${pe.repMin} to ${pe.repMax}`}${time ? ' s' : ''}`} size="s" />
              </div>
            )
            const sg = suggest(p, s.logs, pe, sess.week)
            return (
              <div key={pe.slot} className="li sp-ex">
                <div className="ex-thumb">{ex.poster ? <img src={ex.poster} alt="" loading="lazy" /> : <Icon n="dumbbell" s={18} />}</div>
                <div className="grow stack gap-4">
                  <div className="row between gap-8">
                    <span className="tile-title">{ex.name}</span>
                    <span className="sp-load">
                      {sg.weight != null && <Qty v={`${ex.loadType !== 'weight' ? '+' : ''}${+sg.weight.toFixed(1)}`} u="kg" size="s" />}
                      <Qty v={sg.sets} x={time ? `${sg.reps} s` : sg.reps} size="s" />
                    </span>
                  </div>
                  <span className="tile-sub"><Gloss text={sg.why} /></span>
                  {!QUIET.has(sg.tag) && <span className={`chip ${sg.tag === 'down' ? 'red' : sg.tag === 'deload' ? 'blue' : 'cyan'}`} style={{ alignSelf: 'flex-start' }}>{TAG_LABEL[sg.tag]}</span>}
                </div>
              </div>
            )
          })}
        </div>
      ) : sess.run && (
        <>
          <div className="tile row between"><Qty v={sess.run.distanceKm} u="km" size="m" /><span className="tile-title">{sess.run.summary}</span></div>
          <p className="small muted"><Gloss text={sess.run.paceWhy} /></p>
          <ul className="step-list">
            {sess.run.steps.slice(0, 7).map((st, k) => (
              <li key={k}><span className={`step-bar ${st.kind}`} /><span className="grow">{st.label}</span><span className="num small">{st.distanceM ? `${st.distanceM} m` : fmtClock(st.durationSec ?? 0)}{st.pace ? <span className="dim"> · {fmtPace(st.pace)}</span> : null}</span></li>
            ))}
            {sess.run.steps.length > 7 && <li className="small dim">+ {sess.run.steps.length - 7} more steps</li>}
          </ul>
        </>
      )}
      {onStart && !done && asks > 0 && <p className="small muted mt-8">First, {asks} {asks > 1 ? 'questions set' : 'question sets'} your starting numbers.</p>}
      {onStart && !done && (
        <button className="btn lime mt-8" onClick={() => { haptic.hit(); onStart() }}>
          {steps > 0 ? <>Set my starting numbers</> : <><Icon n="play" s={16} /> {startLabel ?? 'Start session'}</>}
        </button>
      )}
      {done && <div className="chip on" style={{ alignSelf: 'flex-start' }}><Icon n="check" s={12} /> Done</div>}
    </div>
  )
}
