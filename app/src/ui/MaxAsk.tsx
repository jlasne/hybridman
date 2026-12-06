// Start weights, asked once. Before a strength session, each main lift the app cannot load yet
// (no logged set, no max, no barbell max that maps to it) gets one question: the heaviest recent set.
// The answer sets today's load (progress.ts knownMax). "I don't know" lets the session find it, and is never asked again.
// v1.6 members keep this check-in question. v1.7 sign-ups answer the same question once, in the numbers guide
// (screens/Guide.tsx), which reuses the controls exported here: anchor, REPS, kgStep, useHold and KgStepper (big).
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { byId, isPerHand, type Exercise } from '../data/exercises'
import { iso, todayLocal } from '../engine/dates'
import { suggest } from '../engine/progress'
import type { MaxEntry, PlannedSession } from '../engine/types'
import { fmtLoad, loadFrom, loadIn, loadOnStep, loadUnitOf, type LoadUnit } from '../engine/units'
import { useStore } from '../store'
import { Icon, haptic } from './kit'
import { UnitChip } from './UnitChip'

/** The rep chips of a "best set" question. 5 is preselected. */
export const REPS = [1, 3, 5, 8]
/** The highest weight the field takes, in her unit. */
export const LOAD_MAX: Record<LoadUnit, number> = { kg: 500, lb: 1100 }

/** The first + or - on an empty field jumps here (her unit), so nobody taps 40 times to reach a squat. lb: real plate
 *  loads (135 = a 45 lb plate each side, 185, 95 on the press). */
export function anchor(ex: Exercise, u: LoadUnit = 'kg'): number {
  const bar = ex.equipment.includes('barbell')
  const lb = u === 'lb'
  if (!bar && ex.equipment.includes('dumbbell')) return ex.pattern === 'squat' || ex.pattern === 'hinge' ? (lb ? 45 : 20) : (lb ? 30 : 14)
  if (bar) return ex.pattern === 'hinge' ? (lb ? 185 : 80) : ex.pattern === 'squat' ? (lb ? 135 : 60) : ex.pattern === 'vpush' ? (lb ? 65 : 30) : (lb ? 115 : 50)
  return lb ? 90 : 40
}

/** One + or - press, in her unit. kg: a dumbbell moves by its own step (2 kg, also for the one dumbbell of a goblet
 *  squat), plates by 2.5 kg. lb: 5 lb (a pair of 2.5 lb plates, or the next dumbbell). */
export const kgStep = (ex: Exercise, u: LoadUnit = 'kg'): number => (u === 'lb' ? 5 : ex.equipment.includes('dumbbell') && !ex.equipment.includes('barbell') ? ex.increment : 2.5)

/** Press and hold: one step at once, then it repeats after 420 ms and speeds up to every 50 ms.
 *  Spread the returned props on a <button>. Enter and Space still step once (keyboard clicks have detail 0). */
export function useHold(fn: () => void) {
  const fnRef = useRef(fn)
  useLayoutEffect(() => { fnRef.current = fn })
  const timer = useRef<number | undefined>(undefined)
  const stop = () => { window.clearTimeout(timer.current); timer.current = undefined }
  useEffect(() => stop, [])
  const loop = (ms: number) => { timer.current = window.setTimeout(() => { fnRef.current(); loop(Math.max(50, ms * 0.82)) }, ms) }
  return {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => { if (e.button !== 0) return; stop(); fnRef.current(); timer.current = window.setTimeout(() => loop(110), 420) },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
    onClick: (e: MouseEvent<HTMLButtonElement>) => { if (e.detail === 0) fnRef.current() },
    onContextMenu: (e: MouseEvent<HTMLButtonElement>) => e.preventDefault(),
  }
}

/** Load stepper, in her unit (callers convert to kg with engine/units.ts loadFrom). The value updates while typing so
 *  the button below enables at once. The first + or - lands on `first`.
 *  Compact (the check-in): 44 px buttons around a small field. Big (the numbers guide): 56 px round buttons, press and
 *  hold to run, and the number itself is the field, with its unit beside it (styles: screens/guide.css). */
export function KgStepper({ value, step, first, label, onChange, big, unit = 'kg', max = LOAD_MAX.kg }: { value: number | null; step: number; first: number; label: string; onChange: (v: number | null) => void; big?: boolean; unit?: string; max?: number }) {
  const show = (v: number | null) => (v == null ? '' : String(+v.toFixed(2)))
  const [txt, setTxt] = useState(show(value))
  const [seen, setSeen] = useState(value)
  if (value !== seen) { setSeen(value); setTxt(show(value)) } // a + or - press rewrites the field
  const bump = (d: number) => { haptic.pick(); onChange(value == null ? first : Math.min(max, Math.max(step, +(value + d).toFixed(2)))) }
  const less = useHold(() => bump(-step))
  const more = useHold(() => bump(step))
  const type = (raw: string) => {
    const t = raw.replace(',', '.').replace(/[^\d.]/g, '').slice(0, 5)
    setTxt(t)
    const v = parseFloat(t)
    onChange(isNaN(v) || v <= 0 ? null : Math.min(max, v))
  }
  if (big) {
    return (
      <div className="gd-kg">
        <button className="gd-round" aria-label={`Less ${label}`} {...less}><Icon n="minus" s={24} /></button>
        <label className={`gd-kg-val ${value == null ? 'empty' : ''}`}>
          <input inputMode="decimal" enterKeyHint="done" value={txt} placeholder="--" aria-label={label} onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
          <span className="u">{unit}</span>
        </label>
        <button className="gd-round" aria-label={`More ${label}`} {...more}><Icon n="plus" s={24} /></button>
      </div>
    )
  }
  return (
    <div className="stepper" style={{ flex: 1, minWidth: 0 }}>
      <button style={{ width: 44 }} onClick={() => bump(-step)} aria-label={`Less ${label}`}>−</button>
      <input inputMode="decimal" value={txt} placeholder="0" aria-label={label} onChange={(e) => type(e.target.value)} />
      <button style={{ width: 44 }} onClick={() => bump(step)} aria-label={`More ${label}`}>+</button>
    </div>
  )
}

export function MaxAsk({ session, ids }: { session: PlannedSession; ids: string[] }) {
  const { s, d } = useStore()
  const p = s.profile!
  const lu = loadUnitOf(p)
  const [vals, setVals] = useState<Record<string, { w: number | null; r: number }>>({})
  const get = (id: string) => vals[id] ?? { w: null, r: 5 }
  const put = (id: string, x: Partial<{ w: number | null; r: number }>) => setVals((v) => ({ ...v, [id]: { ...(v[id] ?? { w: null, r: 5 }), ...x } }))
  const date = iso(todayLocal())
  const ready = ids.every((id) => (get(id).w ?? 0) > 0)

  const save = () => {
    if (!ready) return
    haptic.hit()
    const add: Record<string, MaxEntry> = Object.fromEntries(ids.map((id) => [id, { w: get(id).w!, r: get(id).r, date }]))
    d({ t: 'patch', p: { maxes: { ...p.maxes, ...add } } })
  }
  const skip = (id: string) => { haptic.tap(); d({ t: 'patch', p: { maxSkip: { ...p.maxSkip, [id]: true } } }) }

  return (
    <div className="stack gap-12">
      <span className="eyebrow">{session.title} · before you start</span>
      <h3 className="display d-m">{ids.length > 1 ? 'Your start weights' : 'Your start weight'}</h3>
      <p className="small muted">1 hard set from the last 8 weeks sets today’s load. Not sure? Tap I don’t know: the session finds it.</p>
      <div className="list">
        {ids.map((id) => {
          const ex = byId(id)
          const pe = session.exercises.find((e) => e.exId === id)
          const v = get(id)
          const perHand = isPerHand(ex)
          const step = kgStep(ex, lu)
          const sg = pe && v.w ? suggest({ ...p, maxes: { ...p.maxes, [id]: { w: v.w, r: v.r, date } } }, s.logs, pe, session.week) : null
          const left = pe?.deload || pe?.pain ? '4 or more' : 'about 3'
          return (
            <div key={id} className="stack gap-12" style={{ padding: '16px 0 4px' }}>
              <span style={{ fontWeight: 700 }}>Your heaviest recent set on {ex.name}?</span>
              <div className="row gap-12">
                <KgStepper value={v.w == null ? null : loadIn(v.w, lu)} step={step} first={anchor(ex, lu)} max={LOAD_MAX[lu]} label={`${ex.name} weight`} onChange={(w) => put(id, { w: w == null ? null : loadFrom(w, lu) })} />
                {perHand && <span className="small muted">/ hand</span>}
                <UnitChip dim="load" onSwitch={(nu) => { if (v.w != null) put(id, { w: loadOnStep(v.w, nu, kgStep(ex, nu)) }) }} />
              </div>
              <div className="row gap-8" role="group" aria-label={`${ex.name} reps`}>
                {REPS.map((n) => (
                  <button key={n} className={`chip ${v.r === n ? 'on' : ''}`} aria-pressed={v.r === n} onClick={() => { haptic.pick(); put(id, { r: n }) }}>{n} rep{n > 1 ? 's' : ''}</button>
                ))}
              </div>
              {sg?.weight != null && <p className="small muted">Today: <b className="num" style={{ color: 'var(--ink)' }}>{fmtLoad(sg.weight, lu)} × {sg.reps}</b>, {left} reps left in the tank.</p>}
              <button className="btn soft sm" style={{ alignSelf: 'flex-start', boxShadow: 'inset 0 0 0 1px var(--hair-2)' }} onClick={() => skip(id)}>I don’t know</button>
            </div>
          )
        })}
      </div>
      <button className="btn lime mt-8" disabled={!ready} onClick={save}>{ids.length > 1 ? 'Set my start weights' : 'Set my start weight'}</button>
    </div>
  )
}
