import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon, Ring, Sheet, Stepper, Toast, Why, haptic, useNow, Gloss, type IconName } from '../ui/kit'
import { alternatives, byId, isPerHand, SETUP_EQUIPMENT, PATTERN_LABEL, type Exercise } from '../data/exercises'
import { ADDED_STEP, addsLoad, bestE1rm, e1rm, history, suggest, TAG_LABEL, type Suggestion } from '../engine/progress'
import { completesWeek, plannedExercises } from '../engine/plan'
import { CoachNotes } from '../ui/CoachNotes'
import { fmtClock, iso, todayLocal } from '../engine/dates'
import type { PlannedExercise, PlannedSession, StrengthLog } from '../engine/types'
import { useStore } from '../store'
import { localStamp } from '../engine/nudge'
import { ExerciseDetail } from './Library'
import { Summary } from './Summary'
import { useBack } from '../back'
import { reducedMotion } from '../ui/fx'
import { AltSheet, type AltOption } from '../ui/AltSheet'
import { altSuggest, notInGymIds, notInGymPatch, rankAlternatives, swapPlanned, type SwapReason } from '../engine/swap'

interface Row { w: number | null; r: number; done: boolean }
interface ExState { pe: PlannedExercise; sg: Suggestion; rows: Row[]; rpe: number | null }

/** [RPE stored, reps left shown]. The question asks reps left, so the answer she taps is the reps left. */
const RPE_OPTS: [number, string][] = [[6, '4+'], [7, '3'], [8, '2'], [9, '1'], [10, '0']]
const GYM = '/media/gym.jpg' // racks and plates, no person: the backdrop for a move without a clip
const kg = (x: number) => `${+x.toFixed(2)}`
type Field = 'w' | 'r'
type Logged = 'blocked' | 'undone' | 'logged' | 'last'

function initEx(pe: PlannedExercise, sg: Suggestion): ExState {
  return { pe, sg, rpe: null, rows: Array.from({ length: sg.sets }, () => ({ w: sg.weight, r: sg.reps, done: false })) }
}

export default function Workout({ session, onClose }: { session: PlannedSession; onClose: () => void }) {
  const { s, d } = useStore()
  const p = s.profile!
  const [started] = useState(() => Date.now())
  // The start tap (after the check-in): coach messages learn the usual training time from it (engine/nudge.ts)
  const [startHm] = useState(() => localStamp(new Date(started)))
  useEffect(() => { d({ t: 'sessionStart', at: startHm }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const now = useNow(1000)
  const [items, setItems] = useState<ExState[]>(() => session.exercises.map((pe) => initEx(pe, suggest(p, s.logs, pe, session.week))))
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null)
  const [toast, setToast] = useState<{ msg: string; icon: IconName } | null>(null)
  const [swapFor, setSwapFor] = useState<number | null>(null)
  const [alt, setAlt] = useState<{ i: number; reason: SwapReason | null } | null>(null) // the in-workout alternative (set screen)
  const [infoFor, setInfoFor] = useState<string | null>(null)
  const [plates, setPlates] = useState<number | null>(null)
  const [confirmExit, setConfirmExit] = useState(false)
  const [done, setDone] = useState<StrengthLog | null>(null)
  // v1.7 set screen: one screen per set. The whole session (the v1.6 list) opens in a sheet.
  const [listOpen, setListOpen] = useState(false)
  const [focusEx, setFocusEx] = useState(0) // the exercise the set screen starts looking from ("Go to it" in the list)
  const [effortFor, setEffortFor] = useState<number | null>(null) // the exercise whose effort question shows
  const [edit, setEdit] = useState<Field | null>(null) // the number whose stepper is open
  const bests = useMemo(() => Object.fromEntries(session.exercises.map((pe) => [pe.exId, bestE1rm(history(s.logs, pe.exId))])), []) // eslint-disable-line
  const prs = useRef<Set<string>>(new Set())

  const totalSets = items.reduce((a, x) => a + x.rows.length, 0)
  const doneSets = items.reduce((a, x) => a + x.rows.filter((r) => r.done).length, 0)
  const restLeft = rest ? Math.max(0, Math.ceil((rest.until - now) / 1000)) : 0

  // The current set: the first exercise from the focus on (then from the top) with a set left, and its first set left
  const order = [...items.keys()].slice(focusEx).concat([...items.keys()].slice(0, focusEx))
  const ci = order.find((k) => items[k].rows.some((r) => !r.done)) ?? -1
  const cj = ci >= 0 ? items[ci].rows.findIndex((r) => !r.done) : -1
  const resting = !!rest && restLeft > 0
  const phase: 'effort' | 'rest' | 'set' | 'done' = effortFor != null ? 'effort' : resting ? 'rest' : ci < 0 ? 'done' : 'set'
  // a set with no weight yet opens its weight stepper; every new set starts with the steppers closed
  useEffect(() => {
    const x = ci >= 0 ? items[ci] : null
    setEdit(x && byId(x.pe.exId).loadType === 'weight' && x.rows[cj]?.w == null ? 'w' : null)
  }, [ci, cj, ci >= 0 ? items[ci].pe.exId : '']) // eslint-disable-line

  useEffect(() => {
    if (rest && restLeft === 0) { haptic.hit(); setRest(null) } // rest over: back to the bar
  }, [rest, restLeft])

  const update = (i: number, fn: (x: ExState) => ExState) => setItems((xs) => xs.map((x, k) => (k === i ? fn(x) : x)))

  const toggleSet = (i: number, j: number): Logged => {
    const x = items[i]
    const row = x.rows[j]
    const ex = byId(x.pe.exId)
    if (!row.done && ex.loadType === 'weight' && (row.w == null || row.w <= 0)) { haptic.warn(); setToast({ msg: 'Enter a weight first', icon: 'warn' }); return 'blocked' }
    const nowDone = !row.done
    update(i, (y) => ({ ...y, rows: y.rows.map((r, k) => (k === j ? { ...r, done: nowDone } : r)) }))
    if (!nowDone) return 'undone'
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
    return isLast ? 'last' : 'logged'
  }

  /** Done on the set screen: logs the shown numbers (same rules as the list's check). An exercise's last set asks its effort. */
  const logSet = () => {
    if (ci < 0) return
    const res = toggleSet(ci, cj)
    // no weight yet: the weight stepper stays open under the toast, so the next tap sets it
    setEdit(res === 'blocked' ? 'w' : null)
    if (res === 'last') setEffortFor(ci)
  }
  const pickEffort = (i: number, v: number) => {
    haptic.pick()
    update(i, (y) => ({ ...y, rpe: v }))
    window.setTimeout(() => setEffortFor((x) => (x === i ? null : x)), 440) // the chosen chip shows, then the next exercise
  }
  const setW = (i: number, j: number, v: number | null) => update(i, (y) => ({ ...y, rows: y.rows.map((rr, k) => (k >= j && !rr.done ? { ...rr, w: v } : rr)) }))
  const setR = (i: number, j: number, v: number | null) => update(i, (y) => ({ ...y, rows: y.rows.map((rr, k) => (k === j ? { ...rr, r: v ?? 0 } : rr)) }))
  const openList = () => { haptic.tap(); setEdit(null); setListOpen(true) }
  /** From the list: a sheet on top of the list would hide it, so the list closes first. */
  const fromList = (f: () => void) => { haptic.tap(); setListOpen(false); f() }

  // ---------- The in-workout alternative: one tap from the set screen, never blocked ----------
  const altFor = alt ? items[alt.i] : null
  const altOptions: (AltOption & { pe: PlannedExercise })[] = useMemo(() => {
    if (!altFor) return []
    const others = items.filter((y) => y !== altFor).map((y) => y.pe.exId)
    return rankAlternatives(byId(altFor.pe.exId), session.setup ?? p.setup, { avoid: notInGymIds(p), exclude: others }).map((ex) => {
      const pe = swapPlanned(p, session, altFor.pe, ex.id, s.logs)
      const left = altFor.rows.filter((r) => !r.done).length
      return { ex, pe, sg: altSuggest(p, s.logs, altFor.pe, altFor.sg, altFor.rows.filter((r) => r.done), pe, session.week), sets: altFor.rows.some((r) => r.done) ? left : pe.sets }
    })
  }, [altFor?.pe.exId, alt?.i]) // eslint-disable-line react-hooks/exhaustive-deps
  const altLeft = (i: number) => items.some((y, k) => k !== i && y.rows.some((r) => !r.done))
  /** Her pick takes the exercise's place. Sets already logged stay with the first move; the sets left go to the new one. */
  const pickAlt = (k: number) => {
    if (!alt || !altFor) return
    const o = altOptions[k], i = alt.i, from = byId(altFor.pe.exId)
    const logged = altFor.rows.filter((r) => r.done)
    const fresh = initEx(o.pe, o.sg)
    haptic.tap()
    if (logged.length) {
      const nx: ExState = { ...fresh, pe: { ...o.pe, slot: `${altFor.pe.slot}~${o.ex.id}` }, rows: Array.from({ length: Math.max(1, o.sets) }, () => ({ w: o.sg.weight, r: o.sg.reps, done: false })) }
      setItems((xs) => [...xs.slice(0, i), { ...xs[i], rows: logged }, nx, ...xs.slice(i + 1)])
    } else update(i, () => fresh)
    // A travel-week session (another setup): "Not in my gym" holds for this trip, never for her home plans (review finding)
    const away = !!session.setup && session.setup !== p.setup
    if (alt.reason === 'missing' && !away) d({ t: 'patch', p: notInGymPatch(p, from.id, altFor.pe.slot.split('~')[0], o.ex.id, iso(todayLocal())) })
    setFocusEx(logged.length ? i + 1 : i)
    setEffortFor(null)
    setAlt(null)
    setToast({ msg: alt.reason === 'missing' && !away ? `${from.name} left out of your plans` : `${o.ex.name} for today`, icon: 'swap' })
  }
  /** Taken right now: the exercise moves to the end of the session, the next one comes up. */
  const altLater = () => {
    if (!alt) return
    const i = alt.i
    setItems((xs) => [...xs.slice(0, i), ...xs.slice(i + 1), xs[i]])
    setFocusEx(i < items.length - 1 ? i : 0)
    setAlt(null)
    setToast({ msg: `${byId(items[i].pe.exId).name} moved to the end`, icon: 'repeat' })
  }
  /** Can't do it today: the sets left go (logged sets stay), the next exercise comes up. */
  const altSkip = () => {
    if (!alt || !altFor) return
    const i = alt.i, logged = altFor.rows.filter((r) => r.done)
    if (logged.length) update(i, (y) => ({ ...y, rows: logged }))
    else { setItems((xs) => xs.filter((_, k) => k !== i)); setFocusEx(Math.max(0, Math.min(i, items.length - 2))) }
    setAlt(null)
    setToast({ msg: `${byId(altFor.pe.exId).name} skipped today`, icon: 'skip' })
  }

  const finish = () => {
    const log: StrengthLog = {
      type: 'strength', key: session.key, week: session.week, sessionId: session.id, date: iso(todayLocal()),
      ...(session.readiness ? { readiness: session.readiness } : {}),
      durationSec: Math.round((Date.now() - started) / 1000), start: startHm.slice(11),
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
  const mi = phase === 'effort' ? effortFor! : ci >= 0 ? ci : items.length - 1 // the exercise behind the screen
  const mx = items[mi]
  return (
    <div className={`player set-screen ${phase === 'rest' ? 'resting' : ''}`}>
      <SetMedia ex={byId(mx.pe.exId)} />

      <div className="set-top">
        <button className="glass-btn" onClick={() => { haptic.tap(); leave() }} aria-label="Close"><Icon n="close" s={20} /></button>
        <button className="set-line" onClick={openList} aria-label={`${doneSets} of ${totalSets} sets done. Open the session`}>
          {items.map((x, i) => {
            const d = x.rows.filter((r) => r.done).length
            return <i key={x.pe.slot} className={d === x.rows.length ? 'done' : i === ci ? 'cur' : ''} style={{ ['--k' as string]: d / Math.max(1, x.rows.length) }} />
          })}
        </button>
        <span className="set-clock">{fmtClock((now - started) / 1000)}</span>
        <button className="glass-btn" onClick={openList} aria-label="The whole session"><Icon n="list" s={20} /></button>
      </div>

      {phase === 'set' && <SetView key={`set-${ci}-${cj}-${items[ci].pe.exId}`} x={items[ci]} j={cj} edit={edit}
        onEdit={(f) => { haptic.pick(); setEdit(edit === f ? null : f) }}
        onW={(v) => setW(ci, cj, v)} onR={(v) => setR(ci, cj, v)} onDone={logSet}
        onSwap={() => { haptic.tap(); setEdit(null); setAlt({ i: ci, reason: null }) }} />}

      {phase === 'rest' && (() => {
        const x = items[ci], ex = byId(x.pe.exId), r = x.rows[cj]
        return (
          <div className="set-rest" key="rest">
            <Ring pct={restLeft / rest!.total} size={220} stroke={6} color="var(--blue)">
              <div className="rest-in">
                <span className="rest-lbl">Rest</span>
                <span className="qty q-xxl"><span className="num">{fmtClock(restLeft)}</span></span>
              </div>
            </Ring>
            <div className="rest-foot">
              <span className="set-eyebrow">Next: set {cj + 1} of {x.rows.length}</span>
              <div className="qty q-l rest-qty">
                {ex.loadType === 'weight' && <><span className="num">{r.w != null ? kg(r.w) : '?'}</span><span className="u">{isPerHand(ex) ? 'kg each' : 'kg'}</span><span className="x">×</span></>}
                {ex.loadType !== 'weight' && (r.w ?? 0) > 0 && <><span className="num">+{kg(r.w!)}</span><span className="u">kg</span><span className="x">×</span></>}
                <span className="num">{ex.loadType === 'time' ? fmtClock(r.r) : r.r}</span><span className="u">{ex.loadType === 'time' ? 'hold' : 'reps'}</span>
              </div>
              <div className="rest-ctl">
                <button className="btn" onClick={() => { haptic.pick(); setRest({ ...rest!, until: rest!.until + 15000, total: rest!.total + 15 }) }}>+15 sec</button>
                <button className="btn" onClick={() => { haptic.pick(); setRest(null) }}>Skip rest</button>
              </div>
            </div>
          </div>
        )
      })()}

      {phase === 'effort' && (
        <div className="set-body" key={`effort-${effortFor}`}>
          <span className="set-eyebrow"><span className="ok"><Icon n="check" s={12} /></span>{byId(mx.pe.exId).name} done</span>
          <h2 className="display d-l set-name">Reps left in the tank?</h2>
          <div className="rpe-row set-rpe">
            {RPE_OPTS.map(([v, l]) => (
              <button key={v} className={`rpe ${mx.rpe === v ? 'on' : ''}`} aria-label={`${l} reps left`} onClick={() => pickEffort(mi, v)}>{l}</button>
            ))}
          </div>
          <button className="btn ghost" onClick={() => { haptic.tap(); setEffortFor(null) }}>Skip</button>
        </div>
      )}

      {phase === 'done' && (
        <div className="set-body" key="done">
          <span className="set-eyebrow"><span className="ok"><Icon n="check" s={12} /></span>{doneSets} of {totalSets} sets</span>
          <h2 className="display d-xl set-name">{session.title} done</h2>
          <button className="btn lime" onClick={finish}>Finish session</button>
        </div>
      )}

      {toast && <div className="wk-toast"><Toast msg={toast.msg} icon={toast.icon} onDone={() => setToast(null)} /></div>}

      {/* The whole session: the v1.6 list (every set, its steppers and check, swap, add a set, effort), now in a sheet */}
      <Sheet open={listOpen} onClose={() => setListOpen(false)}>
        <div className="set-sheet stack gap-12">
          <div className="row between gap-12">
            <span className="display d-m">{session.title}</span>
            <span className="qty q-s"><span className="num">{doneSets}</span><span className="u">of {totalSets} sets</span></span>
          </div>
          <Why>{session.why}</Why>
          <CoachNotes notes={session.notes} />
          {session.adjustNote && <Why tone="lime" icon="spark">{session.adjustNote}</Why>}

          {items.map((x, i) => {
            const ex = byId(x.pe.exId)
            const allDone = x.rows.every((r) => r.done)
            const unit = ex.loadType === 'time' ? 'sec' : 'reps'
            return (
              <div key={x.pe.slot} className={`ex-card ${allDone ? 'complete' : ''} ${i === ci ? 'active' : ''}`}>
                <div className="ex-head">
                  <button className="ex-thumb" onClick={() => fromList(() => setInfoFor(ex.id))} aria-label="How to">
                    <img src={ex.poster ?? GYM} alt="" />
                  </button>
                  <div className="grow stack gap-4">
                    <span className="display d-s" style={{ lineHeight: 1.05 }}>{ex.name}</span>
                    <span className="small muted">{x.sg.sets} × {x.pe.repMin}–{x.pe.repMax} {unit} · {fmtClock(x.pe.rest)} rest</span>
                  </div>
                  <button className="icon-btn" onClick={() => fromList(() => setSwapFor(i))} aria-label="Swap exercise"><Icon n="swap" s={17} /></button>
                </div>
                <div style={{ padding: '0 14px 10px' }}>
                  <div className="row gap-8" style={{ marginBottom: 8 }}>
                    <span className={`chip ${x.sg.tag === 'up' ? 'lime-o' : x.sg.tag === 'down' ? 'red' : x.sg.tag === 'deload' ? 'blue' : 'cyan'}`}>{x.sg.tag === 'reps' && ex.loadType === 'time' ? 'Add time' : TAG_LABEL[x.sg.tag]}</span>
                    {ex.loadType === 'weight' && ex.equipment.includes('barbell') && x.rows[0].w ? <button className="chip" onClick={() => fromList(() => setPlates(x.rows[0].w))}>Plates</button> : null}
                    {!allDone && i !== ci && <button className="chip" onClick={() => { haptic.tap(); setFocusEx(i); setEffortFor(null); setListOpen(false) }}>Go to it</button>}
                  </div>
                  <p className="small ex-why"><Gloss text={x.sg.why} /></p>
                  {x.sg.warmup?.length ? <p className="small mt-8"><span className="lime" style={{ fontWeight: 700 }}>Warm-up, not logged:</span> <span className="muted">{x.sg.warmup.map((u) => `${u.w} kg × ${u.r}`).join(' · ')}</span></p> : null}
                </div>
                <div className="set-grid head"><span>Set</span><span>{ex.loadType === 'weight' ? (isPerHand(ex) ? 'kg / hand' : 'kg') : addsLoad(ex.id) ? '+kg' : ''}</span><span>{unit}</span><span /></div>
                {x.rows.map((r, j) => (
                  <div key={j} className={`set-grid set-row ${r.done ? 'done' : ''}`}>
                    <span className="set-n">{j + 1}</span>
                    {ex.loadType === 'weight'
                      ? <Stepper value={r.w} step={ex.increment} decimals={2} placeholder="kg" onChange={(v) => setW(i, j, v)} />
                      : addsLoad(ex.id) // pull-ups and dips: the load on the belt, empty = body weight (progress.ts addedNext)
                        ? <Stepper value={r.w || null} step={ADDED_STEP} decimals={2} placeholder="body" onChange={(v) => setW(i, j, v)} />
                        : <span className="small dim center">{ex.loadType === 'time' ? 'hold' : 'body'}</span>}
                    <Stepper value={r.r} step={ex.loadType === 'time' ? 5 : 1} onChange={(v) => setR(i, j, v)} />
                    <button className={`check ${r.done ? 'on' : ''}`} onClick={() => toggleSet(i, j)} aria-label="Set done"><Icon n="check" s={20} w={2.6} /></button>
                  </div>
                ))}
                <div className="row" style={{ padding: '4px 14px 12px' }}>
                  <button className="chip" onClick={() => update(i, (y) => ({ ...y, rows: [...y.rows, { ...y.rows[y.rows.length - 1], done: false }] }))}><Icon n="plus" s={12} w={2.4} /> Add set</button>
                </div>
                {allDone && (
                  <div className="stack gap-8 fade-in" style={{ padding: '4px 14px 14px', borderTop: '1px solid var(--line)' }}>
                    <span className="small" style={{ paddingTop: 10 }}>Reps left in the tank?</span>
                    <div className="rpe-row">
                      {RPE_OPTS.map(([v, l]) => (
                        <button key={v} className={`rpe ${x.rpe === v ? 'on' : ''}`} aria-label={`${l} reps left`} onClick={() => { haptic.pick(); update(i, (y) => ({ ...y, rpe: v })) }}>{l}</button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
          <div className="set-sheet-foot">
            {doneSets === totalSets
              ? <button className="btn lime" onClick={finish}>Finish session</button>
              : <>
                <button className="btn lime" onClick={() => { haptic.tap(); setListOpen(false) }}>Back to set {cj + 1}</button>
                {doneSets > 0 && <button className="btn ghost" onClick={finish}>Finish early</button>}
              </>}
          </div>
        </div>
      </Sheet>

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
                  <div className="ex-thumb" style={{ width: 40, height: 40 }}><img src={ex.poster ?? GYM} alt="" /></div>
                  <div className="grow stack"><span style={{ fontWeight: 700 }}>{ex.name}</span><span className="small muted">{ok ? ex.equipment.join(', ') : 'Not in your equipment'}</span></div>
                  {ok && <Icon n="chevron" s={16} />}
                </button>
              ))}
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={!!alt} onClose={() => setAlt(null)}>
        {alt && altFor && (
          <AltSheet name={byId(altFor.pe.exId).name} reason={alt.reason} options={altOptions}
            canLater={altLeft(alt.i)} canSkip={items.length > 1 || altFor.rows.some((r) => r.done)} away={!!session.setup && session.setup !== p.setup}
            onReason={(reason) => setAlt({ ...alt, reason })} onPick={pickAlt} onLater={altLater} onSkip={altSkip} />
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

/** Diogo's clip of the exercise, on the top 66% (his feet stay above the words). A move without a clip shows the gym
 *  photo, soft: racks and plates, never a wrong demo. */
function SetMedia({ ex }: { ex: Exercise }) {
  const rm = reducedMotion()
  return (
    <div className={`set-media ${ex.poster ? '' : 'none'}`} aria-hidden="true">
      {ex.video && !rm
        ? <video key={ex.id} src={ex.video} poster={ex.poster} muted loop playsInline autoPlay preload="auto" />
        : <img key={ex.id} src={ex.poster ?? GYM} alt="" />}
    </div>
  )
}

/** One set: "Set 2 of 4", the exercise, weight × reps big (a tap on a number opens its stepper), 1 tip, Done. */
function SetView({ x, j, edit, onEdit, onW, onR, onDone, onSwap }: { x: ExState; j: number; edit: Field | null; onEdit: (f: Field) => void; onW: (v: number | null) => void; onR: (v: number | null) => void; onDone: () => void; onSwap: () => void }) {
  const ex = byId(x.pe.exId)
  const r = x.rows[j]
  const added = ex.loadType !== 'weight' && addsLoad(ex.id) // a pull-up or dip: the weight is the load on the belt
  const weight = ex.loadType === 'weight' || (added && (r.w ?? 0) > 0)
  // Each set brings the next of Diogo's cues: set 1 the first, set 2 the second, then around again
  const tip = ex.cues.length ? ex.cues[j % ex.cues.length] : null
  return (
    <div className="set-body">
      <div className="set-eyebrow-row">
        <span className="set-eyebrow">Set {j + 1} of {x.rows.length}</span>
        {/* The planned move is not there, taken, or not for today: an alternative in one tap (ui/AltSheet.tsx) */}
        <button className="set-swap" onClick={onSwap} aria-label={`Swap ${ex.name}`}><Icon n="swap" s={15} /> Swap</button>
      </div>
      <h2 className="display d-xl set-name">{ex.name}</h2>
      <div className="qty q-xxl set-qty">
        {weight && (
          <>
            <button className={`nb ${edit === 'w' ? 'on' : ''} ${r.w == null ? 'empty' : ''}`} onClick={() => onEdit('w')} aria-label="Change the weight" aria-expanded={edit === 'w'}>
              <span className="num">{r.w == null ? '--' : `${added ? '+' : ''}${kg(r.w)}`}</span><span className="u">{isPerHand(ex) ? 'kg each' : 'kg'}</span>
            </button>
            <span className="x">×</span>
          </>
        )}
        <button className={`nb ${edit === 'r' ? 'on' : ''}`} onClick={() => onEdit('r')} aria-label={ex.loadType === 'time' ? 'Change the time' : 'Change the reps'} aria-expanded={edit === 'r'}>
          <span className="num">{ex.loadType === 'time' ? fmtClock(r.r) : r.r}</span><span className="u">{ex.loadType === 'time' ? 'hold' : 'reps'}</span>
        </button>
      </div>
      {edit ? (
        <div className="set-edit" key={edit}>
          {edit === 'w'
            ? <Stepper value={r.w} step={added ? ADDED_STEP : ex.increment} decimals={2} placeholder="kg" onChange={onW} />
            : <Stepper value={r.r} step={ex.loadType === 'time' ? 5 : 1} onChange={onR} />}
          <span className="u">{edit === 'w' ? (isPerHand(ex) ? 'kg each' : 'kg') : ex.loadType === 'time' ? 'sec' : 'reps'}</span>
        </div>
      ) : tip ? <p className="set-tip">{tip}</p> : null}
      <button className="btn lime" onClick={onDone}>Done</button>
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
