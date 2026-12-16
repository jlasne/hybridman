import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon, Ring, Sheet, Stepper, Toast, haptic, useNow, Gloss, type IconName } from '../ui/kit'
import { UnitChip } from '../ui/UnitChip'
import { alternatives, byId, isPerHand, SETUP_EQUIPMENT, PATTERN_LABEL, type Exercise } from '../data/exercises'
import { addsLoad, bestE1rm, e1rm, history, startWeight, suggest, tagLabel, warmupFor, feelerFor, type Suggestion } from '../engine/progress'
import { JOINTS, jointArea, rampKind } from '../engine/warmup'
import { startNext, startWord, strengthLogOf, type StartWord, type StrengthDraft } from '../engine/draft'
import { completesWeek, plannedExercises } from '../engine/plan'
import { dateOf, fmtClock, iso, todayLocal } from '../engine/dates'
import { awayGonePatch } from '../engine/away'
import type { PlannedExercise, PlannedSession, StrengthLog } from '../engine/types'
import { useStore } from '../store'
import { ADDED_STEP_OF, BAR, bumpLoad, fmtLoad, gridOf, loadFrom, loadIn, loadLabel, loadStep, loadUnitOf, platesFor, type LoadUnit } from '../engine/units'
import { localStamp } from '../engine/nudge'
import { ExerciseDetail } from './Library'
import { Summary } from './Summary'
import { useBack } from '../back'
import { reducedMotion } from '../ui/fx'
import { AltSheet, type AltOption } from '../ui/AltSheet'
import { altSuggest, notInGymIds, notInGymPatch, rankAlternatives, swapPlanned, type SwapReason } from '../engine/swap'
import { track, useScreen } from '../analytics'

interface Row { w: number | null; r: number; done: boolean }
interface ExState { pe: PlannedExercise; sg: Suggestion; rows: Row[]; rpe: number | null }

/** [RPE stored, reps left shown]. One scale everywhere, 0 to 5+ (founder 2026-12-12): asked once per move, on its last
 *  set (every set was too much friction), and on the starting-point set. Never on a hold: a hold has no reps. */
const RPE_OPTS: [number, string][] = [[5, '5+'], [6, '4'], [7, '3'], [8, '2'], [9, '1'], [10, '0']]
const START_OPTS = RPE_OPTS
const GYM = '/media/gym.jpg' // racks and plates, no person: the backdrop for a move without a clip
/** A load number in her unit (kg to 0.01, lb to the half pound). */
const kg = (x: number, u: LoadUnit) => `${loadIn(x, u)}`
type Field = 'w' | 'r'
type Logged = 'blocked' | 'undone' | 'logged' | 'last'

function initEx(pe: PlannedExercise, sg: Suggestion): ExState {
  return { pe, sg, rpe: null, rows: Array.from({ length: sg.sets }, () => ({ w: sg.weight, r: sg.reps, done: false })) }
}

export default function Workout({ session, onClose }: { session: PlannedSession; onClose: () => void }) {
  useScreen('workout')
  const { s, d } = useStore()
  const p = s.profile!
  const lu = loadUnitOf(p)
  // v1.8 beta 6 (engine/draft.ts): a session left half done comes back as she left it; a done one reopened brings its
  // logged sets back, done. Its own log never feeds its own suggestions or bests.
  const [draft0] = useState<StrengthDraft | null>(() => { const dr = s.drafts?.[session.key]; return dr?.kind === 'strength' ? dr : null })
  const reopen = !!draft0?.base
  const [prior] = useState(() => s.logs.filter((l) => l.key !== session.key))
  const [started] = useState(() => Date.now() - (draft0?.elapsedSec ?? 0) * 1000)
  // The start tap (after the check-in): coach messages learn the usual training time from it (engine/nudge.ts)
  const [startHm] = useState(() => (draft0?.start ? `${iso(todayLocal())}T${draft0.start}` : localStamp(new Date(started))))
  useEffect(() => { if (!draft0) d({ t: 'sessionStart', at: startHm }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const now = useNow(1000)
  const [items, setItems] = useState<ExState[]>(() => draft0
    ? draft0.items.map((x) => ({ pe: x.pe, sg: suggest(p, prior, x.pe, session.week), rows: x.rows, rpe: x.rpe }))
    : session.exercises.map((pe) => initEx(pe, suggest(p, prior, pe, session.week))))
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null)
  const [toast, setToast] = useState<{ msg: string; icon: IconName } | null>(null)
  const [swapFor, setSwapFor] = useState<number | null>(null)
  const [alt, setAlt] = useState<{ i: number; reason: SwapReason | null } | null>(null) // the in-workout alternative (set screen)
  const [infoFor, setInfoFor] = useState<string | null>(null)
  const [plates, setPlates] = useState<number | null>(null)
  const [confirmExit, setConfirmExit] = useState(false)
  const [done, setDone] = useState<StrengthLog | null>(null)
  // Two views (founder Dec 16, 2026): focus, one screen per set (v1.7), or list, the whole workout on one screen (the
  // v1.6 list). Asked at the first session, kept in AppState.sessionView; the top right button switches and keeps it.
  const [listOpen, setListOpen] = useState(() => s.sessionView === 'list')
  const [askView, setAskView] = useState(() => s.sessionView == null)
  const setView = (v: 'focus' | 'list') => { setEdit(null); setListOpen(v === 'list'); if (s.sessionView !== v) d({ t: 'set', patch: { sessionView: v } }) }
  const [focusEx, setFocusEx] = useState(0) // the exercise the set screen starts looking from ("Go to it" in the list)
  const [effortFor, setEffortFor] = useState<number | null>(null) // the exercise whose effort question shows
  const [edit, setEdit] = useState<Field | null>(null) // the number whose stepper is open
  // The starting point (founder R3): the note before a move with no weight yet (once per move, ever), then after its
  // first set the reps-left question and one word: up, keep or down
  const [startNote, setStartNote] = useState<number | null>(null)
  const [startAsk, setStartAsk] = useState<number | null>(null)
  const [startSaid, setStartSaid] = useState<{ word: StartWord; w: number } | null>(null)
  const noted = useRef<Set<string>>(new Set())
  // Warm-up (founder Dec 16, 2026): the joint screen opens a new session (not a resumed one); then before each move's
  // first set one screen: full ramp sets for the first big lift of its body area, one lighter set for the others
  // (engine/warmup.ts rampKind)
  const [jointOpen, setJointOpen] = useState(() => !draft0)
  const [rampFor, setRampFor] = useState<number | null>(null)
  const [wuDone, setWuDone] = useState<Record<string, number[]>>({}) // warm-up sets ticked, by exercise slot (both views)
  const wuTick = (slot: string, k: number) => { haptic.pick(); setWuDone((m) => { const d = m[slot] ?? []; return { ...m, [slot]: d.includes(k) ? d.filter((v) => v !== k) : [...d, k] } }) }
  const jointTick = (j: string) => { haptic.pick(); setJointsDone((d) => (d.includes(j) ? d.filter((v) => v !== j) : [...d, j])) }
  const [jointsDone, setJointsDone] = useState<string[]>([])
  const ramped = useRef<Set<string>>(new Set())
  const bests = useMemo(() => Object.fromEntries(items.map((x) => [x.pe.exId, bestE1rm(history(prior, x.pe.exId))])), []) // eslint-disable-line
  const prs = useRef<Set<string>>(new Set())

  const totalSets = items.reduce((a, x) => a + x.rows.length, 0)
  const doneSets = items.reduce((a, x) => a + x.rows.filter((r) => r.done).length, 0)
  const restLeft = rest ? Math.max(0, Math.ceil((rest.until - now) / 1000)) : 0

  // The current set: the first exercise from the focus on (then from the top) with a set left, and its first set left
  const order = [...items.keys()].slice(focusEx).concat([...items.keys()].slice(0, focusEx))
  const ci = order.find((k) => items[k].rows.some((r) => !r.done)) ?? -1
  const cj = ci >= 0 ? items[ci].rows.findIndex((r) => !r.done) : -1
  const resting = !!rest && restLeft > 0
  const phase: 'effort' | 'start' | 'joints' | 'ramp' | 'rest' | 'set' | 'done' = effortFor != null ? 'effort' : startAsk != null ? 'start' : jointOpen && !askView && ci >= 0 && !listOpen ? 'joints' : rampFor != null && rampFor === ci ? 'ramp' : resting ? 'rest' : ci < 0 ? 'done' : 'set'
  /** The sets before exercise i, climbing to the weight on its first set: the full ramp (first big lift of its area,
   *  30 kg and up) or one lighter set. A weighted move with no weight yet has none (its starting point comes first). */
  const rampOf = (i: number): { w: number; r: number }[] => {
    const x = items[i], ex = byId(x.pe.exId), row = x.rows.find((r) => !r.done) ?? x.rows[0]
    const kind = rampKind(items.map((y) => y.pe), i), weighted = ex.loadType === 'weight'
    const w = weighted ? row.w ?? x.sg.weight : 0
    if (!kind || (weighted && !w)) return []
    const bar = ex.equipment.includes('barbell'), g = gridOf(ex, lu)
    const full = kind === 'full' && w ? warmupFor(w, ex.increment, bar, g) : []
    return full.length ? full : [feelerFor(w ?? 0, row.r, ex.increment, bar, weighted ? g : undefined)]
  }
  // The ramp screen shows once per exercise, before its first set, after the view question and the joint note
  useEffect(() => {
    const x = phase === 'set' && cj === 0 ? items[ci] : null
    if (askView || jointOpen || startNote != null || listOpen || !x || x.rows.some((r) => r.done) || ramped.current.has(x.pe.slot)) return
    if (!rampOf(ci).length) return
    ramped.current.add(x.pe.slot)
    setRampFor(ci)
  }, [phase, ci, cj, askView, jointOpen, startNote, listOpen]) // eslint-disable-line react-hooks/exhaustive-deps
  /** A move with no weight of her own yet: its first session finds the starting point. */
  const calib = (x: ExState) => x.sg.tag === 'calibrate' && byId(x.pe.exId).loadType === 'weight'
  // The note shows on the first set of such a move, once per move ever (AppState.startSeen)
  useEffect(() => {
    const x = phase === 'set' && cj === 0 ? items[ci] : null
    if (askView || jointOpen || !x || !calib(x) || x.rows.some((r) => r.done) || noted.current.has(x.pe.exId) || s.startSeen?.includes(x.pe.exId)) return // after the view question
    noted.current.add(x.pe.exId)
    setStartNote(ci)
  }, [phase, ci, cj, askView, jointOpen]) // eslint-disable-line react-hooks/exhaustive-deps
  /** "Got it" (or the sheet closed): seen for good. A set with no weight yet takes the coach's light start. */
  const closeNote = () => {
    if (startNote == null) return
    const x = items[startNote], j = x.rows.findIndex((r) => !r.done)
    d({ t: 'startSeen', id: x.pe.exId })
    if (j >= 0 && x.rows[j].w == null) setW(startNote, j, startWeight(byId(x.pe.exId), lu))
    setStartNote(null)
  }
  /** Reps left after the first set: one word, and the sets left move one step with it. */
  const pickStart = (i: number, v: number) => {
    haptic.pick()
    const x = items[i], ex = byId(x.pe.exId)
    const w = x.rows.find((r) => r.done)?.w ?? 0
    const word = startWord(v)
    const next = startNext(w, word, ex.increment, gridOf(ex, lu))
    update(i, (y) => ({ ...y, rows: y.rows.map((r) => (r.done ? r : { ...r, w: next })) }))
    setStartSaid({ word, w: next })
    window.setTimeout(() => { setStartAsk((k) => (k === i ? null : k)); setStartSaid(null) }, 1600)
  }
  // a set with no weight yet opens its weight stepper; every new set starts with the steppers closed
  useEffect(() => {
    const x = ci >= 0 ? items[ci] : null
    setEdit(x && byId(x.pe.exId).loadType === 'weight' && x.rows[cj]?.w == null ? 'w' : null)
  }, [ci, cj, ci >= 0 ? items[ci].pe.exId : '']) // eslint-disable-line

  useEffect(() => {
    if (rest && restLeft === 0) { haptic.hit(); setRest(null) } // rest over: back to the bar
  }, [rest, restLeft])

  const update = (i: number, fn: (x: ExState) => ExState) => setItems((xs) => xs.map((x, k) => (k === i ? fn(x) : x)))

  // v1.8 beta 11: the load unit switched mid-session (a unit chip). The coach's copy is rebuilt in the new unit, and the
  // sets not done yet move onto her plates in that unit (a set left as suggested takes the new suggestion). Done sets
  // keep what she lifted.
  const luSeen = useRef(lu)
  useEffect(() => {
    if (luSeen.current === lu) return
    luSeen.current = lu
    setItems((xs) => xs.map((x) => {
      const ex = byId(x.pe.exId)
      const sg = suggest(p, prior, x.pe, session.week)
      const g = gridOf(ex, lu), st = ADDED_STEP_OF[lu]
      const onPlates = (w: number) => (ex.loadType === 'weight' ? g.snap(w) : loadFrom(Math.round(loadIn(w, lu) / st) * st, lu))
      const rows = x.rows.map((r) => (r.done || r.w == null || r.w <= 0 ? r : { ...r, w: r.w === x.sg.weight && sg.weight != null ? sg.weight : onPlates(r.w) }))
      return { ...x, sg, rows }
    }))
  }, [lu]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggleSet = (i: number, j: number, quiet = false): Logged => {
    const x = items[i]
    const row = x.rows[j]
    const ex = byId(x.pe.exId)
    if (!row.done && ex.loadType === 'weight' && (row.w == null || row.w <= 0)) {
      haptic.warn()
      // a move with no weight yet: the coach's note, not a bare warning (founder R3)
      if (calib(x)) setStartNote(i); else setToast({ msg: 'Enter a weight first', icon: 'warn' })
      return 'blocked'
    }
    const first = calib(x) && !x.rows.some((r) => r.done) && x.rows.length > 1
    const nowDone = !row.done
    update(i, (y) => ({ ...y, rows: y.rows.map((r, k) => (k === j ? { ...r, done: nowDone } : r)) }))
    if (!nowDone) return 'undone'
    // One haptic per tap: a logged set is light, a new best is the rare heavy one
    const w = row.w ?? 0
    const best = ex.loadType === 'weight' && w > 0 && bests[x.pe.exId] > 0 && e1rm(w, row.r) > bests[x.pe.exId] + 0.01 && !prs.current.has(x.pe.exId)
    if (best) {
      prs.current.add(x.pe.exId)
      haptic.big()
      setToast({ msg: `New best · ${ex.name} ${fmtLoad(w, lu)} × ${row.r}`, icon: 'trophy' })
    } else if (!quiet) haptic.tap()
    const isLast = x.rows.filter((r) => r.done).length + 1 >= x.rows.length
    if (!isLast) setRest({ until: Date.now() + x.pe.rest * 1000, total: x.pe.rest })
    else setRest(null)
    if (first && !isLast) setStartAsk(i) // the first set of a new move: how it felt sets the next ones
    return isLast ? 'last' : 'logged'
  }

  /** Done on the set screen: logs the shown numbers (same rules as the list's check). An exercise's last set asks its effort. */
  const logSet = () => {
    if (ci < 0) return
    const res = toggleSet(ci, cj, true)
    // no weight yet: the weight stepper stays open under the toast, so the next tap sets it
    setEdit(res === 'blocked' ? 'w' : null)
    if (res === 'last' && byId(items[ci].pe.exId).loadType !== 'time') setEffortFor(ci)
  }
  const pickEffort = (i: number, v: number) => {
    haptic.pick()
    update(i, (y) => ({ ...y, rpe: v }))
    window.setTimeout(() => setEffortFor((x) => (x === i ? null : x)), 440) // the chosen chip shows, then the next exercise
  }
  const setW = (i: number, j: number, v: number | null) => update(i, (y) => ({ ...y, rows: y.rows.map((rr, k) => (k >= j && !rr.done ? { ...rr, w: v } : rr)) }))
  const setR = (i: number, j: number, v: number | null) => update(i, (y) => ({ ...y, rows: y.rows.map((rr, k) => (k === j ? { ...rr, r: v ?? 0 } : rr)) }))
  const openList = () => { haptic.tap(); setView('list') }
  const openFocus = () => { haptic.tap(); setView('focus') }
  /** From the list: the sheet opens over it. */
  const fromList = (f: () => void) => { haptic.tap(); f() }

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
    // A "This week is different" session (bodyweight, another gym, or an old travel week): "Not in my gym" holds for that
    // period only (engine/away.ts), never for her home plans (review finding)
    const away = !!session.away || (!!session.setup && session.setup !== p.setup)
    if (alt.reason === 'missing' && !away) d({ t: 'patch', p: notInGymPatch(p, from.id, altFor.pe.slot.split('~')[0], o.ex.id, iso(todayLocal())) })
    else if (alt.reason === 'missing' && session.away) d({ t: 'patch', p: { away: awayGonePatch(p, session.day != null ? iso(dateOf(p.startDate, session.week, session.day)) : iso(todayLocal()), { exId: from.id, slot: altFor.pe.slot.split('~')[0], to: o.ex.id, date: iso(todayLocal()) }) } })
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

  const readiness = session.readiness ?? draft0?.readiness
  const draftNow = (): StrengthDraft => ({
    kind: 'strength', key: session.key, week: session.week, sessionId: session.id, saved: iso(todayLocal()),
    elapsedSec: Math.round((Date.now() - started) / 1000), start: startHm.slice(11),
    items: items.map((x) => ({ pe: x.pe, rows: x.rows, rpe: x.rpe })),
    ...(readiness ? { readiness } : {}), ...(draft0?.base ? { base: draft0.base } : {}),
  })
  // Every logged set is kept as a draft at once: closed by Android or left, the session comes back as she left it
  const sig = items.map((x) => `${x.pe.exId}:${x.rpe}:${x.rows.map((r) => (r.done ? `${r.w}x${r.r}` : '-')).join(',')}`).join('|')
  useEffect(() => { if (!done && doneSets > 0) d({ t: 'draft', dr: draftNow() }) }, [sig]) // eslint-disable-line react-hooks/exhaustive-deps

  const finish = () => {
    const log: StrengthLog = strengthLogOf(draftNow(), Math.round((Date.now() - started) / 1000), iso(todayLocal()))
    d({ t: 'log', log }) // the draft goes with it (store.tsx)
    track('session_completed', { session_type: 'strength' }) // the type only: no loads, sets or effort
    if (completesWeek(s.profile!, prior, session)) haptic.big(); else haptic.win()
    setConfirmExit(false)
    setDone(log)
  }
  /** Resume later (founder R1): the sets stay as a draft, the session stays to do. */
  const later = () => { haptic.tap(); d({ t: 'draft', dr: draftNow() }); onClose() }
  /** Discard: the draft goes. A reopened session keeps its log as it was. */
  const discard = () => { haptic.tap(); d({ t: 'draftDrop', key: session.key }); onClose() }

  // Close and Android Back: logged sets are never lost without a question. On the summary, Back is Done.
  const leave = () => (done ? onClose() : !doneSets ? discard() : setConfirmExit(true))
  useBack(true, leave)

  if (done) return <Summary log={done} session={session} prs={[...prs.current]} onClose={onClose} />

  const swapEx = swapFor != null ? items[swapFor] : null
  const mi = phase === 'effort' ? effortFor! : ci >= 0 ? ci : items.length - 1 // the exercise behind the screen
  const mx = items[mi]
  return (
    <div className={`player set-screen ph-no-capture ${phase === 'rest' ? 'resting' : ''}`}>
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
        <button className="glass-btn view-btn" onClick={openList} aria-label="See the whole workout"><Icon n="list" s={20} /></button>
      </div>

      {phase === 'set' && <SetView key={`set-${ci}-${cj}-${items[ci].pe.exId}`} x={items[ci]} j={cj} lu={lu} edit={edit}
        onEdit={(f) => { haptic.pick(); setEdit(edit === f ? null : f) }}
        onW={(v) => setW(ci, cj, v)} onR={(v) => setR(ci, cj, v)} onDone={logSet}
        onSwap={() => { haptic.tap(); setEdit(null); setAlt({ i: ci, reason: null }) }} />}

      {/* A new session: the joints first, the ones today's moves load (engine/warmup.ts jointArea), checked off */}
      {phase === 'joints' && (() => {
        const a = jointArea(items.map((x) => x.pe))
        const tick = jointTick
        return (
          <div className="set-body ramp-body" key="joints">
            <span className="set-eyebrow">{a === 'legs' ? 'Legs today' : a === 'upper' ? 'Upper body today' : 'Full body today'}</span>
            <h2 className="display d-l set-name">Joints warmed up?</h2>
            <div className={`ramp-list ${JOINTS[a].length > 3 ? 'two' : ''}`}>
              {JOINTS[a].map((j) => (
                <button key={j} className={`ramp-row ${jointsDone.includes(j) ? 'on' : ''}`} onClick={() => tick(j)} aria-pressed={jointsDone.includes(j)}>
                  <span className="ramp-joint">{j}</span>
                  <span className="grow" />
                  <span className={`check ${jointsDone.includes(j) ? 'on' : ''}`}><Icon n="check" s={16} w={2.6} /></span>
                </button>
              ))}
            </div>
            <p className="set-tip">It matters: a joint warm-up helps prevent injuries.</p>
            <button className="btn lime" onClick={() => { haptic.tap(); setJointOpen(false) }}>Yes, let’s go</button>
          </div>
        )
      })()}

      {phase === 'ramp' && (() => {
        const x = items[ci], ex = byId(x.pe.exId), steps = rampOf(ci), w = ex.loadType === 'weight' ? x.rows[cj].w ?? x.sg.weight ?? 0 : 0
        const each = isPerHand(ex) ? ` ${lu} each` : ` ${lu}`
        const rampDone = wuDone[x.pe.slot] ?? [], tick = (k: number) => wuTick(x.pe.slot, k)
        return (
          <div className="set-body ramp-body" key={`ramp-${ci}`}>
            <span className="set-eyebrow">{steps.length > 1 ? 'Ramp up' : 'One lighter set'} · not logged</span>
            <h2 className="display d-l set-name">{ex.name}</h2>
            <div className="ramp-list">
              {steps.map((u, k) => (
                <button key={k} className={`ramp-row ${rampDone.includes(k) ? 'on' : ''}`} onClick={() => tick(k)} aria-pressed={rampDone.includes(k)}>
                  <span className="ramp-n">{k + 1}</span>
                  <span className="qty q-m">{u.w > 0 ? <><span className="num">{kg(u.w, lu)}</span><span className="u">{each}</span></> : <span className="u">Body weight</span>}<span className="x">×</span><span className="num">{u.r}</span></span>
                  <span className="grow" />
                  <span className="ramp-pct">{u.w <= 0 || !w ? 'Easy' : ex.equipment.includes('barbell') && k === 0 && u.r === 10 && steps.length > 1 ? 'Empty bar' : `${Math.round((u.w / w) * 100)}%`}</span>
                  <span className={`check ${rampDone.includes(k) ? 'on' : ''}`}><Icon n="check" s={16} w={2.6} /></span>
                </button>
              ))}
              <div className="ramp-row work">
                <span className="ramp-n"><Icon n="bolt" s={14} /></span>
                <span className="qty q-m">{w > 0 ? <><span className="num">{kg(w, lu)}</span><span className="u">{each}</span></> : <span className="u">{(x.rows[cj].w ?? 0) > 0 ? `+${kg(x.rows[cj].w!, lu)} ${lu}` : 'Body weight'}</span>}<span className="x">×</span><span className="num">{x.rows[cj].r}</span></span>
                <span className="grow" />
                <span className="ramp-pct">{x.rows.length} work sets</span>
              </div>
            </div>
            <button className="btn lime" onClick={() => { haptic.tap(); setRampFor(null) }}>Start work sets</button>
          </div>
        )
      })()}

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
                {ex.loadType === 'weight' && <><span className="num">{r.w != null ? kg(r.w, lu) : '?'}</span><span className="u">{isPerHand(ex) ? `${lu} each` : lu}</span><span className="x">×</span></>}
                {ex.loadType !== 'weight' && (r.w ?? 0) > 0 && <><span className="num">+{kg(r.w!, lu)}</span><span className="u">{lu}</span><span className="x">×</span></>}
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
          <h2 className="display d-l set-name">Reps left on your last set?</h2>
          <div className="rpe-row set-rpe rpe-six">
            {RPE_OPTS.map(([v, l]) => (
              <button key={v} className={`rpe ${mx.rpe === v ? 'on' : ''}`} aria-label={`${l} reps left`} onClick={() => pickEffort(mi, v)}>{l}</button>
            ))}
          </div>
          <button className="btn ghost" onClick={() => { haptic.tap(); setEffortFor(null) }}>Skip</button>
        </div>
      )}

      {phase === 'start' && (() => {
        const x = items[startAsk!], ex = byId(x.pe.exId)
        return (
          <div className="set-body" key={`start-${startAsk}`}>
            <span className="set-eyebrow"><span className="ok"><Icon n="check" s={12} /></span>Set 1 done</span>
            {startSaid ? <>
              <h2 className="display d-xl set-name start-word">{startSaid.word === 'up' ? 'Up' : startSaid.word === 'keep' ? 'Keep' : 'Down'}</h2>
              <p className="set-tip">{startSaid.word === 'keep' ? `Stay at ${fmtLoad(startSaid.w, lu)}${isPerHand(ex) ? ' each' : ''}.` : `Next set: ${fmtLoad(startSaid.w, lu)}${isPerHand(ex) ? ' each' : ''}.`}</p>
            </> : <>
              <h2 className="display d-l set-name">Reps left in the tank?</h2>
              <div className="rpe-row set-rpe rpe-six">
                {START_OPTS.map(([v, l]) => (
                  <button key={v} className="rpe" aria-label={`${l} reps left`} onClick={() => pickStart(startAsk!, v)}>{l}</button>
                ))}
              </div>
              <button className="btn ghost" onClick={() => { haptic.tap(); setStartAsk(null) }}>Skip</button>
            </>}
          </div>
        )
      })()}

      {phase === 'done' && (
        <div className="set-body" key="done">
          <span className="set-eyebrow"><span className="ok"><Icon n="check" s={12} /></span>{doneSets} of {totalSets} sets</span>
          <h2 className="display d-xl set-name">{session.title} done</h2>
          <button className="btn lime" onClick={finish}>{reopen ? 'Save session' : 'Finish session'}</button>
          {reopen && <button className="btn ghost" onClick={openList}>Add sets</button>}
        </div>
      )}

      {toast && <div className="wk-toast"><Toast msg={toast.msg} icon={toast.icon} onDone={() => setToast(null)} /></div>}

      {/* The whole workout (list view): the v1.6 list (every set, its steppers and check, swap, add a set, effort) on its
          own full screen over the set screen. The rest and the first-set question show in its foot. */}
      {listOpen && (
      <div className="wk-list">
        <div className="player-top">
          <button className="icon-btn" onClick={() => { haptic.tap(); leave() }} aria-label="Close"><Icon n="close" s={20} /></button>
          <span className="grow" />
          <span className="set-clock">{fmtClock((now - started) / 1000)}</span>
          <button className="icon-btn view-btn" onClick={openFocus} aria-label="One set at a time"><Icon n="focus" s={20} /></button>
        </div>
        <div className="wk-list-body stack gap-12">
          <div className="row between gap-12">
            <span className="display d-m">{session.title}</span>
            <span className="qty q-s"><span className="num">{doneSets}</span><span className="u">of {totalSets} sets</span></span>
          </div>
          {/* The joint warm-up, as in the set view: the joints today's moves load, checked off, then gone */}
          {jointOpen && !askView && (() => {
            const a = jointArea(items.map((x) => x.pe))
            return (
              <div className="ex-card wk-joints">
                <span className="small muted">{a === 'legs' ? 'Legs today' : a === 'upper' ? 'Upper body today' : 'Full body today'}</span>
                <span className="display d-s">Joints warmed up?</span>
                <div className="wk-joint-chips">
                  {JOINTS[a].map((j) => <button key={j} className={`chip ${jointsDone.includes(j) ? 'on' : ''}`} aria-pressed={jointsDone.includes(j)} onClick={() => jointTick(j)}>{jointsDone.includes(j) && <Icon n="check" s={12} w={2.6} />} {j}</button>)}
                </div>
                <p className="small muted">It matters: a joint warm-up helps prevent injuries.</p>
                <button className="btn lime sm" onClick={() => { haptic.tap(); setJointOpen(false) }}>Yes, let’s go</button>
              </div>
            )
          })()}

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
                    <span className="small muted">{x.sg.sets} × {x.pe.repMin === x.pe.repMax ? x.pe.repMin : `${x.pe.repMin} to ${x.pe.repMax}`} {unit} · {fmtClock(x.pe.rest)} rest</span>
                  </div>
                  <button className="icon-btn" onClick={() => fromList(() => setSwapFor(i))} aria-label="Swap exercise"><Icon n="swap" s={17} /></button>
                </div>
                <div style={{ padding: '0 14px 10px' }}>
                  <div className="row gap-8" style={{ marginBottom: 8 }}>
                    <span className={`chip ${x.sg.tag === 'up' ? 'lime-o' : x.sg.tag === 'down' ? 'red' : x.sg.tag === 'deload' ? 'blue' : 'cyan'}`}>{tagLabel(x.sg.tag, ex)}</span>
                    {ex.loadType === 'weight' && ex.equipment.includes('barbell') && x.rows[0].w ? <button className="chip" onClick={() => fromList(() => setPlates(x.rows[0].w))}>Plates</button> : null}
                    {!allDone && i !== ci && <button className="chip" onClick={() => { haptic.tap(); setFocusEx(i); setEffortFor(null); setView('focus') }}>Go to it</button>}
                    {(ex.loadType === 'weight' || addsLoad(ex.id)) && <span className="grow" />}
                    {(ex.loadType === 'weight' || addsLoad(ex.id)) && <UnitChip dim="load" />}
                  </div>
                  <p className="small ex-why"><Gloss text={x.sg.why} /></p>
                </div>
                <div className="set-grid head"><span>Set</span><span>{ex.loadType === 'weight' ? loadLabel(lu, isPerHand(ex)) : addsLoad(ex.id) ? `+${lu}` : ''}</span><span>{unit}</span><span /></div>
                {/* Warm-up sets (engine/warmup.ts rampKind): ticked here or on the ramp screen, never logged */}
                {(() => {
                  const wu = rampOf(i), dn = wuDone[x.pe.slot] ?? []
                  if (!wu.length) return null
                  return (
                    <>
                      <span className="wk-wu-lbl">{wu.length > 1 ? 'Ramp up' : 'One lighter set'} · not logged</span>
                      {wu.map((u, k) => (
                        <div key={`wu${k}`} className={`set-grid set-row wu ${dn.includes(k) ? 'done' : ''}`}>
                          <span className="set-n">W{wu.length > 1 ? k + 1 : ''}</span>
                          <span className="wu-v">{u.w > 0 ? kg(u.w, lu) : 'body'}</span>
                          <span className="wu-v">{u.r}</span>
                          <button className={`check ${dn.includes(k) ? 'on' : ''}`} onClick={() => wuTick(x.pe.slot, k)} aria-label="Warm-up set done"><Icon n="check" s={18} w={2.6} /></button>
                        </div>
                      ))}
                    </>
                  )
                })()}
                {x.rows.map((r, j) => (
                  <div key={j} className={`set-grid set-row ${r.done ? 'done' : ''}`}>
                    <span className="set-n">{j + 1}</span>
                    {ex.loadType === 'weight'
                      ? <Stepper value={r.w == null ? null : loadIn(r.w, lu)} step={loadStep(ex, lu)} next={(v, dir) => bumpLoad(ex, lu, v, dir)} decimals={2} placeholder={lu} onChange={(v) => setW(i, j, v == null ? null : loadFrom(v, lu))} />
                      : addsLoad(ex.id) // pull-ups and dips: the load on the belt, empty = body weight (progress.ts addedNext)
                        ? <Stepper value={r.w ? loadIn(r.w, lu) : null} step={ADDED_STEP_OF[lu]} decimals={2} placeholder="body" onChange={(v) => setW(i, j, v == null ? null : loadFrom(v, lu))} />
                        : <span className="small dim center">{ex.loadType === 'time' ? 'hold' : 'body'}</span>}
                    <Stepper value={r.r} step={ex.loadType === 'time' ? 5 : 1} onChange={(v) => setR(i, j, v)} />
                    <button className={`check ${r.done ? 'on' : ''}`} onClick={() => toggleSet(i, j)} aria-label="Set done"><Icon n="check" s={20} w={2.6} /></button>
                  </div>
                ))}
                <div className="row" style={{ padding: '4px 14px 12px' }}>
                  <button className="chip" onClick={() => update(i, (y) => ({ ...y, rows: [...y.rows, { ...y.rows[y.rows.length - 1], done: false }] }))}><Icon n="plus" s={12} w={2.4} /> Add set</button>
                </div>
                {allDone && byId(x.pe.exId).loadType !== 'time' && (
                  <div className="stack gap-8 fade-in" style={{ padding: '4px 14px 14px', borderTop: '1px solid var(--line)' }}>
                    <span className="small" style={{ paddingTop: 10 }}>Reps left on your last set?</span>
                    <div className="rpe-row rpe-six">
                      {RPE_OPTS.map(([v, l]) => (
                        <button key={v} className={`rpe ${x.rpe === v ? 'on' : ''}`} aria-label={`${l} reps left`} onClick={() => { haptic.pick(); update(i, (y) => ({ ...y, rpe: v })) }}>{l}</button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <div className="wk-list-foot">
          {phase === 'start' && startAsk != null && !startSaid && (
            <div className="wk-list-ask">
              <span className="small">{byId(items[startAsk].pe.exId).name}: reps left in the tank?</span>
              <div className="rpe-row rpe-six">
                {START_OPTS.map(([v, l]) => <button key={v} className="rpe" aria-label={`${l} reps left`} onClick={() => pickStart(startAsk, v)}>{l}</button>)}
              </div>
            </div>
          )}
          {phase === 'start' && startSaid && <p className="wk-list-said"><b>{startSaid.word === 'up' ? 'Up' : startSaid.word === 'keep' ? 'Keep' : 'Down'}.</b> {startSaid.word === 'keep' ? `Stay at ${fmtLoad(startSaid.w, lu)}.` : `Next set: ${fmtLoad(startSaid.w, lu)}.`}</p>}
          {resting && phase !== 'start' && (
            <div className="wk-list-rest">
              <span className="rest-lbl">Rest</span>
              <span className="qty q-m"><span className="num">{fmtClock(restLeft)}</span></span>
              <span className="grow" />
              <button className="chip" onClick={() => { haptic.pick(); setRest({ ...rest!, until: rest!.until + 15000, total: rest!.total + 15 }) }}>+15 sec</button>
              <button className="chip" onClick={() => { haptic.pick(); setRest(null) }}>Skip</button>
            </div>
          )}
          {doneSets === totalSets
            ? <button className="btn lime" onClick={finish}>{reopen ? 'Save session' : 'Finish session'}</button>
            : doneSets > 0 && <button className="btn ghost" onClick={finish}>Finish early</button>}
        </div>
      </div>
      )}

      {/* The first session: how to see it. Kept for every session; the top right button switches any time. */}
      <Sheet open={askView} onClose={() => { setAskView(false); if (s.sessionView == null) setView(listOpen ? 'list' : 'focus') }}>
        <div className="stack gap-12 view-ask">
          <span className="eyebrow">Your session view</span>
          <h3 className="display d-m">How do you want to train?</h3>
          {([['focus', 'focus', 'One set at a time', 'Full screen: the set, the rest timer, then the next set.'],
            ['list', 'list', 'The whole workout', 'Every exercise and every set on one screen.']] as const).map(([v, icon, t, sub]) => (
            <button key={v} className="tile row gap-12 view-opt" onClick={() => { haptic.pick(); setView(v); setAskView(false) }}>
              <span className="ico-circle sm"><Icon n={icon} s={18} /></span>
              <span className="grow stack gap-4"><b>{t}</b><span className="small muted">{sub}</span></span>
              <Icon n="chevron" s={16} />
            </button>
          ))}
          <p className="small muted">Switch any time with the button at the top right.</p>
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
                  <div className="grow stack"><span style={{ fontWeight: 700 }}>{ex.name}</span>{!ok && <span className="small muted">Not in your equipment</span>}</div>
                  {ok && <Icon n="chevron" s={16} />}
                </button>
              ))}
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={!!alt} onClose={() => setAlt(null)}>
        {alt && altFor && (
          <AltSheet lu={lu} name={byId(altFor.pe.exId).name} reason={alt.reason} options={altOptions}
            canLater={altLeft(alt.i)} canSkip={items.length > 1 || altFor.rows.some((r) => r.done)} away={!!session.away || (!!session.setup && session.setup !== p.setup)}
            onReason={(reason) => setAlt({ ...alt, reason })} onPick={pickAlt} onLater={altLater} onSkip={altSkip} />
        )}
      </Sheet>

      <Sheet open={!!infoFor} onClose={() => setInfoFor(null)}>{infoFor && <ExerciseDetail id={infoFor} compact />}</Sheet>

      <Sheet open={plates != null} onClose={() => setPlates(null)}>{plates != null && <PlateCalc total={plates} u={lu} />}</Sheet>

      {/* The starting point (founder R3): once per move with no weight yet. One button. */}
      <Sheet open={startNote != null} onClose={closeNote}>
        {startNote != null && (() => {
          const ex = byId(items[startNote].pe.exId)
          return (
            <div className="stack gap-12 start-note">
              <span className="eyebrow">First time on {ex.name}</span>
              <h3 className="display d-m">Today you find your starting point</h3>
              <p className="small">Pick a weight you can lift for every rep with 3 to 4 reps left. No need to go to the red. We build from there.</p>
              <div className="tile row gap-12">
                <span className="ico-circle sm"><Icon n="dumbbell" s={18} /></span>
                <span className="grow small">{startHint(ex, lu)}</span>
              </div>
              <button className="btn lime" onClick={() => { haptic.tap(); closeNote() }}>Got it</button>
            </div>
          )
        })()}
      </Sheet>

      {/* Leaving mid-session (founder R1): the sets wait as a draft, the session stays to do */}
      <Sheet open={confirmExit} onClose={() => setConfirmExit(false)}>
        <div className="stack gap-12">
          <h3 className="display d-m">Leave this session?</h3>
          <p className="muted small">{reopen
            ? 'Your new sets wait here until you finish.'
            : `${doneSets} ${doneSets === 1 ? 'set' : 'sets'} logged. ${doneSets === 1 ? 'It waits' : 'They wait'} for you, and the session stays on your plan.`}</p>
          <button className="btn lime" onClick={later}>Resume later</button>
          <button className="btn ghost" onClick={finish}>Finish now</button>
          <button className="btn ghost" style={{ color: 'var(--red)' }} onClick={discard}>{reopen ? 'Discard changes' : 'Discard'}</button>
        </div>
      </Sheet>
    </div>
  )
}

/** The concrete first try for a move with no weight yet: the coach's light start (engine/progress.ts startWeight). */
function startHint(ex: Exercise, u: LoadUnit): string {
  const w = startWeight(ex, u), has = (e: string) => ex.equipment.includes(e as never), t = fmtLoad(w, u)
  if (has('barbell')) {
    const pl = platesFor(w, u)
    if (!pl) return `Try the empty bar first: ${t}.`
    return `Try ${t} first: the bar and ${pl.side.length === 1 ? `a ${pl.side[0]} ${u} plate` : pl.side.map((x) => `${x}`).join(' + ') + ` ${u}`} on each side.`
  }
  if (has('dumbbell')) return `Try light dumbbells first: ${t}${isPerHand(ex) ? ' each' : ''}.`
  if (has('machine') || has('cable')) return `Try a light setting first: ${t}.`
  return `Try ${t} first.`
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
function SetView({ x, j, lu, edit, onEdit, onW, onR, onDone, onSwap }: { x: ExState; j: number; lu: LoadUnit; edit: Field | null; onEdit: (f: Field) => void; onW: (v: number | null) => void; onR: (v: number | null) => void; onDone: () => void; onSwap: () => void }) {
  const ex = byId(x.pe.exId)
  const r = x.rows[j]
  const added = ex.loadType !== 'weight' && addsLoad(ex.id) // a pull-up or dip: the weight is the load on the belt
  const weight = ex.loadType === 'weight' || (added && (r.w ?? 0) > 0)
  // Each set brings the next of Diogo's cues: set 1 the first, set 2 the second, then around again
  const tip = ex.cues.length ? ex.cues[j % ex.cues.length] : null
  // Founder 2026-12-12: a logged set must read as logged. Done turns into a lime check for a beat, then the rest screen.
  const [ok, setOk] = useState(false)
  const blocked = ex.loadType === 'weight' && (r.w == null || r.w <= 0)
  const done = () => {
    if (ok) return
    if (blocked) { onDone(); return } // no weight yet: the toast and the stepper, at once
    haptic.tap()
    setOk(true)
    window.setTimeout(onDone, reducedMotion() ? 0 : 420)
  }
  // A hold runs on the app's timer: Start counts the target down, Stop logs the seconds held (founder 2026-12-12)
  const hold = ex.loadType === 'time'
  const [t0, setT0] = useState<number | null>(null)
  const now = useNow(t0 != null ? 200 : 60000)
  const held = t0 != null ? Math.min(r.r, Math.floor((now - t0) / 1000)) : 0
  useEffect(() => {
    if (t0 == null || held < r.r) return
    setT0(null)
    haptic.big()
    done()
  }, [held]) // eslint-disable-line react-hooks/exhaustive-deps
  const stop = () => { const x = Math.max(1, held); setT0(null); if (x < r.r) onR(x); done() }
  return (
    <div className={`set-body ${ok ? 'ok' : ''}`}>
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
              <span className="num">{r.w == null ? '--' : `${added ? '+' : ''}${kg(r.w, lu)}`}</span><span className="u">{isPerHand(ex) ? `${lu} each` : lu}</span>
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
            ? <Stepper value={r.w == null ? null : loadIn(r.w, lu)} step={added ? ADDED_STEP_OF[lu] : loadStep(ex, lu)} next={added ? undefined : (v, dir) => bumpLoad(ex, lu, v, dir)} decimals={2} placeholder={lu} onChange={(v) => onW(v == null ? null : loadFrom(v, lu))} />
            : <Stepper value={r.r} step={ex.loadType === 'time' ? 5 : 1} onChange={onR} />}
          {/* the load's unit: kg or lb on the spot, app-wide (sets are kept in kg, so the number converts) */}
          {edit === 'w' ? <>{isPerHand(ex) && <span className="u">each</span>}<UnitChip dim="load" /></> : <span className="u">{ex.loadType === 'time' ? 'sec' : 'reps'}</span>}
        </div>
      ) : tip ? <p className="set-tip">{tip}</p> : null}
      {hold && t0 != null ? (
        <div className="hold-run" aria-live="polite">
          <Ring pct={held / Math.max(1, r.r)} size={64} stroke={5} color="var(--lime)"><span className="num">{fmtClock(r.r - held)}</span></Ring>
          <button className="btn lime" onClick={() => { haptic.hit(); stop() }}>Stop · {fmtClock(held)} held</button>
        </div>
      ) : hold && !ok ? (
        <div className="hold-go">
          <button className="btn lime" onClick={() => { haptic.hit(); setT0(Date.now()) }}><Icon n="play" s={16} /> Start {fmtClock(r.r)}</button>
          <button className="btn ghost" onClick={done}>Already done</button>
        </div>
      ) : (
        <button className={`btn lime ${ok ? 'ok' : ''}`} onClick={done} aria-label={ok ? `Set ${j + 1} done` : 'Done'}>
          {ok ? <><Icon n="check" s={18} w={2.6} /> Set {j + 1} done</> : 'Done'}
        </button>
      )}
    </div>
  )
}

/** Plate colors by unit: kg competition colors, lb the usual bumper colors (45 blue, 35 yellow, 25 green). */
const PLATE_COLOR: Record<LoadUnit, Record<number, string>> = {
  kg: { 25: '#ff5b4f', 20: '#0099ff', 15: '#ffd84a', 10: '#3ccf72', 5: '#f4f4f4', 2.5: '#555', 1.25: '#888' },
  lb: { 45: '#0099ff', 35: '#ffd84a', 25: '#3ccf72', 10: '#f4f4f4', 5: '#555', 2.5: '#888' },
}
/** total: the bar load in kg (storage). Plates in her unit: 20 kg bar or 45 lb bar (engine/units.ts platesFor). */
export function PlateCalc({ total, u = 'kg' }: { total: number; u?: LoadUnit }) {
  const pl = platesFor(total, u)
  const out = pl?.side ?? []
  const short = pl?.short ?? 0
  const kgOf = (x: number) => (u === 'lb' ? x / 2.2 : x) // plate height scale, kg-like
  return (
    <div className="stack gap-16">
      <span className="eyebrow">Plate calculator</span>
      <h3 className="display d-m">{fmtLoad(total, u)} · {BAR[u]} {u} bar</h3>
      <div className="row" style={{ height: 120, justifyContent: 'center', gap: 3 }}>
        <div style={{ width: 70, height: 10, background: '#777', borderRadius: 2 }} />
        {out.map((x, i) => <div key={i} style={{ width: kgOf(x) >= 10 ? 16 : 11, height: 40 + kgOf(x) * 3, borderRadius: 4, background: PLATE_COLOR[u][x] }} />)}
        <div style={{ width: 20, height: 10, background: '#777', borderRadius: 2 }} />
      </div>
      <p className="center muted">Each side: <b className="lime">{out.length ? out.join(' + ') : 'empty bar'}</b>{short > 0.01 && <> · {+short.toFixed(2)} {u} short</>}</p>
    </div>
  )
}
