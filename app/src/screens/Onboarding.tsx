// Onboarding v2. One question per screen, the plan's own numbers on every screen, then the 12-week gap,
// the build and the first week. Spec: onboarding v2 (screens, copy, data). Styles: ./onboarding.css.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Icon, Mark, haptic } from '../ui/kit'
import { useBack } from '../back'
import { nudge, reducedMotion, useCountUp } from '../ui/fx'
import { DAY_LONG, DAY_SHORT, addDays, fmtClock, fmtPace, iso, lc, parseIso, todayLocal, weekIndexOf, weekday } from '../engine/dates'
import { BLOCK_LEN, META, baseAssign, deloadWeek, program, weekPlan } from '../engine/plan'
import { RACE_LABEL, WALK_STAGES, raceDay, weeksToRace } from '../engine/coach'
import { e1rm, maxesToAsk, suggest } from '../engine/progress'
import { byId, type EquipmentSetup } from '../data/exercises'
import { HORIZON, LIFTS, LIFT_EX, LIFT_FAMILY, LIFT_NAME, inferExperience, projection, raceT, toStored, weeklyTime, weeksAway, weeksToNonStop, weeksToNonStopSlow, type Panel } from '../engine/onboarding'
import type { CoachHistory, LiftKey, MaxEntry, PlannedExercise, PlannedSession, Priority, Profile, RaceKind, Source } from '../engine/types'
import { DEFAULT_REMINDERS, askReminderPermission, native } from '../native'
import { newProfileStart, useStore } from '../store'
import './onboarding.css'

type Scr = 'welcome' | 'goal' | 'race' | 'coach' | 'setup' | 'days' | 'numbers' | 'graph' | 'source' | 'name' | 'build' | 'reveal'
type Goal = 'only' | 'sfirst' | 'balanced' | 'rfirst'
type Lifts = Partial<Record<LiftKey, { w: number; r: number }>>
type IconName = Parameters<typeof Icon>[0]['n']

const PRIORITY: Record<Exclude<Goal, 'only'>, Priority> = { sfirst: 'strength', balanced: 'balanced', rfirst: 'run' }
const PICK_MS = 440 // a tap is the answer: the next step comes 440 ms later
const OUT_MS = 160 // old content fades out
const LAND_MS = 450 // a new screen takes taps 450 ms after it lands (design-language.md section 9)
const LIFT_START: Record<LiftKey, number> = { squat: 80, bench: 60, deadlift: 100 }
const REPS = [1, 3, 5, 8]
const MEDIA = { welcome: 'diogo', lunge: 'lunge', row: 'row', run: 'run' } as const

/** Entry order of an item: it slides in from the side she travels to, 36 ms after the one before. */
const I = (i: number, extra?: CSSProperties): CSSProperties => ({ ['--i' as string]: i, ...extra })
const kgTxt = (x: number) => `${+x.toFixed(1)}`
const dateLong = (s: string) => parseIso(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
/** [5, 6, 10] -> "Weeks 5, 6 and 10"; [5] -> "Week 5". */
const andList = (ws: number[]) => (!ws.length ? 'No weeks' : ws.length === 1 ? `Week ${ws[0]}` : `Weeks ${ws.slice(0, -1).join(', ')} and ${ws[ws.length - 1]}`)

export default function Onboarding({ onDone }: { onDone: (startNow: boolean, p: Profile) => void }) {
  const { d } = useStore()
  const today = useMemo(() => todayLocal(), [])
  const startDate = useMemo(() => newProfileStart(), [])
  const [scr, setScr] = useState<Scr>('welcome')
  const [dir, setDir] = useState<1 | -1>(1)
  const [leaving, setLeaving] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)

  // Answers. Going back keeps every one.
  const [goal, setGoal] = useState<Goal | null>(null)
  const [raceKind, setRaceKind] = useState<RaceKind | 'none' | null>(null)
  const [raceDate, setRaceDate] = useState('')
  const [coach, setCoach] = useState<CoachHistory | null>(null)
  const [setup, setSetup] = useState<EquipmentSetup | null>(null)
  const [days, setDays] = useState<number[]>([0, 1, 3, 5])
  const [canRun, setCanRun] = useState(true)
  const [fiveK, setFiveK] = useState<number | null>(null)
  const [lifts, setLifts] = useState<Lifts>({})
  const [source, setSource] = useState<Source | null>(null)
  const [sourceText, setSourceText] = useState('')
  const [name, setName] = useState('')
  const [remind, setRemind] = useState(false)

  const hybrid = goal != null && goal !== 'only'
  const numbersOn = hybrid || setup !== 'dumbbells'
  const questions: Scr[] = ['goal', ...(hybrid ? ['race' as Scr] : []), 'coach', 'setup', 'days', ...(numbersOn ? ['numbers' as Scr] : []), 'graph', 'source', 'name']
  const flow: Scr[] = ['welcome', ...questions, 'build', 'reveal']
  const qi = questions.indexOf(scr)
  const k = qi < 0 ? (scr === 'welcome' ? 0 : 1) : (qi + 1) / questions.length

  // Timeouts read the latest answers through refs: a pick changes the flow before the next step comes.
  const flowRef = useRef(flow); flowRef.current = flow
  const scrRef = useRef(scr); scrRef.current = scr
  const lock = useRef(0)
  const timers = useRef<number[]>([])
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  useEffect(() => clearTimers, [])
  const locked = () => performance.now() < lock.current

  const go = (to: Scr, dr: 1 | -1) => {
    clearTimers()
    setPicked(null)
    setDir(dr)
    if (reducedMotion()) { setScr(to); lock.current = performance.now() + 150; return }
    setLeaving(true)
    lock.current = performance.now() + OUT_MS + LAND_MS
    later(() => { setLeaving(false); setScr(to) }, OUT_MS)
  }
  const next = () => { const f = flowRef.current; const i = f.indexOf(scrRef.current); if (i >= 0 && i < f.length - 1) go(f[i + 1], 1) }
  const back = () => {
    const s = scrRef.current
    if (s === 'welcome') return
    haptic.tap()
    if (s === 'build' || s === 'reveal') { go('name', -1); return }
    const f = flowRef.current
    go(f[Math.max(0, f.indexOf(s) - 1)], -1)
  }
  // Android Back: the step before. From the build or the week: the last question. On the welcome it leaves the app.
  useBack(scr !== 'welcome', back)

  /** A single-pick answer: ring, pick haptic, the next step 440 ms later. */
  const choose = (key: string, apply: () => void, advance = true) => {
    if (locked()) return
    apply()
    haptic.pick()
    setPicked(key)
    if (advance) { lock.current = performance.now() + 2000; later(next, PICK_MS) }
  }
  const cta = (f: () => void) => () => { if (locked()) return; haptic.hit(); f() }

  // ---------- The draft profile: the real engine runs on it at every step ----------
  const baselines = useMemo(() => Object.fromEntries(LIFTS.filter((x) => lifts[x]).map((x) => [x, Math.round(e1rm(lifts[x]!.w, lifts[x]!.r) * 2) / 2])) as Profile['baselines'], [lifts])
  const inferred = inferExperience(coach ?? 'self', baselines)
  const draft: Profile = useMemo(() => {
    const maxes: Record<string, MaxEntry> = {}
    for (const x of LIFTS) if (lifts[x]) maxes[LIFT_EX[x]] = { w: lifts[x]!.w, r: lifts[x]!.r, date: iso(today) }
    return {
      name: name.trim(), mode: hybrid ? 'hybrid' : 'strength', days: [...days].sort((a, b) => a - b), experience: inferred.experience,
      setup: setup ?? 'gym', fiveK: hybrid && canRun && goal !== 'sfirst' ? fiveK : null, baselines, startDate, firstDay: weekday(today), swaps: {},
      ...(hybrid ? { priority: PRIORITY[goal as Exclude<Goal, 'only'>], runBase: canRun, race: raceKind && raceKind !== 'none' && raceDate ? { kind: raceKind, date: raceDate } : null } : {}),
      ...(Object.keys(maxes).length ? { maxes } : {}),
    }
  }, [name, hybrid, days, inferred.experience, setup, canRun, goal, fiveK, baselines, startDate, today, raceKind, raceDate, lifts])

  const finish = (now: boolean) => {
    const p: Profile = {
      ...draft,
      signup: {
        v: 2, at: iso(today), coach: coach ?? 'self', source: source,
        ...(source === 'other' && sourceText.trim() ? { sourceText: sourceText.trim().slice(0, 24) } : {}),
        experienceFrom: inferred.from, weeklyMin: weeklyTime(draft).weeklyMin,
      },
      projection: toStored(projection(draft)),
    }
    d({ t: 'profile', p })
    // The profile action resets the rest of the state: reminders go after it
    if (remind) d({ t: 'set', patch: { reminders: { ...DEFAULT_REMINDERS, on: true } } })
    onDone(now, p)
  }

  const path = goal ?? 'none'
  const media = scr === 'welcome' || scr === 'goal' ? MEDIA.welcome
    : goal === 'rfirst' && raceKind !== 'hyrox' ? MEDIA.run : goal === 'balanced' || raceKind === 'hyrox' ? MEDIA.row : MEDIA.lunge
  const head = scr !== 'welcome' && scr !== 'build' && scr !== 'reveal'
  const common = { leaving, dir }

  let body: ReactNode
  switch (scr) {
    case 'welcome': body = <Welcome {...common} onStart={cta(next)} />; break
    case 'goal': body = (
      <Frame {...common} eyebrow="Your goal" title={<>What do you train <em>for</em>?</>} sub="Pick what leads for your next 12 weeks. You can switch any time in Profile.">
        <Rows dim={!!picked}>
          {([
            ['only', 'dumbbell', 'Strength only', 'Lifting only, 2 to 6 days a week.', 'white'],
            ['sfirst', 'flame', 'Strength first', 'Lifting leads. 1 easy run a week, 35 min or less. 2 runs if you train 6 days.', 'white'],
            ['balanced', 'bolt', 'Balanced', 'Lift and run about half and half. Both improve every 5-week block.', 'blue'],
            ['rfirst', 'run', 'Running first', 'Running leads. 1 to 3 lifting sessions a week hold your strength.', 'cyan'],
          ] as [Goal, IconName, string, string, string][]).map(([g, ic, t, s, lane], n) => (
            <Row key={g} i={4 + n} on={goal === g} burst={picked === g} icon={ic} lane={lane} t={t} s={s} onClick={() => choose(g, () => {
              setGoal(g)
              if (g === 'only') { setRaceKind(null); setRaceDate(''); setFiveK(null); setCanRun(true) }
              if (g === 'sfirst') setFiveK(null)
            })} />
          ))}
        </Rows>
      </Frame>
    ); break
    case 'race': body = <RaceStep {...common} goal={goal!} kind={raceKind} date={raceDate} today={today} startDate={startDate} picked={picked}
      onKind={(x) => choose(x, () => { setRaceKind(x); if (x === 'none') setRaceDate('') }, x === 'none')} onDate={setRaceDate} onNext={cta(next)} />; break
    case 'coach': body = (
      <Frame {...common} eyebrow="Your training" coach={draft.race ? <>{RACE_LABEL[draft.race.kind]} on {dateLong(draft.race.date)}. We plan backward from that day.</> : null /* draft: Diogo to approve */}
        title={draft.race ? 'Have you trained with a coach before?' : <>Have you trained with a <em>coach</em> before?</>} sub="Your answer sets how your first weeks start.">
        <Rows dim={!!picked}>
          {([
            ['coach', 'star', 'Yes, a personal coach', '1-to-1, in person or online.'],
            ['program', 'plan', 'Yes, an app or a program', 'I followed a written plan.'],
            ['self', 'dumbbell', 'No, I plan my own training', 'I train every week, my way.'],
            ['new', 'spark', 'I’m starting out', 'New to training, or back after 6 months off.'],
          ] as [CoachHistory, IconName, string, string][]).map(([c, ic, t, s], n) => (
            <Row key={c} i={4 + n} on={coach === c} burst={picked === c} icon={ic} lane="blue" t={t} s={s} onClick={() => choose(c, () => setCoach(c))} />
          ))}
        </Rows>
      </Frame>
    ); break
    case 'setup': body = (
      <Frame {...common} eyebrow="Your equipment" coach={coach ? COACH_LINE[coach] : null} title="Where do you train?" sub="Every exercise uses the equipment you have.">
        <Rows dim={!!picked}>
          {([
            ['gym', 'library', 'Full gym', 'Barbells, machines, cables, rower.'],
            ['home', 'home', 'Home gym', 'Barbell, rack, bench, dumbbells, pull-up bar.'],
            ['dumbbells', 'dumbbell', 'Dumbbells only', 'A pair of dumbbells and a bench.'],
          ] as [EquipmentSetup, IconName, string, string][]).map(([x, ic, t, s], n) => (
            <Row key={x} i={4 + n} on={setup === x} burst={picked === x} icon={ic} lane="white" t={t} s={s} onClick={() => choose(x, () => setSetup(x))} />
          ))}
        </Rows>
      </Frame>
    ); break
    case 'days': body = <DaysStep {...common} draft={draft} days={days} setDays={setDays} onNext={() => { if (!locked()) { haptic.hit(); next() } }} />; break
    case 'numbers': body = <NumbersStep {...common} goal={goal!} draft={draft} canRun={canRun} setCanRun={setCanRun} fiveK={fiveK} setFiveK={setFiveK} lifts={lifts} setLifts={setLifts} onNext={cta(next)} />; break
    case 'graph': body = <GraphStep {...common} p={draft} onNext={cta(next)} />; break
    case 'source': body = <SourceStep {...common} source={source} text={sourceText} setText={setSourceText} picked={picked}
      onPick={(x) => choose(x, () => setSource(x), x !== 'other')} onNext={cta(next)} onSkip={() => { if (locked()) return; haptic.tap(); setSource(null); setSourceText(''); next() }} />; break
    case 'name': body = (
      <Frame {...common} eyebrow="About you" title={<>Last thing. Your first <em>name</em>?</>} sub="Your coach notes and the support chat use it."
        foot={<><button className="obx-btn" onClick={cta(next)}>Build my plan</button><button className="obx-link" onClick={() => { if (locked()) return; haptic.tap(); setName(''); next() }}>Skip</button></>}>
        <input className="obx-input in" style={I(4)} placeholder="First name" aria-label="First name" value={name} maxLength={24} autoComplete="given-name" autoCapitalize="words" enterKeyHint="go"
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { (e.target as HTMLInputElement).blur(); cta(next)() } }} />
      </Frame>
    ); break
    case 'build': body = <Build {...common} p={draft} onDone={() => { if (!leaving) go('reveal', 1) }} />; break
    case 'reveal': body = <Reveal {...common} p={draft} remind={remind} setRemind={setRemind} onGo={finish} />; break
  }

  return (
    <div className={`obx path-${path}`} data-scr={scr}>
      <Backdrop k={k} path={path} scr={scr} />
      <VideoLayer name={media} on={scr === 'welcome' || scr === 'build'} dim={scr === 'build'} />
      {head && <Header k={k} fwd={dir > 0} scr={scr} onBack={back} />}
      {body}
    </div>
  )
}

// draft: Diogo to approve (every coach line below speaks for the coach: no name, no avatar until he signs off)
const GOAL_LINE: Record<Exclude<Goal, 'only'>, string> = {
  sfirst: 'Lifting leads. Easy runs of 35 min or less keep your legs fresh for lifting.', // draft: Diogo to approve
  balanced: 'Both grow. Your hard runs land on fresh legs.', // draft: Diogo to approve
  rfirst: 'Running leads. 1 to 3 lifting sessions a week keep your strength.', // draft: Diogo to approve
}
const COACH_LINE: Record<CoachHistory, string> = {
  coach: 'You know the drill. Here, every load comes with its reason.', // draft: Diogo to approve
  program: 'Same structure you know, plus the reason behind every load.', // draft: Diogo to approve
  self: 'Keep your freedom. Each load now shows its reason.', // draft: Diogo to approve
  new: 'Session 1 starts with an empty 20 kg bar or 8 to 10 kg dumbbells, on purpose.', // draft: Diogo to approve
}

// ---------------------------------------------------------------- frame pieces
interface Common { leaving: boolean; dir: 1 | -1 }

/** A question screen: eyebrow, optional coach line, title, sub line, the answers, the button at the bottom. */
function Frame({ leaving, dir, eyebrow, coach, title, sub, children, foot, className = '' }: Common & { eyebrow: string; coach?: ReactNode; title: ReactNode; sub?: ReactNode; children: ReactNode; foot?: ReactNode; className?: string }) {
  return (
    <>
      <main className={`obx-body ${dir < 0 ? 'back' : ''} ${leaving ? 'out' : ''} ${className}`}>
        <span className="obx-eyebrow in" style={I(0)}>{eyebrow}</span>
        {coach && <p className="obx-coach in" style={I(1)}>{coach}</p>}
        <h2 className="obx-title in" style={I(2)}>{title}</h2>
        {sub && <p className="obx-sub in" style={I(3)}>{sub}</p>}
        {children}
      </main>
      <footer className={`obx-foot ${foot ? '' : 'empty'}`}>{foot}</footer>
    </>
  )
}

function Rows({ dim, children, className = '' }: { dim?: boolean; children: ReactNode; className?: string }) {
  return <div className={`obx-rows ${dim ? 'is-picked' : ''} ${className}`}>{children}</div>
}

function Row({ i, on, burst, icon, lane, t, s, onClick, compact }: { i: number; on: boolean; burst?: boolean; icon: IconName; lane: string; t: ReactNode; s?: ReactNode; onClick: () => void; compact?: boolean }) {
  return (
    <button className={`obx-row in ${on ? 'on' : ''} ${burst ? 'picked' : ''} ${compact ? 'compact' : ''}`} style={I(i, { ['--lane' as string]: `var(--ln-${lane})` })} aria-pressed={on} onClick={onClick}>
      <span className="ico"><Icon n={icon} s={24} /></span>
      <span className="txt"><span className="t">{t}</span>{s && <span className="s">{s}</span>}</span>
      <span className="tick"><Icon n="check" s={14} w={3} /></span>
    </button>
  )
}

function Header({ k, fwd, scr, onBack }: { k: number; fwd: boolean; scr: Scr; onBack: () => void }) {
  return (
    <header className="obx-head">
      <button className="obx-back" onClick={onBack} aria-label="Back"><Icon n="back" s={18} /></button>
      <div className={`obx-lanes ${fwd ? 'fwd' : 'bwd'}`} role="progressbar" aria-label="Onboarding progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(k * 100)} style={{ ['--k' as string]: k }}>
        <i /><i /><i />
        {fwd && <b key={scr} className="glint" />}
      </div>
    </header>
  )
}

/** Still light: 3 glows that warm up as she advances and follow her path. */
function Backdrop({ k, path, scr }: { k: number; path: Goal | 'none'; scr: Scr }) {
  const a = 0.7 + 0.3 * k
  const reveal = scr === 'reveal'
  const lime = reveal ? 1 : (path === 'rfirst' ? 0.31 : 0.615) * a // .16 of .26 (.08 running first, .26 on the reveal)
  const blue = path === 'only' ? 0 : (path === 'rfirst' ? 1 : 0.786) * a // .22 of .28 (.28 running first)
  return (
    <div className="obx-bg" aria-hidden="true" style={{ ['--k' as string]: k }}>
      <i className="g-lime" style={{ opacity: lime }} />
      <i className="g-blue" style={{ opacity: blue }} />
      <i className="g-white" style={{ opacity: path === 'only' ? a : 0 }} />
      <i className="g-cyan" style={{ opacity: a }} />
    </div>
  )
}

/** Full-bleed clip behind the welcome and the build. Plays 650 ms after it shows, pauses when hidden. Reduced motion: the poster. */
function VideoLayer({ name, on, dim }: { name: string; on: boolean; dim: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  const rm = reducedMotion()
  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (!on) { v.pause(); return }
    const t = window.setTimeout(() => { if (!document.hidden) v.play().catch(() => {}) }, 650)
    const vis = () => (document.hidden ? v.pause() : v.play().catch(() => {}))
    document.addEventListener('visibilitychange', vis)
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', vis) }
  }, [on, name])
  return (
    <div className={`obx-video ${on ? 'on' : ''} ${dim ? 'dim' : ''}`} aria-hidden="true">
      {rm ? <img src={`/media/${name}.jpg`} alt="" />
        : <video ref={ref} key={name} src={`/media/${name}.mp4`} poster={`/media/${name}.jpg`} muted loop playsInline preload="auto" />}
    </div>
  )
}

// ---------------------------------------------------------------- W. Welcome
function Welcome({ leaving, dir, onStart }: Common & { onStart: () => void }) {
  return (
    <main className={`obx-welcome ${dir < 0 ? 'back' : ''} ${leaving ? 'out' : ''}`}>
      <div className="obx-brand in" style={I(0)}><Mark s={30} /><span>Hybridman</span></div>
      <div className="grow" />
      <span className="obx-eyebrow in" style={I(1)}>Muscles &amp; Miles</span>
      <h1 className="obx-hero in" style={I(2)} aria-label="You want to be a Hybridman.">
        <span aria-hidden="true">You want<br />to be</span>
        <span className="fix" aria-hidden="true">
          <span className="iron"><span className="was">an Iron</span>
            <svg className="strike" viewBox="0 0 120 20" preserveAspectRatio="none"><path pathLength={1} d="M3 13.5C18 9.5 31 14.5 47 11.2S79 8.2 93 10.6 111 9.2 117 7.4" /></svg>
            <span className="hyb"><span className="a">a</span> Hybrid</span>
          </span>man
        </span>
      </h1>
      <p className="obx-l1 in" style={I(3)}>Run miles. Build muscle.</p>
      <p className="obx-l2 in" style={I(4)}>The next complete athlete is you.</p>
      <button className="obx-btn white shine in" style={I(5)} onClick={onStart}>Build my plan <Icon n="chevron" s={18} /></button>
    </main>
  )
}

// ---------------------------------------------------------------- Q2. Race
const RACES: [RaceKind | 'none', IconName, string, string | undefined, string][] = [
  ['hyrox', 'trophy', 'Hyrox', '8 runs of 1 km and 8 workout stations.', 'blue'],
  ['5k', 'run', '5 km', undefined, 'cyan'],
  ['10k', 'run', '10 km', undefined, 'cyan'],
  ['half', 'run', 'Half marathon', '21.1 km', 'cyan'],
  ['marathon', 'run', 'Marathon', '42.2 km', 'cyan'],
  ['none', 'skip', 'No race for now', 'Train in 5-week blocks: 4 build weeks, 1 lighter week.', 'white'],
]

function RaceStep({ leaving, dir, goal, kind, date, today, startDate, picked, onKind, onDate, onNext }: Common & { goal: Goal; kind: RaceKind | 'none' | null; date: string; today: Date; startDate: string; picked: string | null; onKind: (k: RaceKind | 'none') => void; onDate: (s: string) => void; onNext: () => void }) {
  const min = iso(addDays(today, 1)), max = iso(addDays(today, 365))
  const race = kind && kind !== 'none'
  const valid = !!date && date >= min && date <= max
  const dateRef = useRef<HTMLDivElement>(null)
  useEffect(() => { if (race) dateRef.current?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'nearest' }) }, [race, kind])
  // N = the plan week of the race (week 1 = this week)
  const N = valid ? weekIndexOf(startDate, parseIso(date)) + 1 : 0 // the engine's week count, safe across clock changes
  const away = valid ? weeksAway(date, today) : 0
  const awayTxt = away <= 1 ? (away === 0 ? 'This week.' : '1 week away.') : `${away} weeks away.`
  const blocked = () => { haptic.warn(); nudge(dateRef.current) }
  return (
    <Frame leaving={leaving} dir={dir} eyebrow="Your race" coach={GOAL_LINE[goal as Exclude<Goal, 'only'>]} title="Any race on your calendar?"
      sub="Your plan builds toward race day. The last 2 weeks get lighter, so you arrive fresh."
      foot={race ? <button className={`obx-btn ${valid ? '' : 'off'}`} aria-disabled={!valid} onClick={() => (valid ? onNext() : blocked())}>Continue</button> : null}>
      <Rows dim={!!picked && picked === 'none'}>
        {RACES.map(([x, ic, t, s, lane], n) => (
          <Row key={x} i={4 + n} on={kind === x} burst={picked === x} icon={ic} lane={lane} t={t} s={s} compact={!s} onClick={() => onKind(x)} />
        ))}
      </Rows>
      {race && (
        <div ref={dateRef} className="obx-date in" style={I(0)}>
          <label className="obx-field">
            <span className="lbl">Race date</span>
            <input type="date" min={min} max={max} value={date} onChange={(e) => {
              const v = e.target.value
              if (v && (v < min || v > max)) { haptic.warn(); nudge(dateRef.current) }
              onDate(v)
            }} />
          </label>
          {date && !valid && <p className="obx-note warn">Pick a date between tomorrow and {dateLong(max)}.</p>}
          {valid && <p className="obx-note"><b>{awayTxt}</b> {N <= 2 ? 'Your plan starts with the 2 lighter weeks.' : `Weeks ${N - 1} and ${N} of your plan get lighter.`}</p>}
        </div>
      )}
    </Frame>
  )
}

// ---------------------------------------------------------------- Q5. Days
function DaysStep({ leaving, dir, draft, days, setDays, onNext }: Common & { draft: Profile; days: number[]; setDays: (d: number[]) => void; onNext: () => void }) {
  const [maxHit, setMaxHit] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const msg = useRef<HTMLParagraphElement>(null)
  const ok = days.length >= 2
  const wt = useMemo(() => (ok ? weeklyTime(draft) : null), [draft, ok])
  const assign = useMemo(() => (ok ? baseAssign({ ...draft, firstDay: null }, 1) : {}), [draft, ok])
  const byDay = new Map<number, string>()
  for (const [id, dd] of Object.entries(assign)) if (dd != null) byDay.set(dd, id)
  const toggle = (x: number) => {
    if (days.includes(x)) { setDays(days.filter((y) => y !== x)); setMaxHit(false); haptic.pick(); return }
    if (days.length >= 6) { setMaxHit(true); haptic.warn(); nudge(box.current); return }
    setDays([...days, x]); haptic.pick()
  }
  const cont = () => { if (!ok) { haptic.warn(); nudge(msg.current); return } onNext() }
  return (
    <Frame leaving={leaving} dir={dir} eyebrow="Your week" title={<>Which <em>days</em> can you train?</>} sub="Pick your real days. The plan keeps hard sessions apart."
      foot={<button className={`obx-btn ${ok ? '' : 'off'}`} aria-disabled={!ok} onClick={cont}>Continue</button>}>
      <div ref={box} className="obx-days in" style={I(4)}>
        {DAY_SHORT.map((dn, x) => {
          const on = days.includes(x)
          const id = byDay.get(x) as keyof typeof META | undefined
          return (
            <button key={x} className={`obx-day ${on ? 'on' : ''}`} aria-pressed={on} aria-label={DAY_LONG[x]} onClick={() => toggle(x)}>
              <span className="dc">{dn}</span>
              <span className="prev" key={`${x}-${id ?? ''}`}>
                {on && id && <><span className={`pi ${META[id].kind}`}><Icon n={META[id].kind === 'run' ? 'run' : 'dumbbell'} s={16} /></span><span className="pl">{META[id].short}</span></>}
              </span>
            </button>
          )
        })}
      </div>
      <div className="obx-time in" style={I(5)}>
        {wt ? (
          <>
            <div className="big"><span className="num">About {wt.label}</span> <span className="u">a week</span></div>
            <span className="lbl">to set aside</span>
            <p className="cap">{wt.min === wt.max ? `${plural(wt.n, 'session')} of ${wt.min} min.` : `${plural(wt.n, 'session')} of ${wt.min} to ${wt.max} min.`} Warm-up included. Add your travel time.</p>
          </>
        ) : <p ref={msg} className="obx-note warn">Pick 2 days or more.</p>}
        {maxHit && days.length >= 6 && <p className="obx-note">6 days is the max. 1 full rest day keeps you progressing.</p>}
      </div>
    </Frame>
  )
}

// ---------------------------------------------------------------- Q6. Numbers
function NumbersStep({ leaving, dir, goal, draft, canRun, setCanRun, fiveK, setFiveK, lifts, setLifts, onNext }: Common & {
  goal: Goal; draft: Profile; canRun: boolean; setCanRun: (b: boolean) => void; fiveK: number | null; setFiveK: (n: number | null) => void; lifts: Lifts; setLifts: (l: Lifts) => void; onNext: () => void
}) {
  const hybrid = goal !== 'only'
  const showFiveK = (goal === 'balanced' || goal === 'rfirst') && canRun
  const showLifts = draft.setup !== 'dumbbells'
  const [fold, setFold] = useState(goal === 'rfirst' && !Object.keys(lifts).length)
  const lastPick = useRef(0)
  const head = {
    only: ['Your lifts', <>Your best <em>lifts</em></>, 'Optional. They set the weight of your first sets.'],
    sfirst: ['Your numbers', <>Your <em>numbers</em></>, showLifts ? 'They set your first loads and how your runs start.' : '1 answer. It sets how your runs start.'],
    balanced: ['Your numbers', <>Your <em>numbers</em></>, 'Each one sets your loads or paces from day 1. Fill in the ones you know.'],
    rfirst: ['Your running', <>Your <em>running</em></>, 'Each answer sets your paces from day 1. Fill in the ones you know.'],
  }[goal] as [string, ReactNode, string]
  const W = weeksToNonStop(draft) // 8 run-walk stages, 2 comfortable runs each
  const W2 = weeksToNonStopSlow(draft) // 3 runs a stage
  const first = useMemo(() => firstLoad(draft), [draft])
  const setLift = (x: LiftKey, v: { w: number; r: number } | null) => { const n = { ...lifts }; if (v) n[x] = v; else delete n[x]; setLifts(n) }
  let i = 4
  return (
    <Frame leaving={leaving} dir={dir} eyebrow={head[0]} title={head[1]} sub={head[2]} className="obx-numbers" foot={<button className="obx-btn" onClick={onNext}>Continue</button>}>
      {hybrid && (
        <section className="obx-block in" style={I(i++)}>
          <h3 className="q">Can you run 30 minutes without stopping?</h3>
          <div className="obx-chips">
            <button className={`obx-chip ${canRun ? 'on' : ''}`} aria-pressed={canRun} onClick={() => { haptic.pick(); setCanRun(true) }}>Yes</button>
            <button className={`obx-chip ${!canRun ? 'on' : ''}`} aria-pressed={!canRun} onClick={() => { haptic.pick(); setCanRun(false) }}>Not yet</button>
          </div>
          {!canRun && <p className="obx-why">You start with run-walk: 1 min running, 1:30 walking, 8 times. <b>{W} to {W2} weeks</b> to 30 min non-stop.</p>}
        </section>
      )}
      {showFiveK && (
        <section className="obx-block in" style={I(i++)}>
          <div className="qrow">
            <h3 className="q">Recent 5 km time</h3>
            {fiveK == null
              ? <button className="obx-chip sm" onClick={() => { haptic.tap(); setFiveK(1650) }}>I know it</button>
              : <button className="obx-textlink" onClick={() => { haptic.tap(); setFiveK(null) }}>I don’t know it</button>}
          </div>
          {fiveK != null ? (
            <>
              <div className="obx-bignum"><span className="num">{fmtClock(fiveK)}</span><span className="u">{fmtPace(fiveK / 5)} /km</span></div>
              <input className="obx-slider" type="range" min={900} max={2700} step={15} value={fiveK} aria-label="5 km time" aria-valuetext={fmtClock(fiveK)}
                style={{ ['--p' as string]: `${((fiveK - 900) / 1800) * 100}%` }}
                onChange={(e) => { setFiveK(+e.target.value); const t = performance.now(); if (t - lastPick.current > 40) { lastPick.current = t; haptic.pick() } }} />
              <p className="obx-why">Easy runs at <b>{fmtPace((fiveK / 5) * 1.27)} /km</b>. Intervals at <b>{fmtPace(fiveK / 5)} /km</b>.</p>
            </>
          ) : <p className="obx-note">You run by feel until your first logged run sets your paces.</p>}
        </section>
      )}
      {showLifts && (
        <section className="obx-block in" style={I(i++)}>
          {goal === 'rfirst' ? (
            <button className="qrow fold" aria-expanded={!fold} onClick={() => { haptic.tap(); setFold(!fold) }}>
              <h3 className="q">Best lifts (optional)</h3><span className={`chev ${fold ? '' : 'open'}`}><Icon n="chevron" s={18} /></span>
            </button>
          ) : hybrid ? <h3 className="q">Best lifts</h3> : null /* strength only: the title already says it */}
          {!fold && (
            <>
              <p className="obx-note">Your heaviest recent set. The app turns it into an estimated max.</p>
              <div className="obx-lifts">
                {LIFTS.map((x) => <LiftRow key={x} k={x} v={lifts[x] ?? null} set={(v) => setLift(x, v)} />)}
              </div>
              {first && <p className="obx-why">{first}</p>}
            </>
          )}
        </section>
      )}
    </Frame>
  )
}

function LiftRow({ k, v, set }: { k: LiftKey; v: { w: number; r: number } | null; set: (v: { w: number; r: number } | null) => void }) {
  const max = v ? Math.round(e1rm(v.w, v.r) * 2) / 2 : 0
  const bump = (dw: number) => { if (!v) return; haptic.pick(); set({ ...v, w: Math.min(400, Math.max(20, v.w + dw)) }) }
  return (
    <div className={`obx-lift ${v ? 'open' : ''}`}>
      <div className="lhead">
        <span className="nm">{LIFT_NAME[k]}</span>
        {v ? <span className="read"><b>{kgTxt(v.w)} kg × {v.r}</b> · max about {kgTxt(max)} kg</span>
          : <button className="obx-chip sm" onClick={() => { haptic.pick(); set({ w: LIFT_START[k], r: 5 }) }}><Icon n="plus" s={14} w={2.4} />Add</button>}
      </div>
      {v && (
        <div className="ctl">
          <div className="obx-step">
            <button onClick={() => bump(-2.5)} aria-label={`${LIFT_NAME[k]} 2.5 kg less`}><Icon n="minus" s={18} /></button>
            <span className="val"><span className="num">{kgTxt(v.w)}</span><span className="u">kg</span></span>
            <button onClick={() => bump(2.5)} aria-label={`${LIFT_NAME[k]} 2.5 kg more`}><Icon n="plus" s={18} /></button>
          </div>
          <div className="reps">
            {REPS.map((r) => <button key={r} className={`obx-chip sm ${v.r === r ? 'on' : ''}`} aria-pressed={v.r === r} onClick={() => { haptic.pick(); set({ ...v, r }) }}>× {r}</button>)}
          </div>
          <button className="obx-textlink sm" onClick={() => { haptic.tap(); set(null) }}>Remove</button>
        </div>
      )}
    </div>
  )
}

/** The founder's "maxes fix the sets": the first session that holds a filled lift, and its real start load. */
function firstLoad(p: Profile): string | null {
  for (const x of LIFTS) {
    if (!p.baselines[x]) continue
    for (const w of [0, 1]) {
      const ss = weekPlan(p, w, undefined, []).filter((s) => s.day != null && s.kind === 'strength')
      for (const exId of LIFT_FAMILY[x]) {
        for (const s of ss) {
          const pe = s.exercises.find((e) => e.exId === exId)
          if (!pe) continue
          const sg = suggest(p, [], pe, w)
          if (sg.weight) return `${w === 0 && s.day === p.firstDay ? 'Today' : DAY_LONG[s.day!]}’s ${lc(s.title)}: ${byId(exId).name.toLowerCase()} at ${kgTxt(sg.weight)} kg for ${pe.repMin} to ${pe.repMax} reps.`
        }
      }
    }
  }
  return null
}

// ---------------------------------------------------------------- G. The 12-week gap
function GraphStep({ leaving, dir, p, onNext }: Common & { p: Profile; onNext: () => void }) {
  const panels = useMemo(() => projection(p), [p])
  const rt = raceT(p)
  const race = p.race ? { t: rt, label: RACE_LABEL[p.race.kind], away: weeksAway(p.race.date) } : null
  const est = panels.some((x) => x.estimate)
  // The rates behind the estimate, in numbers the member can judge (design-language.md 13.5: the why line)
  const pct = (r: number) => +(r * 100).toFixed(1)
  const rates = panels.filter((x) => x.estimate && x.monthly).map((x) => (x.kind === 'fiveK' ? `5 km ${pct(x.monthly!)}% faster a month` : `${LIFT_NAME[liftOf(x)]} +${pct(x.monthly!)}% a month`)).join(', ')
  return (
    <Frame leaving={leaving} dir={dir} eyebrow={p.mode === 'hybrid' ? 'Muscles & Miles' : 'What to expect'} title={<>Your <em>next</em> 12 weeks</>} sub={`Today vs week 12, training ${p.days.length} days a week.`} className="obx-graph"
      foot={<button className="obx-btn" onClick={onNext}>Continue</button>}>
      {panels.map((x, n) => <Chart key={x.side} panel={x} n={n} race={race} i={4 + n} />)}
      {est && <p className="obx-cap in" style={I(4 + panels.length)}>{rates ? `Estimate from ${rates}: our starting rates for your level. Your logged sessions replace them from week 1. Shaded: half to 1.5 times that rate.` : 'Your logged sessions replace this estimate from week 1.'}</p>}
    </Frame>
  )
}

function Headline({ x, delay }: { x: Panel; delay: number }) {
  const v = useCountUp(x.target, { from: x.start, ms: 1500, delay })
  // "max": the lift numbers are estimated 1-rep maxes, never a working weight
  if (x.kind === 'lift' && x.held) return <>{LIFT_NAME[liftOf(x)]} max <b>{kgTxt(x.start)} kg</b>, held</>
  if (x.kind === 'lift') return <>{LIFT_NAME[liftOf(x)]} max <s className="obx-x">{kgTxt(x.start)}</s> about <b className="num">{kgTxt(Math.round(v * 2) / 2)}</b><span className="u">kg</span></>
  if (x.kind === 'fiveK') return <>5 km <s className="obx-x">{fmtClock(x.start)}</s> about <b className="num">{fmtClock(Math.round(v / 5) * 5)}</b></>
  if (x.kind === 'nonstop') return <>Non-stop <s className="obx-x">{+x.start.toFixed(1)}<span className="u">min</span></s> <b className="num">{+x.target.toFixed(1)}</b><span className="u">min</span></>
  if (x.kind === 'runMin') return <>Running <b className="num">{x.start}</b> to <b className="num">{Math.max(...x.points.map((q) => q.v))}</b><span className="u">min a week</span></>
  return <><b className="num">{Math.round(v)}</b> lifting sessions</>
}
const liftOf = (x: Panel): LiftKey => (LIFTS.find((l) => LIFT_EX[l] === x.exId) ?? 'squat')

function Chart({ panel: x, n, race, i }: { panel: Panel; n: number; race: { t: number | null; label: string; away: number } | null; i: number }) {
  const Wd = 354, H = 112, px = 8, top = 16, bot = 10
  const vals = [...x.points, ...(x.lowPts ?? []), ...(x.highPts ?? [])].map((q) => q.v)
  let lo = Math.min(...vals), hi = Math.max(...vals)
  if (hi - lo < 1e-6) { lo -= Math.max(1, lo * 0.05); hi += Math.max(1, hi * 0.05) }
  const pad = (hi - lo) * 0.16; lo -= pad; hi += pad
  const X = (t: number) => px + (t / HORIZON) * (Wd - 2 * px)
  const Y = (v: number) => { const q = (v - lo) / (hi - lo); return top + (1 - (x.better === 'down' ? 1 - q : q)) * (H - top - bot) }
  const isDl = (t: number) => (t >= 4 && t <= 5) || (t >= 9 && t <= 10) // weeks 5 and 10: deloads, dotted
  let solid = '', dots = ''
  x.points.forEach((q, j) => {
    if (!j) return
    const a = x.points[j - 1], seg = `M${X(a.t).toFixed(1)} ${Y(a.v).toFixed(1)}L${X(q.t).toFixed(1)} ${Y(q.v).toFixed(1)}`
    if (isDl((a.t + q.t) / 2)) dots += seg; else solid += seg
  })
  const band = x.lowPts && x.highPts
    ? `M${x.highPts.map((q) => `${X(q.t).toFixed(1)} ${Y(q.v).toFixed(1)}`).join('L')}L${[...x.lowPts].reverse().map((q) => `${X(q.t).toFixed(1)} ${Y(q.v).toFixed(1)}`).join('L')}Z`
    : ''
  const end = x.points[x.points.length - 1], start = x.points[0]
  const col = x.side === 'muscles' ? 'var(--ln-white)' : 'var(--ln-cyan)'
  const id = `obx-clip-${n}`
  const delay = 450 + n * 250
  const fv = (v: number) => (x.kind === 'fiveK' ? fmtClock(v) : x.kind === 'lift' ? `${kgTxt(v)} kg` : x.kind === 'sessions' ? `${Math.round(v)} sessions` : `${+v.toFixed(1)} min`)
  return (
    <section className={`obx-panel in ${x.side}`} style={I(i, { ['--c' as string]: col, ['--d' as string]: `${delay}ms` })}>
      <div className="ph">
        <span className="side">{x.side === 'muscles' ? 'Muscles' : 'Miles'}</span>
        <span className="hl" aria-hidden="true"><Headline x={x} delay={delay} /></span>
      </div>
      <svg className="chart" viewBox={`0 0 ${Wd} ${H + 18}`} role="img" aria-label={`${x.label}: ${fv(x.start)} today, ${x.estimate ? 'about ' : ''}${fv(x.target)} at week 12`}>
        <defs><clipPath id={id}><rect className="wipe" x="0" y="0" width={Wd} height={H} /></clipPath></defs>
        {Array.from({ length: HORIZON - 1 }, (_, w) => <line key={w} className="vh" x1={X(w + 1)} x2={X(w + 1)} y1={top - 6} y2={H - bot} />)}
        <line className="axis" x1={X(0)} x2={X(HORIZON)} y1={H - 2} y2={H - 2} />
        {Array.from({ length: HORIZON + 1 }, (_, w) => <line key={w} className={`tick ${w === 5 || w === 10 ? 'dl' : ''}`} x1={X(w)} x2={X(w)} y1={H - 5} y2={H + 1} />)}
        {x.estimate && <line className="today" x1={X(0)} x2={X(HORIZON)} y1={Y(start.v)} y2={Y(start.v)} />}
        <g clipPath={`url(#${id})`}>
          {band && <path className="band" d={band} />}
          <path className="ln" d={solid} />
          <path className="ln dot" d={dots} />
        </g>
        {race?.t != null && <g className="race" transform={`translate(${X(race.t).toFixed(1)} 0)`}><line x1="0" x2="0" y1={top - 4} y2={H - 2} /><foreignObject x={-9} y={-2} width={18} height={18}><span className="tr"><Icon n="trophy" s={14} w={2} /></span></foreignObject></g>}
        <circle className="pt start" cx={X(start.t)} cy={Y(start.v)} r={4.5} />
        <circle className="halo" cx={X(end.t)} cy={Y(end.v)} r={11} />
        <circle className="pt end" cx={X(end.t)} cy={Y(end.v)} r={6} />
        <text className="lab" x={X(0)} y={H + 15}>Today</text>
        <text className="lab dl" x={X(4.5)} y={H + 15} textAnchor="middle">Lighter</text>
        <text className="lab dl" x={X(9.5)} y={H + 15} textAnchor="middle">Lighter</text>
        <text className="lab" x={X(HORIZON)} y={H + 15} textAnchor="end">Week 12</text>
      </svg>
      {(() => {
        // the shared estimate line sits once under the last panel (GraphStep)
        const cap = (x.estimate ? (x.held ? 'Running leads, so lifting holds your strength.' : '')
          : x.kind === 'nonstop' ? `${x.endLabel}. Each stage unlocks after 2 runs that feel easy.` : `${x.endLabel}. This is what your plan schedules.`)
          + (race && race.t == null && x.side === 'miles' ? ` Race in ${race.away} weeks.` : '')
        return cap.trim() ? <p className="obx-cap">{cap.trim()}</p> : null
      })()}
    </section>
  )
}

// ---------------------------------------------------------------- Q7. Source
const SOURCES: Record<Source, [IconName, string]> = {
  instagram: ['camera', 'Instagram'], tiktok: ['video', 'TikTok'], youtube: ['play', 'YouTube'], diogo: ['star', 'I train with Diogo'],
  friend: ['chat', 'A friend or training partner'], gym: ['trophy', 'My gym, box or a race'], store: ['search', 'Play Store search'], other: ['plus', 'Other'],
}
/** Shuffled once per install to avoid position bias, "Other" always last. */
function sourceOrder(): Source[] {
  const KEY = 'hybridman.sourceOrder'
  const base: Source[] = ['instagram', 'tiktok', 'youtube', 'diogo', 'friend', 'gym', 'store']
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (Array.isArray(s) && s.length === base.length && base.every((b) => s.includes(b))) return [...s, 'other']
  } catch { /* first run */ }
  const a = [...base]
  for (let j = a.length - 1; j > 0; j--) { const r = Math.floor(Math.random() * (j + 1)); [a[j], a[r]] = [a[r], a[j]] }
  try { localStorage.setItem(KEY, JSON.stringify(a)) } catch { /* storage off */ }
  return [...a, 'other']
}

function SourceStep({ leaving, dir, source, text, setText, picked, onPick, onNext, onSkip }: Common & { source: Source | null; text: string; setText: (s: string) => void; picked: string | null; onPick: (s: Source) => void; onNext: () => void; onSkip: () => void }) {
  const order = useMemo(sourceOrder, [])
  const other = source === 'other'
  return (
    <Frame leaving={leaving} dir={dir} eyebrow="About you" title={<>How did you <em>find</em> Hybridman?</>} sub="1 tap. It helps Diogo reach more athletes like you."
      foot={other ? <><button className="obx-btn" onClick={onNext}>Continue</button><button className="obx-link" onClick={onSkip}>Skip</button></> : <button className="obx-link" onClick={onSkip}>Skip</button>}>
      <div className={`obx-chipset ${picked && picked !== 'other' ? 'is-picked' : ''}`}>
        {order.map((x, n) => (
          <button key={x} className={`obx-pill in ${source === x ? 'on' : ''} ${picked === x ? 'picked' : ''}`} style={I(4 + Math.min(n, 4))} aria-pressed={source === x} onClick={() => onPick(x)}>
            <Icon n={SOURCES[x][0]} s={18} />{SOURCES[x][1]}
          </button>
        ))}
      </div>
      {other && <input className="obx-input in" style={I(0)} placeholder="Where?" aria-label="Where did you find Hybridman?" maxLength={24} value={text} onChange={(e) => setText(e.target.value)} />}
    </Frame>
  )
}

// ---------------------------------------------------------------- B. Build
interface Line { title: string; text: ReactNode }

function buildLines(p: Profile): Line[] {
  const full = weekPlan({ ...p, firstDay: null }, 1, undefined, []).filter((s) => s.day != null)
  const out: Line[] = [{ title: 'Placing your sessions', text: <><b>{full.length}</b> sessions on <b>{full.map((s) => DAY_SHORT[s.day!]).join(', ')}</b></> }]
  if (p.mode === 'hybrid') {
    const easy = full.find((s) => s.id === 'easy' && s.why.startsWith('Easy run the day after'))
    const hard = full.some((s) => s.id === 'intervals')
    out.push({ title: 'Spacing hard days', text: easy ? <>Easy run the day after legs, on <b>{DAY_LONG[easy.day!]}</b></> : hard ? 'Hard runs placed away from leg days' : 'Runs placed between your lifting days' })
  }
  if (p.race) out.push({ title: 'Counting back from race day', text: <>Builds to your <b>{RACE_LABEL[p.race.kind]}</b> on <b>{dateLong(p.race.date)}</b>. Last 2 weeks lighter.</> })
  if (p.mode === 'hybrid') {
    out.push({
      title: 'Setting your paces',
      text: p.runBase === false ? <>Run-walk first: <b>{WALK_STAGES.length}</b> stages to <b>30 min</b> non-stop</>
        : p.fiveK ? <>Easy pace <b>{fmtPace((p.fiveK / 5) * 1.27)} /km</b>, intervals <b>{fmtPace(p.fiveK / 5)} /km</b>, from your 5 km</>
          : 'Runs by feel until your first logged run sets your pace',
    })
  }
  const load = firstLoadParts(p)
  out.push({
    title: 'Setting your loads',
    text: load ? <><b>{load.name}</b> starts at <b>{kgTxt(load.w)} kg</b> for <b>{load.lo} to {load.hi}</b> reps</>
      : p.experience === 'beginner' ? (p.setup === 'dumbbells' ? 'Session 1 starts with 8 to 10 kg dumbbells on main lifts' : 'Session 1 starts with an empty 20 kg bar on main lifts, 40 kg on deadlifts')
        : 'Before session 1: your heaviest recent set on each main lift sets its start weight',
  })
  const dl = Array.from({ length: HORIZON }, (_, w) => w).filter((w) => deloadWeek(p, w)).map((w) => w + 1)
  out.push({ title: 'Planning your deloads', text: <>Deload in weeks <b>{dl.join(' and ')}</b>: <b>90%</b> loads, {'1\u00a0fewer\u00a0set'}</> })
  return out
}

function firstLoadParts(p: Profile): { name: string; w: number; lo: number; hi: number } | null {
  for (const x of LIFTS) {
    if (!p.baselines[x]) continue
    for (const w of [0, 1]) {
      for (const s of weekPlan(p, w, undefined, []).filter((q) => q.day != null && q.kind === 'strength')) {
        const pe = s.exercises.find((e) => LIFT_FAMILY[x].includes(e.exId))
        const sg = pe ? suggest(p, [], pe, w) : null
        if (pe && sg?.weight) return { name: byId(pe.exId).name, w: sg.weight, lo: pe.repMin, hi: pe.repMax }
      }
    }
  }
  return null
}

const easeInOut = (q: number) => 0.5 - Math.cos(Math.PI * q) / 2

function Build({ leaving, p, onDone }: Common & { p: Profile; onDone: () => void }) {
  const lines = useMemo(() => buildLines(p), [p])
  const n = lines.length
  const T = 600 + 650 * n
  const ticks = lines.map((_, j) => 600 + 650 * (j + 1) - 150) // each line ticks as the bar passes its share
  const rm = reducedMotion()
  const [t, setT] = useState(rm ? T : 0)
  const done = useRef(onDone); done.current = onDone
  useEffect(() => {
    if (rm) { const h = window.setTimeout(() => done.current(), 1200); return () => clearTimeout(h) }
    let raf = 0, t0 = 0, fired = false
    const step = (now: number) => {
      if (!t0) t0 = now
      const e = now - t0
      setT(Math.min(T, e))
      if (e >= T + 400) { if (!fired) { fired = true; done.current() } return }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [T, rm])
  // The bar holds a moment at each line, then moves on: knots at every tick
  const knots = [0, ...ticks]
  let pct = 100
  for (let j = 0; j < knots.length - 1; j++) {
    if (t < knots[j + 1]) { pct = (100 * (j + easeInOut((t - knots[j]) / (knots[j + 1] - knots[j])))) / n; break }
  }
  const doneN = rm ? n : ticks.filter((x) => t >= x).length
  const title = doneN >= n ? 'Your plan is ready' : lines[doneN].title
  return (
    <main className={`obx-build ${leaving ? 'out' : ''}`}>
      <div className="grow" />
      <div className="obx-pct in" style={I(0)}><span className="num">{Math.round(pct)}</span><span className="u">%</span></div>
      <h2 className="obx-title in" style={I(1)} key={title}>{title}</h2>
      <div className="obx-lanes big in" style={I(2, { ['--k' as string]: pct / 100 })}><i /><i /><i /></div>
      <ul className="obx-checks">
        {lines.map((l, j) => (
          <li key={j} className={`in ${j < doneN ? 'done' : ''}`} style={I(3 + j)}>
            <span className="cc"><Icon n="check" s={13} w={3} /></span><span className="tx">{l.text}</span>
          </li>
        ))}
      </ul>
    </main>
  )
}

// ---------------------------------------------------------------- R. Reveal
function Reveal({ leaving, p, remind, setRemind, onGo }: Common & { p: Profile; remind: boolean; setRemind: (b: boolean) => void; onGo: (now: boolean) => void }) {
  const [view, setView] = useState<'week' | '12'>('week')
  const [msg, setMsg] = useState<string | null>(null)
  const weeks = useMemo(() => Array.from({ length: HORIZON }, (_, w) => weekPlan(p, w, undefined, [])), [p])
  const plan = weeks[0].filter((s) => s.day != null)
  const t = weekday(todayLocal())
  const todays = plan.find((s) => s.day === t)
  const first = todays ?? plan.find((s) => s.day! > t) ?? weeks[1].find((s) => s.day != null)
  const others = plan.filter((s) => s !== first)
  const fullWeek = weeks[1].filter((s) => s.day != null)
  // Sessions a week that train each region: full-body sessions count for both
  const per = (f: 'upper' | 'lower') => fullWeek.filter((s) => s.kind === 'strength' && (META[s.id].focus === f || META[s.id].focus === 'full')).length
  const legsN = per('lower'), upperN = per('upper')
  const wt = useMemo(() => weeklyTime(p), [p]) // final answers: run-walk or a beginner level shorten the Days figure
  const rDay = raceDay(p)
  const R = weeksToRace(p, 0) // the engine's race week (0-based), safe across clock changes
  useEffect(() => { haptic.win() }, [])
  const toggle = async () => {
    haptic.pick()
    if (remind) { setRemind(false); return }
    if (await askReminderPermission()) { setRemind(true); setMsg(null) }
    else setMsg('Notifications are blocked for Hybridman. Allow them in your phone settings, then try again.')
  }
  const goDay = (dd: number) => { haptic.tap(); document.getElementById(`obx-day-${dd}`)?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' }) }
  const name = p.name.trim()
  // The program in one name and one line, the same words Today and Plan use
  const prog = program(p, 0)
  const rl = p.race ? RACE_LABEL[p.race.kind] : null
  const away = p.race ? weeksAway(p.race.date) : 0
  const eyebrow = rl && !prog.name.includes(rl) ? `${prog.name} · ${away} week${away === 1 ? '' : 's'} to ${rl}` : prog.name.endsWith('week') ? prog.name : `${prog.name} · week 1 of ${BLOCK_LEN}`
  return (
    <>
      <main className={`obx-body obx-reveal ${leaving ? 'out' : ''}`}>
        <span className="obx-eyebrow in" style={I(0)}>{eyebrow}</span>
        <h2 className="obx-title in" style={I(1)}>
          {name ? <><em>{name}</em>, here’s your week</> : <>Here’s <em>your</em> week</>}
          <span className="sparks" aria-hidden="true">{Array.from({ length: 6 }, (_, j) => <i key={j} style={{ ['--a' as string]: `${j * 60 - 75}deg` }}><Icon n="spark" s={14} w={2} /></i>)}</span>
        </h2>
        <p className="obx-sub in" style={I(2)}>{prog.line}</p>
        <p className="obx-cap in" style={I(2)}>About {wt.label} a week: {plural(wt.n, 'session')} of {wt.min === wt.max ? wt.min : `${wt.min} to ${wt.max}`} min.</p>
        <div className="obx-rule in" style={I(2)}><i /><i /><i /></div>
        <div className="obx-seg in" style={I(3)} role="tablist">
          {(['week', '12'] as const).map((v) => <button key={v} role="tab" aria-selected={view === v} className={`obx-chip ${view === v ? 'on' : ''}`} onClick={() => { haptic.pick(); setView(v) }}>{v === 'week' ? 'This week' : '12 weeks'}</button>)}
        </div>
        {view === 'week' ? (
          <div className="obx-strip in" style={I(4)}>
            {DAY_SHORT.map((dn, dd) => {
              const s = plan.find((q) => q.day === dd)
              const before = p.firstDay != null && dd < p.firstDay
              const date = addDays(parseIso(p.startDate), dd).getDate()
              return (
                <button key={dd} className={`sd ${dd === t ? 'today' : ''} ${before ? 'past' : ''}`} onClick={() => s && goDay(dd)} disabled={!s} aria-label={`${DAY_LONG[dd]} ${date}${s ? `: ${s.title}` : ''}`} style={{ ['--j' as string]: dd }}>
                  <span className="w">{dn[0]}</span>
                  <span className="n num">{date}</span>
                  <span className={`c ${s ? s.kind : 'free'}`}>{s && <Icon n={s.kind === 'run' ? 'run' : 'dumbbell'} s={14} w={2} />}</span>
                </button>
              )
            })}
          </div>
        ) : (
          <div className="obx-grid in" style={I(4)}>
            <div className="gh" aria-hidden="true"><span />{DAY_SHORT.map((dn) => <span key={dn}>{dn[0]}</span>)}<span /></div>
            {weeks.map((ws, w) => {
              const dl = deloadWeek(p, w)
              const taper = R != null && (w === R || w === R - 1) // the engine cuts sets and run time in these 2 weeks
              return (
                <div key={w} className={`gr ${dl || taper ? 'dl' : ''}`} style={{ ['--j' as string]: w }} role="img"
                  aria-label={`Week ${w + 1}: ${ws.filter((q) => q.day != null && q.kind === 'strength').length} lifting${p.mode === 'hybrid' ? `, ${ws.filter((q) => q.day != null && q.kind === 'run').length} running` : ''}${taper ? ', taper' : dl ? ', deload' : ''}${R === w ? ', race week' : ''}`}>
                  <span className="wk num">{w + 1}</span>
                  {DAY_SHORT.map((_, dd) => {
                    const s = ws.find((q) => q.day === dd)
                    const race = R === w && rDay === dd
                    const before = w === 0 && p.firstDay != null && dd < p.firstDay
                    return <span key={dd} className={`gd ${race ? 'race' : s ? s.kind : 'free'} ${before ? 'past' : ''}`}>{race && <Icon n="trophy" s={12} w={2.2} />}</span>
                  })}
                  <span className="tag">{taper ? 'Taper' : dl ? 'Deload' : ''}</span>
                </div>
              )
            })}
            <p className="obx-cap">{p.mode === 'hybrid' ? 'White: lifting. Cyan: running.' : 'Each dot is a lifting session.'} {andList(Array.from({ length: HORIZON }, (_, w) => w).filter((w) => deloadWeek(p, w) || (R != null && (w === R || w === R - 1))).map((w) => w + 1))} are lighter.</p>
          </div>
        )}
        {first && <TodayCard s={first} p={p} today={first === todays} i={5} />}
        {others.length > 0 && (
          <div className="obx-list in" style={I(6)}>
            {others.map((s) => (
              <div key={s.key} id={`obx-day-${s.day}`} className="li">
                <span className="dd"><span className="w">{DAY_SHORT[s.day!]}</span><span className="num">{addDays(parseIso(p.startDate), s.day!).getDate()}</span></span>
                <span className={`k ${s.kind}`}><Icon n={s.kind === 'run' ? 'run' : 'dumbbell'} s={18} /></span>
                <span className="tt">{s.title}</span>
                <span className="mm">{s.durationMin} min</span>
              </div>
            ))}
          </div>
        )}
        <p className="obx-cap in" style={I(7)}>{plan.length < fullWeek.length ? `${plural(plan.length, 'session')} this week: your plan starts mid-week. From Monday: ${plural(fullWeek.length, 'session')} a week. ` : ''}{p.mode === 'hybrid' ? 'Lifting and running share one recovery budget.' : legsN === upperN ? `Legs and upper body each trained ${legsN} times a week.` : `Legs trained ${legsN} times a week, upper body ${upperN} times.`}</p>
        {/* Reminders are phone notifications: the web build has no way to send them (same rule as Profile) */}
        {native && (
          <>
            <button className="obx-remind in" style={I(8)} role="switch" aria-checked={remind} onClick={toggle}>
              <span className="txt"><span className="t">Remind me on training days</span><span className="s">8:00 on each session day. Change it in Profile.</span></span>
              <span className={`obx-switch ${remind ? 'on' : ''}`} />
            </button>
            {msg && <p className="obx-note warn">{msg}</p>}
          </>
        )}
      </main>
      <footer className="obx-foot">
        {todays ? (
          <>
            <button className="obx-btn" onClick={() => { haptic.hit(); onGo(true) }}>Start today’s {lc(todays.title)} <Icon n="play" s={14} /></button>
            <button className="obx-link" onClick={() => { haptic.tap(); onGo(false) }}>Later</button>
          </>
        ) : (
          <>
            <button className="obx-btn" onClick={() => { haptic.hit(); onGo(false) }}>Let’s go</button>
            {first?.day != null && <p className="obx-cap center">First session: {DAY_LONG[first.day]}, {lc(first.title)}.</p>}
          </>
        )}
      </footer>
    </>
  )
}

function TodayCard({ s, p, today, i }: { s: PlannedSession; p: Profile; today: boolean; i: number }) {
  const lines: string[] = []
  if (s.kind === 'strength') {
    for (const pe of s.exercises.slice(0, 3)) lines.push(liftLine(p, pe, s))
  } else if (s.run) {
    const pace = s.run.steps.find((q) => q.kind === 'run' && q.pace)?.pace
    lines.push([s.run.walk != null ? s.run.summary : s.run.type === 'intervals' ? s.run.summary : `${s.run.totalMin} min ${s.run.type === 'long' ? 'long' : 'easy'}`, `zone ${s.run.zone}`, pace ? `${fmtPace(pace)} /km` : 'by feel'].join(' · '))
  }
  return (
    <section id={s.day != null ? `obx-day-${s.day}` : undefined} className="obx-today in" style={I(i)}>
      <span className="obx-eyebrow">{today ? 'Today' : DAY_LONG[s.day!]} · {s.durationMin} min</span>
      <h3 className="tt">{s.title}</h3>
      <ul>{lines.map((l, j) => <li key={j}><span className={`k ${s.kind}`}><Icon n={s.kind === 'run' ? 'run' : 'dumbbell'} s={16} /></span>{l}</li>)}</ul>
      <p className="why">{s.why}</p>
    </section>
  )
}

function liftLine(p: Profile, pe: PlannedExercise, s: PlannedSession): string {
  const ex = byId(pe.exId)
  const sg = suggest(p, [], pe, s.week)
  const reps = ex.loadType === 'time' ? `${pe.repMin} to ${pe.repMax} s` : `${pe.repMin} to ${pe.repMax}`
  const load = ex.loadType !== 'weight' ? (ex.loadType === 'time' ? 'hold' : 'body weight') : sg.weight ? `${kgTxt(sg.weight)}\u00a0kg` : maxesToAsk(p, [], s).includes(pe.exId) ? 'asked before you start' : 'you\u00a0pick' // no-break space: the unit never wraps alone
  return `${ex.name} · ${pe.sets} × ${reps} · ${load}`
}
