// The numbers guide (v1.7, spec section 5). After the reveal, before session 1: one question per screen, each with
// "I don't know", then her first session with the loads the engine now sets. The steps come from engine/guide.ts
// (guideFlow): one per lift family in her week, then pull-ups and dips when her kit has the bar (v1.8), then running for
// hybrids, then the 5 km time after "30 min or more". Every screen ends on the same pair: a grey "I don't know" button and
// the lime Continue, side by side, always in view.
// Every answer is saved at once (guidePatch), so a member who leaves comes back to the next missing step.
// Back revisits the answers given in this visit; a new answer replaces the old one. Styles: ./guide.css.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useStore } from '../store'
import { useBack } from '../back'
import { Icon, Qty, haptic, type IconName } from '../ui/kit'
import { KgStepper, LOAD_MAX, REPS, anchor, kgStep, useHold } from '../ui/MaxAsk'
import { UnitChip } from '../ui/UnitChip'
import { byId, isPerHand, type Pattern } from '../data/exercises'
import { DAY_LONG, dateOf, fmtClock, fmtDay, iso, lc, todayLocal } from '../engine/dates'
import { BASE_MAP, addedMax, addedText, bwMax, knownMax, suggest } from '../engine/progress'
import { distNum, distUnitOf, fmtPaceU, loadFrom, loadIn, loadLabel, loadNum, loadUnitOf, type DistUnit, type LoadUnit } from '../engine/units'
import {
  DIP_SLOT_MIN, FIVEK_ANCHOR, RUN_ANSWERS, RUN_ANSWER_LABEL, VOL_ANSWERS, volAnswer, volLabel, type VolAnswer, bwAnswer, bwPreview, bwUndo, fiveKAnswer, fiveKPaces, firstSession,
  guideCount, guideFlow, guidePatch, liftAnswer, liftPreview, runAnswer, type BwAns, type BwStep, type GuideStep, type LiftStep,
} from '../engine/guide'
import type { Log, MaxEntry, PlannedSession, Profile, RunAnswer, RunPlan } from '../engine/types'
import './guide.css'
import { useScreen } from '../analytics'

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
  dip: '/media/ex/triceps-pushdown.jpg',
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
/** The 5K quick picks, in seconds: 20, 25, 30 and 35 min. */
const FIVEK_PICKS = [1200, 1500, 1800, 2100]
/** The rep quick picks of a pull-up or dip screen. 0 is "I can't yet". */
const BW_PICKS = [0, 5, 10, 15]
const BW_MAX = 60

// ---------------------------------------------------------------- helpers
/** A load number in her unit, no unit: "102.5" or "225". */
const kg = (x: number, u: LoadUnit) => `${loadNum(x, u)}`
const I = (i: number): CSSProperties => ({ ['--i' as string]: i })
const stepKey = (st: GuideStep) => (st.k === 'lift' ? `lift-${st.exId}` : st.k === 'bw' ? `bw-${st.exId}` : st.k)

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
  if (st.k === 'bw') return { ...bwUndo(p, st.exId), guided: undefined }
  if (st.k === 'run') return { run: undefined, runBase: undefined, fiveK: null, fiveKSkip: undefined, runWeek: undefined, guided: undefined }
  if (st.k === 'vol') return { runWeek: undefined, guided: undefined }
  return { fiveK: null, fiveKSkip: undefined, guided: undefined }
}

// ---------------------------------------------------------------- the guide
/** The guide always ends on the first-session screen. next (docs/paywall.md): 'wall' when the sign-up paywall follows
 *  it (its button reads "Continue"), 'today' otherwise ("Go to Today"). */
export default function Guide({ onDone, onExit, next = 'today' }: { onDone: () => void; onExit?: () => void; next?: 'wall' | 'today' }) {
  useScreen('guide')
  const { s, d } = useStore()
  const p = s.profile
  const [trail, setTrail] = useState<GuideStep[]>([]) // the steps answered in this visit, in order
  const [cur, setCur] = useState<number | null>(null) // revisiting trail[cur]; null: the next missing step
  const [dir, setDir] = useState<1 | -1>(1)
  const lock = useRef(0) // a new screen takes answers 350 ms after it lands: a double tap never answers 2 screens
  const drafts = useRef<Record<string, Draft>>({}) // what she typed and did not save yet, kept when she goes back

  const steps = p ? guideFlow(p, s.logs) : []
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
  // Android Back: the answer before, then out of the guide (onExit). With no way out (a new sign-up's first run), Back
  // on the first screen stays here: the app behind is never reached before the paywall
  useBack(!!p, back)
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
    if (st.k === 'run' && a.run !== '30+') rest = rest.filter((x) => x.k !== '5k' && x.k !== 'vol') // no volume or 5 km question any more
    const next = [...trail.slice(0, cur + 1), ...rest]
    setTrail(next)
    setCur(cur + 1 < next.length ? cur + 1 : null)
  }

  const { total, left } = guideCount(p, s.logs)
  const answered = total - left
  const pos = Math.min(total, Math.max(1, cur != null ? answered - (trail.length - cur) + 1 : answered + 1))
  const frame = { dir, canBack, onBack: back, k: final ? 1 : (pos - 1) / Math.max(1, total), eyebrow: final ? null : `Before session 1 · ${pos} of ${total}` }

  if (final || !step) return <FirstSession {...frame} p={p} logs={s.logs} weeks={s.weeks} cta={next === 'wall' ? 'Continue' : 'Go to Today'} onGo={() => { haptic.hit(); onDone() }} />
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
  if (step.k === 'bw') {
    const am = cur != null ? addedMax(p, step.exId) : null
    const saved: BwDraft | null = am ? { mode: 'added', w: am.w, r: am.r, reps: null } : cur != null && bwMax(p, step.exId) != null ? { mode: 'reps', w: null, r: 1, reps: bwMax(p, step.exId) } : null
    const prev = draft && 'mode' in draft ? draft : saved
    return <BwScreen key={key} {...frame} p={base} logs={s.logs} step={step} prev={prev} onDraft={keep} onAnswer={(a) => answer(step, (b) => bwAnswer(b, step.exId, a))} />
  }
  if (step.k === 'run') return <RunScreen key={key} {...frame} prev={cur != null ? p.run ?? null : null} onAnswer={(a) => answer(step, () => runAnswer(a))} />
  if (step.k === 'vol') return <VolScreen key={key} {...frame} mi={distUnitOf(p) === 'mi'} prev={cur != null && p.runWeek !== undefined ? p.runWeek as VolAnswer : undefined} onAnswer={(a) => answer(step, () => volAnswer(a))} />
  const prev = draft && 'sec' in draft ? draft.sec : cur != null ? p.fiveK : null
  return <FiveKScreen key={key} {...frame} du={distUnitOf(p)} prev={prev} onDraft={keep} onAnswer={(sec) => answer(step, () => fiveKAnswer(sec))} />
}

/** A pull-up or dip answer typed but not saved yet: which question (added weight first, reps as the fallback) and both
 *  values, so switching back and forth keeps what she typed. w: added kg. */
type BwDraft = { mode: 'added' | 'reps'; w: number | null; r: number; reps: number | null }
/** An answer typed but not saved yet: a lift set, a 5 km time, or a pull-up or dip answer. */
type Draft = { w: number | null; r: number } | { sec: number | null } | BwDraft

// ---------------------------------------------------------------- frame
interface FrameProps { dir: 1 | -1; canBack: boolean; onBack: () => void; k: number; eyebrow: string | null }

/** One guide screen: the photo fills the top, the question sits low, the buttons at the bottom. */
function Frame({ dir, canBack, onBack, k, eyebrow, photo, py, title, long, children, foot, compact }: FrameProps & { photo: string; py?: string; title: ReactNode; long?: boolean; children: ReactNode; foot?: ReactNode; compact?: boolean }) {
  return (
    <div className={`gd ${compact ? 'compact' : ''}`}>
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

/** The way forward of a number screen, always in view, one lime element. Nothing typed: one full-width lime "I don't
 *  know", the obvious next tap. A valid number: the lime Continue, with "I don't know" beside it as a cyan link. */
function AskFoot({ ready, onGo, onSkip }: { ready: boolean; onGo: () => void; onSkip: () => void }) {
  const skip = () => { haptic.tap(); onSkip() }
  if (!ready) return <div className="gd-two one"><button className="btn lime" onClick={skip}>I don’t know</button></div>
  return (
    <div className="gd-two">
      <button className="gd-link" onClick={skip}>I don’t know</button>
      <button className="btn lime" onClick={() => { haptic.hit(); onGo() }}>Continue</button>
    </div>
  )
}

// ---------------------------------------------------------------- 1. a lift
function LiftScreen({ p, logs, step, prev, onDraft, onAnswer, ...frame }: FrameProps & { p: Profile; logs: Log[]; step: LiftStep; prev: { w: number | null; r: number } | null; onDraft: (d: Draft) => void; onAnswer: (e: MaxEntry | null) => void }) {
  const ex = byId(step.exId)
  const lu = loadUnitOf(p)
  const [w, setW] = useState<number | null>(prev?.w ?? null)
  const [r, setR] = useState(prev?.r ?? 1)
  const entry: MaxEntry | null = w ? { w, r, date: iso(todayLocal()) } : null
  const pv = useMemo(() => liftPreview(p, logs, step, entry), [p, logs, step, w, r]) // eslint-disable-line react-hooks/exhaustive-deps
  const pay = pv?.sg.weight != null ? (() => {
    const load = <b>{kg(pv.sg.weight!, lu)} {lu} × {pv.sg.reps}{isPerHand(byId(pv.exId)) ? ' per hand' : ''}</b>
    const name = byId(pv.exId).name
    const day = dayWord(p, pv.session)
    return entry ? <>{day}: {name} {load}.</> : <>I don’t know: {name} starts at {load}.</>
  })() : null
  const setWeight = (v: number | null) => { setW(v); onDraft({ w: v, r }) }
  const setReps = (n: number) => { haptic.pick(); setR(n); onDraft({ w, r: n }) }
  return (
    <Frame {...frame} photo={photoOf(step.exId)} long={ex.name.length > 12} title={<>Your <em>best</em> {ex.name}?</>}
      foot={<AskFoot ready={!!entry} onGo={() => entry && onAnswer(entry)} onSkip={() => onAnswer(null)} />}>
      <div className="gd-in" style={I(2)}>
        <KgStepper big value={w == null ? null : loadIn(w, lu)} step={kgStep(ex, lu)} first={anchor(ex, lu)} max={LOAD_MAX[lu]} label={`${ex.name} weight`} unit={loadLabel(lu, step.perHand)} onChange={(v) => setWeight(v == null ? null : loadFrom(v, lu))} />
        {/* kg or lb on the spot, app-wide. The answer is kept in exact kg, so a typed max converts exactly (100 kg reads 220.5 lb) */}
        <div className="gd-unit"><UnitChip dim="load" /></div>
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
function RunScreen({ prev, onAnswer, ...frame }: FrameProps & { prev: RunAnswer | null; onAnswer: (a: RunAnswer) => void }) {
  const [on, setOn] = useState<RunAnswer | null>(prev)
  const picked = useRef(false)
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
            <span className="t">{RUN_ANSWER_LABEL[a]}</span>
            <span className="tick"><Icon n="check" s={14} /></span>
          </button>
        ))}
      </div>
    </Frame>
  )
}

/** "How much do you run a week?": her starting point. The plan's running starts from it and grows 10% a week at most
 *  (20% under 10 km). prev undefined: not answered yet (null is "I don't know"). */
const VOL_ICON = (a: VolAnswer): IconName => (a == null ? 'other' : a === 0 ? 'heart' : 'run')
function VolScreen({ prev, mi, onAnswer, ...frame }: FrameProps & { prev: VolAnswer | undefined; mi: boolean; onAnswer: (a: VolAnswer) => void }) {
  const [on, setOn] = useState<VolAnswer | undefined>(prev)
  const picked = useRef(false)
  const pick = (a: VolAnswer) => {
    if (picked.current) return
    picked.current = true
    haptic.pick()
    setOn(a)
    window.setTimeout(() => onAnswer(a), 380)
  }
  return (
    <Frame {...frame} photo={RUN_PHOTO} py="30%" title={<>How much do you run <em>a week</em>?</>}>
      <div className={`answer-list gd-answers compact ${prev !== undefined && on === prev ? 'prev' : ''}`}>
        {VOL_ANSWERS.map((a, i) => (
          <button key={String(a)} className={`answer-card gd-in ${on === a ? 'on' : ''}`} style={I(2 + i)} aria-pressed={on === a} onClick={() => pick(a)}>
            <span className="ico"><Icon n={VOL_ICON(a)} s={22} /></span>
            <span className="t">{volLabel(a, mi)}</span>
            <span className="tick"><Icon n="check" s={14} /></span>
          </button>
        ))}
      </div>
    </Frame>
  )
}

// ---------------------------------------------------------------- 2b. pull-ups and dips (v1.8, added weight in beta 5)
/** Added weight per + or - press: a 2.5 kg plate, or 5 lb. The first press lands on 10 kg (20 lb). */
const ADD_STEP = { kg: 2.5, lb: 5 }
const ADD_FIRST = { kg: 10, lb: 20 }

/** "Your best weighted pull-up?": the weight on the belt (kg or lb, her unit) and the reps of that set, because programs
 *  calibrate these moves on added load (progress.ts addedStart, on body weight + added). "Enter reps instead" switches to
 *  the bodyweight question: the most reps in one set, with 4 quick picks (the first is "I can't yet", 0). The payoff: her
 *  first session with the move under this answer, or the move that takes its place. */
function BwScreen({ p, logs, step, prev, onDraft, onAnswer, ...frame }: FrameProps & { p: Profile; logs: Log[]; step: BwStep; prev: BwDraft | null; onDraft: (d: Draft) => void; onAnswer: (a: BwAns) => void }) {
  const pull = step.exId === 'pull-up'
  const u = loadUnitOf(p)
  const [d, setD] = useState<BwDraft>(prev ?? { mode: 'added', w: null, r: 1, reps: null })
  const put = (x: Partial<BwDraft>) => { const nd = { ...d, ...x }; setD(nd); onDraft(nd) }
  const added = d.mode === 'added'
  const ans: BwAns = added ? (d.w ? { w: d.w, r: d.r } : null) : d.reps
  const pv = useMemo(() => bwPreview(p, logs, step.exId, ans), [p, logs, step.exId, added, d.w, d.r, d.reps]) // eslint-disable-line react-hooks/exhaustive-deps
  const dipSlot = useMemo(() => !pull && !!bwAnswer(p, 'dip', DIP_SLOT_MIN).swaps, [p, pull])
  const word = pull ? 'pull-ups' : 'dips'
  const move = pull ? 'pull-up' : 'dip'
  const day = pv ? dayWord(p, pv.session) : ''
  const sets = pv ? <b>{byId(pv.exId).name} {pv.sg.sets} × {pv.sg.reps}</b> : null
  // The added load in her lifting unit (stored in kg)
  const load = pv?.sg.weight ? <b>{addedText(pv.sg.weight, u)}</b> : null
  const n = d.reps
  let pay: ReactNode
  if (ans == null) pay = pv ? <>I don’t know: {day}, {sets}.</> : <>I don’t know: your first sets aim for the bottom of the range.</>
  else if (added) {
    if (!pv) pay = <>{pull ? 'Your first pull-up sets' : 'Swap dips in from Program: your first sets'} start from this set.</>
    else if (pv.sg.weight) pay = <>{day}: {sets} at {load}{pv.replaced ? `, in place of ${byId(pv.replaced).name}` : ''}.</>
    else pay = <>{day}: {sets} at body weight{pv.replaced ? `, in place of ${byId(pv.replaced).name}` : ''}. The belt comes next.</>
  }
  else if (n === 0 && pull) pay = pv ? <>{day}: {sets} in place of pull-ups, until your first one.</> : <>No pull-ups in your plan yet. When they come, slow negatives come first.</>
  else if (n === 0) pay = dipSlot ? <>Fine. Your plan keeps its triceps move.</> : <>Fine. Dips stay out of your plan.</>
  else if (!pull && dipSlot && n != null && n < DIP_SLOT_MIN) pay = <>Dips join your plan at {DIP_SLOT_MIN} or more. Your plan keeps its triceps move.</>
  else if (pv) pay = <>{day}: {sets}{pv.replaced ? `, in place of ${byId(pv.replaced).name}` : ''}.</>
  else pay = <>{pull ? 'Your first pull-up sets' : 'Swap dips in from Program: your first sets'}: <b>{Math.max(1, Math.round((n ?? 0) * 0.7))} reps each</b>.</>
  // The added weight shows in her unit; it is stored in kg (exact, so 25 lb reads back 25)
  const shown = d.w == null ? null : loadIn(d.w, u)
  const setW = (v: number | null) => put({ w: v == null ? null : loadFrom(v, u) })
  const less = useHold(() => { haptic.pick(); put({ reps: n == null ? 5 : Math.max(0, n - 1) }) })
  const more = useHold(() => { haptic.pick(); put({ reps: n == null ? 5 : Math.min(BW_MAX, n + 1) }) })
  const type = (raw: string) => {
    const t = raw.replace(/\D/g, '').slice(0, 2)
    put({ reps: t === '' ? null : Math.min(BW_MAX, parseInt(t, 10)) })
  }
  const flip = () => { haptic.tap(); put({ mode: added ? 'reps' : 'added' }) }
  const title = added ? <>Your best <em>weighted</em> {move}?</> : pull ? <>How many <em>strict</em> pull-ups?</> : <>How many <em>dips</em>?</>
  const rule = added ? 'The weight on your belt, on top of your body weight.'
    : pull ? 'Strict, in one set. Your first sets start at 70% of it.'
    : dipSlot ? `In one set. ${DIP_SLOT_MIN} or more: dips take your triceps slot, at 70% of it.` : 'In one set. Your first dip sets start at 70% of it.'
  return (
    <Frame {...frame} photo={photoOf(step.exId)} py={pull ? '18%' : '24%'} long={added} title={title}
      foot={<AskFoot ready={ans != null} onGo={() => ans != null && onAnswer(ans)} onSkip={() => onAnswer(null)} />}>
      <p className="gd-sub gd-in" style={I(2)}>{rule}</p>
      {added ? (
        <>
          <div className="gd-in" style={I(3)}>
            <KgStepper big value={shown} step={ADD_STEP[u]} first={ADD_FIRST[u]} label={`Added weight on ${word}`} unit={`${u} added`} onChange={setW} />
            <div className="gd-unit"><UnitChip dim="load" /></div>
          </div>
          <div className="gd-reps gd-in" style={I(4)} role="group" aria-label={`Reps of that ${move} set`}>
            {REPS.map((r) => (
              <button key={r} className={`gd-rep ${d.r === r ? 'on' : ''}`} aria-pressed={d.r === r} onClick={() => { haptic.pick(); put({ r }) }}>{r} rep{r > 1 ? 's' : ''}</button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="gd-kg gd-in" style={I(3)}>
            <button className="gd-round" aria-label={`1 less ${word}`} {...less}><Icon n="minus" s={24} /></button>
            <label className={`gd-kg-val ${n == null ? 'empty' : ''}`}>
              <input inputMode="numeric" enterKeyHint="done" value={n == null ? '' : String(n)} placeholder="--" aria-label={`Most ${word} in one set`}
                onChange={(e) => type(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
              <span className="u">reps</span>
            </label>
            <button className="gd-round" aria-label={`1 more ${word}`} {...more}><Icon n="plus" s={24} /></button>
          </div>
          <div className="gd-reps gd-picks-bw gd-in" style={I(4)} role="group" aria-label={`Quick picks, ${word}`}>
            {BW_PICKS.map((v) => (
              <button key={v} className={`gd-rep ${n === v ? 'on' : ''}`} aria-pressed={n === v} onClick={() => { haptic.pick(); put({ reps: v }) }}>{v === 0 ? 'I can’t yet' : v}</button>
            ))}
          </div>
        </>
      )}
      <p className="gd-pay gd-in" style={I(5)} aria-live="polite">{pay}</p>
      <button className="gd-mode gd-in" style={I(6)} onClick={flip}>{added ? 'Enter reps instead' : 'Enter added weight instead'}</button>
    </Frame>
  )
}

// ---------------------------------------------------------------- 3. the 5 km time (after "30 min or more")
/** 25:30 -> "2530", 9:05 -> "905": the digits a time is typed with. */
const toDigits = (sec: number) => `${Math.floor(sec / 60)}${String(sec % 60).padStart(2, '0')}`
/** Digits typed on the keypad fill mm:ss from the right: 2, 25, 253, 2530 -> 25:30. Valid: 4 digits, seconds 59 at most,
 *  12:00 to 60:00. */
function readDigits(dg: string): { sec: number | null; err: string | null } {
  if (!dg) return { sec: null, err: null }
  const pad = dg.padStart(4, '0')
  const m = +pad.slice(0, 2), ss = +pad.slice(2)
  if (dg.length < 4) return { sec: null, err: null }
  if (ss > 59) return { sec: null, err: 'Seconds go up to 59.' }
  const sec = m * 60 + ss
  if (sec < FIVEK_MIN || sec > FIVEK_MAX) return { sec: null, err: 'Enter a time from 12:00 to 60:00.' }
  return { sec, err: null }
}
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'del'] as const

/** The 5K time: a keypad that fills mm:ss from the right, 4 quick picks, and 15 s steps. Pace preview below. */
function FiveKScreen({ du, prev, onDraft, onAnswer, ...frame }: FrameProps & { du: DistUnit; prev: number | null; onDraft: (d: Draft) => void; onAnswer: (sec: number | null) => void }) {
  const [dg, setDg] = useState(prev ? toDigits(prev) : '')
  const fresh = useRef(prev != null) // a pick, a step or her saved time: the next digit starts a new time
  const { sec, err } = readDigits(dg)
  const put = (next: string, isFresh = false) => { fresh.current = isFresh; setDg(next); onDraft({ sec: readDigits(next).sec }) }
  const key = (k: (typeof KEYS)[number]) => {
    haptic.pick()
    if (k === 'clear') return put('')
    if (k === 'del') return put(fresh.current ? '' : dg.slice(0, -1))
    if (fresh.current) return put(k === '0' ? '' : k)
    if (dg.length >= 4 || (!dg && k === '0')) return
    put(dg + k)
  }
  const bump = (dx: number) => { haptic.pick(); put(toDigits(sec == null ? FIVEK_ANCHOR : Math.min(FIVEK_MAX, Math.max(FIVEK_MIN, sec + dx))), true) }
  const less = useHold(() => bump(-FIVEK_STEP))
  const more = useHold(() => bump(FIVEK_STEP))
  const keyRef = useRef(key)
  useLayoutEffect(() => { keyRef.current = key })
  const goRef = useRef(() => {})
  useLayoutEffect(() => { goRef.current = () => { if (sec != null) { haptic.hit(); onAnswer(sec) } } })
  useEffect(() => { // a hardware keyboard types too
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); keyRef.current(e.key as (typeof KEYS)[number]) }
      else if (e.key === 'Backspace') { e.preventDefault(); keyRef.current('del') }
      else if (e.key === 'Enter') goRef.current()
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])
  const pad = dg.padStart(4, '0')
  const lead = 4 - dg.length // untyped digits show faint
  const digit = (i: number) => <span className={i < lead ? 'z' : ''}>{pad[i]}</span>
  const pc = sec ? fiveKPaces(sec) : null
  return (
    <Frame {...frame} compact photo={RUN_PHOTO} py="30%" title={<>Your 5K <em>time</em>?</>}
      foot={<AskFoot ready={sec != null} onGo={() => sec != null && onAnswer(sec)} onSkip={() => onAnswer(null)} />}>
      <div className="gd-kg gd-5k gd-in" style={I(2)}>
        <button className="gd-round" aria-label="15 seconds faster" {...less}><Icon n="minus" s={22} /></button>
        <div className={`gd-kg-val ${dg ? '' : 'empty'} ${err ? 'err' : ''}`} role="status" aria-live="polite" aria-label={`5K time ${sec != null ? fmtClock(sec) : dg ? `${pad.slice(0, 2)}:${pad.slice(2)}` : 'empty'}`}>
          <span className="gd-clock">{dg ? <>{digit(0)}{digit(1)}<span className={lead >= 2 ? 'z' : ''}>:</span>{digit(2)}{digit(3)}</> : '--:--'}</span><span className="u">min</span>
        </div>
        <button className="gd-round" aria-label="15 seconds slower" {...more}><Icon n="plus" s={22} /></button>
      </div>
      <div className="gd-reps gd-picks gd-in" style={I(3)} role="group" aria-label="Quick picks">
        {FIVEK_PICKS.map((v) => (
          <button key={v} className={`gd-rep ${sec === v ? 'on' : ''}`} aria-pressed={sec === v} onClick={() => { haptic.pick(); put(toDigits(v), true) }}>{fmtClock(v)}</button>
        ))}
      </div>
      <div className="gd-pad gd-in" style={I(4)} role="group" aria-label="Keypad">
        {KEYS.map((k) => (
          <button key={k} className={`gd-key ${k.length > 1 ? 'fn' : ''}`} aria-label={k === 'del' ? 'Delete a digit' : k === 'clear' ? 'Clear' : k} onClick={() => key(k)}>
            {k === 'del' ? <Icon n="back" s={20} /> : k === 'clear' ? 'Clear' : k}
          </button>
        ))}
      </div>
      <p className={`gd-pay gd-in ${err ? 'err' : ''}`} style={I(5)} aria-live="polite">
        {err ?? (pc ? <>Easy runs at <b>{fmtPaceU(pc.easy, du, true)}</b>. Intervals at <b>{fmtPaceU(pc.intervals, du, true)}</b>. <UnitChip dim="distance" /></>
          : dg ? <>Type 4 digits: 2 5 3 0 is 25:30.</> : <>I don’t know: your runs go by feel.</>)}
      </p>
    </Frame>
  )
}

// ---------------------------------------------------------------- 4. her first session
interface Row { name: string; sub: string; qty: ReactNode }

/** A strength session's rows: each exercise with the load the engine sets now, and where that load comes from. */
function liftRows(p: Profile, logs: Log[], s: PlannedSession): { rows: Row[]; light: number | null } {
  let light: number | null = null
  const lu = loadUnitOf(p)
  const rows = s.exercises.map((pe): Row => {
    const ex = byId(pe.exId)
    const sg = suggest(p, logs, pe, s.week)
    const sets = `${sg.sets} set${sg.sets > 1 ? 's' : ''}`
    if (ex.loadType === 'time') return { name: ex.name, sub: sets, qty: <Qty v={sg.reps} u="s" size="s" /> }
    if (ex.loadType !== 'weight') {
      const am = addedMax(p, pe.exId)
      if (am && sg.weight) return { name: ex.name, sub: `${sets} · from your ${addedText(am.w, lu)} × ${am.r}`, qty: <Qty v={`+${kg(sg.weight, lu)}`} u={lu} x={sg.reps} size="s" /> }
      if (am) return { name: ex.name, sub: `${sets} · body weight, from your ${addedText(am.w, lu)} × ${am.r}`, qty: <Qty v={sg.reps} u="reps" size="s" /> }
      const max = bwMax(p, pe.exId)
      return { name: ex.name, sub: max ? `${sets} · 70% of your ${max}` : sets, qty: <Qty v={sg.reps} u="reps" size="s" /> }
    }
    if (sg.weight == null) return { name: ex.name, sub: `${sets} · you pick, 2 or 3 reps left`, qty: <Qty v={sg.reps} u="reps" size="s" /> }
    const km = sg.tag === 'start' ? knownMax(p, pe.exId) : null
    if (!km && light == null) light = sg.reps
    const u = isPerHand(ex) ? `${lu}/hand` : lu
    return { name: ex.name, sub: km ? `${sets} · from ${km.from}` : `${sets} · light start`, qty: <Qty v={kg(sg.weight, lu)} u={u} x={sg.reps} size="s" /> }
  })
  return { rows, light }
}

const dur = (sec: number) => (sec < 60 ? `${sec} s` : sec % 60 ? fmtClock(sec) : `${sec / 60} min`)
/** A run session's rows: warm-up, the main block (reps grouped), cool-down. */
function runRows(run: RunPlan, du: DistUnit): Row[] {
  const rows: Row[] = []
  const reps = run.steps.filter((x) => x.kind === 'run')
  const rec = run.steps.find((x) => x.kind === 'recover')
  const at = (pace?: number, effort?: string) => (pace ? fmtPaceU(pace, du, true) : effort ?? '')
  for (const x of run.steps.filter((y) => y.kind === 'warmup')) rows.push({ name: x.label, sub: at(x.pace, x.effort), qty: <Qty v={Math.round((x.durationSec ?? 0) / 60)} u="min" size="s" /> })
  if (reps.length > 1) {
    const r0 = reps[0]
    const each = r0.distanceM ? <Qty v={reps.length} x={r0.distanceM} xu="m" size="s" /> : <Qty v={reps.length} x={dur(r0.durationSec ?? 0)} size="s" />
    rows.push({ name: run.walk != null ? 'Run' : 'Reps', sub: [at(r0.pace, r0.effort), rec?.durationSec ? `${dur(rec.durationSec)} ${lc(rec.label)} between` : ''].filter(Boolean).join(' · '), qty: each })
  } else if (reps[0]) {
    const r0 = reps[0]
    rows.push({ name: r0.label, sub: at(r0.pace, r0.effort), qty: r0.distanceM && !r0.durationSec ? <Qty v={distNum(r0.distanceM / 1000, du)} u={du} size="s" /> : <Qty v={Math.round((r0.durationSec ?? 0) / 60)} u="min" size="s" /> })
  }
  const st = run.steps.filter((x) => x.kind === 'station')
  if (st.length) rows.push({ name: 'Stations', sub: st.map((x) => `${x.label} ${x.reps ? `× ${x.reps}` : `${x.distanceM} m`}`).join(' · '), qty: <Qty v={st.length} u={st.length > 1 ? 'stations' : 'station'} size="s" /> })
  for (const x of run.steps.filter((y) => y.kind === 'cooldown')) rows.push({ name: x.label, sub: at(x.pace, x.effort), qty: <Qty v={Math.round((x.durationSec ?? 0) / 60)} u="min" size="s" /> })
  return rows
}

function FirstSession({ p, logs, weeks, cta, onGo, ...frame }: FrameProps & { p: Profile; logs: Log[]; weeks: Parameters<typeof firstSession>[2]; cta: string; onGo: () => void }) {
  const s = firstSession(p, logs, weeks)
  const foot = <button className="btn lime" onClick={onGo}>{cta}</button>
  const title = <>Your <em>first</em> session</>
  if (!s) return <Frame {...frame} photo="/media/gym.jpg" title={title} foot={foot}>{null}</Frame>
  const word = dayWord(p, s)
  const date = fmtDay(dateOf(p.startDate, s.week, s.day ?? 0))
  const when = word === 'Today' || word === 'Tomorrow' ? `${word} · ${date}` : date
  const strength = s.kind === 'strength'
  const { rows, light } = strength ? liftRows(p, logs, s) : { rows: s.run ? runRows(s.run, distUnitOf(p)) : [], light: null }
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
