// A session before it starts (or after it is done): every exercise with its load and why, or the run's steps.
// Opened from Today and from Program's week. The lime button is the sheet's one next action. Before the numbers guide
// is done, it opens the guide instead of the session (App.tsx start), and its label says so.
// v1.8 declutter: no "Main lift" line (the list below shows it), a tag chip only when the load changes.
import { Icon, Qty, Why, Gloss, haptic } from '../ui/kit'
import { CoachNotes } from '../ui/CoachNotes'
import { byId } from '../data/exercises'
import { maxesToAsk, suggest, TAG_LABEL, type Tag } from '../engine/progress'
import { guideFlow, guideSteps } from '../engine/guide'
import { DAY_LONG, dateOf, fmtClock, fmtDur, fmtShort } from '../engine/dates'
import type { Log, PlannedSession } from '../engine/types'
import { currentWeek, useStore } from '../store'
import { useState } from 'react'
import { iso, todayLocal } from '../engine/dates'
import { reopenRun, reopenStrength } from '../engine/draft'
import { EditSession } from '../ui/EditSession'
import { distNum, distUnitOf, fmtVolume, loadNum, loadUnitOf, paceLabel, paceNum } from '../engine/units'
import { useScreen } from '../analytics'

/** Tags the why line already says ("Starting at 85 kg", "First time: pick a weight"): no chip for them. */
const QUIET = new Set<Tag>(['start', 'calibrate'])

/** onReopen: a done session opens again to add sets (a run: its log), after its draft is stored (engine/draft.ts).
 *  onRemoved: a done session was removed; the plan and the next loads recompute from the logs left. */
/** onEdited (founder R2): "Edit" shows on a session to come; the sheet hands back the session as edited. */
export function SessionPreview({ s: sess, onStart, startLabel, onReopen, onRemoved, onEdited }: { s: PlannedSession; onStart?: () => void; startLabel?: string; onReopen?: (x: PlannedSession) => void; onRemoved?: () => void; onEdited?: (x: PlannedSession) => void }) {
  useScreen('session_preview')
  const { s } = useStore()
  const p = s.profile!
  const lu = loadUnitOf(p)
  const du = distUnitOf(p)
  const [editing, setEditing] = useState(false)
  const log = s.logs.find((l) => l.key === sess.key)
  const done = !!log
  const draft = s.drafts?.[sess.key]
  const steps = done ? 0 : guideSteps(p, s.logs).length // the hard gate: the guide comes before session 1
  const asks = steps ? guideFlow(p, s.logs).length : 0 // every guide screen she will see (pull-ups and dips included)
  const ask = done || steps ? [] : maxesToAsk(p, s.logs, sess)
  const when = sess.day != null ? `${DAY_LONG[sess.day]}, ${fmtShort(dateOf(p.startDate, sess.week, sess.day))}` : 'Not scheduled'
  const canEdit = !!onEdited && !done && !draft && sess.week >= currentWeek(p)
  if (editing && canEdit) return <EditSession sess={sess} onDone={(x) => { setEditing(false); onEdited!(x) }} />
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
              <div><Qty v={distNum(log.distanceKm, du).toFixed(1)} u={du} size="m" /><span className="tile-sub">Distance</span></div>
              {log.distanceKm > 0 && <div><Qty v={paceNum(log.durationSec / log.distanceKm, du)} u={paceLabel(du)} size="m" /><span className="tile-sub">Pace</span></div>}
            </> : <>
              <div><Qty v={log.exercises.reduce((a, e) => a + e.sets.length, 0)} u={log.exercises.reduce((a, e) => a + e.sets.length, 0) === 1 ? 'set' : 'sets'} size="m" /><span className="tile-sub">Work</span></div>
              {(() => { const v = fmtVolume(log.exercises.reduce((a, e) => a + e.sets.reduce((b, x) => b + x.w * x.r, 0), 0), lu); return <div><Qty v={v.v} u={v.u} size="m" /><span className="tile-sub">Volume</span></div> })()}
            </>}
          </div>
          {log.type === 'strength' && (
            <div className="tile">
              {log.exercises.map((e) => (
                <div key={e.exId} className="li" style={{ alignItems: 'flex-start' }}>
                  <div className="grow stack gap-4">
                    <div className="row between gap-8"><span className="tile-title">{byId(e.exId).name}</span><span className="small muted">RPE {e.rpe}</span></div>
                    <span className="num small muted">{e.sets.map((x) => x.w ? `${loadNum(x.w, lu)}×${x.r}` : `${x.r}`).join('  ·  ')}</span>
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
                      {sg.weight != null && <Qty v={`${ex.loadType !== 'weight' ? '+' : ''}${loadNum(sg.weight, lu)}`} u={lu} size="s" />}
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
          <div className="tile row between"><Qty v={distNum(sess.run.distanceKm, du)} u={du} size="m" /><span className="tile-title">{sess.run.summary}</span></div>
          <p className="small muted"><Gloss text={sess.run.paceWhy} /></p>
          <ul className="step-list">
            {sess.run.steps.slice(0, 7).map((st, k) => (
              <li key={k}><span className={`step-bar ${st.kind}`} /><span className="grow">{st.label}</span><span className="num small">{st.reps ? `${st.reps} reps` : st.distanceM ? `${st.distanceM} m` : fmtClock(st.durationSec ?? 0)}{st.pace ? <span className="dim"> · {paceNum(st.pace, du, true)} {paceLabel(du)}</span> : null}</span></li>
            ))}
            {sess.run.steps.length > 7 && <li className="small dim">+ {sess.run.steps.length - 7} more steps</li>}
          </ul>
        </>
      )}
      {onStart && !done && asks > 0 && <p className="small muted mt-8">First, {asks} {asks > 1 ? 'questions set' : 'question sets'} your starting numbers.</p>}
      {onStart && !done && (
        <button className="btn lime mt-8" onClick={() => { haptic.hit(); onStart() }}>
          {steps > 0 ? <>Set my starting numbers</> : <><Icon n="play" s={16} /> {draft ? `Resume ${sess.kind === 'run' ? 'run' : 'session'}` : startLabel ?? 'Start session'}</>}
        </button>
      )}
      {canEdit && <button className="btn ghost sp-edit" onClick={() => { haptic.tap(); setEditing(true) }}><Icon n="pencil" s={16} /> Edit session</button>}
      {done && <div className="chip on" style={{ alignSelf: 'flex-start' }}><Icon n="check" s={12} /> Done</div>}
      {log && onReopen && <DoneActions log={log} session={sess} onReopen={onReopen} onRemoved={onRemoved} />}
    </div>
  )
}

/** Founder R1: a done session opens again (strength: add sets; run: its log), or goes after one question. The plan,
 *  the next loads and the coach messages recompute from the logs left. No lime: a done session has no next action.
 *  session: the planned session behind the log (needed to reopen); without it only Remove shows. */
export function DoneActions({ log, session, onReopen, onRemoved }: { log: Log; session?: PlannedSession | null; onReopen?: (x: PlannedSession) => void; onRemoved?: () => void }) {
  const { s, d } = useStore()
  const draft = s.drafts?.[log.key]
  const [confirmDel, setConfirmDel] = useState(false)
  const reopen = () => {
    if (!session) return
    haptic.hit()
    const today = iso(todayLocal())
    if (!draft) d({ t: 'draft', dr: log.type === 'run' ? reopenRun(log, today) : reopenStrength(log, session, today) })
    onReopen?.(session)
  }
  const remove = () => { haptic.warn(); d({ t: 'logDel', key: log.key }); setConfirmDel(false); onRemoved?.() }
  return confirmDel ? (
    <div className="tile stack gap-8 sp-remove">
      <span className="tile-title">Remove this session?</span>
      <span className="small muted">{log.type === 'run' ? 'This run leaves' : 'These sets leave'} your history. Your plan and next loads update.</span>
      <button className="btn soft" onClick={() => { haptic.tap(); setConfirmDel(false) }}>Keep it</button>
      <button className="btn ghost" style={{ color: 'var(--red)' }} onClick={remove}>Remove session</button>
    </div>
  ) : (
    <div className="stack gap-8 mt-8">
      {session && onReopen && <button className="btn soft" onClick={reopen}><Icon n={log.type === 'run' ? 'run' : 'plus'} s={16} /> {draft ? 'Resume editing' : log.type === 'run' ? 'Edit run' : 'Add sets'}</button>}
      <button className="btn ghost" style={{ color: 'var(--red)' }} onClick={() => { haptic.tap(); setConfirmDel(true) }}>Remove session</button>
    </div>
  )
}
