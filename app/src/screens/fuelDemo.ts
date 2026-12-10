// Web preview only (VITE_DEMO=1): the prototype's state chips. Each one rewrites the demo member's weigh-ins and goal,
// so every state of the Fuel tab can be seen in a tap. Never shipped in the app build.
import { addDays, iso } from '../engine/dates'
import type { FuelPatch } from '../engine/fuel'
import type { AppState } from '../engine/types'

export const SCENARIOS: [string, string][] = [
  ['start', 'Day 1'], ['new', 'Week 1'], ['early', 'Week 2'], ['cut', 'On track'], ['fast', 'Too fast'], ['paused', 'Paused'],
  ['lean', 'Lean gain'], ['bulk', 'Bulk too fast'], ['keep', 'Maintain'], ['drift', 'Drifting'], ['off', 'Tracking off'],
]
// days of weigh-ins, kg a day, goal (null = keep), days since the last one
const SC: Record<string, [number, number, number | null, number]> = {
  start: [0, 0, 75, 0], new: [3, -0.075, 75, 1], early: [12, -0.075, 75, 1], cut: [42, -0.075, 75, 1], fast: [35, -0.16, 74, 1],
  paused: [40, -0.075, 75, 9], lean: [60, 0.03, 86, 1], bulk: [42, 0.1, 88, 1], keep: [60, 0, null, 1], drift: [42, 0.06, null, 1], off: [42, -0.075, 75, 1],
}
export function scenarioPatch(s: AppState, sc: string, today: Date): FuelPatch {
  const body0 = s.profile?.body
  if (!body0) return {}
  const [n, slope, goal, gap] = SC[sc] ?? SC.cut
  const start = goal != null && goal > 82 ? 78.6 : 82.4
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const weighIns: { date: string; kg: number }[] = []
  for (let i = 0; i < n; i++) {
    const date = iso(addDays(today, -(gap + n - 1 - i)))
    if (i > 0 && i < n - 1 && rnd() < 0.15) continue
    weighIns.push({ date, kg: Math.round((start + slope * i + (rnd() - 0.5) * 0.8) * 100) / 100 })
  }
  const first = iso(addDays(today, -(gap + Math.max(n, 1) - 1)))
  const last = weighIns[weighIns.length - 1]
  const body = { ...body0, weightKg: last?.kg ?? start }
  if (goal == null) delete body.goalKg; else body.goalKg = goal
  return {
    body,
    nutrition: {
      log: sc !== 'off', weighIns, goalStartKg: start, weightDate: last?.date ?? iso(today),
      goalSet: first, // the goal started with the first weigh-in; a check-in every 3 weeks keeps the 4-week one away
      checkIns: Array.from({ length: Math.floor((gap + n) / 21) + 1 }, (_, i) => ({ date: iso(addDays(today, -(gap + Math.max(n, 1) - 1) + i * 21)), kg: start, yes: false })),
    },
  }
}
