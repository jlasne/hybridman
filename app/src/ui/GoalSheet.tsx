// The goal editor (v1.8): one sheet per thing set in onboarding (focus, training days, competition, target, body goal).
// She makes a draft, sees what changes in short lines (engine/retarget.ts retargetPreview: sessions in and out, minutes
// and sets before and after, when it starts, how it ramps), then confirms with the one lime button. A training change
// starts today when nothing was logged this week, else next Monday, and run time and hard sets ramp in over 1 to 3
// weeks. The body goal changes no training: it only moves the daily fuel. Body numbers stay on the phone.
import { useMemo, useState } from 'react'
import { Icon, Qty, Stepper, haptic, type IconName } from './kit'
import { UnitChip } from './UnitChip'
import { useStore } from '../store'
import { retarget, retargetPreview } from '../engine/retarget'
import { DAY_SHORT, addDays, dateOf, fmtDay, fmtDur, iso, parseIso, todayLocal, weekIndexOf } from '../engine/dates'
import { RaceLeadAsk } from './RaceLead'
import { asksLead, leadPatch, type RaceLead } from '../engine/target'
import { RACE_KINDS, RACE_LABEL, RACE_TRAINS, TARGET_LABEL } from '../engine/coach'
import { SAME, makeTarget, targetChoices, targetKinds } from '../engine/target'
import { weeklyTime, weeksAway } from '../engine/onboarding'
import { applyFuel, bodyPatch, freezePatch, fuelTarget, makeWeightPatch, type FuelPatch } from '../engine/fuel'
import { MODE_BAND, goalAllowed, goalEstimate, goalEstimateLine, meetLineOf, meetPreview, meetRace } from '../engine/nutrition'
import { kgToLb, lbToKg, unitsOf } from '../engine/units'
import type { AppState, BodyStats, Mode, Priority, Profile, Race, RaceKind, Target, TargetKind, TargetWeeks } from '../engine/types'

export type GoalKind = 'focus' | 'days' | 'race' | 'target' | 'body'
/** The most a gain goal can add: 20 kg (44 lb), as in onboarding. */
const GAIN_MAX_KG = 20

/** The 4 focus answers: strength only, then the 3 hybrid priorities. */
export const FOCUS: { k: string; mode: Mode; priority?: Priority; t: string; icon: IconName }[] = [
  { k: 'strength-only', mode: 'strength', t: 'Strength only', icon: 'dumbbell' },
  { k: 'strength', mode: 'hybrid', priority: 'strength', t: 'Strength first', icon: 'lift' },
  { k: 'balanced', mode: 'hybrid', priority: 'balanced', t: 'Balanced', icon: 'program' },
  { k: 'run', mode: 'hybrid', priority: 'run', t: 'Running first', icon: 'run' },
]
export const focusKey = (p: Profile) => (p.mode === 'strength' ? 'strength-only' : p.priority ?? 'balanced')
export const focusLabel = (p: Profile) => FOCUS.find((f) => f.k === focusKey(p))!.t

/** The goal weight's direction: lose, gain or keep. */
export type BodyDir = 'lose' | 'gain' | 'keep'
export const bodyDir = (b?: Partial<BodyStats>): BodyDir => (b?.goalKg == null || b.weightKg == null || b.goalKg === b.weightKg ? 'keep' : b.goalKg < b.weightKg ? 'lose' : 'gain')

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

export function GoalSheet({ kind, onDone }: { kind: GoalKind; onDone: () => void }) {
  const { s, d } = useStore()
  const p = s.profile!
  const today = todayLocal()
  const todayIso = iso(today)
  const cur = Math.max(0, weekIndexOf(p.startDate, today))

  // ---------- the draft ----------
  const raceNow: Race | null = p.race?.date ? p.race : null
  const [focus, setFocus] = useState(focusKey(p))
  const [days, setDays] = useState<number[]>([...p.days].sort((a, b) => a - b))
  const [dayWarn, setDayWarn] = useState(false)
  const [raceKind, setRaceKind] = useState<RaceKind | null>(raceNow?.kind ?? p.plannedRace ?? null)
  const [raceDate, setRaceDate] = useState<string>(raceNow?.date ?? '')
  const [lead, setLead] = useState<RaceLead | null>(null)
  // Race dates: tomorrow to 365 days, as in onboarding. A race already set keeps its date while it stands
  const dMin = iso(addDays(today, 1)), dMax = iso(addDays(today, 365))
  // Strength first adds or changes a race the plan trains for: the onboarding question again (ui/RaceLead.tsx)
  const askLead = kind === 'race' && asksLead(p, raceKind, raceDate) && (raceNow?.kind !== raceKind || raceNow?.date !== raceDate)
  const [target, setTarget] = useState<Target | undefined>(p.target)
  const [when, setWhen] = useState<'auto' | 'next'>('auto')

  const change: Partial<Profile> = useMemo(() => {
    if (kind === 'focus') { const f = FOCUS.find((x) => x.k === focus)!; return f.mode === 'strength' ? { mode: 'strength' } : { mode: 'hybrid', priority: f.priority } }
    if (kind === 'days') return { days }
    if (kind === 'race') return raceKind && raceDate ? { race: { ...(raceNow?.kind === raceKind ? { km: raceNow.km, trail: raceNow.trail } : {}), kind: raceKind, date: raceDate }, plannedRace: undefined, ...(askLead ? leadPatch(lead) : {}) } : { race: null, plannedRace: raceKind ?? undefined }
    if (kind === 'target') return { target }
    return {}
  }, [kind, focus, days, raceKind, raceDate, target, askLead, lead])
  const dirty = kind === 'focus' ? focus !== focusKey(p)
    : kind === 'days' ? !same(days, [...p.days].sort((a, b) => a - b))
    : kind === 'race' ? !same({ r: change.race, k: change.plannedRace }, { r: raceNow, k: raceNow ? undefined : p.plannedRace })
    : kind === 'target' ? !same(target, p.target) : false
  const draft: Profile = { ...p, ...change }
  const valid = kind === 'days' ? days.length >= 2 && days.length <= 6
    : kind === 'race' ? (!raceDate || raceDate === raceNow?.date || (raceDate >= dMin && raceDate <= dMax)) && (!askLead || lead != null) : true
  const pv = useMemo(() => (kind !== 'body' && dirty && valid ? retargetPreview({ profile: p, logs: s.logs }, change, today, when) : null), [kind, dirty, valid, change, when, s.logs]) // eslint-disable-line react-hooks/exhaustive-deps

  const confirm = () => {
    const r = retarget({ profile: p, logs: s.logs }, change, today, when)
    haptic.win()
    d({ t: 'patch', p: r.patch })
    if (r.resetWeek) d({ t: 'week', w: cur, ov: { assign: {}, note: '', seen: true } })
    const f = freezePatch({ ...s, profile: { ...p, ...r.patch } }, todayIso, true)
    if (f) d({ t: 'fuel', patch: f })
    onDone()
  }

  if (kind === 'body') return <BodyGoal onDone={onDone} />

  // ---------- the parts ----------
  const tKinds = targetKinds(draft.mode)
  const tList: TargetKind[] = target && !tKinds.includes(target.kind) ? [...tKinds, target.kind] : tKinds
  const choices = targetChoices(p)
  const kinds = RACE_KINDS.filter((k) => p.mode === 'hybrid' || !RACE_TRAINS[k] || k === raceKind)
  const trains = !!raceKind && p.mode === 'hybrid' && RACE_TRAINS[raceKind]
  /** What the race date does, in 1 line (dates, not plan week numbers). */
  const raceLine = (() => {
    if (!raceKind) return 'No competition. Your plan stays on its 4-week blocks.'
    if (!raceDate) return trains ? 'Add the date and the 2 weeks before it get lighter.' : `A countdown on Today. ${SAME}`
    if (raceDate !== raceNow?.date && (raceDate < dMin || raceDate > dMax)) return `Pick a date between tomorrow and ${fmtDay(dMax)}.`
    const N = weekIndexOf(p.startDate, parseIso(raceDate)) + 1
    const away = weeksAway(raceDate)
    const a = away === 0 ? 'This week.' : away === 1 ? '1 week away.' : `${away} weeks away.`
    if (!trains) return `${a} ${SAME}`
    return N - (cur + 1) <= 1 ? `${a} Your plan is lighter until race day.` : `${a} From ${fmtDay(dateOf(p.startDate, N - 2, 0))}, the 2 weeks before it get lighter.`
  })()
  const wt = kind === 'days' && valid ? weeklyTime({ ...draft }) : null

  const head: Record<Exclude<GoalKind, 'body'>, [string, string]> = {
    focus: ['Your goal', 'What do you train for?'],
    days: ['Your week', 'Which days can you train?'],
    race: ['Competition', 'Your next competition'],
    target: ['Target', 'Your target'],
  }
  // The focus sheet already shows the new focus: its "Strength first becomes Running first." line would repeat it.
  // With the Start today / Next Monday choice on screen, the "Starts ..." line would repeat it too.
  const toggle = !!pv && pv.canStartToday && !pv.same
  const lines = pv ? [...new Set(pv.lines)].filter((l) => (kind !== 'focus' || !l.includes(' becomes ')) && !(toggle && l.startsWith('Starts '))) : []
  // One weekly time on screen: the tile reads the same week as the "What changes" lines
  const tileN = pv ? pv.after.sessions : wt?.n ?? 0
  const tileT = pv ? fmtDur(pv.after.minutes, 15) : wt?.label ?? ''

  return (
    <div className="stack gap-16 gl">
      <div className="stack gap-8">
        <span className="eyebrow">{head[kind][0]}</span>
        <h3 className="display d-m">{head[kind][1]}</h3>
      </div>

      {kind === 'focus' && (
        <div className={`gl-list ${dirty ? 'compact' : ''}`}>
          {FOCUS.map((f) => {
            const on = focus === f.k
            return (
              <button key={f.k} className={`answer-card ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => { haptic.pick(); setFocus(f.k) }}>
                <span className="ico"><Icon n={f.icon} s={20} /></span>
                <span className="t">{f.t}</span>
                <span className="tick"><Icon n="check" s={14} /></span>
              </button>
            )
          })}
        </div>
      )}

      {kind === 'days' && (
        <div className="stack gap-12">
          <div className="days">
            {DAY_SHORT.map((dn, k) => {
              const on = days.includes(k)
              return <button key={k} className={`day-btn ${on ? 'on' : ''}`} aria-pressed={on} aria-label={dn} style={{ height: 44 }} onClick={() => {
                const next = on ? days.filter((x) => x !== k) : [...days, k].sort((a, b) => a - b)
                haptic.pick(); setDayWarn(next.length < 2 || next.length > 6); setDays(next)
              }}>{dn.slice(0, 2)}</button>
            })}
          </div>
          {dayWarn || !valid ? <p className="gl-line" role="status">Pick 2 to 6 days.</p>
            : wt && <div className="row gap-16"><Qty v={tileN} u={tileN === 1 ? 'session' : 'sessions'} size="s" /><Qty v={tileT} u="a week" size="s" /></div>}
        </div>
      )}

      {kind === 'race' && (
        <div className="stack gap-12">
          <div className="chip-row gl-chips">
            {kinds.map((k) => <button key={k} className={`chip ${raceKind === k ? 'on' : ''}`} aria-pressed={raceKind === k} onClick={() => { haptic.pick(); setRaceKind(raceKind === k ? null : k); if (raceKind === k) setRaceDate('') }}>{RACE_LABEL[k]}</button>)}
          </div>
          {raceKind && (
            <div className="pf-date">
              <label className="pf-field">
                <Icon n="calendar" s={18} />
                <input type="date" aria-label={`${RACE_LABEL[raceKind]} date`} value={raceDate} min={dMin} max={dMax} onChange={(e) => setRaceDate(e.target.value)} />
              </label>
              <button className={`chip ${raceDate ? '' : 'on'}`} aria-pressed={!raceDate} onClick={() => { haptic.pick(); setRaceDate('') }}>No date yet</button>
            </div>
          )}
          <p className="gl-line">{raceLine}</p>
          {askLead && <RaceLeadAsk value={lead} onPick={setLead} />}
          {raceKind && <button className="btn ghost sm gl-remove" onClick={() => { haptic.pick(); setRaceKind(null); setRaceDate('') }}>No competition</button>}
        </div>
      )}

      {kind === 'target' && (
        <div className="stack gap-12">
          <div className="chip-row gl-chips">
            {draft.mode === 'hybrid' && <button className={`chip ${!target ? 'on' : ''}`} aria-pressed={!target} onClick={() => { haptic.pick(); setTarget(undefined) }}>Become a hybrid athlete</button>}
            {tList.map((k) => <button key={k} className={`chip ${target?.kind === k ? 'on' : ''}`} aria-pressed={target?.kind === k}
              onClick={() => { haptic.pick(); setTarget(makeTarget(p, k, target?.weeks ?? 12)) }}>{TARGET_LABEL[k]}</button>)}
          </div>
          {target && (
            <div className="pf-weeks">
              {choices.map((c) => {
                const on = target.weeks === c.weeks
                return (
                  <button key={c.weeks} className={`pf-wk ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => { haptic.pick(); setTarget(makeTarget(p, target.kind, c.weeks as TargetWeeks)) }}>
                    <Qty size="s" v={c.weeks} u="weeks" />
                    <span className="when">{fmtDay(c.date)}</span>
                  </button>
                )
              })}
            </div>
          )}
          {target && draft.mode !== 'hybrid' && <button className="btn ghost sm gl-remove" onClick={() => { haptic.pick(); setTarget(undefined) }}>No target</button>}
        </div>
      )}

      {/* A competition or target that changes no typical week: the line above already says what it does */}
      {pv && !(pv.same && (kind === 'race' || kind === 'target')) && (
        <div className="gl-change" aria-live="polite">
          <span className="eyebrow meta">What changes</span>
          {/* When it starts comes first, so it stays in view over the sticky Confirm on small phones */}
          {toggle && (
            <div className="seg gl-when">
              <button className={when === 'auto' ? 'on' : ''} aria-pressed={when === 'auto'} onClick={() => { haptic.pick(); setWhen('auto') }}>Start today</button>
              <button className={when === 'next' ? 'on' : ''} aria-pressed={when === 'next'} onClick={() => { haptic.pick(); setWhen('next') }}>Next Monday</button>
            </div>
          )}
          <ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul>
        </div>
      )}

      <button className="btn lime" disabled={!dirty || !valid} onClick={confirm}>Confirm change</button>
    </div>
  )
}

/** The body goal: lose, gain or keep, then the goal weight in her units. Changes no training, only the daily fuel.
 *  One editor for Profile and the Fuel tab (Dec 17, 2026): the onboarding's checks (BMI floor refusal, 20 kg gain at
 *  most, the 2% band, the meet switch, a first goal 5% away) and the goal estimate at the pace she really gets.
 *  onDone(next): the state as saved, so the host can ask what a new loss goal needs (health question, check-in). */
export function BodyGoal({ onDone }: { onDone: (next?: AppState) => void }) {
  const { s, d } = useStore()
  const p = s.profile!
  const todayIso = iso(todayLocal())
  const b = p.body
  const u = unitsOf(p)
  const lb = u.weight === 'lb'
  const [dir, setDir] = useState<BodyDir>(bodyDir(b))
  const [goal, setGoal] = useState<number | null>(b?.goalKg ?? null)
  const [mw, setMw] = useState(!!s.nutrition?.makeWeight) // R15: "Make weight for my meet"
  if (!b || !b.sex || !b.age || !b.heightCm || !b.weightKg) {
    return (
      <div className="stack gap-12 gl">
        <span className="eyebrow">Your body</span>
        <h3 className="display d-m">Your body goal</h3>
        <p className="gl-line">Add your sex, age, height and weight in Your body first. They stay on this phone.</p>
      </div>
    )
  }
  // The first goal sits 5% away, outside the 2% band where the plan eats at maintenance (nutrition.ts MODE_BAND)
  const start = (x: 'lose' | 'gain') => { const g = b.weightKg * (x === 'lose' ? 0.95 : 1.05); return lb ? lbToKg(kgToLb(g)) : Math.round(g * 2) / 2 }
  const pick = (x: BodyDir) => {
    haptic.pick(); setDir(x)
    if (x === 'keep') setGoal(null)
    else if (bodyDir({ ...b, goalKg: goal ?? undefined }) !== x) setGoal(start(x))
  }
  // A gain goal adds 20 kg (44 lb) at most, as in onboarding (docs/nutrition.md)
  const maxKg = Math.min(250, b.weightKg + GAIN_MAX_KG)
  const goalKg = dir === 'keep' ? undefined : goal ?? undefined
  const wrongWay = goalKg != null && bodyDir({ ...b, goalKg }) !== dir
  const tooLow = goalKg != null && dir === 'lose' && goalAllowed(b, goalKg) === 'too-low'
  const inBand = goalKg != null && !wrongWay && Math.abs(goalKg - b.weightKg) <= MODE_BAND * b.weightKg
  const next: BodyStats = { ...b, goalKg }
  if (next.goalKg == null) delete next.goalKg
  // R15: a dated powerlifting or streetlifting meet offers the switch; off without a goal
  const meetR = meetRace(p, todayIso)
  const meetOn = !!meetR && mw && goalKg != null && !inBand
  const dirty = (b.goalKg ?? null) !== (goalKg ?? null) || (!!meetR && meetOn !== !!s.nutrition?.makeWeight)
  const ok = dirty && !wrongWay && !tooLow
  // What changes: the daily fuel, before and after, when both are plain numbers
  const kcal = (st: typeof s) => { const t = fuelTarget(st, todayIso)?.target; return t && !t.kcalHidden && !t.excluded && t.kcal != null ? t.kcal : null }
  const patch: FuelPatch = (() => {
    const bp = bodyPatch(s, next, todayIso)
    return meetR ? { ...bp, nutrition: { ...bp.nutrition, ...makeWeightPatch(meetOn).nutrition } } : bp
  })()
  const nextS = applyFuel(s, patch)
  const before = kcal(s)
  const after = ok ? kcal(nextS) : null
  // The meet line as the Dashboard will show it, else the preview with weekly weigh-ins (before the check-in, say)
  const meetTxt = meetOn && !tooLow && !wrongWay ? (fuelTarget(nextS, todayIso)?.target.meetLine ?? (() => { const m = meetPreview(nextS.profile!, b.weightKg, goalKg!, todayIso); return m ? meetLineOf(p, m) : null })()) : null
  const shown = (kg: number) => (lb ? kgToLb(kg) : +kg.toFixed(1))
  const save = () => {
    haptic.win()
    d({ t: 'fuel', patch })
    onDone(nextS)
  }
  // How long, at the pace she really gets: her weigh-in feedback as the target has it now (250 kcal without it), the
  // gain pace of her level (nutrition.ts goalEstimate). A meet line replaces it: the meet sets the pace.
  const fb = fuelTarget(s, todayIso)?.target.feedbackWeeks ?? 0
  const est = ok && goalKg != null && !inBand && !meetTxt ? goalEstimate(p, b.weightKg, goalKg, todayIso, fb) : null
  // The same icons as the onboarding: flame for losing, fist for gaining, the scale for keeping
  const DIRS: [BodyDir, string, IconName][] = [['lose', 'Lose fat', 'flame'], ['gain', 'Build muscle', 'fist'], ['keep', 'Maintain my weight', 'scale']]
  return (
    <div className="stack gap-16 gl">
      <div className="stack gap-8">
        <span className="eyebrow">Your body</span>
        <h3 className="display d-m">Your body goal</h3>
      </div>
      <div className="gl-list">
        {DIRS.map(([k, t, ic]) => (
          <button key={k} className={`answer-card ${dir === k ? 'on' : ''}`} aria-pressed={dir === k} onClick={() => pick(k)}>
            <span className="ico"><Icon n={ic} s={20} /></span>
            <span className="t">{t}{k === 'keep' && <span className="s">Fuel your training at maintenance.</span>}</span>
            <span className="tick"><Icon n="check" s={14} /></span>
          </button>
        ))}
      </div>
      {dir !== 'keep' && (
        <div className="pf-row gl-goal">
          <span className="lbl">Goal weight<span className="sub">Today {shown(b.weightKg)} {u.weight}</span></span>
          <Stepper label="Goal weight" value={goal == null ? null : shown(goal)} step={lb ? 1 : 0.5} decimals={lb ? 0 : 1}
            onChange={(v) => setGoal(v == null ? null : lb ? lbToKg(Math.min(kgToLb(maxKg), Math.max(66, Math.round(v)))) : Math.min(maxKg, Math.max(30, Math.round(v * 2) / 2)))} />
          <UnitChip dim="weight" />
        </div>
      )}
      {dir !== 'keep' && meetR && (
        <button className="li gl-meet" role="switch" aria-checked={meetOn} onClick={() => { haptic.pick(); setMw(!mw) }}>
          <span className="ico-circle sm"><Icon n="trophy" s={18} /></span>
          <span className="grow stack"><span className="t">Make weight for my meet</span><span className="s">{fmtDay(meetR.date)}</span></span>
          <span className={`toggle ${meetOn ? 'on' : ''}`} />
        </button>
      )}
      {meetTxt && <p className="gl-line" role="status">{meetTxt}</p>}
      {tooLow && <p className="gl-line gl-ink" role="status">That goal is below the range we support for your height.</p>}
      {wrongWay && <p className="gl-line gl-ink" role="status">{dir === 'lose' ? 'Pick a weight under today’s.' : 'Pick a weight over today’s.'}</p>}
      {inBand && <p className="gl-line gl-ink" role="status">Within 2% of today: you eat at maintenance.</p>}
      {ok && (
        <div className="gl-change" aria-live="polite">
          <span className="eyebrow meta">What changes</span>
          <ul>
            <li>{SAME}</li>
            {before != null && after != null && before !== after && <li>Daily fuel: about {before.toLocaleString('en-US')} kcal now, {after.toLocaleString('en-US')} after.</li>}
            {est && <li>{goalEstimateLine(p, est, fb)}</li>}
            {goalKg != null && <li>Stays on this phone.</li>}
          </ul>
        </div>
      )}
      <button className="btn lime" disabled={!ok} onClick={save}>Save my goal</button>
    </div>
  )
}
