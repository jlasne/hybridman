// Weekly weigh-ins (v1.8, samples 04, 04b, 04c): the trend, the plan for today and the weekly bars from the scale.
// Pure: no React, no storage, no clock. Weights stay in kg here; screens convert to lb (engine/units.ts).
// Rules (docs/nutrition.md "Weekly weigh-ins"): numbers only, no "ahead" or "behind", no red or green. The trend uses the
// engine's own smoothing (nutrition.ts weightTrend). Bars come from the scale: the weekly change of the trend x 7,700 kcal
// per kg / 7 days, so every member who weighs in gets them, journal or not. Logs show as a tick (weeks with 4+ logged
// days), the plan as a band. No new weight projection: the plan line only covers the days already past.
import { addDays, iso, mondayOf, parseIso, weekIndexOf } from './dates'
import { fuelState, fuelTarget } from './fuel'
import { KCAL_PER_KG_WEEK, bmiFloor, cutShareOf, meetOf, projectKg, weightTrend, type Direction, type TrendPoint } from './nutrition'
import { loggedDays, type StoredWeighIn } from './food'
import type { AppState } from './types'

const KCAL_PER_KG = KCAL_PER_KG_WEEK * 7 // 7,700
const DAY = 86_400_000
const days = (a: string, b: string) => Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / DAY)

export const storedWeighIns = (s: AppState): StoredWeighIn[] => [...(s.nutrition?.weighIns ?? [])].sort((a, b) => a.date.localeCompare(b.date))

/** The goal direction of the weight screen: what the goal asks for (lose or gain), or keep. */
export function goalDir(s: AppState, today: string): Direction {
  const f = fuelTarget(s, today)
  return f?.target.goalMode ?? 'maintain'
}

export interface WeightSummary {
  points: TrendPoint[] // every weigh-in with its trend
  last: TrendPoint | null
  first: TrendPoint | null
  change: number | null // trend now minus trend at the first weigh-in, kg (negative = down)
  since: string | null
  plan: { date: string; kg: number }[] // the plan line: the goal start, then the engine's planned pace, up to today
  planToday: number | null
  goalKg: number | null
  toGo: number | null // kg between the trend and the goal, always positive, null once crossed or without a goal
  dir: Direction
}

/** The trend tile: trend since the first weigh-in, the plan for today and what is left to the goal (spec 3, rule 3). */
export function weightSummary(s: AppState, today: string): WeightSummary {
  const p = s.profile
  const points = weightTrend(storedWeighIns(s).filter((x) => x.date <= today))
  const first = points[0] ?? null, last = points[points.length - 1] ?? null
  const dir = goalDir(s, today)
  const goal = dir !== 'maintain' ? p?.body?.goalKg ?? null : null
  const n = s.nutrition
  const plan: { date: string; kg: number }[] = []
  let planToday: number | null = null
  if (p?.body && goal != null && n?.goalSet && n.goalStartKg != null && n.goalSet <= today) {
    const stop = dir === 'lose' ? Math.max(goal, bmiFloor(p.body.age) * (p.body.heightCm / 100) ** 2) : goal
    const w0 = Math.max(0, weekIndexOf(p.startDate, parseIso(n.goalSet)))
    const fb = n.log ? Infinity : 0
    // R15: a goal paced to a strength meet draws the paced plan (nutrition.ts meetPace). The meet is read as of the goal
    // date, so once the meet is past the history band still shows the pace she was given (after it, the usual pace)
    const meet = meetOf(p, fuelState(n, today), goal, n.goalSet)
    // Big days carry no cut (R6): the plan line uses this week's share of cut days, as the goal date does
    const share = cutShareOf(fuelTarget(s, today)?.target.training?.heavyDays)
    const at = (d: string) => {
      const wk = days(n.goalSet!, d) / 7
      const a = projectKg(p, dir, n.goalStartKg!, w0, Math.floor(wk), stop, fb, meet, n.goalSet, share)
      const b = projectKg(p, dir, n.goalStartKg!, w0, Math.floor(wk) + 1, stop, fb, meet, n.goalSet, share)
      return a + (b - a) * (wk - Math.floor(wk))
    }
    const start = first && first.date > n.goalSet ? first.date : n.goalSet
    for (let d = start; d < today; d = iso(addDays(parseIso(d), 7))) plan.push({ date: d, kg: at(d) })
    plan.push({ date: today, kg: at(today) })
    planToday = plan[plan.length - 1].kg
  }
  const toGo = last && goal != null ? (dir === 'lose' ? last.trend - goal : goal - last.trend) : null
  return {
    points, first, last, since: first?.date ?? null, change: first && last && points.length > 1 ? last.trend - first.trend : null,
    plan, planToday, goalKg: goal, toGo: toGo != null && toGo > 0 ? toGo : null, dir,
  }
}

export interface WeekBar {
  monday: string
  scale: number | null // kcal a day under maintenance (loss) or above it (gain), from the trend; negative draws under the axis
  logs: number | null // the same from the journal, weeks with 4+ logged days
  logDays: number
  plan: number | null // the planned deficit or surplus saved with that week's weigh-in
}

/** One bar per week with a weigh-in, the last `weeks` weeks (Monday to Sunday). The scale value runs from the trend at the
 *  last weigh-in before the week to the trend at the week's last weigh-in (gaps over 21 days are skipped). */
export function weekBars(s: AppState, today: string, weeks = 8): WeekBar[] {
  const dir = goalDir(s, today)
  if (dir === 'maintain') return []
  const sign = dir === 'lose' ? 1 : -1
  const stored = storedWeighIns(s).filter((x) => x.date <= today)
  const pts = weightTrend(stored)
  const mon0 = mondayOf(parseIso(today))
  const out: WeekBar[] = []
  for (let k = weeks - 1; k >= 0; k--) {
    const mon = iso(addDays(mon0, -7 * k)), sun = iso(addDays(mon0, -7 * k + 6))
    const inWeek = pts.filter((x) => x.date >= mon && x.date <= sun)
    const end = inWeek[inWeek.length - 1]
    const start = [...pts].reverse().find((x) => x.date < mon)
    let scale: number | null = null
    if (end && start && days(start.date, end.date) <= 21) scale = Math.round((sign * (start.trend - end.trend) * KCAL_PER_KG) / days(start.date, end.date))
    const logged = loggedDays(s.nutrition, mon, sun < today ? sun : today)
    const rows = (s.nutrition?.foodDays ?? []).filter((x) => x.date >= mon && x.date <= sun)
    const maint = logged.map((x) => rows.find((r) => r.date === x.date)?.maint).filter((x): x is number => x != null)
    const logs = s.nutrition?.journal?.on && logged.length >= 4 && maint.length >= 4
      ? Math.round(sign * (maint.reduce((a, x) => a + x, 0) / maint.length - logged.reduce((a, x) => a + x.kcal, 0) / logged.length))
      : null
    const planned = stored.filter((x) => x.date >= mon && x.date <= sun && x.plan != null).map((x) => x.plan!)
    const planRow = rows.map((r) => r.plan).filter((x): x is number => x != null)
    const plan = planned.length ? planned[planned.length - 1] : planRow.length ? planRow[planRow.length - 1] : null
    out.push({ monday: mon, scale, logs, logDays: logged.length, plan })
  }
  // Leading weeks with nothing at all are dropped, so a new member sees only her weeks
  while (out.length && out[0].scale == null && out[0].logs == null) out.shift()
  return out
}

/** The bars' header (spec 3, rule 4): from the scale over the last 4 weeks, the plan, and the logs when there are any.
 *  null until 2 weigh-ins at least 7 days apart. */
export function barsHeader(s: AppState, today: string): { scale: number; plan: number | null; logs: number | null; dir: Direction } | null {
  const dir = goalDir(s, today)
  if (dir === 'maintain') return null
  const pts = weightTrend(storedWeighIns(s).filter((x) => x.date <= today))
  const last = pts[pts.length - 1]
  if (!last) return null
  const back = iso(addDays(parseIso(last.date), -28))
  const start = [...pts].reverse().find((x) => x.date <= back) ?? pts[0]
  const span = days(start.date, last.date)
  if (span < 7) return null
  const sign = dir === 'lose' ? 1 : -1
  const scale = Math.round((sign * (start.trend - last.trend) * KCAL_PER_KG) / span / 10) * 10
  const bars = weekBars(s, today, 4)
  const plans = bars.map((b) => b.plan).filter((x): x is number => x != null)
  const logs = bars.map((b) => b.logs).filter((x): x is number => x != null)
  const avg = (xs: number[]) => Math.round(xs.reduce((a, x) => a + x, 0) / xs.length / 10) * 10
  return { scale, plan: plans.length ? avg(plans) : null, logs: logs.length ? avg(logs) : null, dir }
}

/** Last week's weigh-in (the placeholder of the field: shown grey, never prefilled), or the profile weight. */
export function lastWeight(s: AppState, today: string): { kg: number; date: string } | null {
  const xs = storedWeighIns(s).filter((x) => x.date < today)
  const x = xs[xs.length - 1]
  if (x) return { kg: x.kg, date: x.date }
  const b = s.profile?.body
  return b ? { kg: b.weightKg, date: s.nutrition?.weightDate ?? today } : null
}
export const weighedToday = (s: AppState, today: string) => storedWeighIns(s).find((x) => x.date === today) ?? null
