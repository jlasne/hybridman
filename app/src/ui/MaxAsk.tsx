// Start weights, asked once. Before a strength session, each main lift the app cannot load yet
// (no logged set, no max, no barbell max that maps to it) gets one question: the heaviest recent set.
// The answer sets today's load (progress.ts knownMax). "I don't know" lets the session find it, and is never asked again.
import { useState } from 'react'
import { byId, isPerHand, type Exercise } from '../data/exercises'
import { iso, todayLocal } from '../engine/dates'
import { suggest } from '../engine/progress'
import type { MaxEntry, PlannedSession } from '../engine/types'
import { useStore } from '../store'
import { haptic } from './kit'

const REPS = [1, 3, 5, 8]

/** The first + or - on an empty field jumps here, so nobody taps 40 times to reach a squat. */
function anchor(ex: Exercise): number {
  const bar = ex.equipment.includes('barbell')
  if (!bar && ex.equipment.includes('dumbbell')) return ex.pattern === 'squat' || ex.pattern === 'hinge' ? 20 : 14
  if (bar) return ex.pattern === 'hinge' ? 80 : ex.pattern === 'squat' ? 60 : ex.pattern === 'vpush' ? 30 : 50
  return 40
}

/** Compact kg stepper: 44 px buttons, the value updates while typing so the button below enables at once. */
function KgStepper({ value, step, first, label, onChange }: { value: number | null; step: number; first: number; label: string; onChange: (v: number | null) => void }) {
  const show = (v: number | null) => (v == null ? '' : String(+v.toFixed(2)))
  const [txt, setTxt] = useState(show(value))
  const [seen, setSeen] = useState(value)
  if (value !== seen) { setSeen(value); setTxt(show(value)) } // a + or - press rewrites the field
  const bump = (d: number) => { haptic.pick(); onChange(value == null ? first : Math.max(step, +(value + d).toFixed(2))) }
  return (
    <div className="stepper" style={{ flex: 1, minWidth: 0 }}>
      <button style={{ width: 44 }} onClick={() => bump(-step)} aria-label={`Less ${label}`}>−</button>
      <input inputMode="decimal" value={txt} placeholder="0" aria-label={label}
        onChange={(e) => { const t = e.target.value.replace(',', '.'); setTxt(t); const v = parseFloat(t); onChange(isNaN(v) || v <= 0 ? null : v) }} />
      <button style={{ width: 44 }} onClick={() => bump(step)} aria-label={`More ${label}`}>+</button>
    </div>
  )
}

export function MaxAsk({ session, ids }: { session: PlannedSession; ids: string[] }) {
  const { s, d } = useStore()
  const p = s.profile!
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
      <p className="small muted">1 hard set from the last 8 weeks sets today’s load. From your next session, your logged sets take over.</p>
      <div className="list">
        {ids.map((id) => {
          const ex = byId(id)
          const pe = session.exercises.find((e) => e.exId === id)
          const v = get(id)
          const perHand = isPerHand(ex)
          const step = perHand ? ex.increment : 2.5
          const sg = pe && v.w ? suggest({ ...p, maxes: { ...p.maxes, [id]: { w: v.w, r: v.r, date } } }, s.logs, pe, session.week) : null
          const left = pe?.deload || pe?.pain ? '4 or more' : 'about 3'
          return (
            <div key={id} className="stack gap-12" style={{ padding: '16px 0 4px' }}>
              <span style={{ fontWeight: 700 }}>Your heaviest recent set on {ex.name}?</span>
              <div className="row gap-12">
                <KgStepper value={v.w} step={step} first={anchor(ex)} label={`${ex.name} weight`} onChange={(w) => put(id, { w })} />
                <span className="small muted">{perHand ? 'kg / hand' : 'kg'}</span>
              </div>
              <div className="row gap-8" role="group" aria-label={`${ex.name} reps`}>
                {REPS.map((n) => (
                  <button key={n} className={`chip ${v.r === n ? 'on' : ''}`} aria-pressed={v.r === n} onClick={() => { haptic.pick(); put(id, { r: n }) }}>{n} rep{n > 1 ? 's' : ''}</button>
                ))}
              </div>
              {sg?.weight != null && <p className="small muted">Today: <b className="num" style={{ color: 'var(--ink)' }}>{sg.weight} kg × {sg.reps}</b>, {left} reps left in the tank.</p>}
              <button className="btn ghost" style={{ alignSelf: 'flex-start', width: 'auto', padding: 0 }} onClick={() => skip(id)}>I don’t know: find it in the session</button>
            </div>
          )
        })}
      </div>
      <button className="btn lime mt-8" disabled={!ready} onClick={save}>{ids.length > 1 ? 'Set my start weights' : 'Set my start weight'}</button>
    </div>
  )
}
