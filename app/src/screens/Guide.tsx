// The numbers guide (v1.7, spec section 5). After the reveal, before session 1: one question per screen, each with
// "I don't know", then her first session with the loads the engine now sets. The steps come from engine/guide.ts
// (guideSteps): one per lift family in her week, then running for hybrids, then the 5 km time after "30 min or more".
// Every answer is saved at once (guidePatch), so a member who leaves comes back to the next missing step.
// Back revisits the answers given in this visit; a new answer replaces the old one. Styles: ./guide.css.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useStore } from '../store'
import { useBack } from '../back'
import { Icon, Qty, haptic, type IconName } from '../ui/kit'
import { KgStepper, REPS, anchor, kgStep, useHold } from '../ui/MaxAsk'
import { byId, isPerHand, type Pattern } from '../data/exercises'
import { DAY_LONG, dateOf, fmtClock, fmtDay, fmtPace, iso, lc, todayLocal } from '../engine/dates'
import { BASE_MAP, knownMax, suggest } from '../engine/progress'
import {
  FIVEK_ANCHOR, RUN_ANSWERS, RUN_ANSWER_LABEL, fiveKAnswer, fiveKPaces, firstSession, guidePatch, guideSteps, liftAnswer, liftPreview,
  runAnswer, upcomingSessions, type GuideStep, type LiftStep,
} from '../engine/guide'
import type { Log, MaxEntry, PlannedSession, Profile, RunAnswer, RunPlan } from '../engine/types'
import './guide.css'

// ---------------------------------------------------------------- photos
/** The photo on top of each lift screen. Diogo's own frame of the lift when there is one, else the closest frame of the
 *  same movement: a lying barbell press for the bench, the trap bar for the deadlift, a hinge with a dumbbell for the RDL. */
const LIFT_PHOTO: Record<string, string> = {
  'back-squat': '/media/ex/back-squat.jpg',
  bench: '/media/ex/skull-crusher.jpg',
  deadlift: '/media/ex/trap-bar-deadlift.jpg',
  'goblet-squat': '/media/lunge.jpg',
  'db-bench': '/media/ex/incline-db-press.jpg',
  'db-rdl': '/media/ex/db-kickback.jpg',
}
const PATTERN_PHOTO: Partial<Record<Pattern, string>> = {
  squat: '/media/ex/back-squat.jpg', hinge: '/media/ex/trap-bar-deadlift.jpg', lunge: '/media/lunge.jpg', hpush: '/media/ex/incline-db-press.jpg',
  vpush: '/media/ex/db-press.jpg', hpull: '/media/ex/cable-row.jpg', vpull: '/media/ex/lat-pulldown.jpg',
}
const photoOf = (exId: string) => { const ex = byId(exId); return LIFT_PHOTO[exId] ?? ex.poster ?? PATTERN_PHOTO[ex.pattern] ?? '/media/gym.jpg' }
const RUN_PHOTO = '/media/run.jpg'

const RUN_ICON: Record<RunAnswer, IconName> = { '30+': 'run', '10-30': 'clock', under10: 'heart', unknown: 'other' }
const FIVEK_MIN = 720 // 12:00
const FIVEK_MAX = 3600 // 60:00
const FIVEK_STEP = 15

// ---------------------------------------------------------------- helpers
const kg = (x: number) => `${+x.toFixed(1)}`
const I = (i: number): CSSProperties => ({ ['--i' as string]: i })
const stepKey = (st: GuideStep) => (st.k === 'lift' ? `lift-${st.exId}` : st.k)

/** "Today", "Tomorrow", "Thursday" (this week), else "Mon, Dec 14". */
function dayWord(p: Profile, s: PlannedSession, today = todayLocal()): string {
  const date = dateOf(p.startDate, s.week, s.day ?? 0)
  const n = Math.round((date.getTime() - today.getTime()) / 86400000)
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n > 1 && n < 7 ? DAY_LONG[s.day ?? 0] : fmtDay(date)
}

/** The guide's own fields, back to how they were before this step was answered, so a new answer replaces the old one.
 *  A lift: its maxes and "I don't know" marks for the whole family. Running: the run answer and the 5 km time with it.
 *  guided goes too: guidePatch sets it again when nothing is left. */
function undo(p: Profile, st: GuideStep): Partial<Profile> {
  if (st.k === 'lift') {
    const ids = new Set([st.exId, ...st.covers, ...(st.key ? Object.keys(BASE_MAP).filter((id) => BASE_MAP[id][0] === st.key) : [])])
    const keep = <T,>(r: Record<string, T> | undefined) => Object.fromEntries(Object.entries(r ?? {}).filter(([id]) => !ids.has(id)))
    return { maxes: keep(p.maxes), maxSkip: keep(p.maxSkip) as Profile['maxSkip'], guided: undefined }
  }
  if (st.k === 'run') return { run: undefined, runBase: undefined, fiveK: null, fiveKSkip: undefined, guided: undefined }
  return { fiveK: null, fiveKSkip: undefined, guided: undefined }
}

/** How many questions her guide holds in all, answered or not: the "2 of 4" in the eyebrow. The steps of the profile with
 *  every guide answer taken out, plus the 5 km time once she said "30 min or more". */
function questionCount(p: Profile, logs: Log[]): number {
  const v3 = p.signup?.v === 3
  const blank: Profile = {
    ...p, maxes: v3 ? {} : p.maxes, maxSkip: v3 ? {} : p.maxSkip, guided: undefined, fiveKSkip: undefined,
    run: undefined, runBase: p.run != null ? undefined : p.runBase, fiveK: p.run != null ? null : p.fiveK,
  }
  return guideSteps(blank, logs).filter((x) => x.k !== '5k').length + (p.run === '30+' ? 1 : 0)
}

/** The first run session under a running answer: "Tuesday: easy run, 30 min", "Tuesday: run-walk, 8 × 1 min run". */
function runLine(p: Profile, logs: Log[], a: RunAnswer): string | null {
  const s = upcomingSessions({ ...p, ...runAnswer(a) }, logs).find((x) => x.kind === 'run' && x.run)
  if (!s?.run) return null
  return `${dayWord(p, s)}: ${lc(s.title)}, ${s.run.walk != null ? s.run.summary : `${s.run.totalMin} min`}${a === 'unknown' ? ' by feel' : ''}`
}

// ---------------------------------------------------------------- the guide
export default function Guide({ onDone, onExit }: { onDone: () => void; onExit?: () => void }) {
  const { s, d } = useStore()
  const p = s.profile
  const [trail, setTrail] = useState<GuideStep[]>([]) // the steps answered in this visit, in order
  const [cur, setCur] = useState<number | null>(null) // revisiting trail[cur]; null: the next missing step
  const [dir, setDir] = useState<1 | -1>(1)
  const lock = useRef(0) // a new screen takes answers 350 ms after it lands: a double tap never answers 2 screens
  const drafts = useRef<Record<string, Draft>>({}) // what she typed and did not save yet, kept when she goes back

  const steps = p ? guideSteps(p, s.logs) : []
  const step: GuideStep | null = cur != null ? trail[cur] ?? null : steps[0] ?? null
  const final = !step && trail.length > 0
  const canBack = (cur != null ? cur > 0 : trail.length > 0) || !!onExit

  const back = () => {
    haptic.tap()
    setDir(-1)
    if (cur != null) { if (cur > 0) setCur(cur - 1); else onExit?.() }
    else if (trail.length) setCur(trail.length - 1)
    else onExit?.()
  }
  // Android Back: the answer before, then out of the guide (onExit)
  useBack(!!p && canBack, back)
  // Nothing to ask (done before, or a member the guide never gates): straight back
  useEffect(() => { if (p && !step && !final) onDone() }, [p, step, final]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!p || (!step && !final)) return null

  /** Saves one answer. make() builds it on the profile as it was before this step (undo), so a revisit replaces it. */
  const answer = (st: GuideStep, make: (b: Profile) => Partial<Profile>) => {
    const now = performance.now()
    if (now < lock.current) return
    lock.current = now + 350
    delete drafts.current[stepKey(st)]
    const un = cur != null ? undo(p, st) : {}
    const b: Profile = { ...p, ...un }
    const a = make(b)
    const patch = { ...un, ...guidePatch(b, s.logs, a) }
    d({ t: 'patch', p: patch })
    if (patch.guided) haptic.win()
    setDir(1)
    if (cur == null) { setTrail([...trail, st]); return }
    let rest = trail.slice(cur + 1)
    if (st.k === 'run' && a.run !== '30+') rest = rest.filter((x) => x.k !== '5k') // no 5 km question any more
    const next = [...trail.slice(0, cur + 1), ...rest]
    setTrail(next)
    setCur(cur + 1 < next.length ? cur + 1 : null)
  }

  const total = questionCount(p, s.logs)
  const answered = total - steps.length
  const pos = Math.min(total, Math.max(1, cur != null ? answered - (trail.length - cur) + 1 : answered + 1))
  const frame = { dir, canBack, onBack: back, k: final ? 1 : (pos - 1) / Math.max(1, total), eyebrow: final ? null : `Before session 1 · ${pos} of ${total}` }

  if (final || !step) return <FirstSession {...frame} p={p} logs={s.logs} weeks={s.weeks} onGo={() => { haptic.hit(); onDone() }} />
  const base: Profile = cur != null ? { ...p, ...undo(p, step) } : p // the profile before this answer: previews read it
  const sk = stepKey(step)
  const key = `${sk}-${cur ?? 'next'}`
  const draft = drafts.current[sk]
  const keep = (x: Draft) => { drafts.current[sk] = x }
  if (step.k === 'lift') {
    const saved = cur != null ? p.maxes?.[step.exId] ?? null : null
    const prev = draft && 'r' in draft ? draft : saved
    return <LiftScreen key={key} {...frame} p={base} logs={s.logs} step={step} prev={prev} onDraft={keep} onAnswer={(e) => answer(step, (b) => liftAnswer(b, step, e))} />
  }
  if (step.k === 'run') return <RunScreen key={key} {...frame} p={base} logs={s.logs} prev={cur != null ? p.run ?? null : null} onAnswer={(a) => answer(step, () => runAnswer(a))} />
  const prev = draft && 'sec' in draft ? draft.sec : cur != null ? p.fiveK : null
  return <FiveKScreen key={key} {...frame} prev={prev} onDraft={keep} onAnswer={(sec) => answer(step, () => fiveKAnswer(sec))} />
}

/** An answer typed but not saved yet: a lift set, or a 5 km time. */
type Draft = { w: number | null; r: number } | { sec: number | null }

// ---------------------------------------------------------------- frame
interface FrameProps { dir: 1 | -1; canBack: boolean; onBack: () => void; k: number; eyebrow: string | null }

/** One guide screen: the photo fills the top, the question sits low, the buttons at the bottom. */
function Frame({ dir, canBack, onBack, k, eyebrow, photo, py, title, long, children, foot }: FrameProps & { photo: string; py?: string; title: ReactNode; long?: boolean; children: ReactNode; foot?: ReactNode }) {
  return (
    <div className="gd">
      <main className={`gd-body ${dir < 0 ? 'back' : ''}`}>
        <div key={photo} className="gd-photo" aria-hidden="true" style={{ ['--img' as string]: `url(${photo})`, ['--py' as string]: py ?? '24%' }} />
        {eyebrow && <span className="eyebrow gd-in" style={I(0)}>{eyebrow}</span>}
        <h1 className={`gd-title gd-in ${long ? 'long' : ''}`} style={I(1)}>{title}</h1>
        {children}
      </main>
      <header className="gd-head">
        {canBack ? <button className="gd-back" onClick={onBack} aria-label="Back"><Icon n="back" s={18} /></button> : <span className="gd-back none" />}
        <div className="gd-lanes" role="progressbar" aria-label="Numbers guide progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(k * 100)} style={{ ['--k' as string]: k }}>
          <i /><i /><i />
        </div>
      </header>
      <footer className={`gd-foot ${foot ? '' : 'none'}`}>{foot}</footer>
    </div>
  )
}

// ---------------------------------------------------------------- 1. a lift
function LiftScreen({ p, logs, step, prev, onDraft, onAnswer, ...frame }: FrameProps & { p: Profile; logs: Log[]; step: LiftStep; prev: { w: number | null; r: number } | null; onDraft: (d: Draft) => void; onAnswer: (e: MaxEntry | null) => void }) {
  const ex = byId(step.exId)
  const [w, setW] = useState<number | null>(prev?.w ?? null)
  const [r, setR] = useState(prev?.r ?? 5)
  const entry: MaxEntry | null = w ? { w, r, date: iso(todayLocal()) } : null
  const pv = useMemo(() => liftPreview(p, logs, step, entry), [p, logs, step, w, r]) // eslint-disable-line react-hooks/exhaustive-deps
  const pay = pv?.sg.weight != null ? (() => {
    const load = <b>{kg(pv.sg.weight!)} kg × {pv.sg.reps}{isPerHand(byId(pv.exId)) ? ' per hand' : ''}</b>
    const name = byId(pv.exId).name
    const day = dayWord(p, pv.session)
    return <>{entry ? '' : 'Not sure? '}{day}: {name} {load}.</>
  })() : null
  const setWeight = (v: number | null) => { setW(v); onDraft({ w: v, r }) }
  const setReps = (n: number) => { haptic.pick(); setR(n); onDraft({ w, r: n }) }
  return (
    <Frame {...frame} photo={photoOf(step.exId)} long={ex.name.length > 12} title={<>Your <em>best</em> {ex.name}?</>}
      foot={<>
        <button className="btn lime" disabled={!w} onClick={() => { if (!entry) return; haptic.hit(); onAnswer(entry) }}>Continue</button>
        <button className="btn ghost" onClick={() => { haptic.tap(); onAnswer(null) }}>I don’t know</button>
      </>}>
      <div className="gd-in" style={I(2)}>
        <KgStepper big value={w} step={kgStep(ex)} first={anchor(ex)} label={`${ex.name} weight`} unit={step.perHand ? 'kg / hand' : 'kg'} onChange={setWeight} />
      </div>
      <div className="gd-reps gd-in" style={I(3)} role="group" aria-label={`${ex.name} reps`}>
        {REPS.map((n) => (
          <button key={n} className={`gd-rep ${r === n ? 'on' : ''}`} aria-pressed={r === n} onClick={() => setReps(n)}>{n} rep{n > 1 ? 's' : ''}</button>
        ))}
      </div>
      {pay && <p className="gd-pay gd-in" style={I(4)} aria-live="polite">{pay}</p>}
    </Frame>
  )
}

// ---------------------------------------------------------------- 2. running (hybrid)
function RunScreen({ p, logs, prev, onAnswer, ...frame }: FrameProps & { p: Profile; logs: Log[]; prev: RunAnswer | null; onAnswer: (a: RunAnswer) => void }) {
  const [on, setOn] = useState<RunAnswer | null>(prev)
  const picked = useRef(false)
  const lines = useMemo(() => Object.fromEntries(RUN_ANSWERS.map((a) => [a, runLine(p, logs, a)])) as Record<RunAnswer, string | null>, [p, logs])
  const pick = (a: RunAnswer) => {
    if (picked.current) return
    picked.current = true
    haptic.pick()
    setOn(a)
    window.setTimeout(() => onAnswer(a), 380) // the cyan ring shows, then the next screen
  }
  return (
    <Frame {...frame} photo={RUN_PHOTO} py="30%" title={<>How long can you run <em>non-stop</em>?</>}>
      <div className={`answer-list gd-answers ${prev && on === prev ? 'prev' : ''}`}>
        {RUN_ANSWERS.map((a, i) => (
          <button key={a} className={`answer-card gd-in ${on === a ? 'on' : ''}`} style={I(2 + i)} aria-pressed={on === a} onClick={() => pick(a)}>
            <span className="ico"><Icon n={RUN_ICON[a]} s={22} /></span>
            <span className="t">{RUN_ANSWER_LABEL[a]}{lines[a] && <span className="s">{lines[a]}</span>}</span>
            <span className="tick"><Icon n="check" s={14} /></span>
          </button>
        ))}
      </div>
    </Frame>
  )
}

// ---------------------------------------------------------------- 3. the 5 km time (after "30 min or more")
function FiveKScreen({ prev, onDraft, onAnswer, ...frame }: FrameProps & { prev: number | null; onDraft: (d: Draft) => void; onAnswer: (sec: number | null) => void }) {
  const [sec, setSec] = useState<number | null>(prev)
  const bump = (dx: number) => {
    haptic.pick()
    const v = sec == null ? FIVEK_ANCHOR : Math.min(FIVEK_MAX, Math.max(FIVEK_MIN, sec + dx))
    setSec(v)
    onDraft({ sec: v })
  }
  const less = useHold(() => bump(-FIVEK_STEP))
  const more = useHold(() => bump(FIVEK_STEP))
  const pc = sec ? fiveKPaces(sec) : null
  return (
    <Frame {...frame} photo={RUN_PHOTO} py="30%" title={<>Your 5 km <em>time</em>?</>}
      foot={<>
        <button className="btn lime" disabled={sec == null} onClick={() => { if (sec == null) return; haptic.hit(); onAnswer(sec) }}>Continue</button>
        <button className="btn ghost" onClick={() => { haptic.tap(); onAnswer(null) }}>I don’t know</button>
      </>}>
      <div className="gd-kg gd-in" style={I(2)}>
        <button className="gd-round" aria-label="15 seconds faster" {...less}><Icon n="minus" s={24} /></button>
        <div className={`gd-kg-val ${sec == null ? 'empty' : ''}`} role="status" aria-label="5 km time">
          <span className="gd-clock">{sec == null ? '--:--' : fmtClock(sec)}</span><span className="u">min</span>
        </div>
        <button className="gd-round" aria-label="15 seconds slower" {...more}><Icon n="plus" s={24} /></button>
      </div>
      <p className="gd-pay gd-in" style={I(3)} aria-live="polite">
        {pc ? <>Easy runs at <b>{fmtPace(pc.easy)} /km</b>. Intervals at <b>{fmtPace(pc.intervals)} /km</b>.</>
          : <>Not sure? Your runs go by feel.</>}
      </p>
    </Frame>
  )
}

// ---------------------------------------------------------------- 4. her first session
interface Row { name: string; sub: string; qty: ReactNode }

/** A strength session's rows: each exercise with the load the engine sets now, and where that load comes from. */
function liftRows(p: Profile, logs: Log[], s: PlannedSession): { rows: Row[]; light: number | null } {
  let light: number | null = null
  const rows = s.exercises.map((pe): Row => {
    const ex = byId(pe.exId)
    const sg = suggest(p, logs, pe, s.week)
    const sets = `${sg.sets} set${sg.sets > 1 ? 's' : ''}`
    if (ex.loadType === 'time') return { name: ex.name, sub: sets, qty: <Qty v={sg.reps} u="s" size="s" /> }
    if (ex.loadType !== 'weight') return { name: ex.name, sub: sets, qty: <Qty v={sg.reps} u="reps" size="s" /> }
    if (sg.weight == null) return { name: ex.name, sub: `${sets} · you pick, 2 or 3 reps left`, qty: <Qty v={sg.reps} u="reps" size="s" /> }
    const km = sg.tag === 'start' ? knownMax(p, pe.exId) : null
    if (!km && light == null) light = sg.reps
    const u = isPerHand(ex) ? 'kg/hand' : 'kg'
    return { name: ex.name, sub: km ? `${sets} · from ${km.from}` : `${sets} · light start`, qty: <Qty v={kg(sg.weight)} u={u} x={sg.reps} size="s" /> }
  })
  return { rows, light }
}

const dur = (sec: number) => (sec < 60 ? `${sec} s` : sec % 60 ? fmtClock(sec) : `${sec / 60} min`)
/** A run session's rows: warm-up, the main block (reps grouped), cool-down. */
function runRows(run: RunPlan): Row[] {
  const rows: Row[] = []
  const reps = run.steps.filter((x) => x.kind === 'run')
  const rec = run.steps.find((x) => x.kind === 'recover')
  const at = (pace?: number, effort?: string) => (pace ? `${fmtPace(pace)} /km` : effort ?? '')
  for (const x of run.steps.filter((y) => y.kind === 'warmup')) rows.push({ name: x.label, sub: at(x.pace, x.effort), qty: <Qty v={Math.round((x.durationSec ?? 0) / 60)} u="min" size="s" /> })
  if (reps.length > 1) {
    const r0 = reps[0]
    const each = r0.distanceM ? <Qty v={reps.length} x={r0.distanceM} xu="m" size="s" /> : <Qty v={reps.length} x={dur(r0.durationSec ?? 0)} size="s" />
    rows.push({ name: run.walk != null ? 'Run' : 'Reps', sub: [at(r0.pace, r0.effort), rec?.durationSec ? `${dur(rec.durationSec)} ${lc(rec.label)} between` : ''].filter(Boolean).join(' · '), qty: each })
  } else if (reps[0]) {
    const r0 = reps[0]
    rows.push({ name: r0.label, sub: at(r0.pace, r0.effort), qty: r0.distanceM && !r0.durationSec ? <Qty v={r0.distanceM / 1000} u="km" size="s" /> : <Qty v={Math.round((r0.durationSec ?? 0) / 60)} u="min" size="s" /> })
  }
  for (const x of run.steps.filter((y) => y.kind === 'cooldown')) rows.push({ name: x.label, sub: at(x.pace, x.effort), qty: <Qty v={Math.round((x.durationSec ?? 0) / 60)} u="min" size="s" /> })
  return rows
}

function FirstSession({ p, logs, weeks, onGo, ...frame }: FrameProps & { p: Profile; logs: Log[]; weeks: Parameters<typeof firstSession>[2]; onGo: () => void }) {
  const s = firstSession(p, logs, weeks)
  const foot = <button className="btn lime" onClick={onGo}>Go to Today</button>
  const title = <>Your <em>first</em> session</>
  if (!s) return <Frame {...frame} photo="/media/gym.jpg" title={title} foot={foot}>{null}</Frame>
  const word = dayWord(p, s)
  const date = fmtDay(dateOf(p.startDate, s.week, s.day ?? 0))
  const when = word === 'Today' || word === 'Tomorrow' ? `${word} · ${date}` : date
  const strength = s.kind === 'strength'
  const { rows, light } = strength ? liftRows(p, logs, s) : { rows: s.run ? runRows(s.run) : [], light: null }
  const why = strength ? (light != null ? `Easy at ${light} reps? Add weight on the next set.` : null) : s.run?.paceWhy.split(/(?<=\.)\s/)[0] ?? null
  const lead = strength ? s.exercises.find((e) => e.main)?.exId ?? s.exercises[0]?.exId : null
  return (
    <Frame {...frame} photo={lead ? photoOf(lead) : RUN_PHOTO} py={lead ? '24%' : '30%'} title={title} foot={foot}>
      <div className="tile gd-sess gd-in" style={I(2)}>
        <div className="gd-sess-head">
          <span className="gd-sess-txt"><span className="gd-sess-name">{s.title}</span><span className="tile-sub">{when}</span></span>
          <Qty v={s.run?.totalMin ?? s.durationMin} u="min" size="m" />
        </div>
        {rows.map((r, i) => (
          <div key={i} className="li gd-row">
            <span className="gd-row-txt"><span className="tile-title">{r.name}</span><span className="tile-sub">{r.sub}</span></span>
            {r.qty}
          </div>
        ))}
      </div>
      {why && <p className="gd-pay gd-in" style={I(3)}>{why}</p>}
    </Frame>
  )
}
