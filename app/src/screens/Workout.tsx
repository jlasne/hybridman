import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon, Ring, Sheet, Stepper, Toast, Why, haptic, useNow, Gloss, type IconName } from '../ui/kit'
import { alternatives, byId, isPerHand, SETUP_EQUIPMENT, PATTERN_LABEL } from '../data/exercises'
import { bestE1rm, e1rm, history, suggest, TAG_LABEL, type Suggestion } from '../engine/progress'
import { completesWeek, plannedExercises, sessionFocus } from '../engine/plan'
import { CoachNotes } from '../ui/CoachNotes'
import { fmtClock, iso, todayLocal } from '../engine/dates'
import type { PlannedExercise, PlannedSession, StrengthLog } from '../engine/types'
import { useStore } from '../store'
import { ExerciseDetail } from './Library'
import { Summary } from './Summary'
import { useBack } from '../back'

interface Row { w: number | null; r: number; done: boolean }
interface ExState { pe: PlannedExercise; sg: Suggestion; rows: Row[]; rpe: number | null }

const RPE_OPTS: [number, string][] = [[6, '4 left'], [7, '3 left'], [8, '2 left'], [9, '1 left'], [10, 'Max']]

function initEx(pe: PlannedExercise, sg: Suggestion): ExState {
  return { pe, sg, rpe: null, rows: Array.from({ length: sg.sets }, () => ({ w: sg.weight, r: sg.reps, done: false })) }
}

export default function Workout({ session, onClose }: { session: PlannedSession; onClose: () => void }) {
  const { s, d } = useStore()
  const p = s.profile!
  const [started] = useState(() => Date.now())
  const now = useNow(1000)
  const [items, setItems] = useState<ExState[]>(() => session.exercises.map((pe) => initEx(pe, suggest(p, s.logs, pe, session.week))))
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null)
  const [toast, setToast] = useState<{ msg: string; icon: IconName } | null>(null)
  const [swapFor, setSwapFor] = useState<number | null>(null)
  const [infoFor, setInfoFor] = useState<string | null>(null)
  const [plates, setPlates] = useState<number | null>(null)
  const [confirmExit, setConfirmExit] = useState(false)
  const [done, setDone] = useState<StrengthLog | null>(null)
  const bests = useMemo(() => Object.fromEntries(session.exercises.map((pe) => [pe.exId, bestE1rm(history(s.logs, pe.exId))])), []) // eslint-disable-line
  const prs = useRef<Set<string>>(new Set())

  const totalSets = items.reduce((a, x) => a + x.rows.length, 0)
  const doneSets = items.reduce((a, x) => a + x.rows.filter((r) => r.done).length, 0)
  const restLeft = rest ? Math.max(0, Math.ceil((rest.until - now) / 1000)) : 0

  useEffect(() => {
    if (rest && restLeft === 0) { haptic.hit(); setRest(null) } // rest over: back to the bar
  }, [rest, restLeft])

  const update = (i: number, fn: (x: ExState) => ExState) => setItems((xs) => xs.map((x, k) => (k === i ? fn(x) : x)))

  const toggleSet = (i: number, j: number) => {
    const x = items[i]
    const row = x.rows[j]
    const ex = byId(x.pe.exId)
    if (!row.done && ex.loadType === 'weight' && (row.w == null || row.w <= 0)) { haptic.warn(); setToast({ msg: 'Enter a weight first', icon: 'warn' }); return }
    const nowDone = !row.done
    update(i, (y) => ({ ...y, rows: y.rows.map((r, k) => (k === j ? { ...r, done: nowDone } : r)) }))
    if (!nowDone) return
    // One haptic per tap: a logged set is light, a new best is the rare heavy one
    const w = row.w ?? 0
    const best = ex.loadType === 'weight' && w > 0 && bests[x.pe.exId] > 0 && e1rm(w, row.r) > bests[x.pe.exId] + 0.01 && !prs.current.has(x.pe.exId)
    if (best) {
      prs.current.add(x.pe.exId)
      haptic.big()
      setToast({ msg: `New best · ${ex.name} ${w} kg × ${row.r}`, icon: 'trophy' })
    } else haptic.tap()
    const isLast = x.rows.filter((r) => r.done).length + 1 >= x.rows.length
    if (!isLast) setRest({ until: Date.now() + x.pe.rest * 1000, total: x.pe.rest })
    else setRest(null)
  }

  const finish = () => {
    const log: StrengthLog = {
      type: 'strength', key: session.key, week: session.week, sessionId: session.id, date: iso(todayLocal()),
      ...(session.readiness ? { readiness: session.readiness } : {}),
      durationSec: Math.round((Date.now() - started) / 1000),
      exercises: items.filter((x) => x.rows.some((r) => r.done)).map((x) => ({ exId: x.pe.exId, rpe: x.rpe ?? 8, sets: x.rows.filter((r) => r.done).map((r) => ({ w: r.w ?? 0, r: r.r, done: true })) })),
    }
    d({ t: 'log', log })
    if (completesWeek(s.profile!, s.logs, session)) haptic.big(); else haptic.win()
    setDone(log)
  }

  // Close and Android Back: logged sets are never lost without a question. On the summary, Back is Done.
  const leave = () => (done || !doneSets ? onClose() : setConfirmExit(true))
  useBack(true, leave)

  if (done) return <Summary log={done} session={session} prs={[...prs.current]} onClose={onClose} />

  const swapEx = swapFor != null ? items[swapFor] : null
  return (
    <div className="player">
      <div className="player-top">
        <button className="icon-btn" onClick={() => { haptic.tap(); leave() }} aria-label="Close"><Icon n="close" s={18} /></button>
        <div className="grow stack gap-4">
          <span className="display d-s">{session.title}</span>
          <div className="progress-line"><i style={{ width: `${(doneSets / Math.max(1, totalSets)) * 100}%` }} /></div>
        </div>
        <div className="stack" style={{ alignItems: 'flex-end' }}>
          <span className="num" style={{ fontSize: 18 }}>{fmtClock((now - started) / 1000)}</span>
          <span className="tiny dim">{doneSets}/{totalSets} sets</span>
        </div>
      </div>

      <div className="player-body stack gap-12">
        <p className="small muted">{sessionFocus(session)}</p>
        <Why>{session.why}</Why>
        <CoachNotes notes={session.notes} />
        {session.adjustNote && <Why tone="lime" icon="spark">{session.adjustNote}</Why>}

        {items.map((x, i) => {
          const ex = byId(x.pe.exId)
          const allDone = x.rows.every((r) => r.done)
          const unit = ex.loadType === 'time' ? 'sec' : 'reps'
          return (
            <div key={x.pe.slot} className={`ex-card ${allDone ? 'complete' : ''}`}>
              <div className="ex-head">
                <button className="ex-thumb" onClick={() => { haptic.tap(); setInfoFor(ex.id) }} aria-label="How to">
                  {ex.poster ? <img src={ex.poster} alt="" /> : <Icon n="dumbbell" />}
                </button>
                <div className="grow stack gap-4">
                  <span className="display d-s" style={{ lineHeight: 1.05 }}>{ex.name}</span>
                  <span className="small muted">{x.sg.sets} × {x.pe.repMin}–{x.pe.repMax} {unit} · {x.pe.rest}s rest</span>
                </div>
                <button className="icon-btn" style={{ width: 36, height: 36 }} onClick={() => { haptic.tap(); setSwapFor(i) }} aria-label="Swap exercise"><Icon n="swap" s={17} /></button>
              </div>
              <div style={{ padding: '0 14px 10px' }}>
                <div className="row gap-8" style={{ marginBottom: 8 }}>
                  <span className={`chip ${x.sg.tag === 'up' ? 'lime-o' : x.sg.tag === 'down' ? 'red' : x.sg.tag === 'deload' ? 'blue' : 'cyan'}`}>{TAG_LABEL[x.sg.tag]}</span>
                  {ex.loadType === 'weight' && ex.equipment.includes('barbell') && x.rows[0].w ? <button className="chip" onClick={() => { haptic.tap(); setPlates(x.rows[0].w) }}>Plates</button> : null}
                </div>
                <p className="small ex-why"><Gloss text={x.sg.why} /></p>
                {x.sg.warmup?.length ? <p className="small mt-8"><span className="lime" style={{ fontWeight: 700 }}>Warm-up, not logged:</span> <span className="muted">{x.sg.warmup.map((u) => `${u.w} kg × ${u.r}`).join(' · ')}</span></p> : null}
              </div>
              <div className="set-grid head"><span>Set</span><span>{ex.loadType === 'weight' ? (isPerHand(ex) ? 'kg / hand' : 'kg') : ''}</span><span>{unit}</span><span /></div>
              {x.rows.map((r, j) => (
                <div key={j} className={`set-grid set-row ${r.done ? 'done' : ''}`}>
                  <span className="set-n">{j + 1}</span>
                  {ex.loadType === 'weight'
                    ? <Stepper value={r.w} step={ex.increment} decimals={2} placeholder="kg" onChange={(v) => update(i, (y) => ({ ...y, rows: y.rows.map((rr, k) => (k >= j && !rr.done ? { ...rr, w: v } : rr)) }))} />
                    : <span className="small dim center">{ex.loadType === 'time' ? 'hold' : 'body'}</span>}
                  <Stepper value={r.r} step={ex.loadType === 'time' ? 5 : 1} onChange={(v) => update(i, (y) => ({ ...y, rows: y.rows.map((rr, k) => (k === j ? { ...rr, r: v ?? 0 } : rr)) }))} />
                  <button className={`check ${r.done ? 'on' : ''}`} onClick={() => toggleSet(i, j)} aria-label="Set done"><Icon n="check" s={20} w={2.6} /></button>
                </div>
              ))}
              <div className="row" style={{ padding: '4px 14px 12px' }}>
                <button className="chip" onClick={() => update(i, (y) => ({ ...y, rows: [...y.rows, { ...y.rows[y.rows.length - 1], done: false }] }))}><Icon n="plus" s={12} w={2.4} /> Add set</button>
              </div>
              {allDone && (
                <div className="stack gap-8 fade-in" style={{ padding: '4px 14px 14px', borderTop: '1px solid #1f1f1f' }}>
                  <span className="small" style={{ paddingTop: 10 }}>How hard was your last set? <span className="dim">Reps left in the tank</span></span>
                  <div className="rpe-row">
                    {RPE_OPTS.map(([v, l]) => (
                      <button key={v} className={`rpe ${x.rpe === v ? 'on' : ''}`} onClick={() => { haptic.pick(); update(i, (y) => ({ ...y, rpe: v })) }}>{v}<small>{l}</small></button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {rest && restLeft > 0 && (
        <div className="rest">
          <Ring pct={restLeft / rest.total} size={50} stroke={4}><span className="num" style={{ fontSize: 12 }}>{fmtClock(restLeft)}</span></Ring>
          <div className="grow stack">
            <span className="display d-xs">Rest</span>
            <span className="small muted">Next set when the ring closes</span>
          </div>
          <button className="chip" onClick={() => { haptic.pick(); setRest({ ...rest, until: rest.until + 15000, total: rest.total + 15 }) }}>+15s</button>
          <button className="chip on" onClick={() => { haptic.pick(); setRest(null) }}>Skip</button>
        </div>
      )}

      <div className="player-foot">
        <button className={`btn ${doneSets === totalSets ? 'lime' : ''}`} disabled={!doneSets} onClick={finish}>
          {doneSets === totalSets ? 'Finish session' : doneSets ? `Finish early · ${doneSets}/${totalSets} sets` : 'Log your first set'}
        </button>
      </div>

      {toast && <Toast msg={toast.msg} icon={toast.icon} onDone={() => setToast(null)} />}

      <Sheet open={swapFor != null} onClose={() => setSwapFor(null)}>
        {swapEx && (
          <div className="stack gap-12">
            <span className="eyebrow">Swap exercise</span>
            <h3 className="display d-m">Same pattern: {PATTERN_LABEL[byId(swapEx.pe.exId).pattern].toLowerCase()}</h3>
            <p className="small muted">The swap keeps the training effect. It stays for future sessions too.</p>
            <div className="list">
              {alternatives(byId(swapEx.pe.exId), SETUP_EQUIPMENT[session.setup ?? p.setup]).map(({ ex, ok }) => (
                <button key={ex.id} className="li" disabled={!ok} style={{ opacity: ok ? 1 : .4 }} onClick={() => {
                  haptic.tap()
                  const swaps = { ...p.swaps, [swapEx.pe.slot]: ex.id }
                  d({ t: 'patch', p: { swaps } })
                  const pe = plannedExercises({ ...p, swaps }, session.id, session.week, s.logs, session.setup).find((x) => x.slot === swapEx.pe.slot)!
                  update(swapFor!, () => initEx(pe, suggest(p, s.logs, pe, session.week)))
                  setSwapFor(null)
                }}>
                  <div className="ex-thumb" style={{ width: 40, height: 40 }}>{ex.poster ? <img src={ex.poster} alt="" /> : <Icon n="dumbbell" s={18} />}</div>
                  <div className="grow stack"><span style={{ fontWeight: 700 }}>{ex.name}</span><span className="small muted">{ok ? ex.equipment.join(', ') : 'Not in your equipment'}</span></div>
                  {ok && <Icon n="chevron" s={16} />}
                </button>
              ))}
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={!!infoFor} onClose={() => setInfoFor(null)}>{infoFor && <ExerciseDetail id={infoFor} compact />}</Sheet>

      <Sheet open={plates != null} onClose={() => setPlates(null)}>{plates != null && <PlateCalc total={plates} />}</Sheet>

      <Sheet open={confirmExit} onClose={() => setConfirmExit(false)}>
        <div className="stack gap-12">
          <h3 className="display d-m">Leave this session?</h3>
          <p className="muted small">{doneSets} {doneSets === 1 ? 'set' : 'sets'} logged. Save {doneSets === 1 ? 'it' : 'them'}, or discard the session.</p>
          <button className="btn lime" onClick={finish}>Save and finish</button>
          <button className="btn ghost" style={{ color: 'var(--red)' }} onClick={onClose}>Discard</button>
        </div>
      </Sheet>
    </div>
  )
}

export function PlateCalc({ total }: { total: number }) {
  const bar = 20
  let side = Math.max(0, (total - bar) / 2)
  const out: number[] = []
  for (const pl of [25, 20, 15, 10, 5, 2.5, 1.25]) while (side >= pl - 0.001) { out.push(pl); side -= pl }
  const colors: Record<number, string> = { 25: '#ff5b4f', 20: '#0099ff', 15: '#ffd84a', 10: '#3ccf72', 5: '#f4f4f4', 2.5: '#555', 1.25: '#888' }
  return (
    <div className="stack gap-16">
      <span className="eyebrow">Plate calculator</span>
      <h3 className="display d-m">{total} kg · 20 kg bar</h3>
      <div className="row" style={{ height: 120, justifyContent: 'center', gap: 3 }}>
        <div style={{ width: 70, height: 10, background: '#777', borderRadius: 2 }} />
        {out.map((pl, i) => <div key={i} style={{ width: pl >= 10 ? 16 : 11, height: 40 + pl * 3, borderRadius: 4, background: colors[pl] }} />)}
        <div style={{ width: 20, height: 10, background: '#777', borderRadius: 2 }} />
      </div>
      <p className="center muted">Each side: <b className="lime">{out.length ? out.join(' + ') : 'empty bar'}</b>{side > 0.01 && <> · {side.toFixed(2)} kg short</>}</p>
    </div>
  )
}
