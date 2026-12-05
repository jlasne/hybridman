// Body units (v1.8): height in cm or feet and inches, body weight in kg or lb. Storage stays metric (BodyStats: cm, kg);
// only the screens convert. Lifting loads stay in kg. Round trips are stable: a whole inch stored as whole cm reads back
// as the same inch, a whole lb stored as kg to 0.1 reads back as the same lb.
import type { Profile, Units } from './types'

export const LB_PER_KG = 2.20462
export const CM_PER_IN = 2.54

/** kg -> whole lb. */
export const kgToLb = (kg: number) => Math.round(kg * LB_PER_KG)
/** lb -> kg to 0.1. */
export const lbToKg = (lb: number) => Math.round((lb / LB_PER_KG) * 10) / 10
/** cm -> whole inches. */
export const cmToIn = (cm: number) => Math.round(cm / CM_PER_IN)
/** inches -> whole cm. */
export const inToCm = (inches: number) => Math.round(inches * CM_PER_IN)

/** Regions that use feet and pounds for body numbers. */
const IMPERIAL = ['US', 'LR', 'MM']

/** The phone's region decides the first units: United States -> ft in and lb, everywhere else -> cm and kg. */
export function defaultUnits(lang?: string): Units {
  let l = lang
  if (l == null) { try { l = navigator.language } catch { l = '' } }
  const region = (l ?? '').split(/[-_]/)[1]?.toUpperCase() ?? ''
  return IMPERIAL.includes(region) ? { height: 'ftin', weight: 'lb' } : { height: 'cm', weight: 'kg' }
}

/** The units a member picked. A save from before v1.8 with body numbers keeps cm and kg (v1.7 asked them first);
 *  the region default is only for a member with no units and no body yet. */
export const unitsOf = (p: Pick<Profile, 'units' | 'body'> | null | undefined): Units => p?.units ?? (p?.body ? { height: 'cm', weight: 'kg' } : defaultUnits())

/** "5 ft 10 in". */
export const fmtFtIn = (inches: number) => `${Math.floor(inches / 12)} ft ${inches % 12} in`

/** A height for display: "178 cm" or "5 ft 10 in". */
export const fmtHeight = (cm: number, u: Units) => (u.height === 'ftin' ? fmtFtIn(cmToIn(cm)) : `${Math.round(cm)} cm`)

/** A body weight for display: "80.5 kg" or "177 lb". */
export const fmtWeight = (kg: number, u: Units) => (u.weight === 'lb' ? `${kgToLb(kg)} lb` : `${+kg.toFixed(1)} kg`)
