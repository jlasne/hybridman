import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Icon, Qty, Sheet, Stepper, haptic, type IconName } from '../ui/kit'
import { UnitChip, useUnits } from '../ui/UnitChip'
import { HEALTH_LABEL, HEALTH_NONE, bodyPatch, checkInDueDate, deleteBodyPatch, doctorOkPatch, freezePatch, fuelTarget, healthPatch, migrateFuel, type FuelPatch } from '../engine/fuel'
import { type Activity } from '../engine/nutrition'
import { HealthForm, NutritionNote } from '../ui/HealthForm'
import { SETUP_LABEL, byId, type EquipmentSetup } from '../data/exercises'
import { undoNotInGymPatch } from '../engine/swap'
import { DAY_SHORT, dateOf, fmtClock, fmtDay } from '../engine/dates'
import type { AppState, BodyStats, Experience, Profile as P, Units } from '../engine/types'
import { RACE_LABEL, TARGET_LABEL, walkStage, WALK_STAGES } from '../engine/coach'
import { planFor, rampNow, sessionsFor } from '../engine/plan'
import { iso, todayLocal } from '../engine/dates'
import { buildDemo, currentWeek, devMode, useStore } from '../store'
import { HowItWorks } from './Plan'
import { HrSetupForm, ZoneTable } from '../ui/HrZones'
import { METHOD_LABEL, hrMethod } from '../engine/hr'
import { askReminderPermission, daysSince, mutedChannels, native, notifPermission, readBackup, saveBackup } from '../native'
import { coachSettings, explain, type Channel } from '../engine/nudge'
import { ampm, usTimes } from '../ui/coachText'
import { GLOSSARY } from '../data/glossary'
import { fmtDate, parseIso } from '../engine/dates'
import { SAME } from '../engine/target'
import { IMPERIAL, METRIC, cmToIn, fmtPaceU, fmtFtIn, inToCm, kgToLb, lbToKg, systemOf, unitsOf } from '../engine/units'
import { GoalSheet, bodyDir, focusLabel, type GoalKind } from '../ui/GoalSheet'
import { analytics, track } from '../analytics'
import { superwall } from '../superwall'
import './profile.css'

export const COACH_URL = 'https://www.physiquebydiogo.com/?apply=1#coach'

// The app version, read from package.json at build time: Vite inlines the "version" field.
// The glob form keeps TypeScript out of JSON imports. Bump "version" in package.json for each release.
const APP_VERSION = Object.values(import.meta.glob<string>('../../package.json', { eager: true, import: 'version' }))[0] ?? ''

const EXP_LABEL: Record<Experience, string> = { beginner: 'New', intermediate: 'Regular', advanced: 'Advanced' }
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** "Mon, Wed, Fri": the training days in a line. */
const dayList = (days: number[]) => [...days].sort((a, b) => a - b).map((k) => DAY_SHORT[k]).join(', ')

export default function Profile() {
  const { s, d } = useStore()
  const p = s.profile!
  const w = currentWeek(p)
  const todayIso = iso(todayLocal())
  const [sheet, setSheet] = useState<null | 'rules' | 'reset' | 'demo' | 'hr' | 'glossary' | 'restore' | 'health' | 'delbody' | 'coach'>(null)
  const [share, setShare] = useState(() => analytics.sharing())
  const [buyNote, setBuyNote] = useState<string | null>(null)
  const [remMsg, setRemMsg] = useState<string | null>(null)
  const [restoreErr, setRestoreErr] = useState<string | null>(null)
  const [restore, setRestore] = useState<AppState | null>(null)
  const [goalSheet, setGoalSheet] = useState<GoalKind | null>(null)
  const [set5k, setSet5k] = useState(false) // "I know it" tapped: the slider shows, nothing saved until it moves
  const [bd, setBd] = useState<Partial<BodyStats>>(() => p.body ?? {}) // a draft: saved once sex, age, height and weight are all in
  // The saved body changed from outside the draft (a restored backup, the demo, a check-in weight): the draft follows it,
  // so the next tap never writes the old numbers over the new ones
  const [seenBody, setSeenBody] = useState(p.body)
  if (p.body !== seenBody) { setSeenBody(p.body); setBd(p.body ?? {}) }
  const fileRef = useRef<HTMLInputElement>(null)
  // Coach messages (docs/notifications.md): coachSettings reads old v1.4 reminders too (on stays on, a chosen time stays Fixed)
  const rem = coachSettings(s.reminders)
  const setRem = async (x: Partial<typeof rem>) => {
    haptic.pick()
    if (x.on && !(await askReminderPermission())) { setRemMsg('Notifications are off for Hybridman. Turn them on in your phone settings, then try again.'); return }
    setRemMsg(null); if (x.on) setPerm('granted'); d({ t: 'set', patch: { reminders: { ...rem, ...x } } })
  }
  // The phone's side, read without asking: permission and muted channels (status lines under the switch)
  const [perm, setPerm] = useState<string | null>(null)
  const [muted, setMuted] = useState<Set<Channel>>(() => new Set())
  useEffect(() => { notifPermission().then(setPerm); mutedChannels().then(setMuted) }, [])
  const coach = useMemo(() => (rem.on ? explain(s, new Date(), { permission: perm == null || perm === 'granted', muted }) : null),
    [s.profile, s.logs, s.weeks, s.skipped, s.reminders, s.nudge?.opens, s.nudge?.starts, s.nudge?.lastOpen, perm, muted, todayIso]) // eslint-disable-line react-hooks/exhaustive-deps
  const fixedMin = rem.hour * 60 + rem.minute
  const setFixed = (m: number) => setRem({ hour: Math.floor(m / 60), minute: m % 60 })
  /** "Mon, Dec 7 · 5:30 PM" for a planned message. */
  const msgWhen = (day: string, time: string) => { const [h, m] = time.split(':').map(Number); return `${day === todayIso ? 'Today' : fmtDay(day)}, ${ampm(h, m)}` }
  const backupAge = daysSince(s.lastBackup)
  const dev = devMode()

  // Experience, equipment, 5 km and run base: applied at once. This week's moved and skipped days stay, unless the week's
  // sessions change (a beginner gets other sessions). The goal itself (focus, days, competition, target) goes through
  // the goal sheets (ui/GoalSheet.tsx): a preview, then a smooth start (engine/retarget.ts).
  // The calorie target re-reads this week's sessions at once (engine/fuel.ts freezePatch with force).
  const patch = (x: Partial<P>) => {
    haptic.pick(); d({ t: 'patch', p: x })
    // this week runs on planFor(p, w): a goal change waiting for Monday keeps the old shape until then
    if (sessionsFor(planFor(p, w)).join(',') !== sessionsFor(planFor({ ...p, ...x }, w)).join(',')) d({ t: 'week', w, ov: { assign: {}, note: '', seen: true } })
    const f = freezePatch({ ...s, profile: { ...p, ...x } }, todayIso, true)
    if (f) d({ t: 'fuel', patch: f })
  }

  // ---------- Your goal: one row per thing set in onboarding, each opens its sheet ----------
  const race = p.race?.date ? p.race : null
  const raceKind = race?.kind ?? p.plannedRace ?? null
  const tg = p.target && p.target.date >= todayIso ? p.target : null
  const rt = p.retarget
  const ramp = rampNow(p, w, s.logs)
  const goalNote = rt && w < rt.from ? `Your new plan starts ${fmtDay(dateOf(p.startDate, rt.from, 0))}. This week stays as planned.`
    : ramp ? `Your new plan ramps in: week ${ramp.k + 1} of ${ramp.weeks}.` : null
  const openGoal = (k: GoalKind) => { haptic.tap(); setGoalSheet(k) }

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
  // Units (engine/units.ts): Metric or Imperial in one tap, then each dimension on its own (height, body weight, lifting
  // loads, distance and pace). Storage stays metric: every screen reads the profile, so a change shows everywhere at once.
  const un = unitsOf(p)
  // a units choice of her own retires the one-time units notice on Today (it never comes back on a later switch); the
  // unit chips on the other screens write through the same setter (ui/UnitChip.tsx useUnits)
  const { setUnits: putUnits } = useUnits()
  const setUnits = (x: Partial<Units>) => { haptic.pick(); putUnits({ ...un, ...x }) }
  const sys = systemOf(un)
  const lb = un.weight === 'lb', ftin = un.height === 'ftin'
  const dir = bodyDir(p.body)
  const noGoalAge = bd.age != null && bd.age < 18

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

  return (
    <div className="screen pf">
      <div className="tile row gap-12 pf-head">
        <span className="ico-circle"><Icon n="profile" s={24} /></span>
        <div className="stack grow">
          <span className="display pf-name">{p.name || 'Hybridman'}</span>
          <span className="tile-sub">{focusLabel(p)} · {p.days.length} days · {SETUP_LABEL[p.setup]}</span>
        </div>
      </div>

      {/* Everything set in onboarding, in one place. Each row opens a sheet: a draft, what changes, then Confirm. */}
      <Section t="Your goal">
        <div className="pf-goal">
          {goalNote && <p className="pf-line pf-ink pf-goal-note" role="status"><Icon n="calendar" s={16} />{goalNote}</p>}
          <GoalRow icon="program" t="Focus" v={focusLabel(p)} onOpen={() => openGoal('focus')} />
          <GoalRow icon="calendar" t="Training days" v={`${dayList(p.days)} · ${p.days.length} days`} onOpen={() => openGoal('days')} />
          <GoalRow icon="flag" t="Competition" v={raceKind ? `${RACE_LABEL[raceKind]} · ${race ? fmtDay(race.date) : 'no date yet'}` : 'None'} onOpen={() => openGoal('race')} />
          <GoalRow icon="target" t="Target" v={tg ? `${TARGET_LABEL[tg.kind]} · by ${fmtDay(tg.date)}` : 'None'} onOpen={() => openGoal('target')} />
          {!noGoalAge && !noGoal && (
            <GoalRow icon="goalweight" t="Body goal"
              v={!p.body ? 'Add your body numbers' : dir === 'keep' ? 'Keep my weight' : `${dir === 'lose' ? 'Lose' : 'Gain'} weight · ${lb ? `${kgToLb(p.body.goalKg!)} lb` : `${+p.body.goalKg!.toFixed(1)} kg`}`}
              onOpen={() => openGoal('body')} />
          )}
        </div>
      </Section>

      <Section t="Training">
        <div className="stack gap-12 pf-pad">
          <span className="pf-lbl">Lifting experience</span>
          <div className="seg">
            {(['beginner', 'intermediate', 'advanced'] as Experience[]).map((x) => <button key={x} className={p.experience === x ? 'on' : ''} onClick={() => patch({ experience: x, beginnerStart: undefined, ...(p.signup ? { signup: { ...p.signup, experienceFrom: 'profile' as const } } : {}) })}>{EXP_LABEL[x]}</button>)}
          </div>
          <span className="pf-lbl mt-8">Equipment</span>
          <div className="seg">
            {(['gym', 'home', 'dumbbells'] as EquipmentSetup[]).map((x) => <button key={x} className={p.setup === x ? 'on' : ''} onClick={() => patch({ setup: x })}>{SETUP_LABEL[x]}</button>)}
          </div>
          {!!p.notInGym?.length && (
            <>
              {/* v1.8 beta 5: moves she marked "Not in my gym" in a session (engine/swap.ts). Undo brings each back */}
              <span className="pf-lbl mt-8">Not in my gym</span>
              <div className="stack gap-8">
                {p.notInGym.map((n) => (
                  <div key={n.exId} className="row between gap-12">
                    <span className="pf-line pf-ink">{byId(n.exId)?.name ?? n.exId}</span>
                    <button className="chip" onClick={() => { haptic.pick(); d({ t: 'patch', p: undoNotInGymPatch(p, n.exId) }) }}>Bring it back</button>
                  </div>
                ))}
              </div>
              <span className="pf-line">Your plans leave these moves out.</span>
            </>
          )}
          {p.mode === 'hybrid' && (
            <>
              <div className="row between mt-8">
                <span className="pf-lbl">Run 30 min non-stop</span>
                <div className="seg" style={{ width: 170 }}>
                  <button className={p.runBase !== false ? 'on' : ''} onClick={() => patch({ runBase: true })}>Yes</button>
                  <button className={p.runBase === false ? 'on' : ''} onClick={() => patch({ runBase: false })}>Not yet</button>
                </div>
              </div>
              {p.runBase === false && <span className="pf-line">{walkStage(p, s.logs) == null ? 'Run-walk complete: you now run continuously.' : `Run-walk stage ${walkStage(p, s.logs)! + 1} of ${WALK_STAGES.length}.`}</span>}
              <div className="row between mt-8">
                <span className="pf-lbl">Recent 5K time</span>
                {p.fiveK != null
                  ? <button className="chip" onClick={() => { haptic.pick(); setSet5k(false); d({ t: 'patch', p: { fiveK: null } }) }}>I don’t know it</button>
                  : !set5k && <button className="chip" onClick={() => { haptic.pick(); setSet5k(true) }}>I know it</button>}
              </div>
              {p.fiveK != null || set5k ? (
                <>
                  <div className="row between">
                    {p.fiveK != null ? <Qty size="s" v={fmtClock(p.fiveK)} /> : <span className="pf-line">Slide to set</span>}
                    {p.fiveK != null && <span className="pf-line u-lbl">{fmtPaceU(p.fiveK / 5, un.distance)}<UnitChip dim="distance" /></span>}
                  </div>
                  <input className="slider" type="range" min={900} max={2700} step={15} value={p.fiveK ?? 1650} aria-label="5K time" aria-valuetext={p.fiveK != null ? fmtClock(p.fiveK) : 'Not set'} style={{ ['--p' as string]: ((p.fiveK ?? 1650) - 900) / 1800 }} onChange={(e) => d({ t: 'patch', p: { fiveK: +e.target.value } })} />
                </>
              ) : <span className="pf-line">Your runs go by feel. Add a recent time to get your paces in min per {un.distance === 'mi' ? 'mile' : 'km'}.</span>}
            </>
          )}
        </div>
      </Section>

      {/* Body numbers: on this phone only, never sent to support */}
      <Section t="Your body">
        <div className="pf-pad pf-rows">
          <div className="pf-row">
            <span className="lbl">Sex</span>
            <div className="seg pf-sex">
              {([['male', 'Male'], ['female', 'Female']] as const).map(([x, l]) => <button key={x} className={bd.sex === x ? 'on' : ''} aria-pressed={bd.sex === x} onClick={() => { haptic.pick(); setBody({ sex: x }) }}>{l}</button>)}
            </div>
          </div>
          {/* Age 16 to 80, the onboarding's range */}
          <BodyRow icon="age" label="Age" u="years"><Stepper label="Age" value={bd.age ?? null} step={1} placeholder="Add" onChange={(v) => setBody({ age: num(first(bd.age, v, 1, 30), 16, 80) })} /></BodyRow>
          {ftin ? (
            <BodyRow icon="height" label="Height" sub={bd.heightCm ? fmtFtIn(cmToIn(bd.heightCm)) : undefined} u={<><span className="u pf-in">in</span><UnitChip dim="height" /></>}>
              <Stepper label="Height" value={bd.heightCm ? cmToIn(bd.heightCm) : null} step={1} placeholder="Add" onChange={(v) => { const x = num(first(bd.heightCm ? cmToIn(bd.heightCm) : undefined, v, 1, bd.sex === 'female' ? 65 : 69), 48, 90); setBody({ heightCm: x == null ? undefined : inToCm(x) }) }} />
            </BodyRow>
          ) : (
            <BodyRow icon="height" label="Height" u={<UnitChip dim="height" />}><Stepper label="Height" value={bd.heightCm ?? null} step={1} placeholder="Add" onChange={(v) => setBody({ heightCm: num(first(bd.heightCm, v, 1, bd.sex === 'female' ? 165 : 175), 120, 230) })} /></BodyRow>
          )}
          {lb ? (
            <BodyRow icon="weight" label="Weight" u={<UnitChip dim="weight" />}><Stepper label="Weight" value={bd.weightKg ? kgToLb(bd.weightKg) : null} step={1} placeholder="Add" onChange={(v) => { const x = num(first(bd.weightKg ? kgToLb(bd.weightKg) : undefined, v, 1, bd.sex === 'female' ? 143 : 165), 66, 550); setBody({ weightKg: x == null ? undefined : lbToKg(x) }) }} /></BodyRow>
          ) : (
            <BodyRow icon="weight" label="Weight" u={<UnitChip dim="weight" />}><Stepper label="Weight" value={bd.weightKg ?? null} step={0.5} decimals={1} placeholder="Add" onChange={(v) => setBody({ weightKg: num(first(bd.weightKg, v, 0.5, bd.sex === 'female' ? 65 : 75), 30, 250, 0.5) })} /></BodyRow>
          )}
          <p className="pf-line pf-foot">{bodyDone(bd) || !Object.keys(bd).length ? `Stays on this phone. ${SAME}` : 'Add sex, age, height and weight to save.'}</p>
        </div>
      </Section>

      {/* Units: one Metric or Imperial choice, then each dimension on its own. Values are stored metric */}
      <Section t="Units">
        <div className="pf-pad pf-rows">
          <div className="pf-row">
            <span className="lbl">System<span className="sub">{sys === 'mixed' ? 'Your own mix' : 'Sets the 4 below'}</span></span>
            <div className="seg pf-sys" role="radiogroup" aria-label="Unit system">
              {([['metric', 'Metric', METRIC], ['imperial', 'Imperial', IMPERIAL]] as const).map(([k, l, u]) => (
                <button key={k} role="radio" className={sys === k ? 'on' : ''} aria-checked={sys === k} onClick={() => setUnits({ ...u })}>{l}</button>
              ))}
            </div>
          </div>
          <UnitRow label="Height" value={un.height} items={[['cm', 'cm'], ['ftin', 'ft in']]} set={(height) => setUnits({ height })} />
          <UnitRow label="Body weight" value={un.weight} items={[['kg', 'kg'], ['lb', 'lb']]} set={(weight) => setUnits({ weight })} />
          <UnitRow label="Lifting loads" value={un.load} items={[['kg', 'kg'], ['lb', 'lb']]} set={(load) => setUnits({ load })} />
          <UnitRow label="Distance and pace" value={un.distance} items={[['km', 'km'], ['mi', 'mi']]} set={(distance) => setUnits({ distance })} />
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
            {/* Spec 8.1: the check-in reminder, only while a check-in cycle runs. Off by default. Sent with Coach messages */}
            {(native || dev) && rem.on && checkInDueDate(s) && (
              <button className="li" role="switch" aria-checked={rem.checkins} onClick={() => setRem({ checkins: !rem.checkins })}>
                <span className="ico-circle sm"><Icon n="calendar" s={18} /></span>
                <div className="grow stack"><span className="t">Check-in reminder</span><span className="s">A private note when your 4-week check-in is due.</span></div>
                <span className={`toggle ${rem.checkins ? 'on' : ''}`} />
              </button>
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

      {/* Coach messages are local notifications: the phone app only (dev mode shows the section on the web for previews).
          3 controls, the second and third only when the first is on (spec 8.1). */}
      {(native || dev) && (
        <Section t="Coach messages">
          <button className="li" role="switch" aria-checked={rem.on} onClick={() => setRem({ on: !rem.on })}>
            <span className="ico-circle sm"><Icon n="chat" s={18} /></span>
            <div className="grow stack"><span className="t">Coach messages</span><span className="s">{rem.on ? 'A short note before each session, at your usual time. Rest days stay quiet.' : 'Your plan keeps adapting in the app.'}</span></div>
            <span className={`toggle ${rem.on ? 'on' : ''}`} />
          </button>
          {rem.on && (
            <>
              <div className="stack gap-12 pf-pad">
                <span className="pf-lbl">Timing</span>
                <div className="seg" role="radiogroup" aria-label="Timing">
                  <button role="radio" aria-checked={rem.timing === 'smart'} className={rem.timing === 'smart' ? 'on' : ''} onClick={() => setRem({ timing: 'smart' })}>Smart</button>
                  <button role="radio" aria-checked={rem.timing === 'fixed'} className={rem.timing === 'fixed' ? 'on' : ''} onClick={() => setRem({ timing: 'fixed' })}>Fixed time</button>
                </div>
                {rem.timing === 'fixed' && (
                  <div className="row gap-8" style={{ justifyContent: 'space-between' }}>
                    <span style={{ font: '700 15px/1.25 var(--text)', color: 'var(--ink)' }}>Time</span>
                    <div className="row gap-8">
                      <button className="icon-btn" style={{ width: 44, height: 44 }} aria-label="15 minutes earlier" disabled={fixedMin <= 7 * 60} onClick={() => setFixed(Math.max(7 * 60, fixedMin - 15))}><Icon n="minus" s={14} /></button>
                      <span className="num" style={{ width: 84, textAlign: 'center' }}>{ampm(rem.hour, rem.minute)}</span>
                      <button className="icon-btn" style={{ width: 44, height: 44 }} aria-label="15 minutes later" disabled={fixedMin >= 21 * 60} onClick={() => setFixed(Math.min(21 * 60, fixedMin + 15))}><Icon n="plus" s={14} /></button>
                    </div>
                  </div>
                )}
                {coach && <span className="pf-line">{usTimes(rem.weekly ? coach.timing : coach.timing.replace(/\s*Sunday recap at [^.]+\./, ''))}</span>}
                {coach && rem.timing === 'smart' && coach.habits.filter((h) => h.startsWith('Usual start')).slice(0, 1).map((h) => <span key={h} className="pf-line pf-ink">{usTimes(h)}</span>)}
              </div>
              <button className="li" role="switch" aria-checked={rem.weekly} onClick={() => setRem({ weekly: !rem.weekly })}>
                <span className="ico-circle sm"><Icon n="plan" s={18} /></span>
                <div className="grow stack"><span className="t">Sunday recap</span><span className="s">Your week and the week ahead, Sundays at 7:00 PM. A Sunday session keeps its own note instead.</span></div>
                <span className={`toggle ${rem.weekly ? 'on' : ''}`} />
              </button>
              {coach && coach.next.length > 0 && (
                <button className="li" onClick={() => { haptic.tap(); setSheet('coach') }}>
                  <span className="ico-circle sm"><Icon n="clock" s={18} /></span>
                  <div className="grow stack"><span className="t">Next message: {msgWhen(coach.next[0].day, coach.next[0].time)}</span><span className="s">{coach.next[0].title}</span></div>
                  <Icon n="chevron" s={16} />
                </button>
              )}
            </>
          )}
          {rem.on && perm && perm !== 'granted' && !remMsg && <p className="pf-line pf-pad" role="status">Notifications are off for Hybridman. Turn them on in your phone settings, then try again.</p>}
          {rem.on && perm === 'granted' && muted.has('training') && <p className="pf-line pf-pad" role="status">Training messages are muted in your phone settings.</p>}
          {remMsg && <p className="pf-line pf-pad" role="status">{remMsg}</p>}
        </Section>
      )}

      <Section t="Your data">
        <div className="stack gap-8 pf-pad">
          <span className="pf-line">Your plan and history are saved on this phone only. Save a backup file to keep them if you change or reset your phone.</span>
          <span className="pf-line pf-ink">{s.lastBackup ? `Last backup: ${fmtDate(parseIso(s.lastBackup))}${backupAge && backupAge > 30 ? `, ${backupAge} days ago` : ''}.` : 'No backup yet.'}</span>
        </div>
        <button className="li" onClick={async () => { haptic.tap(); if (await saveBackup(s)) { track('backup_exported', { from: 'profile' }); haptic.win(); d({ t: 'set', patch: { lastBackup: iso(todayLocal()) } }) } }}><span className="ico-circle sm"><Icon n="download" s={18} /></span><span className="grow t">Save a backup</span><Icon n="chevron" s={16} /></button>
        <button className="li" onClick={() => { haptic.tap(); fileRef.current?.click() }}><span className="ico-circle sm"><Icon n="upload" s={18} /></span><span className="grow t">Restore from a backup</span><Icon n="chevron" s={16} /></button>
        <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = ''
          if (!f) return
          const r = await readBackup(f)
          if (r.error) { setRestoreErr(r.error); setRestore(null) } else { setRestoreErr(null); setRestore(r.state!) }
          setSheet('restore')
        }} />
        {/* Restore purchases (docs/paywall.md "Superwall setup"): with Superwall live, our paywall (and its restore link)
            is never shown, so the store restore lives here too. */}
        {superwall() && (
          <>
            <button className="li" onClick={async () => {
              haptic.tap(); setBuyNote(null)
              const r = await superwall()!.restore().catch(() => 'error' as const)
              if (r === 'restored') { track('purchase_restored', { via: 'superwall' }); haptic.win() }
              setBuyNote(r === 'restored' ? 'Your subscription is back on this phone.' : r === 'none' ? 'No subscription found on this store account.' : 'The store did not answer. Check your connection and try again.')
            }}><span className="ico-circle sm"><Icon n="download" s={18} /></span><span className="grow t">Restore purchases</span><Icon n="chevron" s={16} /></button>
            {buyNote && <p className="pf-line pf-pad">{buyNote}</p>}
          </>
        )}
        {/* Anonymous usage data (docs/analytics.md): shown only when this build carries a PostHog key. Off stops it at
            once and is kept on this phone. */}
        {analytics.configured() && (
          <>
            <button className="li" role="switch" aria-checked={share} onClick={() => { haptic.tap(); const v = !share; analytics.setSharing(v); setShare(v) }}>
              <span className="ico-circle sm"><Icon n="info" s={18} /></span>
              <span className="grow t">Share anonymous usage data</span>
              <span className={`toggle ${share ? 'on' : ''}`} />
            </button>
            <p className="pf-line pf-pad">The screens you open and key steps, like finishing a session, with a random id and no name. Your body, food, weight and training numbers stay on this phone.</p>
          </>
        )}
      </Section>

      <Section t="Your coach">
        <a className="li pf-coach" href={COACH_URL} target="_blank" rel="noopener noreferrer" onClick={() => haptic.tap()}>
          <img src="/media/diogo-avatar.jpg" alt="" />
          <div className="grow stack"><span className="t">Train 1-to-1 with Diogo</span><span className="s">Your plan follows his method: loads, deloads, lifting and running.</span></div>
          <Icon n="chevron" s={16} />
        </a>
      </Section>

      <Section t="About">
        <button className="li" onClick={() => { haptic.tap(); setSheet('rules') }}><span className="ico-circle sm"><Icon n="info" s={18} /></span><span className="grow t">How your plan works</span><Icon n="chevron" s={16} /></button>
        <button className="li" onClick={() => { haptic.tap(); setSheet('glossary') }}><span className="ico-circle sm"><Icon n="library" s={18} /></span><span className="grow t">Glossary</span><Icon n="chevron" s={16} /></button>
        {dev && <button className="li" onClick={() => { haptic.tap(); setSheet('demo') }}><span className="ico-circle sm"><Icon n="spark" s={18} /></span><span className="grow t">Load 3 weeks of demo training</span><span className="chip">Dev</span></button>}
        <button className="li" onClick={() => { haptic.tap(); setSheet('reset') }}><span className="ico-circle sm pf-red"><Icon n="close" s={18} /></span><span className="grow t" style={{ color: 'var(--red)' }}>Start over</span></button>
      </Section>
      <p className="center tiny dim"><span style={{ whiteSpace: 'nowrap' }}>Hybridman: Muscles &amp; Miles</span> · <span style={{ whiteSpace: 'nowrap' }}>Method PHYSIQUE by Diogo</span>{APP_VERSION && APP_VERSION !== '0.0.0' ? <><br />v{APP_VERSION}</> : null}</p>

      <Sheet open={!!goalSheet} onClose={() => setGoalSheet(null)} name="sheet_goal">
        {goalSheet && <GoalSheet key={goalSheet} kind={goalSheet} onDone={() => setGoalSheet(null)} />}
      </Sheet>
      <Sheet open={sheet === 'hr'} onClose={() => setSheet(null)} name="sheet_hr_setup"><HrSetupForm value={p.hr} onSave={(h) => { d({ t: 'patch', p: { hr: h } }); setSheet(null) }} /></Sheet>
      <Sheet open={sheet === 'health'} onClose={() => setSheet(null)} name="sheet_health">
        <HealthForm sex={sexF} value={flags ?? null} layout="sheet" onDone={(f) => { d({ t: 'fuel', patch: healthPatch(s, f, todayIso) }); setSheet(null) }} />
      </Sheet>
      <Sheet open={sheet === 'delbody'} onClose={() => setSheet(null)} name="sheet_delete_body">
        <div className="stack gap-12">
          <h3 className="display d-m">Delete your body data?</h3>
          <p className="small muted">Removes your sex, age, height, weight, goal weight and health answers from this phone. {SAME}</p>
          <button className="btn" style={{ color: 'var(--red)' }} onClick={() => { haptic.tap(); d({ t: 'fuel', patch: deleteBodyPatch(s) }); setBd({}); setSheet(null) }}>Delete my body data</button>
        </div>
      </Sheet>
      <Sheet open={sheet === 'coach'} onClose={() => setSheet(null)} name="sheet_coach">
        {coach && (
          <div className="stack gap-16">
            <div className="stack gap-8">
              <span className="eyebrow">Coach messages</span>
              <h3 className="display d-m">What the coach <em>knows</em></h3>
            </div>
            <div className="stack gap-8">
              {rem.timing === 'smart' && coach.habits.map((h) => <span key={h} className="pf-line pf-ink">{usTimes(h)}</span>)}
              <span className="pf-line">{usTimes(coach.timing)} It reads your app visits and session starts on this phone only.</span>
            </div>
            <div className="stack gap-12">
              <span className="pf-lbl">Next messages</span>
              {coach.next.slice(0, 3).map((x) => (
                <div key={x.day + x.time} className="stack gap-4">
                  <span className="tiny dim">{msgWhen(x.day, x.time)}</span>
                  <span style={{ font: '700 15px/1.25 var(--text)', color: 'var(--ink)' }}>{x.title}</span>
                  <span className="pf-line pf-ink">{x.body}</span>
                  <span className="pf-line">{usTimes(x.why)}</span>
                </div>
              ))}
              <span className="pf-line">The plan updates each time you open the app or log a session, so these can change.</span>
            </div>
          </div>
        )}
      </Sheet>
      <Sheet open={sheet === 'rules'} onClose={() => setSheet(null)} name="sheet_plan_rules"><HowItWorks /></Sheet>
      <Sheet open={sheet === 'glossary'} onClose={() => setSheet(null)} name="sheet_glossary">
        <div className="stack gap-12">
          <span className="eyebrow">Glossary</span>
          <h3 className="display d-m">Words in your plan</h3>
          <div className="stack gap-12" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
            {GLOSSARY.map((t) => <div key={t.k} className="stack gap-4"><span style={{ fontWeight: 700 }}>{t.word}</span><span className="small muted">{t.def}</span></div>)}
          </div>
        </div>
      </Sheet>
      <Sheet open={sheet === 'restore'} onClose={() => { setSheet(null); setRestore(null) }} name="sheet_restore">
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
        <Sheet open={sheet === 'demo'} onClose={() => setSheet(null)} name="sheet_demo">
          <div className="stack gap-12">
            <span className="eyebrow">Dev mode</span>
            <h3 className="display d-m">Load demo training?</h3>
            <p className="small muted">Replaces your history with 3 weeks of sample sessions, built by the real engine. There is no undo: save a backup first to keep your own.</p>
            <button className="btn lime" onClick={() => { d({ t: 'replace', s: buildDemo(p) }); haptic.win(); setSheet(null) }}>Load demo</button>
          </div>
        </Sheet>
      )}
      <Sheet open={sheet === 'reset'} onClose={() => setSheet(null)} name="sheet_start_over">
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
/** One unit row: the label and a two-way switch. */
function UnitRow<T extends string>({ label, value, items, set }: { label: string; value: T; items: [T, string][]; set: (v: T) => void }) {
  return (
    <div className="pf-row">
      <span className="lbl">{label}</span>
      <div className="seg pf-unit" role="radiogroup" aria-label={`${label} unit`}>
        {items.map(([k, l]) => <button key={k} role="radio" className={value === k ? 'on' : ''} aria-checked={value === k} onClick={() => { if (value !== k) set(k) }}>{l}</button>)}
      </div>
    </div>
  )
}

function Section({ t, children }: { t: string; children: ReactNode }) {
  return (
    <section className="pf-sec">
      <h2 className="pf-title">{t}</h2>
      <div className="tile pf-tile">{children}</div>
    </section>
  )
}

/** One body number: icon, label, stepper, unit. */
/** u: the unit, a word ("years") or the unit chip (height, weight: switches the unit app-wide). */
function BodyRow({ icon, label, sub, u, children }: { icon: IconName; label: string; sub?: string; u: ReactNode; children: ReactNode }) {
  return (
    <div className="pf-row">
      <span className="ico-circle sm"><Icon n={icon} s={18} /></span>
      <span className="lbl">{label}{sub && <span className="sub">{sub}</span>}</span>
      {children}
      {typeof u === 'string' ? <span className="u">{u}</span> : u}
    </div>
  )
}

/** One goal row: icon, what it is, its value, a chevron. Opens its sheet. */
function GoalRow({ icon, t, v, onOpen }: { icon: IconName; t: string; v: string; onOpen: () => void }) {
  return (
    <button className="li" onClick={onOpen}>
      <span className="ico-circle sm"><Icon n={icon} s={18} /></span>
      <div className="grow stack"><span className="t">{t}</span><span className="s">{v}</span></div>
      <Icon n="chevron" s={16} />
    </button>
  )
}
