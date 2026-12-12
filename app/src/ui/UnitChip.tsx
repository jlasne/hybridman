// The unit chip (v1.8 beta 11): a small two-value pill next to a number she types or picks ("kg | lb", "km | mi",
// "cm | ft in"). One tap switches that unit app-wide, the same as Profile > Units: the profile's units change, the 3
// other dimensions stay exactly as they are, and every screen reads the new unit at once. Values are stored metric, so a
// number already typed shows converted. Onboarding uses the same chip on its local draft units (value + onPick).
import { useStore } from '../store'
import { UNIT_PAIRS, UNITS_NOTE, unitText, unitsOf, withUnit, type AllUnits, type UnitDim } from '../engine/units'
import { haptic } from './kit'

const DIM_NAME: Record<UnitDim, string> = { height: 'Height', weight: 'Body weight', load: 'Lifting loads', distance: 'Distance' }

/** The member's units and a setter for one dimension, app-wide. A choice of her own retires the one-time units notice. */
export function useUnits() {
  const { s, d } = useStore()
  const un = unitsOf(s.profile)
  const setUnits = (next: AllUnits) => {
    if (!s.profile) return
    d({ t: 'patch', p: { units: next } })
    d({ t: 'dismiss', key: UNITS_NOTE })
  }
  const setUnit = <K extends UnitDim>(dim: K, v: AllUnits[K]) => { if (un[dim] !== v) setUnits(withUnit(un, dim, v)) }
  return { un, setUnits, setUnit }
}

/** The pill itself. Connected (no onPick): reads and writes the profile; onSwitch runs first, so a screen holding a typed
 *  text converts it (the value stored in kg or km needs nothing). Controlled (value + onPick): onboarding's draft. */
export function UnitChip<K extends UnitDim>({ dim, value, onPick, onSwitch, className = '' }: { dim: K; value?: AllUnits[K]; onPick?: (v: AllUnits[K]) => void; onSwitch?: (v: AllUnits[K]) => void; className?: string }) {
  const { un, setUnit } = useUnits()
  const cur = value ?? un[dim]
  // Founder 2026-12-12: the member picks her units once, in Profile > Units (and onboarding, which passes onPick).
  // Everywhere else the unit is a plain label: a second switch next to a number was a duplicate.
  if (!onPick) return <span className={`u uchip-static ${className}`}>{unitText(cur)}</span>
  const pick = (v: AllUnits[K]) => {
    if (v === cur) return
    haptic.pick()
    if (onPick) onPick(v)
    else { onSwitch?.(v); setUnit(dim, v) }
  }
  return (
    <span className={`uchip ${className}`} role="radiogroup" aria-label={`${DIM_NAME[dim]} unit`}>
      {(UNIT_PAIRS[dim] as AllUnits[K][]).map((v) => (
        <button key={v} type="button" role="radio" aria-checked={cur === v} className={cur === v ? 'on' : ''} onClick={() => pick(v)}>{unitText(v)}</button>
      ))}
    </span>
  )
}
