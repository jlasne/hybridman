import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Icon, Qty, Sheet, Stepper, haptic, type IconName } from '../ui/kit'
import { HEALTH_LABEL, HEALTH_NONE, bodyPatch, deleteBodyPatch, doctorOkPatch, freezePatch, fuelTarget, healthPatch, migrateFuel, type FuelPatch } from '../engine/fuel'
import { goalAllowed, type Activity } from '../engine/nutrition'
import { HealthForm, NutritionNote } from '../ui/HealthForm'
import { SETUP_LABEL, type EquipmentSetup } from '../data/exercises'
import { DAY_SHORT, dateOf, fmtClock, fmtPace, fmtDay, weekIndexOf } from '../engine/dates'
import type { AppState, BodyStats, Experience, Mode, Priority, Profile as P, RaceKind, TargetKind, TargetWeeks } from '../engine/types'
import { RACE_KINDS, RACE_LABEL, RACE_TRAINS, TARGET_LABEL, walkStage, WALK_STAGES } from '../engine/coach'
import { isDeload, program } from '../engine/plan'
import { iso, todayLocal } from '../engine/dates'
import { buildDemo, currentWeek, devMode, useStore } from '../store'
import { HowItWorks } from './Plan'
import { HrSetupForm, ZoneTable } from '../ui/HrZones'
import { METHOD_LABEL, hrMethod } from '../engine/hr'
import { DEFAULT_REMINDERS, askReminderPermission, daysSince, native, readBackup, saveBackup } from '../native'
import { GLOSSARY } from '../data/glossary'
import { fmtDate, parseIso } from '../engine/dates'
import { SAME, makeTarget, targetChoices, targetEffect, targetKinds } from '../engine/target'
import { SOURCE_LABEL, SOURCE_ORDER, weeksAway } from '../engine/onboarding'
import './profile.css'

export const COACH_URL = 'https://www.physiquebydiogo.com/?apply=1#coach'

// The app version, read from package.json at build time: Vite inlines the "version" field.
// The glob form keeps TypeScript out of JSON imports. Bump "version" in package.json for each release.
const APP_VERSION = Object.values(import.meta.glob<string>('../../package.json', { eager: true, import: 'version' }))[0] ?? ''

const EXP_LABEL: Record<Experience, string> = { beginner: 'New', intermediate: 'Regular', advanced: 'Advanced' }
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const awayText = (w: number) => (w === 0 ? 'This week.' : w === 1 ? '1 week away.' : `${w} weeks away.`)

export default function Profile() {
  const { s, d } = useStore()
  const p = s.profile!
  const w = currentWeek(p)
  const todayIso = iso(todayLocal())
  const [sheet, setSheet] = useState<null | 'rules' | 'reset' | 'demo' | 'hr' | 'glossary' | 'restore' | 'health' | 'delbody'>(null)
  const [remMsg, setRemMsg] = useState<string | null>(null)
  const [restoreErr, setRestoreErr] = useState<string | null>(null)
  const [restore, setRestore] = useState<AppState | null>(null)
  const [dayWarn, setDayWarn] = useState(false)
  const [set5k, setSet5k] = useState(false) // "I know it" tapped: the slider shows, nothing saved until it moves
  const [bd, setBd] = useState<Partial<BodyStats>>(() => p.body ?? {}) // a draft: saved once sex, age, height and weight are all in
  // The saved body changed from outside the draft (a restored backup, the demo, a check-in weight): the draft follows it,
  // so the next tap never writes the old numbers over the new ones
  const [seenBody, setSeenBody] = useState(p.body)
  if (p.body !== seenBody) { setSeenBody(p.body); setBd(p.body ?? {}) }
  const fileRef = useRef<HTMLInputElement>(null)
  const rem = s.reminders ?? DEFAULT_REMINDERS
  const setRem = async (x: Partial<typeof rem>) => {
    haptic.pick()
    if (x.on && !(await askReminderPermission())) { setRemMsg('Notifications are off for Hybridman. Turn them on in your phone settings, then try again.'); return }
    setRemMsg(null); d({ t: 'set', patch: { reminders: { ...rem, ...x } } })
  }
  const backupAge = daysSince(s.lastBackup)
  const dev = devMode()

  // Changing the week shape clears this week's adjustments. The calorie target re-reads this week's sessions at once
  // (engine/fuel.ts freezePatch with force: null when nothing changed, no body or targets off).
  const patch = (x: Partial<P>) => {
    haptic.pick(); d({ t: 'patch', p: x }); d({ t: 'week', w, ov: { assign: {}, note: '', seen: true } })
    const f = freezePatch({ ...s, profile: { ...p, ...x } }, todayIso, true)
    if (f) d({ t: 'fuel', patch: f })
  }
  const toggleDay = (k: number) => {
    const days = p.days.includes(k) ? p.days.filter((x) => x !== k) : [...p.days, k]
    if (days.length < 2 || days.length > 6) { haptic.warn(); setDayWarn(true); return }
    setDayWarn(false); patch({ days: days.sort() })
  }
  // The program in one line, from the same source as Today and Plan. A build week of this block, without a race
  // or an early deload, so the line describes the choice above it, not this week's event.
  const programLine = (x: Partial<P>) => program({ ...p, ...x, race: null, deloads: [] }, isDeload(w) ? w - 1 : w, s.logs).line
  const prio = p.priority ?? 'balanced'

  // ---------- Competition: a kind, then a date or "No date yet" ----------
  const race = p.race?.date ? p.race : null
  const raceKind: RaceKind | null = race?.kind ?? p.plannedRace ?? null
  const kinds = RACE_KINDS.filter((k) => p.mode === 'hybrid' || !RACE_TRAINS[k] || k === raceKind)
  const trains = !!raceKind && p.mode === 'hybrid' && RACE_TRAINS[raceKind]
  const pickRace = (k: RaceKind) => (race ? patch({ race: { kind: k, date: race.date }, plannedRace: undefined }) : patch({ race: null, plannedRace: k }))
  const raceDate = (date: string) => raceKind && date && patch({ race: { kind: raceKind, date }, plannedRace: undefined })
  const raceLine = (() => {
    if (!raceKind) return p.mode === 'hybrid' ? 'Pick one: a race date makes the 2 weeks before it lighter.' : `Pick one for a countdown. ${SAME}`
    if (!race) return trains ? 'No date yet. Add it and the 2 weeks before it get lighter.' : `No date yet. ${SAME}`
    if (race.date < todayIso) return `This date has passed. ${SAME}`
    const N = weekIndexOf(p.startDate, parseIso(race.date)) + 1 // the plan week of the event, week 1 = the first
    const away = awayText(weeksAway(race.date))
    if (!trains) return `${away} ${SAME}`
    // Dates, not plan week numbers: "13 weeks away" next to "weeks 15 and 16" read as two clocks
    return N - (w + 1) <= 1 ? `${away} Your plan is lighter until race day.` : `${away} From ${fmtDay(dateOf(p.startDate, N - 2, 0))}, the 2 weeks before it get lighter.`
  })()

  // ---------- Target: a kind and a length that ends on a deload week ----------
  const tg = p.target ?? null
  const tgEnded = !!tg && tg.date < todayIso
  const tKinds = targetKinds(p.mode)
  const tList: TargetKind[] = tg && !tKinds.includes(tg.kind) ? [...tKinds, tg.kind] : tKinds
  const choices = targetChoices(p.startDate)
  const setTarget = (kind: TargetKind, weeks: TargetWeeks) => patch({ target: makeTarget(p.startDate, kind, weeks) })

  // ---------- Body: stays on the phone ----------
  const bodyDone = (b: Partial<BodyStats>): b is BodyStats => !!(b.sex && b.age && b.heightCm && b.weightKg)
  // bodyPatch dates a new weight (weightPatch) and restarts the goal when it is added, changed or removed (goalPatch).
  // No training change: this week's adjustments stay.
  const setBody = (x: Partial<BodyStats>) => {
    const nb = { ...bd, ...x }
    if (nb.goalKg == null) delete nb.goalKg
    setBd(nb)
    if (bodyDone(nb)) d({ t: 'fuel', patch: bodyPatch(s, nb, todayIso) })
  }
  const num = (v: number | null, lo: number, hi: number, step = 1) => (v == null ? undefined : clamp(Math.round(v / step) * step, lo, hi))
  /** The first + or - on an empty number lands on a typical value (the goal: today's weight), not on the range minimum. */
  const first = (prev: number | undefined, v: number | null, step: number, anchor: number | undefined) => (prev == null && v != null && v <= step && anchor != null ? anchor : v)
  const goalLow = bodyDone(bd) && bd.goalKg != null && goalAllowed(bd, bd.goalKg) === 'too-low'

  // ---------- Daily targets: the calorie and protein target's settings (docs/nutrition.md section 8) ----------
  const nu = s.nutrition ?? {}
  const fu = useMemo(() => fuelTarget(s, todayIso), [s.profile, s.logs, s.nutrition, todayIso]) // eslint-disable-line react-hooks/exhaustive-deps
  const flags = nu.health?.flags
  const noGoal = !!flags?.some((f) => f === 'eating-disorder' || (f === 'pregnant' && bd.sex !== 'male')) // section 3: no goal
  const sexF = bd.sex ?? 'both'
  const showKcal = nu.showKcal ?? !flags?.includes('eating-disorder') // the engine's default: off with an eating disorder
  const numberShown = !(bodyDone(bd) && bd.age < 18) && !flags?.includes('pregnant') // under 18 or pregnant: never a number
  const fuel = (f: FuelPatch) => { haptic.pick(); d({ t: 'fuel', patch: f }) }
  const healthLine = flags == null ? 'Not answered yet' : flags.length ? flags.map((f) => HEALTH_LABEL[f]).join(', ') : HEALTH_NONE
  const ACTIVITY: [Activity, string][] = [['sitting', 'Sitting'], ['part', 'On my feet part of the day'], ['most', 'On my feet most of the day']]

  const su = p.signup

  return (
    <div className="screen pf">
      <div className="tile row gap-12 pf-head">
        <span className="ico-circle"><Icon n="profile" s={24} /></span>
        <div className="stack grow">
          <span className="display pf-name">{p.name || 'Hybridman'}</span>
          <span className="tile-sub">{p.mode === 'hybrid' ? 'Strength + running' : 'Strength only'} · {p.days.length} days · {SETUP_LABEL[p.setup]}</span>
        </div>
      </div>

      <Section t="Your coach">
        <div className="coach-card">
          <img src="/media/diogo-coach.jpg" alt="Diogo" />
          <div className="stack gap-8 pf-pad">
            <span className="tile-title">Diogo · PHYSIQUE by Diogo</span>
            <span className="pf-line">Your plan follows Diogo’s coaching method: how loads rise, when to deload, how lifting and running share your week.</span>
            <a className="btn soft" href={COACH_URL} target="_blank" rel="noopener noreferrer" onClick={() => haptic.tap()}>Train 1-to-1 with Diogo</a>
          </div>
        </div>
      </Section>

      <Section t="Training">
        <div className="stack gap-12 pf-pad">
          <span className="pf-lbl">What you train</span>
          <div className="seg">
            {(['strength', 'hybrid'] as Mode[]).map((m) => <button key={m} className={p.mode === m ? 'on' : ''} onClick={() => patch({ mode: m })}>{m === 'strength' ? 'Strength only' : 'Strength + running'}</button>)}
          </div>
          <span className="pf-lbl mt-8">Training days</span>
          <div className="days">
            {DAY_SHORT.map((dn, k) => <button key={k} className={`day-btn ${p.days.includes(k) ? 'on' : ''}`} style={{ height: 44 }} onClick={() => toggleDay(k)}>{dn.slice(0, 2)}</button>)}
          </div>
          {dayWarn && <span className="pf-line" role="status">Pick 2 to 6 days.</span>}
          <span className="pf-lbl mt-8">Lifting experience</span>
          <div className="seg">
            {(['beginner', 'intermediate', 'advanced'] as Experience[]).map((x) => <button key={x} className={p.experience === x ? 'on' : ''} onClick={() => patch({ experience: x, ...(p.signup ? { signup: { ...p.signup, experienceFrom: 'profile' as const } } : {}) })}>{EXP_LABEL[x]}</button>)}
          </div>
          {p.mode === 'strength' && <span className="pf-line">{programLine({})}</span>}
          <span className="pf-lbl mt-8">Equipment</span>
          <div className="seg">
            {(['gym', 'home', 'dumbbells'] as EquipmentSetup[]).map((x) => <button key={x} className={p.setup === x ? 'on' : ''} onClick={() => patch({ setup: x })}>{SETUP_LABEL[x]}</button>)}
          </div>
          {p.mode === 'hybrid' && (
            <>
              <div className="row between mt-8">
                <span className="pf-lbl">Recent 5 km time</span>
                {p.fiveK != null
                  ? <button className="chip" onClick={() => { haptic.pick(); setSet5k(false); d({ t: 'patch', p: { fiveK: null } }) }}>I don’t know it</button>
                  : !set5k && <button className="chip" onClick={() => { haptic.pick(); setSet5k(true) }}>I know it</button>}
              </div>
              {p.fiveK != null || set5k ? (
                <>
                  <div className="row between">
                    {p.fiveK != null ? <Qty size="s" v={fmtClock(p.fiveK)} /> : <span className="pf-line">Slide to set</span>}
                    {p.fiveK != null && <span className="pf-line">{fmtPace(p.fiveK / 5)} /km</span>}
                  </div>
                  <input className="slider" type="range" min={900} max={2700} step={15} value={p.fiveK ?? 1650} aria-label="5 km time" aria-valuetext={p.fiveK != null ? fmtClock(p.fiveK) : 'Not set'} style={{ ['--p' as string]: ((p.fiveK ?? 1650) - 900) / 1800 }} onChange={(e) => d({ t: 'patch', p: { fiveK: +e.target.value } })} />
                </>
              ) : <span className="pf-line">Your runs go by feel. Add a recent time to get your paces in min per km.</span>}
            </>
          )}
        </div>
      </Section>

      {p.mode === 'hybrid' && (
        <Section t="Goal">
          <div className="stack gap-12 pf-pad">
            <span className="pf-lbl">What matters most right now</span>
            <div className="seg">
              {(['strength', 'balanced', 'run'] as Priority[]).map((x) => <button key={x} className={prio === x ? 'on' : ''} onClick={() => patch({ priority: x })}>{x === 'strength' ? 'Strength' : x === 'balanced' ? 'Balanced' : 'Running'}</button>)}
            </div>
            <span className="pf-line">{programLine({ priority: prio })}</span>
            <div className="row between mt-8">
              <span className="pf-lbl">Run 30 min non-stop</span>
              <div className="seg" style={{ width: 170 }}>
                <button className={p.runBase !== false ? 'on' : ''} onClick={() => patch({ runBase: true })}>Yes</button>
                <button className={p.runBase === false ? 'on' : ''} onClick={() => patch({ runBase: false })}>Not yet</button>
              </div>
            </div>
            {p.runBase === false && <span className="pf-line">{walkStage(p, s.logs) == null ? 'Run-walk complete: you now run continuously.' : `Run-walk stage ${walkStage(p, s.logs)! + 1} of ${WALK_STAGES.length}.`}</span>}
          </div>
        </Section>
      )}

      {/* Every member: a strength meet or a show keeps its date for the countdown, with no training change */}
      <Section t="Competition">
        <div className="stack gap-12 pf-pad">
          <div className="chip-row">
            {kinds.map((k) => <button key={k} className={`chip ${raceKind === k ? 'on' : ''}`} aria-pressed={raceKind === k} onClick={() => pickRace(k)}>{RACE_LABEL[k]}</button>)}
          </div>
          {raceKind && (
            <div className="pf-date">
              <label className="pf-field">
                <Icon n="calendar" s={18} />
                <input type="date" aria-label={`${RACE_LABEL[raceKind]} date`} value={race?.date ?? ''} min={todayIso} onChange={(e) => raceDate(e.target.value)} />
              </label>
              <button className={`chip ${race ? '' : 'on'}`} aria-pressed={!race} onClick={() => patch({ race: null, plannedRace: raceKind })}>No date yet</button>
            </div>
          )}
          <p className="pf-line">{raceLine}</p>
          {raceKind && <button className="btn ghost sm pf-remove" onClick={() => patch({ race: null, plannedRace: undefined })}>Remove competition</button>}
        </div>
      </Section>

      {/* Every member: a target and its length, ending on a deload week. Heavier, faster and longer train it. */}
      <Section t="Target">
        <div className="stack gap-12 pf-pad">
          <div className="chip-row">
            {tList.map((k) => <button key={k} className={`chip ${tg?.kind === k ? 'on' : ''}`} aria-pressed={tg?.kind === k} onClick={() => setTarget(k, tg?.weeks ?? 15)}>{TARGET_LABEL[k]}</button>)}
          </div>
          {tg && (
            <div className="pf-weeks">
              {choices.map((c) => {
                const on = !tgEnded && tg.weeks === c.weeks
                return (
                  <button key={c.weeks} className={`pf-wk ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setTarget(tg.kind, c.weeks)}>
                    <Qty size="s" v={c.weeks} u="weeks" />
                    <span className="when">{fmtDay(on ? tg.date : c.date)}</span>
                  </button>
                )
              })}
            </div>
          )}
          <p className="pf-line">{!tg ? 'Pick one. It ends on a deload week, so you test fresh.' : tgEnded ? `Ended ${fmtDay(tg.date)}. ${SAME}` : targetEffect(p, tg.kind).line}</p>
          {tg && <button className="btn ghost sm pf-remove" onClick={() => patch({ target: undefined })}>Remove target</button>}
        </div>
      </Section>

      {/* Body numbers: on this phone only, never sent to support */}
      <Section t="Your body">
        <div className="pf-pad pf-rows">
          <div className="pf-row">
            <span className="lbl">Sex</span>
            <div className="seg pf-sex">
              {([['male', 'Male'], ['female', 'Female'], ['both', 'Show me both']] as const).map(([x, l]) => <button key={x} className={bd.sex === x ? 'on' : ''} aria-pressed={bd.sex === x} onClick={() => { haptic.pick(); setBody({ sex: x }) }}>{l}</button>)}
            </div>
          </div>
          {/* Age 16 to 80, the onboarding's range */}
          <BodyRow icon="age" label="Age" u="years"><Stepper label="Age" value={bd.age ?? null} step={1} placeholder="Add" onChange={(v) => setBody({ age: num(first(bd.age, v, 1, 30), 16, 80) })} /></BodyRow>
          <BodyRow icon="height" label="Height" u="cm"><Stepper label="Height" value={bd.heightCm ?? null} step={1} placeholder="Add" onChange={(v) => setBody({ heightCm: num(first(bd.heightCm, v, 1, bd.sex === 'female' ? 165 : 175), 120, 230) })} /></BodyRow>
          <BodyRow icon="weight" label="Weight" u="kg"><Stepper label="Weight" value={bd.weightKg ?? null} step={0.5} decimals={1} placeholder="Add" onChange={(v) => setBody({ weightKg: num(first(bd.weightKg, v, 0.5, bd.sex === 'female' ? 65 : 75), 30, 250, 0.5) })} /></BodyRow>
          {/* No goal weight under 18 (R1), as in the onboarding, nor with an eating disorder or a pregnancy (section 3) */}
          {!(bd.age != null && bd.age < 18) && !noGoal && (
            <>
              <BodyRow icon="goalweight" label="Goal weight" u="kg"><Stepper label="Goal weight" value={bd.goalKg ?? null} step={0.5} decimals={1} placeholder="None" onChange={(v) => setBody({ goalKg: num(first(bd.goalKg, v, 0.5, bd.weightKg), 30, 250, 0.5) })} /></BodyRow>
              {goalLow && <p className="pf-line pf-note" role="status">That goal is below the range we support for your height.</p>}
              {bd.goalKg != null && <button className="btn ghost sm pf-remove pf-nogoal" onClick={() => { haptic.pick(); setBody({ goalKg: undefined }) }}>No weight goal</button>}
            </>
          )}
          <p className="pf-line pf-foot">{bodyDone(bd) || !Object.keys(bd).length ? `Stays on this phone. ${SAME}` : 'Add sex, age, height and weight to save.'}</p>
        </div>
      </Section>

      {/* The calorie and protein target's settings. The number itself lives on the Dashboard. On this phone only. */}
      <Section t="Daily fuel">
        <button className="li" role="switch" aria-checked={!nu.off} onClick={() => fuel({ nutrition: { off: nu.off ? undefined : true } })}>
          <span className="ico-circle sm"><Icon n="target" s={18} /></span>
          <span className="grow t">Show daily fuel</span>
          <span className={`toggle ${nu.off ? '' : 'on'}`} />
        </button>
        {!nu.off && (
          <>
            {numberShown && (
              <button className="li" role="switch" aria-checked={showKcal} onClick={() => fuel({ nutrition: { showKcal: !showKcal } })}>
                <span className="ico-circle sm"><Icon n="dashboard" s={18} /></span>
                <span className="grow t">Show my calorie number</span>
                <span className={`toggle ${showKcal ? 'on' : ''}`} />
              </button>
            )}
            <div className="stack gap-12 pf-pad">
              <span className="pf-lbl">Outside training, I’m mostly</span>
              <div className="chip-row">
                {ACTIVITY.map(([k, l]) => {
                  const on = (nu.activity ?? 'sitting') === k
                  return <button key={k} className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => fuel({ nutrition: { activity: k } })}>{l}</button>
                })}
              </div>
            </div>
            <div className="pf-row">
              <span className="ico-circle sm"><Icon n="scale" s={18} /></span>
              <span className="lbl">Body fat<span className="sub">If you know it</span></span>
              <Stepper label="Body fat" value={nu.bodyFatPct ?? null} step={1} placeholder="Add" onChange={(v) => {
                const x = v == null || v <= 0 ? undefined : clamp(Math.round(first(nu.bodyFatPct, v, 1, 20)!), 3, 60)
                fuel({ nutrition: { bodyFatPct: x } })
              }} />
              <span className="u">%</span>
            </div>
            <button className="li" onClick={() => { haptic.tap(); setSheet('health') }}>
              <span className="ico-circle sm"><Icon n="heart" s={18} /></span>
              <div className="grow stack"><span className="t">Health answers</span><span className="s">{healthLine}</span></div>
              <Icon n="chevron" s={16} />
            </button>
            {(sexF === 'female' || sexF === 'both') && (
              <div className="pf-row">
                <span className="ico-circle sm"><Icon n="female" s={18} /></span>
                <span className="lbl">Birth control<span className="sub">Hormonal</span></span>
                <div className="seg pf-yn">
                  {([true, false] as const).map((x) => <button key={String(x)} className={nu.contraception === x ? 'on' : ''} aria-pressed={nu.contraception === x} onClick={() => fuel({ nutrition: { contraception: x } })}>{x ? 'Yes' : 'No'}</button>)}
                </div>
              </div>
            )}
            {fu?.target.needs.includes('doctor-ok') && (
              <button className="li" onClick={() => fuel(doctorOkPatch(todayIso))}>
                <span className="ico-circle sm"><Icon n="check" s={18} /></span>
                <div className="grow stack"><span className="t">My doctor said OK</span><span className="s">Tap once a doctor has checked.</span></div>
              </button>
            )}
          </>
        )}
        {(p.body || s.nutrition) && (
          <button className="li" onClick={() => { haptic.tap(); setSheet('delbody') }}>
            <span className="ico-circle sm"><Icon n="close" s={18} /></span>
            <span className="grow t">Delete my body data</span>
          </button>
        )}
        <div className="pf-pad"><NutritionNote /></div>
      </Section>

      {p.mode === 'hybrid' && (
        <Section t="Heart rate">
          <button className="li" onClick={() => { haptic.tap(); setSheet('hr') }}>
            <span className="ico-circle sm"><Icon n="heart" s={18} /></span>
            <div className="grow stack"><span className="t">Heart-rate zones</span><span className="s">{hrMethod(p.hr) ? METHOD_LABEL[hrMethod(p.hr)!].name : 'Not set: easy runs use the talk test'}</span></div>
            <span className={`chip ${hrMethod(p.hr) === 'lthr' ? 'on' : hrMethod(p.hr) === 'reserve' ? 'cyan' : ''}`}>{hrMethod(p.hr) ? METHOD_LABEL[hrMethod(p.hr)!].accuracy.split(',')[0] : 'Set up'}</span>
          </button>
          {hrMethod(p.hr) && <div className="pf-pad"><ZoneTable hr={p.hr} highlight={2} /></div>}
        </Section>
      )}

      {/* Reminders are local notifications: the phone app only. The web build has no way to send them. */}
      {native && (
        <Section t="Reminders">
          <button className="li" onClick={() => setRem({ on: !rem.on })}>
            <span className="ico-circle sm"><Icon n="calendar" s={18} /></span>
            <div className="grow stack"><span className="t">Training-day reminder</span><span className="s">One notification on the morning of each session.</span></div>
            <span className={`toggle ${rem.on ? 'on' : ''}`} />
          </button>
          {rem.on && (
            <>
              <div className="li">
                <span className="ico-circle sm"><Icon n="clock" s={18} /></span>
                <span className="grow t">Time</span>
                <div className="row gap-8">
                  <button className="icon-btn" style={{ width: 44, height: 44 }} aria-label="1 hour earlier" onClick={() => setRem({ hour: (rem.hour + 23) % 24 })}><Icon n="minus" s={14} /></button>
                  <span className="num" style={{ width: 54, textAlign: 'center' }}>{String(rem.hour).padStart(2, '0')}:{String(rem.minute).padStart(2, '0')}</span>
                  <button className="icon-btn" style={{ width: 44, height: 44 }} aria-label="1 hour later" onClick={() => setRem({ hour: (rem.hour + 1) % 24 })}><Icon n="plus" s={14} /></button>
                </div>
              </div>
              <button className="li" onClick={() => setRem({ weekly: !rem.weekly })}>
                <span className="ico-circle sm"><Icon n="plan" s={18} /></span>
                <div className="grow stack"><span className="t">Sunday evening preview</span><span className="s">Your sessions for the week ahead, at 19:00.</span></div>
                <span className={`toggle ${rem.weekly ? 'on' : ''}`} />
              </button>
            </>
          )}
          {remMsg && <p className="pf-line pf-pad" role="status">{remMsg}</p>}
        </Section>
      )}

      {su && (
        <Section t="How you found us">
          <div className="pf-pad">
            <div className="chip-row">
              {SOURCE_ORDER.map((k) => (
                <button key={k} className={`chip ${su.source === k ? 'on' : ''}`} aria-pressed={su.source === k}
                  onClick={() => { haptic.pick(); d({ t: 'patch', p: { signup: { ...su, source: k, sourceText: k === 'other' ? su.sourceText : undefined } } }) }}>
                  <Icon n={k === 'store' ? 'googleplay' : k} s={16} />{k === 'other' && su.source === 'other' && su.sourceText ? `Other: ${su.sourceText}` : SOURCE_LABEL[k]}
                </button>
              ))}
            </div>
          </div>
        </Section>
      )}

      <Section t="Your data">
        <div className="stack gap-8 pf-pad">
          <span className="pf-line">Your plan and history are saved on this phone only. Save a backup file to keep them if you change or reset your phone.</span>
          <span className="pf-line pf-ink">{s.lastBackup ? `Last backup: ${fmtDate(parseIso(s.lastBackup))}${backupAge && backupAge > 30 ? `, ${backupAge} days ago` : ''}.` : 'No backup yet.'}</span>
        </div>
        <button className="li" onClick={async () => { haptic.tap(); if (await saveBackup(s)) { haptic.win(); d({ t: 'set', patch: { lastBackup: iso(todayLocal()) } }) } }}><span className="ico-circle sm"><Icon n="download" s={18} /></span><span className="grow t">Save a backup</span><Icon n="chevron" s={16} /></button>
        <button className="li" onClick={() => { haptic.tap(); fileRef.current?.click() }}><span className="ico-circle sm"><Icon n="upload" s={18} /></span><span className="grow t">Restore from a backup</span><Icon n="chevron" s={16} /></button>
        <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = ''
          if (!f) return
          const r = await readBackup(f)
          if (r.error) { setRestoreErr(r.error); setRestore(null) } else { setRestoreErr(null); setRestore(r.state!) }
          setSheet('restore')
        }} />
      </Section>

      <Section t="About">
        <button className="li" onClick={() => { haptic.tap(); setSheet('rules') }}><span className="ico-circle sm"><Icon n="info" s={18} /></span><span className="grow t">How your plan works</span><Icon n="chevron" s={16} /></button>
        <button className="li" onClick={() => { haptic.tap(); setSheet('glossary') }}><span className="ico-circle sm"><Icon n="library" s={18} /></span><span className="grow t">Glossary</span><Icon n="chevron" s={16} /></button>
        {dev && <button className="li" onClick={() => { haptic.tap(); setSheet('demo') }}><span className="ico-circle sm"><Icon n="spark" s={18} /></span><span className="grow t">Load 3 weeks of demo training</span><span className="chip">Dev</span></button>}
        <button className="li" onClick={() => { haptic.tap(); setSheet('reset') }}><span className="ico-circle sm pf-red"><Icon n="close" s={18} /></span><span className="grow t" style={{ color: 'var(--red)' }}>Start over</span></button>
      </Section>
      <p className="center tiny dim"><span style={{ whiteSpace: 'nowrap' }}>Hybridman: Muscles &amp; Miles</span> · <span style={{ whiteSpace: 'nowrap' }}>Method PHYSIQUE by Diogo</span>{APP_VERSION && APP_VERSION !== '0.0.0' ? <><br />v{APP_VERSION}</> : null}</p>

      <Sheet open={sheet === 'hr'} onClose={() => setSheet(null)}><HrSetupForm value={p.hr} onSave={(h) => { d({ t: 'patch', p: { hr: h } }); setSheet(null) }} /></Sheet>
      <Sheet open={sheet === 'health'} onClose={() => setSheet(null)}>
        <HealthForm sex={sexF} value={flags ?? null} layout="sheet" onDone={(f) => { d({ t: 'fuel', patch: healthPatch(s, f, todayIso) }); setSheet(null) }} />
      </Sheet>
      <Sheet open={sheet === 'delbody'} onClose={() => setSheet(null)}>
        <div className="stack gap-12">
          <h3 className="display d-m">Delete your body data?</h3>
          <p className="small muted">Removes your sex, age, height, weight, goal weight and health answers from this phone. {SAME}</p>
          <button className="btn" style={{ color: 'var(--red)' }} onClick={() => { haptic.tap(); d({ t: 'fuel', patch: deleteBodyPatch(s) }); setBd({}); setSheet(null) }}>Delete my body data</button>
        </div>
      </Sheet>
      <Sheet open={sheet === 'rules'} onClose={() => setSheet(null)}><HowItWorks /></Sheet>
      <Sheet open={sheet === 'glossary'} onClose={() => setSheet(null)}>
        <div className="stack gap-12">
          <span className="eyebrow">Glossary</span>
          <h3 className="display d-m">Words in your plan</h3>
          <div className="stack gap-12" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
            {GLOSSARY.map((t) => <div key={t.k} className="stack gap-4"><span style={{ fontWeight: 700 }}>{t.word}</span><span className="small muted">{t.def}</span></div>)}
          </div>
        </div>
      </Sheet>
      <Sheet open={sheet === 'restore'} onClose={() => { setSheet(null); setRestore(null) }}>
        <div className="stack gap-12">
          <span className="eyebrow">Restore</span>
          {restore ? (
            <>
              <h3 className="display d-m">Replace your data?</h3>
              <p className="small muted">This backup holds {restore.logs.length} logged session{restore.logs.length > 1 ? 's' : ''}{restore.profile?.name ? ` for ${restore.profile.name}` : ''}. It replaces everything on this phone.</p>
              <button className="btn lime" onClick={() => { d({ t: 'replace', s: migrateFuel(restore, todayIso) }); haptic.win(); setSheet(null); setRestore(null) }}>Restore this backup</button>
            </>
          ) : <p className="small">{restoreErr}</p>}
        </div>
      </Sheet>
      {dev && (
        <Sheet open={sheet === 'demo'} onClose={() => setSheet(null)}>
          <div className="stack gap-12">
            <span className="eyebrow">Dev mode</span>
            <h3 className="display d-m">Load demo training?</h3>
            <p className="small muted">Replaces your history with 3 weeks of sample sessions, built by the real engine. There is no undo: save a backup first to keep your own.</p>
            <button className="btn lime" onClick={() => { d({ t: 'replace', s: buildDemo(p) }); haptic.win(); setSheet(null) }}>Load demo</button>
          </div>
        </Sheet>
      )}
      <Sheet open={sheet === 'reset'} onClose={() => setSheet(null)}>
        <div className="stack gap-12">
          <h3 className="display d-m">Start over?</h3>
          <p className="small muted">Deletes your plan and every logged session on this phone.</p>
          <button className="btn" style={{ color: 'var(--red)' }} onClick={() => { haptic.tap(); d({ t: 'reset' }); setSheet(null) }}>Delete everything</button>
        </div>
      </Sheet>
    </div>
  )
}

/** A section: its condensed title on the ground, its content in one grey tile. */
function Section({ t, children }: { t: string; children: ReactNode }) {
  return (
    <section className="pf-sec">
      <h2 className="pf-title">{t}</h2>
      <div className="tile pf-tile">{children}</div>
    </section>
  )
}

/** One body number: icon, label, stepper, unit. */
function BodyRow({ icon, label, u, children }: { icon: IconName; label: string; u: string; children: ReactNode }) {
  return (
    <div className="pf-row">
      <span className="ico-circle sm"><Icon n={icon} s={18} /></span>
      <span className="lbl">{label}</span>
      {children}
      <span className="u">{u}</span>
    </div>
  )
}
