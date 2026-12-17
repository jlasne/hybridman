// Progress parts kept from the v1.7 Dashboard: the competition countdown (RaceTile, PendingRace, RaceDateSheet), adding
// a metric (AddMetric) and logging a race result (LogResult). The Progress screen itself is screens/Progress.tsx.
import { useState, type CSSProperties, type ReactNode } from 'react'
import { Icon, Qty, Stepper, Why, haptic, type IconName } from '../ui/kit'
import { UnitChip } from '../ui/UnitChip'
import { EXERCISES, byId } from '../data/exercises'
import { history } from '../engine/progress'
import { addDays, dateOf, fmtClock, fmtDay, fmtShort, iso, parseIso, todayLocal, weekIndexOf } from '../engine/dates'
import { program, weekFocus } from '../engine/plan'
import { RACES, fiveKFrom, newMetric, parseTime, raceLabel, unitOf } from '../engine/metrics'
import { RACE_FAMILY, RACE_LABEL, RACE_TRAINS, daysBetween } from '../engine/coach'
import { SAME, type Anchor, type Countdown } from '../engine/target'
import type { Log, Profile, RaceKind, TrackedMetric } from '../engine/types'
import { guessExercise } from '../engine/focus'
import { RaceLeadAsk } from '../ui/RaceLead'
import { asksLead, leadPatch, type RaceLead } from '../engine/target'
import { ADDED_STEP_OF, distFrom, distNum, distUnitOf, loadFrom, loadIn, loadUnitOf, paceLabel, paceNum, type DistUnit } from '../engine/units'
import { useStore } from '../store'
import { useBack } from '../back'
import './dashboard.css'

/** The family glyph of a competition: a flag for hybrid races, the runner, the barbell (a grip for streetlifting), a medal. */
const raceIcon = (k: RaceKind): IconName => (RACE_FAMILY[k] === 'hybrid' ? 'flag' : RACE_FAMILY[k] === 'run' ? 'run' : RACE_FAMILY[k] === 'physique' ? 'physique' : k === 'streetlifting' ? 'fist' : 'lift')
/** A duration as a big number: "45" min under an hour, else "3h45" (engine/dates.ts fmtDur), rounded to 5 min. */

/** Days, weeks or "Today" for a countdown number: days under 2 weeks, else weeks. */
const left = (days: number, unit: string): { v: ReactNode; u?: string } => (days === 0 ? { v: 'Today' } : days < 14 ? { v: days, u: `${days === 1 ? 'day' : 'days'}${unit}` } : { v: Math.floor(days / 7), u: `weeks${unit}` })

/** onProfile: opens Profile at "Your body" (App.tsx), for the calorie card's body numbers and goal. */

// ---------------------------------------------------------------- Competition and target
/** The plan's Monday of week w, short: "Jan 4". */
const monday = (p: Profile, w: number) => fmtShort(dateOf(p.startDate, Math.max(0, w), 0))

/** What the date does to her plan, in 1 line with her dates. Meets and shows keep a countdown only. */
function raceLine(p: Profile, a: Extract<Anchor, { kind: 'race' }>, cd: Countdown, logs: Log[]): string {
  if (!a.trains) return SAME
  const w = cd.weekOf - 1
  if (cd.phase === 'build') {
    return (p.priority ?? 'balanced') === 'strength'
      ? `Strength first until the taper on ${monday(p, a.week - 1)}.`
      : `Race block from ${monday(p, a.week - 8)}, 8 weeks out. Taper from ${monday(p, a.week - 1)}.`
  }
  if (cd.phase === 'after') return weekFocus(p, w, logs).find((x) => x.startsWith('Week after')) ?? program(p, w, logs).line
  return program(p, w, logs).line
}

export function RaceTile({ p, cd, logs }: { p: Profile; cd: Countdown; logs: Log[] }) {
  const a = cd.anchor as Extract<Anchor, { kind: 'race' }>
  const n = cd.days < 0 ? { v: -cd.days, u: cd.days === -1 ? 'day ago' : 'days ago' } : left(cd.days, '')
  const fill = `${Math.min(100, Math.round((cd.weekOf / cd.totalWeeks) * 100))}%`
  return (
    <div className="tile countdown dash-cd">
      <div className="cd-top">
        <div className="stack">
          <span className="cd-name">{a.label}</span>
          <span className="tile-sub">{fmtDay(a.date)}</span>
        </div>
        <span className="ico-circle sm"><Icon n={raceIcon(a.race)} s={18} /></span>
      </div>
      <Qty v={n.v} u={n.u} size="l" />
      <div className="cd-track" style={{ '--p': fill } as CSSProperties} />
      <Why>{cd.phaseLabel && cd.phase !== 'build' ? <><b className="dash-phase">{cd.phaseLabel}.</b> </> : null}{raceLine(p, a, cd, logs)}</Why>
    </div>
  )
}

/** "No date yet" in onboarding: the one next action on this screen. */
export function PendingRace({ p, kind, onAdd }: { p: Profile; kind: RaceKind; onAdd: () => void }) {
  const trains = p.mode === 'hybrid' && RACE_TRAINS[kind]
  return (
    <div className="tile dash-pending">
      <div className="row gap-12">
        <span className="ico-circle"><Icon n={raceIcon(kind)} s={24} /></span>
        <span className="grow stack">
          <span className="tile-title">Add your {RACE_LABEL[kind]} date</span>
          <span className="tile-sub">{trains ? 'The 2 weeks before it get lighter.' : 'A countdown here. Your training stays the same.'}</span>
        </span>
      </div>
      <button className="btn lime" onClick={onAdd}>Add the date</button>
    </div>
  )
}

/** onSave: the date and the profile fields of "How much does this race matter?" (strength first, ui/RaceLead.tsx). */
export function RaceDateSheet({ p, kind, cw, onSave }: { p: Profile; kind: RaceKind; cw: number; onSave: (date: string, lead: Partial<Profile>) => void }) {
  const today = todayLocal()
  const min = iso(addDays(today, 1)), max = iso(addDays(today, 365))
  const [date, setDate] = useState('')
  const [lead, setLead] = useState<RaceLead | null>(null)
  const inRange = !!date && date >= min && date <= max
  const ask = inRange && asksLead(p, kind, date)
  const ok = inRange && (!ask || lead != null)
  const away = inRange ? Math.max(0, Math.floor(daysBetween(iso(today), date) / 7)) : 0
  const N = inRange ? weekIndexOf(p.startDate, parseIso(date)) + 1 : 0 // the plan week of the race, 1-based
  const trains = p.mode === 'hybrid' && RACE_TRAINS[kind]
  const effect = !trains ? SAME : N - 1 <= cw + 1 ? 'Your plan gets lighter from this week.' : `Weeks ${N - 1} and ${N} get lighter.`
  return (
    <div className="stack gap-12">
      <span className="eyebrow">Competition</span>
      <h3 className="display d-m">Your {RACE_LABEL[kind]} date</h3>
      <input className="text-input" type="date" min={min} max={max} value={date} aria-label={`${RACE_LABEL[kind]} date`} onChange={(e) => setDate(e.target.value)} />
      {date && !inRange && <p className="small" style={{ color: 'var(--red)' }}>Pick a date between tomorrow and {fmtDay(max)}.</p>}
      {inRange && <p className="small muted"><b style={{ color: 'var(--ink)' }}>{away <= 1 ? (away === 0 ? 'This week.' : '1 week away.') : `${away} weeks away.`}</b> {effect}</p>}
      {ask && <RaceLeadAsk value={lead} onPick={setLead} />}
      <button className="btn lime" disabled={!ok} onClick={() => onSave(date, ask ? leadPatch(lead) : {})}>Save the date</button>
    </div>
  )
}

/** The best estimated max on a lift: her logs first, else her starting number. kg and gain: whole numbers in her load
 *  unit (the field keeps its old name). */

type Preset = { k: string; t: string; make?: () => Omit<TrackedMetric, 'id'> }

export function AddMetric({ existing, onAdd }: { existing: TrackedMetric[]; onAdd: (m: TrackedMetric) => void }) {
  const { s } = useStore()
  const [step, setStep] = useState<null | 'lift' | 'total' | 'custom' | 'race'>(null)
  const [measure, setMeasure] = useState<'e1rm' | 'top'>('e1rm')
  const [parts, setParts] = useState<string[]>([])
  const [name, setName] = useState('')
  const [unit, setUnit] = useState<TrackedMetric['unit']>('kg')
  const [dir, setDir] = useState<'up' | 'down'>('up')
  // The other distance is asked in her unit (15 km or 10 mi first) and stored in km
  const du = distUnitOf(s.profile)
  const [raceKm, setRaceKm] = useState<number | null>(du === 'mi' ? 10 : 15)
  // v1.8 beta 11: the race distance as she typed it. A unit switch shows it converted; Add saves what she typed (5 km
  // stays "5K time" at 5 km, never 3.1 mi = 4.99 km).
  const [raceTyped, setRaceTyped] = useState<{ v: number; u: DistUnit } | null>(null)
  const has = (pred: (m: TrackedMetric) => boolean) => existing.some(pred)
  // Android Back inside the sheet: back to the list of metric types first, then the sheet closes
  useBack(step !== null, () => setStep(null))

  if (step === 'lift') {
    const lifted = new Set(s.logs.flatMap((l) => (l.type === 'strength' ? l.exercises.map((e) => e.exId) : [])))
    const list = EXERCISES.filter((e) => e.loadType === 'weight').sort((a, b) => Number(lifted.has(b.id)) - Number(lifted.has(a.id)))
    return (
      <div className="stack gap-12">
        <h3 className="display d-m">Which lift?</h3>
        <div className="seg">
          <button className={measure === 'e1rm' ? 'on' : ''} onClick={() => { haptic.pick(); setMeasure('e1rm') }}>Estimated max</button>
          <button className={measure === 'top' ? 'on' : ''} onClick={() => { haptic.pick(); setMeasure('top') }}>Heaviest set</button>
        </div>
        <p className="tiny dim">{measure === 'e1rm' ? 'Estimated 1 rep max from your best set: progress shows even when you train with 8 to 10 reps.' : 'The heaviest weight you moved, whatever the reps.'}</p>
        <div className="list" style={{ maxHeight: 340, overflowY: 'auto' }}>
          {list.map((e) => (
            <button key={e.id} className="li" onClick={() => onAdd(newMetric({ kind: 'lift', label: e.name, exId: e.id, measure }))}>
              <span className="grow" style={{ fontWeight: 700 }}>{e.name}</span>
              {lifted.has(e.id) && <span className="chip">{history(s.logs, e.id).length} sessions</span>}
            </button>
          ))}
        </div>
      </div>
    )
  }
  if (step === 'total') {
    const kgMetrics = existing.filter((m) => unitOf(m) === 'kg' && m.kind !== 'total')
    return (
      <div className="stack gap-12">
        <h3 className="display d-m">Total of lifts</h3>
        <p className="small muted">Pick the lifts that make your total. A powerlifting total is squat, bench and deadlift. A streetlifting total adds your 4 lifts: add them first as lifts or as your own metrics in {loadUnitOf(s.profile)}.</p>
        {kgMetrics.length < 2 ? <Why tone="warn" icon="warn">Add at least 2 lifts in {loadUnitOf(s.profile)} first.</Why> : (
          <div className="list">
            {kgMetrics.map((m) => (
              <button key={m.id} className="li" onClick={() => { haptic.pick(); setParts(parts.includes(m.id) ? parts.filter((x) => x !== m.id) : [...parts, m.id]) }}>
                <span className="grow" style={{ fontWeight: 700 }}>{m.label}</span>
                <span className={`tick-box ${parts.includes(m.id) ? 'on' : ''}`}>{parts.includes(m.id) && <Icon n="check" s={12} w={3} />}</span>
              </button>
            ))}
          </div>
        )}
        <input className="text-input" placeholder="Name, e.g. Streetlifting total" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn lime" disabled={parts.length < 2} onClick={() => onAdd(newMetric({ kind: 'total', label: name.trim() || 'Total', parts }))}>Add total</button>
      </div>
    )
  }
  if (step === 'race') {
    return (
      <div className="stack gap-12">
        <h3 className="display d-m">Other distance</h3>
        <div className="row between"><span className="muted u-lbl">Distance <UnitChip dim="distance" onSwitch={(nu) => {
          if (raceKm == null) return
          const t = raceTyped ?? { v: raceKm, u: du }
          setRaceTyped(t)
          setRaceKm(t.u === nu ? t.v : distNum(distFrom(t.v, t.u), nu))
        }} /></span><div style={{ width: 160 }}><Stepper value={raceKm} step={1} decimals={1} onChange={(v) => { setRaceTyped(null); setRaceKm(v) }} /></div></div>
        <button className="btn lime" disabled={!raceKm} onClick={() => { const t = raceTyped ?? { v: raceKm!, u: du }; onAdd(newMetric({ kind: 'race', label: raceLabel(t.v, t.u), distanceKm: distFrom(t.v, t.u) })) }}>Add</button>
      </div>
    )
  }
  if (step === 'custom') {
    return (
      <div className="stack gap-12">
        <h3 className="display d-m">Your own metric</h3>
        <input className="text-input" placeholder="Name, e.g. Weighted pull-up" value={name} onChange={(e) => setName(e.target.value)} />
        <span className="small muted">Unit</span>
        <div className="seg">
          {/* 'kg' and 'km' are the stored ids of a weight and a distance metric (values in kg and km); the buttons show her units */}
          {(['kg', 'reps', 'time', 'km', 'other'] as const).map((u) => <button key={u} className={unit === u ? 'on' : ''} onClick={() => { haptic.pick(); setUnit(u); setDir(u === 'time' ? 'down' : 'up') }}>{u === 'kg' ? loadUnitOf(s.profile) : u === 'km' ? du : u}</button>)}
        </div>
        {unit === 'kg' && <span className="small muted u-lbl">Weights in <UnitChip dim="load" /></span>}
        {unit === 'km' && <span className="small muted u-lbl">Distances in <UnitChip dim="distance" /></span>}
        <span className="small muted">Progress means</span>
        <div className="seg">
          <button className={dir === 'up' ? 'on' : ''} onClick={() => { haptic.pick(); setDir('up') }}>Higher is better</button>
          <button className={dir === 'down' ? 'on' : ''} onClick={() => { haptic.pick(); setDir('down') }}>Lower is better</button>
        </div>
        <button className="btn lime" disabled={!name.trim()} onClick={() => onAdd(newMetric({ kind: 'custom', label: name.trim(), unit, better: dir, ...(guessExercise(name) ? { linkEx: guessExercise(name)! } : {}) }))}>Add metric</button>
        {guessExercise(name) && <p className="tiny dim">Linked to {byId(guessExercise(name)!).name}: star it later to train it more.</p>}
      </div>
    )
  }

  const groups: [string, Preset[]][] = [
    ['Strength', [
      { k: 'lift', t: 'A lift' },
      { k: 'total', t: 'Total of lifts' },
    ]],
    ['Running', [
      ...RACES.filter((r) => !has((m) => m.kind === 'race' && m.distanceKm === r.km)).map((r) => ({ k: `race${r.km}`, t: `${r.label} time`, make: () => ({ kind: 'race' as const, label: `${r.label} time`, distanceKm: r.km }) })),
      ...(!has((m) => m.kind === 'z2pace') ? [{ k: 'z2', t: 'Zone 2 pace', make: () => ({ kind: 'z2pace' as const, label: 'Zone 2 pace' }) }] : []),
      { k: 'race', t: 'Other distance' },
    ]],
    ['Hybrid', [
      ...(!has((m) => m.label === 'Hyrox time') ? [{ k: 'hyrox', t: 'Hyrox time', make: () => ({ kind: 'custom' as const, label: 'Hyrox time', unit: 'time' as const, better: 'down' as const }) }] : []),
    ]],
    ['Anything else', [{ k: 'custom', t: 'Your own metric' }]],
  ]
  return (
    <div className="stack gap-12">
      <span className="eyebrow">Your metrics</span>
      <h3 className="display d-m">What do you want to follow?</h3>
      {groups.filter(([, items]) => items.length).map(([g, items]) => (
        <div key={g} className="stack gap-8">
          <span className="tiny dim">{g}</span>
          <div className="list">
            {items.map((it) => (
              <button key={it.k} className="li" onClick={() => it.make ? onAdd(newMetric(it.make())) : setStep(it.k as 'lift')}>
                <span className="grow" style={{ fontWeight: 700 }}>{it.t}</span>
                <Icon n={it.make ? 'plus' : 'chevron'} s={16} />
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export function LogResult({ m, onSave }: { m: TrackedMetric; onSave: (v: number, updatePaces: boolean) => void }) {
  const { s } = useStore()
  const u = unitOf(m)
  const lu = loadUnitOf(s.profile)
  const du = distUnitOf(s.profile)
  const [txt, setTxt] = useState('')
  const [num, setNum] = useState<number | null>(null)
  // v1.8 beta 11: the kg or km of her last typed number. A unit switch shows it converted and saves it exact (100 kg read
  // in lb and back saves 100 kg, not 100.02). Typing again clears it.
  const [exact, setExact] = useState<number | null>(null)
  const [upd, setUpd] = useState(true)
  // A weight metric: typed in her unit, stored in kg (exact, so 225 lb reads back 225)
  // A distance metric: typed in km or mi, stored in km
  const v = u === 'time' ? parseTime(txt) : (u === 'kg' || u === 'km') && num != null && exact != null ? exact : u === 'kg' && num != null ? loadFrom(num, lu) : u === 'km' && num != null ? distFrom(num, du) : num
  const hybrid = s.profile?.mode === 'hybrid' && m.kind === 'race' && m.distanceKm
  return (
    <div className="stack gap-12">
      <span className="eyebrow">Log a result · today</span>
      <h3 className="display d-m">{m.label}</h3>
      {u === 'time'
        ? <input className="text-input num" inputMode="numeric" placeholder={m.distanceKm && m.distanceKm > 20 ? 'h:mm:ss, e.g. 1:52:30' : 'mm:ss, e.g. 24:45'} value={txt} onChange={(e) => setTxt(e.target.value)} autoFocus />
        : u === 'kg' || u === 'km' ? (
          // A weight or distance result: kg or lb, km or mi on the spot (app-wide); a typed number converts
          <div className="row gap-12">
            <div className="grow"><Stepper value={num} step={u === 'kg' ? ADDED_STEP_OF[lu] : 1} decimals={1} placeholder={u === 'kg' ? lu : du} onChange={(x) => { setExact(null); setNum(x) }} /></div>
            {u === 'kg'
              ? <UnitChip dim="load" onSwitch={(nu) => { if (num == null) return; const base = exact ?? loadFrom(num, lu); setExact(base); setNum(+loadIn(base, nu).toFixed(1)) }} />
              : <UnitChip dim="distance" onSwitch={(nu) => { if (num == null) return; const base = exact ?? distFrom(num, du); setExact(base); setNum(distNum(base, nu)) }} />}
          </div>
        ) : <Stepper value={num} step={1} decimals={1} placeholder={u} onChange={setNum} />}
      {v && m.distanceKm ? <span className="small muted">{paceNum(v / m.distanceKm, du)} {paceLabel(du)} average</span> : null}
      {hybrid && v ? (
        <button className="li" style={{ borderRadius: 14, border: '1px solid var(--stroke)' }} onClick={() => { haptic.pick(); setUpd(!upd) }}>
          <div className="grow stack"><span style={{ fontWeight: 700 }}>Update my run paces</span><span className="small muted">Easy, long and interval paces follow your new level (5K equivalent {fmtClock(fiveKFrom(v, m.distanceKm!))}).</span></div>
          <span className={`tick-box ${upd ? 'on' : ''}`}>{upd && <Icon n="check" s={12} w={3} />}</span>
        </button>
      ) : null}
      <button className="btn lime" disabled={!v} onClick={() => onSave(v!, !!hybrid && upd)}>Save result</button>
    </div>
  )
}

