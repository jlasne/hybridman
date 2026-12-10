// Web preview only (VITE_DEMO=1): the prototype's state chips. Each one rewrites the demo member's weigh-ins and goal,
// so every state of the Fuel tab can be seen in a tap. Never shipped in the app build.
import { addDays, iso } from '../engine/dates'
import { fuelTarget, type FuelPatch } from '../engine/fuel'
import type { FoodEntry } from '../engine/food'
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
  // 6 weeks of food history for the calendar: about 3 days in 4 on target, a few days not logged
  const t = fuelTarget(s, iso(today))?.target, K = t?.kcal ?? 2500, P = t?.proteinG ?? 150
  const foodLog: FoodEntry[] = (s.nutrition?.foodLog ?? []).filter((e) => e.at.slice(0, 10) === iso(today))
  const MEALS: [string, string, number, number][] = [['08:00', 'Oats with banana and whey', 0.25, 0.25], ['13:00', 'Chicken, rice and vegetables', 0.4, 0.4], ['19:30', 'Salmon, potatoes and salad', 0.35, 0.35]]
  for (let i = 42; i >= 1; i--) {
    const r = rnd()
    if (r < 0.12) continue
    const kx = r < 0.78 ? 0.97 + rnd() * 0.06 : r < 0.9 ? 1.22 : 0.85, px = r < 0.78 ? 1 + rnd() * 0.1 : r < 0.9 ? 1 : 0.7
    const date = iso(addDays(today, -i))
    MEALS.forEach(([h, name, k, pr], j) => foodLog.push({ id: `demo-${date}-${j}`, at: `${date}T${h}`, source: 'quick', name, portion: '1 plate', qty: 1, kcal: Math.round(K * kx * k), proteinG: Math.round(P * px * pr) }))
  }
  return {
    body,
    nutrition: {
      foodLog, journal: { on: true, since: iso(addDays(today, -42)) },
      log: sc !== 'off', weighIns, goalStartKg: start, weightDate: last?.date ?? iso(today),
      goalSet: first, // the goal started with the first weigh-in; a check-in every 3 weeks keeps the 4-week one away
      checkIns: Array.from({ length: Math.floor((gap + n) / 21) + 1 }, (_, i) => ({ date: iso(addDays(today, -(gap + Math.max(n, 1) - 1) + i * 21)), kg: start, yes: false })),
    },
  }
}
