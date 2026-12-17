// Onboarding v3 (v1.7). One question per screen, a title and nothing else, the answers fill the height. No numbers
// here: the numbers guide asks them after the reveal (screens/Guide.tsx), and the app opens it because needsSetup is
// true. Spec: v1.7 sections 1.4, 2, 2.1, 2.2, 3, 4. Design: v1.7 sections 4, 5, 7.8, 8. Styles: ./onboarding.css.
// v1.8: realistic weekly time ("3h45", warm-ups included), Male or Female only, cm or ft in and kg or lb (stored metric,
// Profile.units), the weight goal starts with Lose / Gain / Keep, App Store replaces "My gym", the reveal shows the next
// 7 days from today, and no step scrolls at 390x844 or 360x740 (an open competition card stands alone).
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { Icon, Mark, Qty, haptic, type IconName } from '../ui/kit'
import { Capacitor } from '@capacitor/core'
import { useBack } from '../back'
import { nudge, reducedMotion, useCountUp } from '../ui/fx'
import { DAY_LONG, DAY_SHORT, addDays, ageAt, dateOf, fmtDay, fmtDur, iso, parseIso, todayLocal, weekIndexOf, weekday, yearsAgo } from '../engine/dates'
import { cleanStart, META, sessionsFor, weekPlan } from '../engine/plan'
import { RACE_LABEL, RACE_TRAINS, runKindOf } from '../engine/coach'
import { EXERCISES, SETUP_EQUIPMENT, SETUP_LABEL, available, type EquipmentSetup } from '../data/exercises'
import { APP_STORE, SOURCE_LABEL, inferExperience, sourceAsk, loadProjection, sourceSave, weeklyTime, weeksAway, type LoadProjection, type SourcePick } from '../engine/onboarding'
import { anchorOf, TARGET_DEFAULT_WEEKS, makeTarget, targetKinds } from '../engine/target'
import type { AppState, BodyStats, CoachHistory, PlannedSession, Priority, Profile, RaceKind, TargetKind, TargetWeeks } from '../engine/types'
import { cmToIn, defaultUnits, inToCm, kgToLb, lbToKg, presetUnits, systemOf, withUnit, type AllUnits, type UnitDim } from '../engine/units'
import { UnitChip } from '../ui/UnitChip'
import { applyFuel, checkInPatch, healthStart, makeWeightPatch, startNutrition, type CheckInResult, type HealthPick } from '../engine/fuel'
import { ADULT_AGE, MODE_BAND, NEW_MEMBER_FEEDBACK, goalAllowed, goalEstimate, goalEstimateLine, meetLineOf, meetPreview, meetRace } from '../engine/nutrition'
import { HealthChoices, NutritionNote } from '../ui/HealthForm'
import { CheckInForm } from '../ui/CheckInForm'
import { DEFAULT_REMINDERS, askReminderPermission, native } from '../native'
import { devMode, newProfileStart, useStore } from '../store'
import { needsSetup } from '../engine/guide'
import './onboarding.css'
import { track, useScreen } from '../analytics'
import { stepOf } from '../engine/analytics'
import { DateWheel } from '../ui/DateWheel'

type Scr = 'welcome' | 'goal' | 'coach' | 'setup' | 'days' | 'race' | 'racedate' | 'racelead' | 'target' | 'graph'
  | 'sex' | 'age' | 'height' | 'weight' | 'goaldir' | 'goalkg' | 'health' | 'checkin' | 'source' | 'name' | 'build' | 'reveal'
type Goal = 'only' | 'sfirst' | 'balanced' | 'rfirst' | 'race'
type GoalDir = 'lose' | 'gain' | 'keep'
/** Every question in flow order: the progress bar counts a step that may still be asked (see `total`). */
const ORDER: Scr[] = ['goal', 'race', 'racedate', 'racelead', 'coach', 'setup', 'days', 'graph', 'sex', 'age', 'height', 'weight', 'goaldir', 'goalkg', 'health', 'checkin', 'source', 'name']
/** The most a gain goal can add: 20 kg (44 lb). */
const GAIN_MAX_KG = 20

// Hybrid racing trains like Balanced (founder Dec 16, 2026). The competition question always opens on its 4 tiles: the
// member picks the family herself (founder test, Dec 16)
const PRIORITY: Record<Exclude<Goal, 'only'>, Priority> = { sfirst: 'strength', balanced: 'balanced', rfirst: 'run', race: 'balanced' }
const GOAL_LABEL: Record<Goal, string> = { only: 'Strength only', sfirst: 'Strength first', balanced: 'Balanced', rfirst: 'Running first', race: 'Hybrid racing' }
/** The goal cards (founder Dec 16, 2026): an accent line, then what the plan does, from the engine's rules
 *  (2 sessions per muscle group a week, about a third less lifting while running leads, a 2-week taper before a race). */
const GOAL_CARDS: { k: Goal; icon: IconName; a?: string; s: string }[] = [
  { k: 'only', icon: 'dumbbell', s: 'Lifting only. Every muscle group trained twice a week.' },
  { k: 'sfirst', icon: 'lift', a: 'Cardio supported', s: 'Lifting leads and keeps progressing. Short runs add cardio.' },
  { k: 'balanced', icon: 'bolt', s: 'Strength and running progress together, each in its own sessions.' },
  { k: 'rfirst', icon: 'run', a: 'Strength supported', s: 'Running leads. About a third less lifting keeps your strength.' },
  { k: 'race', icon: 'flag', a: 'HYROX, ATHX, DEKA', s: 'Balanced training, then a race block and 2 lighter weeks before race day.' },
]
const PICK_MS = 440 // a tap is the answer: the next step comes 440 ms later
const OUT_MS = 160 // old content fades out
const LAND_MS = 450 // a new screen takes taps 450 ms after it lands (design-language.md section 9)

/** Entry order of an item: it slides in from the side she travels to, 36 ms after the one before. */
const I = (i: number, extra?: CSSProperties): CSSProperties => ({ ['--i' as string]: i, ...extra })
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
/** ["5", "10", "15"] -> "5, 10 and 15". */
const andJoin = (xs: (string | number)[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
/** Moves that fit a setup: the Setup answers' number. */
const movesFor = (x: EquipmentSetup) => EXERCISES.filter((e) => available(e, SETUP_EQUIPMENT[x])).length
const liftsAndRuns = (p: Profile) => { const ids = sessionsFor(p); const l = ids.filter((id) => META[id].kind === 'strength').length; return { l, r: ids.length - l } }

export default function Onboarding({ onDone }: { onDone: (startNow: boolean, p: Profile) => void }) {
  useScreen('onboarding')
  const { d } = useStore()
  const today = useMemo(() => todayLocal(), [])
  const startDate = useMemo(() => newProfileStart(), [])
  const [scr, setScr] = useState<Scr>('welcome')
  const [dir, setDir] = useState<1 | -1>(1)
  const [leaving, setLeaving] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  // The step id only, never its answer; the body steps are one 'body' step (engine/analytics.ts stepOf)
  const step = stepOf(scr)
  useEffect(() => { track('onboarding_step_viewed', { step }) }, [step])

  // Answers. Going back keeps every one.
  const [goal, setGoal] = useState<Goal | null>(null)
  const [coach, setCoach] = useState<CoachHistory | null>(null)
  const [setup, setSetup] = useState<EquipmentSetup | null>(null)
  const [days, setDays] = useState<number[]>([0, 1, 3, 5])
  const [raceFam, setRaceFam] = useState<RaceFam | null>(null) // the family picked on the competition question
  const [raceKind, setRaceKind] = useState<RaceKind | 'none' | null>(null)
  const [raceDate, setRaceDate] = useState('')
  const [raceKm, setRaceKm] = useState<number | null>(null) // a running race off the 4 distances ("Other")
  const [trail, setTrail] = useState(false)
  const [noDate, setNoDate] = useState(false) // "No date yet": Profile.plannedRace
  // Strength first with a race the plan trains for (founder, Dec 16, 2026): keep strength first (light race prep) or
  // let the race lead (balanced plan, lifting in maintenance during the race block)
  const [raceLead, setRaceLead] = useState<boolean | null>(null)
  const [tKind, setTKind] = useState<TargetKind | null>(null)
  const [tWeeks, setTWeeks] = useState<TargetWeeks | null>(null)
  const [sex, setSex] = useState<BodyStats['sex'] | null>(null)
  const [birth, setBirth] = useState('') // founder 2026-12-12: the birth date, so the age moves on its own
  const age = birth ? ageAt(birth, iso(today)) : null
  const [height, setHeight] = useState<number | null>(null)
  const [weight, setWeight] = useState<number | null>(null)
  const [goalDir, setGoalDir] = useState<GoalDir | null>(null) // Lose / Gain / Keep my weight: the dial follows for lose or gain
  const [goalKg, setGoalKg] = useState<number | null>(null) // the dial's goal, kept only with lose or gain
  const [makeWeight, setMakeWeight] = useState(false) // R15: the goal weight is a weight class for her dated meet
  const [dropT, setDropT] = useState<TargetKind | null>(null) // a target the weight goal pulled against: dropped, said on the dial
  // The units (v1.8 beta 11): Metric or Imperial (default from the phone's region) sets all 4 at once: height, body
  // weight, lifting loads, distance and pace. Then each one changes on its own where it is asked: the height dial (cm or
  // ft in), the weight dials (kg or lb), loads and runs under the weight dial. One never flips the others (a UK member
  // keeps ft in, kg and km). Display only: the numbers are stored in cm and kg. Saved as the app's units (Profile.units).
  const [units, setUnits] = useState<AllUnits>(() => defaultUnits())
  const unitChip = <K extends UnitDim>(dim: K) => <UnitChip dim={dim} value={units[dim]} onPick={(v) => setUnits((u) => withUnit(u, dim, v))} />
  const [health, setHealth] = useState<HealthPick>(null) // the health screen: null = nothing picked, [] = "None of these"
  const [checkIn, setCheckIn] = useState<CheckInResult | null>(null) // the under-fueling check-in, when the engine asks it
  const [source, setSource] = useState<SourcePick | null>(null)
  const [sourceText, setSourceText] = useState('')
  const [name, setName] = useState('')
  const [remind, setRemind] = useState(native) // coach messages on by default (founder): permission asked at the end

  const hybrid = goal != null && goal !== 'only'
  // The race date screen is asked only for a competition; before the answer it counts in the progress
  const noRace = raceFam == null || raceFam === 'none'
  // Under 18: no goal weight, no check-in (docs/nutrition.md R1). Before the age answer they count. The health screen is for
  // everyone (founder decision): a teen's protein target comes after it.
  const adult = age == null || age >= ADULT_AGE
  const ciBack = useRef<(() => boolean) | null>(null) // the check-in's own step back (CheckInForm stepBack)

  // ---------- The draft profile: the real engine runs on it at every step ----------
  const inferred = inferExperience(coach ?? 'self')
  const kind = raceKind && raceKind !== 'none' ? raceKind : null
  const goal_ = goalDir === 'lose' || goalDir === 'gain' ? goalKg : null // "Keep my weight": no goal weight
  const body: BodyStats | undefined = sex && age && height && weight ? { sex, age, birth, heightCm: height, weightKg: weight, ...(goal_ != null ? { goalKg: goal_ } : {}) } : undefined
  const draft: Profile = useMemo(() => withCleanStart({
    name: name.trim(), mode: hybrid ? 'hybrid' : 'strength', days: [...days].sort((a, b) => a - b), experience: inferred.experience,
    setup: setup ?? 'gym', fiveK: null, baselines: {}, startDate, firstDay: weekday(today), swaps: {},
    // Exactly one of: a dated competition, a competition with "No date yet", a target (only with no competition)
    race: kind && !noDate && raceDate ? { kind, date: raceDate, ...(raceKm && famOf(kind) === 'run' ? { km: raceKm } : {}), ...(trail && famOf(kind) === 'run' ? { trail: true as const } : {}) } : null,
    ...(kind && noDate ? { plannedRace: kind } : {}),
    ...(raceKind === 'none' && tKind && tWeeks ? { target: makeTarget(startDate, tKind, tWeeks, today) } : {}),
    ...(hybrid ? { priority: goal === 'sfirst' && raceLead && kind && RACE_TRAINS[kind] ? 'balanced' as const : PRIORITY[goal as Exclude<Goal, 'only'>] } : {}),
    ...(body ? { body } : {}),
    units,
  }), [units, name, hybrid, days, inferred.experience, setup, startDate, today, kind, noDate, raceDate, raceKind, tKind, tWeeks, raceKm, trail, goal, raceLead, body?.sex, body?.age, body?.birth, body?.heightCm, body?.weightKg, body?.goalKg]) // eslint-disable-line react-hooks/exhaustive-deps

  // Strength first with a dated race the plan trains for: its own question, after the date (founder, Dec 16, 2026)
  const leadAsk = goal === 'sfirst' && !!kind && RACE_TRAINS[kind] && !noDate && !!raceDate
  const questions: Scr[] = ['goal', 'race', ...(noRace ? [] : ['racedate' as Scr]), ...(leadAsk ? ['racelead' as Scr] : []), 'coach', 'setup', 'days', 'graph', // no target question: the goal already says it (founder test, Dec 16, 2026)
    'sex', 'age', 'height', 'weight',
    ...(adult ? ['goaldir', ...(goalDir !== 'keep' ? ['goalkg'] : [])] as Scr[] : []), 'health', 'source'] // no check-in here (founder Dec 16, 2026): a cut waits for it on Fuel
  const flow: Scr[] = ['welcome', ...questions, 'build'] // founder test, Dec 16, 2026: no week screen, the build leads to the numbers guide
  const qi = questions.indexOf(scr)
  // A stable denominator, so the bar never moves back while she answers: a step that may still be asked counts until the
  // screen that decides it is behind her (the age for both goal weight steps, "Keep my weight" for the dial, the health
  // answers for the check-in). Then a step that is not asked leaves the count and the bar jumps forward.
  const pos = ORDER.indexOf(scr)
  const pending = (decider: Scr) => pos >= 0 && pos <= ORDER.indexOf(decider)
  const total = questions.length
    + (!adult ? (pending('age') ? 2 : 0) : goalDir === 'keep' && pending('goaldir') ? 1 : 0)
    + (noRace && pending('race') ? 1 : 0) // the race date screen, until the competition answer
    + (goal === 'sfirst' && !leadAsk && pending('racedate') && (noRace ? pending('race') : true) ? 1 : 0) // the race question, until the date
  const k = qi < 0 ? (scr === 'welcome' ? 0 : 1) : (qi + 1) / total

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
    if (s === 'checkin' && ciBack.current?.()) return // the check-in steps back through its questions first
    haptic.tap()
    if (s === 'build' || s === 'reveal') { const f0 = flowRef.current; go(f0[f0.indexOf('build') - 1], -1); return }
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

  /** Signup v3: no baselines, no maxes, no run answers (the guide writes them). Body, health and check-in stay on the phone.
   *  The nutrition memory starts here (engine/fuel.ts startNutrition): the weight dated today, the goal started today
   *  (goalPatch, weightPatch), the health answer (healthPatch), then the check-in (checkInPatch) when its step was asked. */
  const finish = () => {
    const f = flowRef.current
    // Only the answers of steps she went through count: a step dropped by a later answer drops its answer too
    const flags = f.includes('health') && sex ? healthStart(health, sex) : null
    // No goal weight under 18 (R1), nor with an eating disorder or a pregnancy (section 3): the goal she typed is not kept
    const goalless = !adult || !!flags?.some((x) => x === 'eating-disorder' || x === 'pregnant')
    const p0: Profile = {
      ...draft,
      ...(draft.body && goalless ? { body: noGoal(draft.body) } : {}),
      signup: {
        v: 3, at: iso(today), coach: coach ?? 'self', ...sourceSave(source, sourceText),
        experienceFrom: inferred.from, weeklyMin: weeklyTime(draft).weeklyMin,
      },
    }
    const n0 = startNutrition(p0.body, flags, today)
    let s0: AppState = { version: 1, profile: p0, logs: [], weeks: {}, skipped: {}, ...(n0 ? { nutrition: n0 } : {}) }
    if (checkIn && f.includes('checkin')) s0 = applyFuel(s0, checkInPatch(s0, checkIn, today))
    // R15: "Make weight for my meet", only when the goal weight step was asked and a dated weigh-in meet is set
    if (makeWeight && f.includes('goalkg') && p0.body?.goalKg != null && meetRace(p0, iso(today))) s0 = applyFuel(s0, makeWeightPatch(true))
    const p = s0.profile!
    d({ t: 'profile', p, n: s0.nutrition })
    // The profile action resets the rest of the state (and records the sign-up visit): coach messages go after it
    if (remind) askReminderPermission().then((ok) => d({ t: 'set', patch: { reminders: { ...DEFAULT_REMINDERS, on: ok } } }))
    onDone(false, p)
  }

  const path = goal ?? 'none'
  const media = scr === 'build' ? (hybrid ? 'lunge' : 'row') : 'run' // welcome: run.mp4; build: lunge (hybrid) or row (strength)
  const head = scr !== 'welcome' && scr !== 'build' && scr !== 'reveal'
  const common = { leaving, dir }
  // Body screens: Continue lights up once the number is set (the first + or - lands on a typical value, or she types it)
  const dialNext = (v: number | null, f: () => void) => { if (v == null) { haptic.warn(); nudge(document.querySelector('.obx-dial .ctl')); return } cta(f)() }
  const dial = (v: number | null, f: () => void) => <button className={`obx-btn ${v != null ? '' : 'off'}`} aria-disabled={v == null} onClick={() => dialNext(v, f)}>Continue</button>

  let body_: ReactNode
  switch (scr) {
    case 'welcome': body_ = <Welcome {...common} onStart={cta(next)} />; break
    case 'goal': {
      // Dec 16 (founder): each card says what the plan does; no lift and run count before she has picked her days
      body_ = (
        <Frame {...common} title={<>What do you train <em>for</em>?</>}>
          <Answers picked={picked} value={goal} onPick={(g) => choose(g, () => {
            setGoal(g)
            // strength only: hybrid and running races leave the list (a strength meet or a physique show stays)
            if (g === 'only' && raceFam && !STRENGTH_FAMS.includes(raceFam)) { setRaceFam(null); setRaceKind(null); setRaceDate(''); setNoDate(false) }
            if (tKind && !targetKinds(g === 'only' ? 'strength' : 'hybrid').includes(tKind)) { setTKind(null); setTWeeks(null) }
          })} items={GOAL_CARDS.map((x) => ({ ...x, t: GOAL_LABEL[x.k] }))} />
        </Frame>
      )
      break
    }
    case 'coach': body_ = (
      <Frame {...common} title={<>Trained with a <em>coach</em> before?</>}>
        <Answers picked={picked} value={coach} onPick={(c) => choose(c, () => setCoach(c))} items={[
          { k: 'coach', icon: 'star', t: 'Personal coach' },
          { k: 'program', icon: 'plan', t: 'App or program' },
          { k: 'self', icon: 'dumbbell', t: 'My own training' },
          { k: 'new', icon: 'spark', t: 'Starting out', s: 'Or back after 6 months off' },
        ]} />
      </Frame>
    ); break
    case 'setup': body_ = (
      <Frame {...common} title={<>Where do you <em>train</em>?</>}>
        <Answers picked={picked} value={setup} onPick={(x) => choose(x, () => setSetup(x))}
          items={([['gym', 'gym'], ['home', 'home'], ['dumbbells', 'lift']] as [EquipmentSetup, IconName][]).map(([x, icon]) => ({ k: x, icon, t: SETUP_LABEL[x] }))} />
      </Frame>
    ); break
    case 'days': body_ = <DaysStep {...common} draft={draft} days={days} setDays={setDays} onNext={() => { if (!locked()) { haptic.hit(); next() } }} />; break
    case 'race': body_ = <RaceStep {...common} goal={goal!} fam={raceFam} picked={picked}
      onFam={(f) => choose(f, () => {
        setRaceFam(f); setNoDate(false); if (f !== 'run') { setRaceKm(null); setTrail(false) }
        if (f === 'none') { setRaceKind('none'); setRaceDate(''); return }
        const one = RACE_FAMS.find((x) => x.f === f)!.kind
        setRaceKind((kk) => one ?? (kk && kk !== 'none' && famOf(kk) === f ? kk : null)) // hybrid races and running: the chip picks the kind
      })} />; break
    case 'racedate': body_ = <RaceDateStep {...common} goal={goal!} fam={raceFam!} kind={raceKind} date={raceDate} today={today} startDate={startDate} picked={picked}
      km={raceKm} trail={trail} onTrail={(t) => { haptic.pick(); setTrail(t) }}
      onKm={(km) => { if (locked()) return; haptic.pick(); setRaceKm(km); if (km) setRaceKind(runKindOf(km)); setNoDate(false) }}
      onKind={(x) => { if (locked()) return; haptic.pick(); setRaceKind(x); setRaceKm(null); setNoDate(false) }}
      onDate={(v) => { setRaceDate(v); setNoDate(false) }}
      onNoDate={() => choose('nodate', () => { setNoDate(true); setRaceDate('') })}
      onChange={back} onNext={cta(next)} />; break
    case 'racelead': body_ = (
      <Frame {...common} title={<>How much does this race <em>matter</em>?</>}>
        <Answers picked={picked} value={raceLead == null ? null : raceLead ? 'goal' : 'finish'} onPick={(x) => choose(x, () => setRaceLead(x === 'goal'))} items={[
          { k: 'finish', icon: 'dumbbell', t: 'I want to finish it', s: 'Strength stays first' },
          { k: 'goal', icon: 'flag', t: "It's my main goal", s: 'Running leads until race day' },
        ]} />
      </Frame>
    ); break
    case 'target': body_ = <TargetStep {...common} p={draft} kind={tKind} weeks={tWeeks} today={today} startDate={startDate}
      onKind={(x) => { if (locked()) return; haptic.pick(); setTKind(x === 'none' ? null : x); setTWeeks(x === 'none' ? null : TARGET_DEFAULT_WEEKS); setDropT(null) }} onWeeks={(w) => { haptic.pick(); setTWeeks(w) }} onNext={cta(next)} />; break
    case 'graph': body_ = <GraphStep {...common} p={draft} today={today} onNext={cta(next)} />; break
    case 'sex': body_ = (
      <Frame {...common} title={<>Your <em>sex</em>?</>}>
        <Answers picked={picked} value={sex} onPick={(x) => choose(x, () => setSex(x))} items={[
          { k: 'male', icon: 'male', t: 'Male' },
          { k: 'female', icon: 'female', t: 'Female' },
        ]} />
        <p className="obx-hint in" style={I(7)}><Icon n="lock" s={14} />Sets your daily calories and protein. Stays on this phone.</p>
      </Frame>
    ); break
    case 'age': body_ = (
      <Frame {...common} title={<>Your <em>birthday</em>?</>} foot={dial(age != null && age >= 16 && age <= 80 ? age : null, next)}>
        <div className="obx-birth in" style={I(2)}>
          <label className="obx-date">
            <Icon n="calendar" s={20} />
            <input type="date" aria-label="Birth date" value={birth} min={yearsAgo(80, iso(today))} max={yearsAgo(16, iso(today))} onChange={(e) => setBirth(e.target.value)} />
          </label>
          <DateWheel value={birth} min={yearsAgo(80, iso(today))} max={yearsAgo(16, iso(today))} anchor={yearsAgo(30, iso(today))} onChange={setBirth} />
          <p className="obx-age" aria-live="polite">{age != null ? (age < 16 || age > 80 ? 'Hybridman is for 16 to 80.' : `${age} years`) : 'Your age updates on its own.'}</p>
        </div>
      </Frame>
    ); break
    case 'height': {
      // cm or feet and inches: the dial counts in the chosen unit, the profile keeps whole cm
      const ft = units.height === 'ftin'
      const anchorCm = sex === 'female' ? 165 : sex === 'both' ? 171 : 178
      body_ = (
        <Frame {...common} title={<>How <em>tall</em> are you?</>} foot={dial(height, next)}>
          <Dial key={units.height} value={height == null ? null : ft ? cmToIn(height) : height} set={(v) => setHeight(ft ? inToCm(v) : v)}
            min={ft ? 51 : 130} max={ft ? 87 : 220} step={1} anchor={ft ? cmToIn(anchorCm) : anchorCm} unit={ft ? 'in' : 'cm'} label="Height" ftin={ft}
            top={<SystemSwitch units={units} set={setUnits} />} unitPick={unitChip('height')}
            onEnter={() => dialNext(height, next)} />
        </Frame>
      )
      break
    }
    case 'weight': {
      const lb = units.weight === 'lb'
      const anchorKg = sex === 'female' ? 65 : sex === 'both' ? 72 : 80
      body_ = (
        <Frame {...common} title={<>What do you <em>weigh</em>?</>} foot={dial(weight, next)}>
          <Dial key={units.weight} value={weight == null ? null : lb ? kgToLb(weight) : weight} set={(v) => { setWeight(lb ? lbToKg(v) : v); setGoalKg(null) }}
            min={lb ? 77 : 35} max={lb ? 551 : 250} step={lb ? 1 : 0.5} anchor={lb ? kgToLb(anchorKg) : anchorKg} unit={lb ? 'lb' : 'kg'} label="Weight" decimals={!lb}
            // The 2 other units sit on top of this dial: lifting loads, and runs for a hybrid plan. No Metric | Imperial here: the
            // height step has it, and a preset tapped here would undo the ft in she just chose there.
            top={<div className="obx-more"><span>Lifting in {unitChip('load')}</span>{hybrid && <span>Runs in {unitChip('distance')}</span>}</div>}
            unitPick={unitChip('weight')}
            onEnter={() => dialNext(weight, next)} />
        </Frame>
      )
      break
    }
    case 'goaldir': {
      // First the direction. "Keep my weight" fuels the training with no goal weight; lose or gain opens the dial.
      // A "Lose fat" target suggests Lose weight, "Build muscle" Gain weight. The other way drops the target (said on the dial).
      const tK = raceKind === 'none' ? tKind : null
      const hint: GoalDir | null = tK === 'fat' ? 'lose' : tK === 'muscle' ? 'gain' : null
      body_ = (
      <Frame {...common} title={<>Your body <em>goal</em>?</>}>
        <Answers picked={picked} value={goalDir ?? hint} onPick={(x) => choose(x, () => {
          if (x !== goalDir) setGoalKg(null)
          setGoalDir(x)
          if ((tK === 'fat' && x === 'gain') || (tK === 'muscle' && x === 'lose')) { setDropT(tK); setTKind(null); setTWeeks(null) } else setDropT(null)
        })} items={[
          { k: 'lose', icon: 'flame', t: 'Lose fat' },
          { k: 'gain', icon: 'fist', t: 'Build muscle' },
          { k: 'keep', icon: 'scale', t: 'Maintain my weight' },
        ]} />
      </Frame>
      )
      break
    }
    case 'goalkg': {
      const w = weight ?? 80
      const gain = goalDir === 'gain'
      const lb = units.weight === 'lb'
      // The dial moves one way only: under today's weight to lose, over it (20 kg at most) to gain, starting outside the 2%
      // band where the plan eats at maintenance (nutrition.ts MODE_BAND). First value: 5% away. A goal kept from before
      // counts only on the chosen side and in range (a changed weight resets it).
      const wLb = kgToLb(w)
      const lo = lb ? (gain ? Math.ceil(wLb * (1 + MODE_BAND)) + 1 : 77) : (gain ? Math.ceil(w * (1 + MODE_BAND) * 2) / 2 + 0.5 : 35)
      const hi = lb ? (gain ? wLb + kgToLb(GAIN_MAX_KG) : Math.floor(wLb * (1 - MODE_BAND)) - 1) : (gain ? Math.min(250, w + GAIN_MAX_KG) : Math.floor(w * (1 - MODE_BAND) * 2) / 2 - 0.5)
      const inRange = (x: number) => { const v = lb ? kgToLb(x) : x; return v >= lo && v <= hi }
      const g0 = Math.round(w * (gain ? 1.05 : 0.95) * 2) / 2
      const g = goalKg != null && (gain ? goalKg > w : goalKg < w) && inRange(goalKg) ? goalKg : lb ? lbToKg(Math.min(hi, Math.max(lo, kgToLb(g0)))) : Math.min(hi, Math.max(lo, g0))
      const diffKg = +(g - w).toFixed(1)
      // A goal under the BMI floor (20, or 22 from 70) is refused: one line, Continue off. No minimum is ever offered.
      const refused = !!(sex && age && height && weight) && goalAllowed({ sex, age, heightCm: height, weightKg: weight }, g) === 'too-low'
      const save = () => { if (refused) { haptic.warn(); nudge(document.querySelector('.obx-dial .ctl')); return } cta(() => { setGoalKg(g); next() })() }
      const amount = lb ? `${Math.abs(kgToLb(g) - wLb)} lb` : `${Math.abs(diffKg)} kg`
      // The pace a new member really gets (Dec 17, 2026): a cut stays at 250 kcal until her weigh-ins cover 3 weeks, then
      // the full pace; a gain at her level's pace. "About 22 weeks: 0.2 kg a week for 3 weeks, then 0.4 kg."
      const est = goalEstimate(draft, w, g, iso(today), NEW_MEMBER_FEEDBACK)
      // R15: a dated powerlifting or streetlifting meet offers one switch, "Make weight for my meet". On: the help line says
      // whether a safe pace reaches the class weight by then (a week before the meet), or names a heavier class or a later meet
      const meetR = meetRace(draft, iso(today))
      const meetOn = !!meetR && makeWeight
      const mp = meetOn && !refused ? meetPreview(draft, w, g, iso(today)) : null
      body_ = (
        <Frame {...common} title={<>Your goal <em>weight</em>?</>}
          foot={<button className={`obx-btn ${refused ? 'off' : ''}`} aria-disabled={refused} onClick={save}>Continue</button>}>
          <Dial key={`${goalDir}-${units.weight}`} value={lb ? kgToLb(g) : g} set={(v) => setGoalKg(lb ? lbToKg(v) : v)}
            min={lo} max={hi}
            step={lb ? 1 : 0.5} anchor={lb ? kgToLb(g) : g} unit={lb ? 'lb' : 'kg'} label="Goal weight" decimals={!lb}
            unitPick={unitChip('weight')}
            onEnter={save}
            help={mp ? meetLineOf(draft, mp) : `${amount} to ${gain ? 'gain' : 'lose'}. ${est ? goalEstimateLine(draft, est, NEW_MEMBER_FEEDBACK) : ''}`.trim()} />
          {meetR && (
            <button className={`obx-meet in ${meetOn ? 'on' : ''}`} style={I(2)} role="switch" aria-checked={meetOn} onClick={() => { haptic.pick(); setMakeWeight(!makeWeight) }}>
              <span className="ico"><Icon n="trophy" s={18} /></span>
              <span className="t">Make weight for my meet<span className="s">{fmtDay(meetR.date)}</span></span>
              <span className={`toggle ${meetOn ? 'on' : ''}`} />
            </button>
          )}
          {refused && <p className="obx-note warn obx-refused" role="status">That goal is below the range we support for your height.</p>}
          {!refused && dropT && <p className="obx-note obx-refused" role="status">Your {TARGET_ROW[dropT]} target is off: it pulls the other way.</p>}
        </Frame>
      )
      break
    }
    case 'health': {
      // Everyone, right after the goal weight (adults) or the weight (under 18). Multi-select, nothing pre-selected, "None of
      // these" exclusive (HealthChoices). The disclaimer sits in the foot over Continue, so it shows on the smallest phones.
      const pick = sex ? healthStart(health, sex) : health
      const cont = () => { if (pick == null) { haptic.warn(); nudge(document.querySelector('.obx-nu .answer-list')); return } cta(next)() }
      body_ = (
        <Frame {...common} className="obx-hs" title={<>Any of <em>these</em>?</>}
          foot={<><NutritionNote privacy /><button className={`obx-btn ${pick != null ? '' : 'off'}`} aria-disabled={pick == null} onClick={cont}>Continue</button></>}>
          <div className="nu obx-nu fill">
            <HealthChoices sex={sex ?? 'both'} value={pick} onChange={setHealth} fill />
          </div>
        </Frame>
      )
      break
    }
    case 'checkin': body_ = (
      // Only when her answers give a cut the engine allows: the under-fueling questions. The weight is the one she gave 3
      // screens before (askKg false). The top back circle steps back through the questions (stepBack).
      // A yes keeps her at maintenance (engine R14): nothing after this step mentions a cut.
      <Frame {...common} className="obx-ci" title={<>Quick <em>check-in</em></>}>
        <CheckInForm sex={sex ?? 'both'} kg={weight} layout="screen" title={null} cta="Continue" askKg={false} backLink={false} stepBack={ciBack}
          onDone={(r) => { setCheckIn(r); next() }} />
      </Frame>
    ); break
    case 'source': body_ = <SourceStep {...common} source={source} text={sourceText} setText={setSourceText} picked={picked}
      onPick={(x) => choose(x, () => setSource(x), x !== 'other')} onNext={cta(next)} onSkip={() => { if (locked()) return; haptic.tap(); setSource(null); setSourceText(''); next() }} />; break
    case 'name': body_ = (
      <Frame {...common} title={<>Your first <em>name</em>?</>}
        foot={<><button className="obx-btn" onClick={cta(next)}>Build my plan</button><button className="obx-link" onClick={() => { if (locked()) return; haptic.tap(); setName(''); next() }}>Skip</button></>}>
        <input className="obx-input in" style={I(1)} placeholder="First name" aria-label="First name" value={name} maxLength={24} autoComplete="given-name" autoCapitalize="words" enterKeyHint="go"
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { (e.target as HTMLInputElement).blur(); cta(next)() } }} />
        <Hello name={name.trim()} />
      </Frame>
    ); break
    case 'build': body_ = <Build {...common} p={draft} goal={goal ?? 'balanced'} today={today} onDone={() => { if (!leaving) finish() }} />; break
    case 'reveal': body_ = <Reveal {...common} p={draft} remind={remind} setRemind={setRemind} onGo={finish} />; break
  }

  return (
    <div className={`obx path-${path}`} data-scr={scr}>
      <Backdrop k={k} path={path} scr={scr} />
      <VideoLayer name={media} on={scr === 'welcome' || scr === 'build'} dim={scr === 'build'} />
      {head && <Header k={k} fwd={dir > 0} scr={scr} onBack={back} />}
      {/* The body steps record as an empty box in session replay (docs/analytics.md) */}
      {step === 'body' ? <div className="ph-no-capture" style={{ display: 'contents' }}>{body_}</div> : body_}
    </div>
  )
}

/** The body numbers without a goal weight. */
const noGoal = ({ goalKg: _g, ...rest }: BodyStats): BodyStats => rest

// ---------------------------------------------------------------- frame pieces
interface Common { leaving: boolean; dir: 1 | -1 }

/** A question screen: the title, the answers right under it (free height below), the button at the bottom. No eyebrow. */
function Frame({ leaving, dir, title, children, foot, className = '' }: Common & { title: ReactNode; children: ReactNode; foot?: ReactNode; className?: string }) {
  return (
    <>
      <main className={`obx-body ${dir < 0 ? 'back' : ''} ${leaving ? 'out' : ''} ${className}`}>
        <h2 className="obx-title in" style={I(0)}>{title}</h2>
        {children}
      </main>
      <footer className={`obx-foot ${foot ? '' : 'empty'}`}>{foot}</footer>
    </>
  )
}

/** Single-pick answer cards (the Competition step's card style). b5: they start right under the title at a comfortable
 *  height and shrink on a short phone; the free height sits below them. 3 answers or fewer: taller cards, a bigger icon. */
function Answers<T extends string>({ items, value, picked, onPick }: { items: { k: T; icon: IconName; t: string; a?: string; s?: string }[]; value: T | null; picked: string | null; onPick: (k: T) => void }) {
  const big = items.length <= 3
  return (
    <div className={`obx-cards fill ${big ? 'big' : ''} ${picked ? 'is-picked' : ''}`}>
      {items.map((x, n) => (
        <div key={x.k} className={`obx-card in ${value === x.k ? 'on' : ''} ${picked === x.k ? 'picked' : ''}`} style={I(2 + n)}>
          <button className="hd" aria-pressed={value === x.k} onClick={() => onPick(x.k)}>
            <span className="ico"><Icon n={x.icon} s={big ? 30 : 22} /></span>
            <span className="t">{x.t}{x.a && <span className="a">{x.a}</span>}{x.s && <span className="s">{x.s}</span>}</span>
            <span className="tick"><Icon n="check" s={14} /></span>
          </button>
        </div>
      ))}
    </div>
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
/** Two sentences and one button over Diogo's run clip: "You can be more than an athlete. Become a Hybridman." */
function Welcome({ leaving, dir, onStart }: Common & { onStart: () => void }) {
  return (
    <main className={`obx-welcome ${dir < 0 ? 'back' : ''} ${leaving ? 'out' : ''}`}>
      <div className="obx-brand in" style={I(0)}><Mark s={28} /></div>
      <div className="grow" />
      <h1 className="w-title" aria-label="You can be more than an athlete. Become a Hybridman.">
        <span className="w-lead in" style={I(1)} aria-hidden="true">You can be <em>more</em><br />than an athlete.</span>
        <span className="w-hero in" style={I(2)} aria-hidden="true">Become a<br /><span className="h">Hybrid</span>man</span>
      </h1>
      <button className="obx-btn shine in" style={I(3)} onClick={onStart}>Build my plan</button>
    </main>
  )
}

// ---------------------------------------------------------------- Days
/** b5 (founder: the 2 big squares read odd): 7 day circles, then one tile with a row per training day (its session and
 *  time, a regular build week), its foot the week's total. The tile sits under the circles; free space stays below. */
function DaysStep({ leaving, dir, draft, days, setDays, onNext }: Common & { draft: Profile; days: number[]; setDays: (d: number[]) => void; onNext: () => void }) {
  const [maxHit, setMaxHit] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const msg = useRef<HTMLDivElement>(null)
  const ok = days.length >= 2
  // Week 1 is a full build week (week 0 can start mid-week). The foot and the split add up the rows shown, to the minute.
  const week = useMemo(() => (ok ? weekPlan({ ...draft, firstDay: null }, 1, undefined, []).filter((s) => s.day != null).sort((a, b) => a.day! - b.day!) : []), [draft, ok])
  const toggle = (x: number) => {
    if (days.includes(x)) { setDays(days.filter((y) => y !== x)); setMaxHit(false); haptic.pick(); return }
    if (days.length >= 6) { setMaxHit(true); haptic.warn(); nudge(box.current); return }
    setDays([...days, x]); haptic.pick()
  }
  const cont = () => { if (!ok) { haptic.warn(); nudge(msg.current); return } onNext() }
  const mins = (k?: 'strength' | 'run') => week.filter((s) => !k || s.kind === k).reduce((a, s) => a + Math.round(s.durationMin), 0)
  const lift = mins('strength'), run = mins('run')
  return (
    <Frame leaving={leaving} dir={dir} className="obx-daysx" title={<>Which <em>days</em> can you train?</>}
      foot={<button className={`obx-btn ${ok ? '' : 'off'}`} aria-disabled={!ok} onClick={cont}>Continue</button>}>
      <div ref={box} className="obx-days in" style={I(1)}>
        {DAY_SHORT.map((dn, x) => {
          const on = days.includes(x)
          return (
            <button key={x} className={`obx-day ${on ? 'on' : ''}`} aria-pressed={on} aria-label={DAY_LONG[x]} onClick={() => toggle(x)}>
              <span className="dc">{dn}</span>
            </button>
          )
        })}
      </div>
      {maxHit && days.length >= 6 && <p className="obx-note warn">6 days is the max. 1 full rest day keeps you progressing.</p>}
      {ok && week.length ? (
        // The real time to set aside: warm-up, warm-up sets, work, rest, changeovers and cool-down (plan.ts strengthMinutes)
        <div className="tile obx-wk in" style={I(2)}>
          <ul className="rows">
            {week.map((s) => (
              <li key={s.id} className={`row ${s.kind}`}>
                <span className="dn">{DAY_SHORT[s.day!]}</span>
                <span className="k"><Icon n={s.kind === 'run' ? 'run' : 'dumbbell'} s={16} /></span>
                <span className="t">{META[s.id].title}</span>
                <Qty v={s.durationMin < 60 ? Math.round(s.durationMin) : fmtDur(s.durationMin)} u={s.durationMin < 60 ? 'min' : undefined} size="s" />
              </li>
            ))}
          </ul>
          <div className="ft">
            <span className="tot"><Qty v={fmtDur(lift + run)} size="m" /><span className="w">a week</span></span>
            <span className="sub">Warm-ups included</span>
          </div>
        </div>
      ) : (
        <div ref={msg} className="tile obx-wk empty in" style={I(2)}><Icon n="calendar" s={20} /><span className="tile-title">Pick 2 days or more.</span></div>
      )}
      {ok && lift > 0 && run > 0 && <p className="obx-split in" style={I(3)}>Lifting <b>{fmtDur(lift)}</b> · Running <b>{fmtDur(run)}</b></p>}
    </Frame>
  )
}

// ---------------------------------------------------------------- Competition
// Two screens (founder test, Dec 16, 2026): the 4 photo tiles (a tap is the answer), then, for a competition, its own full
// screen: the kind chips (HYROX, ATHX, DEKA, running) and the date. "No competition for now" goes straight on (the target
// question). The event saves on every plan; only RACE_TRAINS kinds shape the training (race block, taper, race week).
// "No date yet" saves plannedRace.
type RaceFam = 'hybrid' | 'run' | 'powerlifting' | 'streetlifting' | 'physique' | 'none'
/** img: Diogo's poster on the photo tiles. The 4 families of Hybridman's positioning (founder Dec 16, 2026): strength
 *  meets leave the question (a meet set before stays on the profile, Profile can still set one). */
const RACE_FAMS: { f: RaceFam; icon: IconName; t: string; s?: string; kind?: RaceKind; kinds?: [RaceKind, string][]; img?: string }[] = [
  { f: 'physique', icon: 'physique', t: 'Physique show', s: 'Bodybuilding and physique shows', kind: 'physique', img: '/media/ex/lateral-raise.jpg' },
  { f: 'run', icon: 'run', t: 'Running race', s: '5K, 10K, half marathon, marathon', img: '/media/run.jpg', kinds: [['5k', '5K'], ['10k', '10K'], ['half', 'Half'], ['marathon', 'Marathon']] },
  { f: 'hybrid', icon: 'flag', t: 'Hybrid race', s: 'HYROX, ATHX and DEKA', img: '/media/lunge.jpg', kinds: [['hyrox', 'HYROX'], ['athx', 'ATHX'], ['deka-fit', 'DEKA FIT'], ['deka-mile', 'DEKA MILE'], ['deka-strong', 'DEKA STRONG']] },
  { f: 'none', icon: 'skip', t: 'No competition for now', s: 'Train for your own goals' },
]
/** What a strength-only member sees: no hybrid or running races. */
const STRENGTH_FAMS: RaceFam[] = ['powerlifting', 'streetlifting', 'physique', 'none']
const famOf = (k: RaceKind): RaceFam => RACE_FAMS.find((x) => x.kind === k || x.kinds?.some(([y]) => y === k))?.f ?? 'none'

function RaceStep({ leaving, dir, goal, fam, picked, onFam }: Common & {
  goal: Goal; fam: RaceFam | null; picked: string | null; onFam: (f: RaceFam) => void
}) {
  const all = RACE_FAMS.filter((x) => goal !== 'only' || STRENGTH_FAMS.includes(x.f))
  const tiles = all.length <= 4 // 2 columns of photo tiles (STNDR's program cards) fill the screen; more answers stay rows
  return (
    <Frame leaving={leaving} dir={dir} title={<>Any <em>competition</em> coming up?</>}>
      <div className={`obx-cards ${tiles ? 'tiles' : 'fill'} ${picked ? 'is-picked' : ''}`}>
        {all.map(({ f, icon, t, s, img }, n) => {
          const on = fam === f
          const ph = tiles && !!img
          return (
            <div key={f} className={`obx-card in ${on ? 'on' : ''} ${picked === f ? 'picked' : ''} ${ph ? 'ph' : ''}`}
              style={I(2 + n, ph ? { ['--img' as string]: `url(${img})` } : undefined)}>
              <button className="hd" aria-pressed={on} onClick={() => onFam(f)}>
                <span className="ico"><Icon n={icon} s={22} /></span>
                <span className="t">{t}{s && <span className="s">{s}</span>}</span>
                <span className="tick"><Icon n="check" s={14} /></span>
              </button>
            </div>
          )
        })}
      </div>
    </Frame>
  )
}

/** The competition's own screen: its photo, which race (the chips), the date, then the plan's answer under it. */
function RaceDateStep({ leaving, dir, goal, fam, kind, date, today, startDate, picked, km, trail, onTrail, onKm, onKind, onDate, onNoDate, onChange, onNext }: Common & {
  goal: Goal; fam: RaceFam; kind: RaceKind | 'none' | null; date: string; today: Date; startDate: string; picked: string | null
  km: number | null; trail: boolean; onTrail: (t: boolean) => void; onKm: (km: number | null) => void
  onKind: (k: RaceKind) => void; onDate: (s: string) => void; onNoDate: () => void; onChange: () => void; onNext: () => void
}) {
  const F = RACE_FAMS.find((x) => x.f === fam) ?? RACE_FAMS[0]
  const min = iso(addDays(today, 1)), max = iso(addDays(today, 365))
  const k = kind && kind !== 'none' && famOf(kind) === fam ? kind : null
  const okDate = !!date && date >= min && date <= max
  const valid = !!k && okDate
  const chipsRef = useRef<HTMLDivElement>(null)
  const dateRef = useRef<HTMLLabelElement>(null)
  const dAway = okDate ? Math.round((parseIso(date).getTime() - parseIso(iso(today)).getTime()) / 864e5) : 0 // in days, as on Today
  // N = the plan week of the event (week 1 = this week); the plan lightens weeks N - 1 and N for a race it trains for
  const N = okDate ? weekIndexOf(startDate, parseIso(date)) + 1 : 0
  const taper = !!k && goal !== 'only' && RACE_TRAINS[k]
  const blocked = () => { haptic.warn(); nudge(!k ? chipsRef.current : dateRef.current) }
  const word = fam === 'physique' ? 'show' : 'race'
  const run = fam === 'run'
  return (
    <Frame leaving={leaving} dir={dir} className="obx-rd" title={<>When is your <em>{word}</em>?</>}
      foot={<button className={`obx-btn ${valid ? '' : 'off'}`} aria-disabled={!valid} onClick={() => (valid ? onNext() : blocked())}>Continue</button>}>
      <div className="obx-rd-hero in" style={I(1, F.img ? { ['--img' as string]: `url(${F.img})` } : undefined)}>
        <span className="ico"><Icon n={F.icon} s={22} /></span>
        <span className="t">{F.t}</span>
        <button className="chg" onClick={onChange}>Change</button>
      </div>
      {F.kinds && (
        <section className="obx-rd-sec in" style={I(2)}>
          <span className="lbl">Which {word}?</span>
          <div ref={chipsRef} className="obx-chips one">
            {F.kinds.map(([x, l]) => <button key={x} className={`obx-chip ${k === x && !km ? 'on' : ''}`} aria-pressed={k === x && !km} onClick={() => onKind(x)}>{l}</button>)}
            {run && <button className={`obx-chip ${km ? 'on' : ''}`} aria-pressed={!!km} onClick={() => onKm(km ?? 15)}>Other</button>}
          </div>
          {/* Running: road or trail, and the distance for "Other" (it trains as the nearest of the 4, coach.ts runKindOf) */}
          {run && (
            <div className="obx-rd-run">
              <div className="obx-seg" role="group" aria-label="Road or trail">
                <button className={trail ? '' : 'on'} aria-pressed={!trail} onClick={() => onTrail(false)}>Road</button>
                <button className={trail ? 'on' : ''} aria-pressed={trail} onClick={() => onTrail(true)}>Trail</button>
              </div>
              {km != null && (
                <div className="obx-rd-km" role="group" aria-label="Distance">
                  <button aria-label="Shorter" onClick={() => onKm(Math.max(3, km - 1))}><Icon n="minus" s={16} /></button>
                  <span><b>{km}</b> km</span>
                  <button aria-label="Longer" onClick={() => onKm(Math.min(100, km + 1))}><Icon n="plus" s={16} /></button>
                </div>
              )}
            </div>
          )}
        </section>
      )}
      <section className="obx-rd-sec in" style={I(3)}>
        <label ref={dateRef} className="obx-rd-date">
          <span className="lbl">{word === 'show' ? 'Show day' : 'Race day'}</span>
          <input type="date" min={min} max={max} value={date} aria-label={`${k ? RACE_LABEL[k] : F.t} date`} onChange={(e) => {
            const v = e.target.value
            if (v && (v < min || v > max)) { haptic.warn(); nudge(dateRef.current) }
            onDate(v)
          }} />
        </label>
        {date && !okDate && <p className="obx-note warn">Pick a date between tomorrow and {fmtDay(max)}.</p>}
        {okDate && <p className="obx-note"><b>{dAway === 1 ? 'Tomorrow.' : `${dAway} days away.`}</b>{taper ? (N <= 2 ? ' Your plan starts with the 2 lighter weeks.' : ` From ${fmtDay(dateOf(startDate, N - 2, 0))}, 2 lighter weeks.`) : ' Your training stays the same.'}</p>}
        <DateWheel value={date} min={min} max={max} anchor={iso(addDays(today, 84))} rows={3} onChange={onDate} />
      </section>
      <button className={`obx-textlink in ${picked === 'nodate' ? 'on' : ''}`} style={I(4)} onClick={() => (k ? onNoDate() : blocked())}>No date yet</button>
    </Frame>
  )
}

// ---------------------------------------------------------------- Target (no competition)
/** The sign-up week never forces the same muscle group 2 days in a row (plan.ts cleanStart, founder Dec 13, 2026). */
const withCleanStart = (p: Profile): Profile => ({ ...p, ...cleanStart(p) })
const TARGET_ICON: Record<TargetKind | 'none', IconName> = { none: 'spark', heavier: 'lift', faster: 'bolt', longer: 'run', muscle: 'fist', fat: 'flame', consistent: 'calendar' }
const TARGET_ROW: Record<TargetKind | 'none', string> = { none: 'Become a hybrid athlete', heavier: 'Lift heavier', faster: 'Run faster (5K)', longer: 'Run longer', muscle: 'Build muscle', fat: 'Lose fat', consistent: 'Stay consistent' }

function TargetStep({ leaving, dir, p, kind, weeks, onKind, onNext }: Common & {
  p: Profile; kind: TargetKind | null; weeks: TargetWeeks | null; today: Date; startDate: string
  onKind: (k: TargetKind | 'none') => void; onWeeks: (w: TargetWeeks) => void; onNext: () => void
}) {
  // Hybrid: "Become a hybrid athlete" comes first and is picked by default: no precise target (founder, Dec 13, 2026)
  const hybrid = p.mode === 'hybrid'
  const kinds: (TargetKind | 'none')[] = hybrid ? ['none', ...targetKinds(p.mode)] : targetKinds(p.mode)
  const sel = kind ?? (hybrid ? 'none' : null)
  const valid = sel === 'none' || (!!kind && !!weeks)
  const cont = () => { if (valid) onNext() }
  return (
    <Frame leaving={leaving} dir={dir} title={<>What’s your <em>target</em>?</>}
      foot={sel ? <button className={`obx-btn ${valid ? '' : 'off'}`} aria-disabled={!valid} onClick={cont}>Continue</button> : null}>
      <div className="obx-cards fill">
        {kinds.map((x, n) => {
          const on = sel === x
          return (
            <div key={x} className={`obx-card in ${on ? 'on' : ''}`} style={I(2 + n)}>
              <button className="hd" aria-pressed={on} onClick={() => onKind(x)}>
                <span className="ico"><Icon n={TARGET_ICON[x]} s={22} /></span>
                <span className="t">{TARGET_ROW[x]}</span>
                <span className="tick"><Icon n="check" s={14} /></span>
              </button>
            </div>
          )
        })}
      </div>
    </Frame>
  )
}

// ---------------------------------------------------------------- Graph: the plan itself, no estimate
function GraphStep({ leaving, dir, p, today, onNext }: Common & { p: Profile; today: Date; onNext: () => void }) {
  const lp = useMemo(() => loadProjection(p, [], today), [p, today])
  const a = lp.anchor
  const head = a ? (a.kind === 'target' ? a.label : `${a.label} · ${fmtDay(a.date)}`) : p.plannedRace ? `${RACE_LABEL[p.plannedRace]} · No date yet` : null
  return (
    <Frame leaving={leaving} dir={dir} className="obx-graph" title={<>Your <em>next</em> {lp.horizon} weeks</>}
      foot={<button className="obx-btn" onClick={onNext}>Continue</button>}>
      <LoadChart lp={lp} hybrid={p.mode === 'hybrid'} head={head} />
      <div className="obx-stats three in" style={I(3)}>
        <Stat icon="calendar" v={lp.totals.sessions} u="" label="sessions" />
        <Stat icon="clock" v={lp.totals.minutes} u="" fmt={(m) => fmtDur(m, 15)} label="of training" />
        <Stat icon="deload" v={lp.totals.deloads} u="" label={lp.totals.deloads === 1 ? 'deload' : 'deloads'} blue />
      </div>
    </Frame>
  )
}

function Stat({ icon, v, u, label, blue, fmt }: { icon: IconName; v: number; u: string; label: string; blue?: boolean; fmt?: (n: number) => string }) {
  const n = useCountUp(v, { ms: 900, delay: 500 })
  return (
    <div className={`tile obx-stat ${blue ? 'tone-blue' : ''}`}>
      <Icon n={icon} s={20} />
      <div className="v"><Qty v={fmt ? fmt(n) : Math.round(n)} u={u || undefined} /><span className="tile-sub">{label}</span></div>
    </div>
  )
}

/** One stacked bar per week: lifting (white) under running (cyan). Deloads in blue, the taper hatched, a trophy (competition)
 *  or a flag (target) over the anchor week. Bar heights are the plan's own minutes. */
function LoadChart({ lp, hybrid, head }: { lp: LoadProjection; hybrid: boolean; head: string | null }) {
  const max = Math.max(1, ...lp.weeks.map((w) => w.liftMin + w.runMin))
  const many = lp.weeks.length > 13
  const anyTaper = lp.weeks.some((w) => w.taper)
  const label = (w: LoadProjection['weeks'][number], i: number) => !many || i === 0 || w.deload || w.anchor || i === lp.weeks.length - 1
  return (
    <section className="obx-load tile in" style={I(2, { ['--n' as string]: lp.weeks.length })}
      role="img" aria-label={`${lp.weeks.length} weeks of training, ${lp.totals.deloads} deload weeks${head ? `, ${head}` : ''}`}>
      {head && <div className="lh"><Icon n={lp.anchor?.kind === 'target' ? 'flag' : 'trophy'} s={18} /><span>{head}</span></div>}
      <div className="lp-bars" aria-hidden="true">
        {lp.weeks.map((w, i) => {
          const tot = w.liftMin + w.runMin
          return (
            <div key={w.week} className={`lp-bar ${w.deload ? 'dl' : ''} ${w.taper ? 'tp' : ''} ${w.anchor ? 'an' : ''}`} style={{ ['--j' as string]: i, ['--h' as string]: tot / max }}>
              {w.anchor && <span className="flag"><Icon n={lp.anchor?.kind === 'target' ? 'flag' : 'trophy'} s={14} /></span>}
              <span className="lp-col">
                {w.runMin > 0 && <i className="run" style={{ flexGrow: w.runMin }} />}
                {w.liftMin > 0 && <i className="lift" style={{ flexGrow: w.liftMin }} />}
              </span>
            </div>
          )
        })}
      </div>
      <div className="axis" aria-hidden="true">
        {lp.weeks.map((w, i) => <span key={w.week} className={w.deload ? 'dl' : ''}>{label(w, i) ? w.week : ''}</span>)}
      </div>
      <div className="legend" aria-hidden="true">
        <span><i className="lift" />Lifting</span>
        {hybrid && <span><i className="run" />Running</span>}
        <span><i className="dl" />Deload</span>
        {anyTaper && <span><i className="tp" />Taper</span>}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- Body: one number per screen
/** Metric or Imperial, the chosen one cyan: one choice sets height, body weight, lifting loads and distance at once.
 *  A mix of her own (ft in with kg, set on the dials) lights neither; a tap on one brings all 4 back to it. */
function SystemSwitch({ units, set }: { units: AllUnits; set: (u: AllUnits) => void }) {
  const sys = systemOf(units)
  return (
    <div className="obx-sys">
      <UnitSwitch value={sys === 'mixed' ? null : sys} set={(x) => set(presetUnits(x))} items={[['metric', 'Metric'], ['imperial', 'Imperial']]} label="Units" />
      {/* a mix of her own (ft in with kg, say): neither preset is lit, and the hint says why */}
      {sys === 'mixed' && <span className="obx-mix">Your own mix</span>}
    </div>
  )
}

/** Two units side by side, the chosen one cyan (a radio pair). null: neither. */
function UnitSwitch<T extends string>({ value, set, items, label }: { value: T | null; set: (v: T) => void; items: [T, string][]; label: string }) {
  return (
    <div className="obx-units" role="radiogroup" aria-label={label}>
      {items.map(([k, t]) => (
        <button key={k} role="radio" aria-checked={value === k} className={value === k ? 'on' : ''} onClick={() => { if (value !== k) { haptic.pick(); set(k) } }}>{t}</button>
      ))}
    </div>
  )
}

/** A big number with − and + (hold to repeat). Empty until the first tap, which lands on `anchor`; the number is typed too.
 *  ftin: the value is in inches and shows as 2 fields, feet and inches. top: the system switch, over the number.
 *  unitPick: this dial's own unit chip (cm | ft in, kg | lb), under the number. */
function Dial({ value, set, min, max, step, anchor, unit, label, help, decimals, ftin, top, unitPick, onEnter }: {
  value: number | null; set: (v: number) => void; min: number; max: number; step: number; anchor: number; unit: string; label: string
  help?: ReactNode; decimals?: boolean; ftin?: boolean; top?: ReactNode; unitPick?: ReactNode; onEnter?: () => void
}) {
  const [txt, setTxt] = useState<string | null>(null)
  const [ftTxt, setFtTxt] = useState<[string, string] | null>(null) // feet and inches while she types
  const cur = useRef(value); cur.current = value
  const rep = useRef<number[]>([])
  const fmt = (v: number) => (decimals ? String(+v.toFixed(1)) : String(Math.round(v)))
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step))
  const bump = (dr: 1 | -1) => { haptic.pick(); const v = cur.current; const nv = v == null ? anchor : clamp(v + dr * step); cur.current = nv; set(nv); setTxt(null); setFtTxt(null) }
  const stop = () => { rep.current.forEach((t) => { clearTimeout(t); clearInterval(t) }); rep.current = [] }
  useEffect(() => stop, [])
  const press = (dr: 1 | -1) => ({
    onPointerDown: (e: PointerEvent) => { e.preventDefault(); bump(dr); stop(); rep.current.push(window.setTimeout(() => rep.current.push(window.setInterval(() => bump(dr), 70)), 420)) },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
    onClick: (e: MouseEvent) => { if (e.detail === 0) bump(dr) }, // keyboard
  })
  const commit = () => {
    if (txt == null) return
    const v = parseFloat(txt.replace(',', '.'))
    if (!isNaN(v)) set(clamp(v))
    setTxt(null)
  }
  const shown = txt ?? (value == null ? '' : fmt(value))
  const keys = (e: { key: string; target: EventTarget }) => { if (e.key === 'Enter') { (e.target as HTMLInputElement).blur(); onEnter?.() } }
  // Feet and inches: 2 fields. A whole value sets the dial as soon as it is in range; leaving a field snaps it.
  const ftShown: [string, string] = ftTxt ?? (value == null ? ['', ''] : [String(Math.floor(value / 12)), String(value % 12)])
  const typeFt = (i: 0 | 1, raw: string) => {
    const t = raw.replace(/[^0-9]/g, '').slice(i === 0 ? -1 : -2) // the last digits typed win: "0" then "11" reads 11
    const nx: [string, string] = i === 0 ? [t, ftShown[1]] : [ftShown[0], t]
    setFtTxt(nx)
    const f = parseInt(nx[0], 10), n = nx[1] === '' ? 0 : parseInt(nx[1], 10)
    if (!isNaN(f) && n <= 11) { const v = f * 12 + n; if (v >= min && v <= max) set(v) }
  }
  const commitFt = () => {
    if (ftTxt == null) return
    const f = parseInt(ftTxt[0], 10), n = ftTxt[1] === '' ? 0 : Math.min(11, parseInt(ftTxt[1], 10))
    if (!isNaN(f)) set(clamp(f * 12 + n))
    setFtTxt(null)
  }
  // Moving between the feet and inches fields keeps what she typed; leaving both snaps the value
  const leaveFt = (e: { relatedTarget: EventTarget | null; currentTarget: HTMLElement }) => { if (!e.currentTarget.closest('.val')?.contains(e.relatedTarget as Node | null)) commitFt() }
  const selectAll = (e: { currentTarget: HTMLInputElement }) => e.currentTarget.select()
  const unitName = ftin ? 'inches' : unit
  return (
    <div className={`obx-dial fill in ${top ? 'has-top' : ''}`} style={I(1)}>
      {top}
      {ftin ? (
        <div className="val ftin">
          <label><input inputMode="numeric" aria-label={`${label}, feet`} placeholder="-" value={ftShown[0]} style={{ width: 'calc(1ch + 8px)' }}
            onChange={(e) => typeFt(0, e.target.value)} onFocus={selectAll} onBlur={leaveFt} onKeyDown={keys} /><span className="u">ft</span></label>
          <label><input inputMode="numeric" aria-label={`${label}, inches`} placeholder="--" value={ftShown[1]} style={{ width: `calc(${Math.max(1, ftShown[1].length)}ch + 8px)` }}
            onChange={(e) => typeFt(1, e.target.value)} onFocus={selectAll} onBlur={leaveFt} onKeyDown={keys} /><span className="u">in</span></label>
        </div>
      ) : (
        <label className="val">
          <input inputMode={decimals ? 'decimal' : 'numeric'} aria-label={`${label} in ${unit}`} placeholder="--" value={shown}
            style={{ width: `calc(${Math.max(2, shown.length)}ch + 8px)` }} /* hugs the number: field-sizing is missing on iOS */
            onChange={(e) => { const t = e.target.value.replace(/[^0-9.,]/g, '').slice(0, 5); setTxt(t); const v = parseFloat(t.replace(',', '.')); if (!isNaN(v) && v >= min && v <= max) set(clamp(v)) }}
            onBlur={commit} onKeyDown={keys} />
          <span className="u">{unit}</span>
        </label>
      )}
      {unitPick}
      <p className="help">{help ?? ' '}</p>
      <div className="ctl">
        <button aria-label={`${step} ${unitName} less`} {...press(-1)}><Icon n="minus" s={26} /></button>
        <button aria-label={`${step} ${unitName} more`} {...press(1)}><Icon n="plus" s={26} /></button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Source
/** The chip words: SOURCE_LABEL, shorter for the friend on a half-width tile, and App Store (saved as Other, sourceSave). */
const sourceChip = (s: SourcePick): string => (s === 'appstore' ? APP_STORE : s === 'friend' ? 'A friend' : SOURCE_LABEL[s])
const sourceIcon = (s: SourcePick): IconName => (s === 'store' ? 'googleplay' : s)

/** Shuffled once per install to avoid position bias, "Other" always last. A saved order from an older list is reshuffled.
 *  The list follows the platform (sourceAsk): iOS has no Google Play chip. */
function sourceOrder(): SourcePick[] {
  const KEY = 'hybridman.sourceOrder'
  const base = sourceAsk(Capacitor.getPlatform()).filter((x) => x !== 'other')
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (Array.isArray(s) && s.length === base.length && base.every((b) => s.includes(b))) return [...s, 'other']
  } catch { /* first run */ }
  const a = [...base]
  for (let j = a.length - 1; j > 0; j--) { const r = Math.floor(Math.random() * (j + 1)); [a[j], a[r]] = [a[r], a[j]] }
  try { localStorage.setItem(KEY, JSON.stringify(a)) } catch { /* storage off */ }
  return [...a, 'other']
}

function SourceStep({ leaving, dir, source, text, setText, picked, onPick, onNext, onSkip }: Common & { source: SourcePick | null; text: string; setText: (s: string) => void; picked: string | null; onPick: (s: SourcePick) => void; onNext: () => void; onSkip: () => void }) {
  const order = useMemo(sourceOrder, [])
  const other = source === 'other'
  return (
    <Frame leaving={leaving} dir={dir} className={`obx-source ${other ? 'other-open' : ''}`} title={<>How did you <em>find</em> Hybridman?</>}
      foot={other ? <><button className="obx-btn" onClick={onNext}>Continue</button><button className="obx-link" onClick={onSkip}>Skip</button></> : <button className="obx-link" onClick={onSkip}>Skip</button>}>
      <div className={`obx-src ${picked && picked !== 'other' ? 'is-picked' : ''}`}>
        {order.map((x, n) => (
          <button key={x} className={`src in ${source === x ? 'on' : ''} ${picked === x ? 'picked' : ''}`} style={I(1 + Math.min(n, 6))} aria-pressed={source === x} onClick={() => onPick(x)}>
            <span className="ico"><Icon n={sourceIcon(x)} s={18} /></span>
            <span className="t">{sourceChip(x)}</span>
          </button>
        ))}
      </div>
      {other && <input className="obx-input in" style={I(0)} placeholder="Where?" aria-label="Where did you find Hybridman?" maxLength={24} value={text} onChange={(e) => setText(e.target.value)} autoFocus />}
    </Frame>
  )
}

// ---------------------------------------------------------------- Name: the greeting Today will show, live
function Hello({ name }: { name: string }) {
  const h = new Date().getHours()
  const greet = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  return (
    <div className="obx-hello fill in" style={I(2)} aria-hidden="true">
      <span className="g">{greet}{name ? ',' : ''}</span>
      {name && <span className="nm">{name}</span>}
    </div>
  )
}

// ---------------------------------------------------------------- B. Build: her answers, quoted back
interface Line { title: string; text: ReactNode }

function buildLines(p: Profile, goal: Goal, today: Date): Line[] {
  const { l, r } = liftsAndRuns(p)
  const out: Line[] = [{
    title: 'Reading your goal',
    text: <><b>{GOAL_LABEL[goal]}</b>: {p.mode === 'hybrid' ? <><b>{l}</b> lifting and <b>{r}</b> running {r === 1 ? 'session' : 'sessions'} a week</> : <><b>{l}</b> lifting {l === 1 ? 'session' : 'sessions'} a week</>}</>,
  }]
  const a = anchorOf(p)
  if (a?.kind === 'race') {
    const N = a.week + 1
    out.push({
      title: 'Counting back from race day',
      text: <><b>{a.label}</b> on <b>{fmtDay(a.date)}</b>{a.trains ? (N <= 2 ? ': your plan starts lighter' : <>: lighter from <b>{fmtDay(dateOf(p.startDate, N - 2, 0))}</b></>) : <>, <b>{weeksAway(a.date, today)}</b> weeks away</>}</>,
    })
  } else if (a?.kind === 'target') {
    out.push({ title: 'Setting your target', text: <><b>{a.label}</b> by <b>{fmtDay(a.date)}</b>, ending on deload week <b>{a.week + 1}</b></> })
  } else if (p.plannedRace) {
    out.push({ title: 'Noting your competition', text: <><b>{RACE_LABEL[p.plannedRace]}</b>, date to come</> })
  }
  out.push({ title: 'Placing your sessions', text: <><b>{p.days.length}</b> days: <b>{p.days.map((x) => DAY_SHORT[x]).join(', ')}</b></> })
  out.push({ title: 'Fitting your equipment', text: <><b>{SETUP_LABEL[p.setup]}</b>: <b>{movesFor(p.setup)}</b> moves to choose from</> })
  const dl = loadProjection(p, [], today).weeks.filter((w) => w.deload).map((w) => w.week)
  if (dl.length) out.push({ title: 'Planning your deloads', text: <>{dl.length === 1 ? 'Deload in week' : 'Deloads in weeks'} <b>{andJoin(dl)}</b></> })
  return out
}

const easeInOut = (q: number) => 0.5 - Math.cos(Math.PI * q) / 2

function Build({ leaving, p, goal, today, onDone }: Common & { p: Profile; goal: Goal; today: Date; onDone: () => void }) {
  const lines = useMemo(() => buildLines(p, goal, today), [p, goal, today])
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
        {lines.map((x, j) => (
          <li key={j} className={`in ${j < doneN ? 'done' : ''}`} style={I(3 + j)}>
            <span className="cc"><Icon n="check" s={13} w={3} /></span><span className="tx">{x.text}</span>
          </li>
        ))}
      </ul>
    </main>
  )
}

// ---------------------------------------------------------------- R. Reveal: the next 7 days, one row a day
/** A duration as a number and its unit: "40 min", or "1h10" from an hour (fmtDur). */
const Dur = ({ m }: { m: number }) => (m < 60 ? <Qty v={Math.round(m)} u="min" size="s" /> : <Qty v={fmtDur(m)} size="s" />)

function Reveal({ leaving, p, remind, setRemind, onGo }: Common & { p: Profile; remind: boolean; setRemind: (b: boolean) => void; onGo: () => void }) {
  const [msg, setMsg] = useState<string | null>(null)
  // Today and the 6 days after it: the end of the start week (plan week 0), then the start of week 1. No past days.
  const days = useMemo(() => {
    const t0 = todayLocal(), tw = weekday(t0)
    const w0 = weekPlan(p, 0, undefined, []), w1 = weekPlan(p, 1, undefined, [])
    return Array.from({ length: 7 }, (_, j) => {
      const dd = (tw + j) % 7
      const s = (tw + j < 7 ? w0 : w1).find((q) => q.day === dd)
      return { j, dd, date: addDays(t0, j), s }
    })
  }, [p])
  // Next week (plan week 1) as the days screen counts it: the sum of its sessions, to the minute (review finding: one
  // method on both screens; the totals then differ only when an answer after the days screen changed the plan)
  const wt = useMemo(() => { const ss = weekPlan({ ...p, firstDay: null }, 1, undefined, []).filter((q) => q.day != null); return { n: ss.length, label: fmtDur(ss.reduce((a, q) => a + Math.round(q.durationMin), 0)) } }, [p])
  useEffect(() => { haptic.win() }, [])
  const toggle = async () => {
    haptic.pick()
    if (remind) { setRemind(false); return }
    if (await askReminderPermission()) { setRemind(true); setMsg(null) }
    else setMsg('Notifications are blocked for Hybridman. Allow them in your phone settings, then try again.')
  }
  const name = p.name.trim()
  return (
    <>
      <main className={`obx-body obx-reveal ${leaving ? 'out' : ''}`}>
        <h2 className="obx-title in" style={I(0)}>
          {name ? <><em>{name}</em>, here’s your week</> : <>Here’s <em>your</em> week</>}
          <span className="sparks" aria-hidden="true">{Array.from({ length: 6 }, (_, j) => <i key={j} style={{ ['--a' as string]: `${j * 60 - 75}deg` }}><Icon n="spark" s={14} /></i>)}</span>
        </h2>
        <ol className="obx-week fill">
          {days.map(({ j, dd, date, s }) => (
            <li key={j} className={`dr in ${s ? s.kind : 'is-rest'} ${j === 0 ? 'today' : ''}`} style={I(1 + j)}
              aria-label={`${DAY_LONG[dd]} ${date.getDate()}: ${s ? `${s.title}, ${fmtDur(s.durationMin)}` : 'rest'}`}>
              <span className="dd"><span className="w">{DAY_SHORT[dd]}</span><span className="n">{date.getDate()}</span></span>
              <span className="k"><Icon n={s ? (s.kind === 'run' ? 'run' : 'dumbbell') : 'moon'} s={s ? 18 : 14} /></span>
              <span className="tx">
                <span className="t">{s ? s.title : 'Rest'}</span>
                {s && <span className="s">{sessionLine(s)}</span>}
              </span>
              {j === 0 && <span className="tag">Today</span>}
              {s && <Dur m={s.durationMin} />}
            </li>
          ))}
        </ol>
        {/* The rows above are this week; from next week the runs grow, so the total is said as next week's */}
        <p className="obx-then in" style={I(8)}>From next week: <b>{plural(wt.n, 'session')}</b>, <b>{wt.label}</b> a week.</p>
        {/* Coach messages are phone notifications: the web build has no way to send them (same rule as Profile; dev mode
            shows the switch for previews). On: Smart timing and the Sunday recap (native.ts DEFAULT_REMINDERS). */}
        {(native || devMode()) && (
          <>
            <button className="obx-remind in" style={I(9)} role="switch" aria-checked={remind} onClick={toggle}>
              <span className="txt"><span className="t">Coach messages on training days</span><span className="s">A short note 45 min before you usually train. We learn your time.</span></span>
              <span className={`obx-switch ${remind ? 'on' : ''}`} />
            </button>
            {msg && <p className="obx-note warn">{msg}</p>}
          </>
        )}
      </main>
      <footer className="obx-foot">
        <button className="obx-btn shine" onClick={() => { haptic.hit(); onGo() }}>{needsSetup(p, []) ? 'Set my starting numbers' : 'Continue'}</button>
      </footer>
    </>
  )
}

/** A session's second line: its moves (strength) or its main set (runs). Numbers only, no load: the guide sets them. */
function sessionLine(s: PlannedSession): string {
  if (s.kind === 'strength') return plural(s.exercises.length, 'move')
  if (!s.run) return ''
  return s.run.type === 'intervals' ? s.run.summary : `Zone ${s.run.zone}`
}
