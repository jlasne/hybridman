// Heart-rate zones. Three methods, from least to most personal:
// 1. Age only: max HR = 208 - 0.7 x age (Tanaka), zones as % of max. About ±10 bpm.
// 2. Resting + max HR: heart-rate reserve (Karvonen), zones as % of (max - rest) + rest.
// 3. Threshold HR from a 30 min test (Friel run zones), zones as % of threshold.
// Ranges are our default suggestions, to be validated by Diogo.
import type { HrSetup } from './types'

export type HrMethod = 'age' | 'reserve' | 'lthr'
export interface Zone { n: number; lo: number; hi: number }

export const ZONE_INFO: Record<number, { name: string; feel: string }> = {
  1: { name: 'Recovery', feel: 'Very easy, you could chat for hours' },
  2: { name: 'Aerobic base', feel: 'Conversational: full sentences' },
  3: { name: 'Tempo', feel: 'Short phrases only' },
  4: { name: 'Threshold', feel: 'A few words at a time' },
  5: { name: 'Max effort', feel: 'No talking' },
}

export const maxFromAge = (age: number) => Math.round(208 - 0.7 * age)

export function hrMethod(h?: HrSetup): HrMethod | null {
  if (!h) return null
  if (h.lthr) return 'lthr'
  if (h.rest && (h.max || h.age)) return 'reserve'
  if (h.max || h.age) return 'age'
  return null
}

export const METHOD_LABEL: Record<HrMethod, { name: string; accuracy: string; tone: 'warn' | 'ok' | 'best' }> = {
  age: { name: 'From your age', accuracy: 'Estimate, about ±10 bpm', tone: 'warn' },
  reserve: { name: 'From resting and max heart rate', accuracy: 'Personal, good', tone: 'ok' },
  lthr: { name: 'From your 30 min test', accuracy: 'Most accurate', tone: 'best' },
}

const PCT = [[0.5, 0.6], [0.6, 0.7], [0.7, 0.8], [0.8, 0.9], [0.9, 1]]
const LTHR_PCT = [[0.65, 0.84], [0.85, 0.89], [0.9, 0.94], [0.95, 0.99], [1, 1.06]]

export function zones(h?: HrSetup): Zone[] | null {
  const m = hrMethod(h)
  if (!m || !h) return null
  if (m === 'lthr') return LTHR_PCT.map(([a, b], i) => ({ n: i + 1, lo: Math.round(h.lthr! * a), hi: Math.round(h.lthr! * b) }))
  const max = h.max ?? maxFromAge(h.age!)
  if (m === 'reserve') {
    const r = max - h.rest!
    return PCT.map(([a, b], i) => ({ n: i + 1, lo: Math.round(h.rest! + r * a), hi: Math.round(h.rest! + r * b) }))
  }
  return PCT.map(([a, b], i) => ({ n: i + 1, lo: Math.round(max * a), hi: Math.round(max * b) }))
}

export function zoneText(h: HrSetup | undefined, n: number): string {
  const z = zones(h)?.[n - 1]
  return z ? `${z.lo}–${z.hi} bpm` : ZONE_INFO[n].feel
}

export function zoneOf(h: HrSetup | undefined, bpm: number): number | null {
  const zs = zones(h)
  if (!zs) return null
  if (bpm < zs[0].lo) return 1
  for (const z of zs) if (bpm <= z.hi) return z.n
  return 5
}

export const HR_DISCLAIMER = [
  'Heat, poor sleep, stress, caffeine and dehydration can raise your heart rate by 10 to 20 bpm at the same pace. On those days, run slower to stay in zone.',
  'On long runs, heart rate drifts up even at a steady pace. That is normal: slow down only when you pass the top of the zone.',
  'Wrist sensors can read wrong in the first minutes, in the cold and on intervals. A chest strap is more accurate.',
  'Zones from your age are an estimate. A resting heart rate or a 30 min test makes them yours.',
  'This is training guidance, not medical advice. Stop and see a doctor if you feel chest pain, dizziness or unusual breathlessness.',
]
