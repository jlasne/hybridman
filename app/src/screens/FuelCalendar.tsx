// Fuel calendar (founder 2026-12-10): a small history behind a discreet button on Fuel. Each past day shows whether it
// hit its protein and energy targets. Tap a day to see what was eaten. One line on top says how steady the last 28 days
// were, and what that means for results. No streak, no red or green (docs/nutrition.md rule 7): cyan for on target,
// a soft amber ring for off target, an empty cell for nothing logged.
import { useMemo, useState } from 'react'
import { fmtN, type FoodEntry } from '../engine/food'
import { monthDays, steadiness, type CalDay } from '../engine/meal'
import type { NutritionData } from '../engine/types'

const r0 = Math.round
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const shift = (m: string, k: number) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const label = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`
const dayLabel = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
type Mode = 'both' | 'protein' | 'kcal'

export function FuelCalendar({ n, today, goals, mode }: { n: NutritionData | undefined; today: string; goals: { kcal: number | null; protein: number | null }; mode: Mode }) {
  const first = useMemo(() => (n?.foodLog ?? []).reduce((a, e) => (e.at < a ? e.at : a), today).slice(0, 7), [n, today])
  const [month, setMonth] = useState(today.slice(0, 7))
  const [pick, setPick] = useState<CalDay | null>(null)
  const days = useMemo(() => monthDays(n, month, today, goals, mode), [n, month, today, goals, mode])
  const st = useMemo(() => steadiness(n, today, goals, mode), [n, today, goals, mode])
  const lead = (new Date(`${month}-01T12:00`).getDay() + 6) % 7 // Monday first
  const what = mode === 'protein' ? 'your protein' : mode === 'kcal' ? 'your energy' : 'your protein and energy'

  if (pick) return <DayDetail d={pick} n={n} mode={mode} onBack={() => setPick(null)} />
  return (
    <div className="fcal">
      <h2 className="sh-t">Your fuel history</h2>
      <Insight st={st} />
      <div className="fcal-h">
        <button aria-label="Previous month" disabled={month <= first} onClick={() => setMonth(shift(month, -1))}>‹</button>
        <b>{label(month)}</b>
        <button aria-label="Next month" disabled={month >= today.slice(0, 7)} onClick={() => setMonth(shift(month, 1))}>›</button>
      </div>
      <div className="fcal-g">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <span key={i} className="fcal-w">{x}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
        {days.map((x) => (
          <button key={x.date} className={`fcal-d m-${x.mark}`} disabled={x.mark === 'future' || x.n === 0} onClick={() => setPick(x)}
            aria-label={`${dayLabel(x.date)}: ${x.mark === 'on' ? 'on target' : x.mark === 'off' ? 'off target' : x.mark === 'today' ? 'today' : 'nothing logged'}`}>
            {Number(x.date.slice(8))}
          </button>
        ))}
      </div>
      <div className="fcal-k"><span><i className="m-on" />On target</span><span><i className="m-off" />Off target</span><span><i className="m-none" />Not logged</span></div>
      <p className="note">On target: {what} within 10% of the day's goal. Tap a day to see what you ate.</p>
    </div>
  )
}

function Insight({ st }: { st: ReturnType<typeof steadiness> }) {
  if (st.level === 'learning') return <div className="fcal-i"><b>Log 7 days to see your trend</b><span>{st.logged} of 7 logged in the last 4 weeks.</span></div>
  const pct = r0(st.pct * 100)
  return (
    <div className={`fcal-i ${st.level}`}>
      <div className="fcal-r"><b>{pct}%</b><span>{st.on} of {st.logged} logged days on target · last 4 weeks</span></div>
      <div className="fcal-bar"><i style={{ width: `${pct}%` }} /><em style={{ left: '80%' }} /></div>
      <span>{st.level === 'steady'
        ? 'Steady. Your training turns into strength and recovery.'
        : `Under 80%, recovery and strength gains come slower. ${Math.max(1, Math.ceil(st.logged * 0.8) - st.on)} more on-target ${Math.ceil(st.logged * 0.8) - st.on > 1 ? 'days' : 'day'} would get you there.`}</span>
    </div>
  )
}

/** What kept a day off target, in one line: the gap that mattered. */
function why(d: CalDay, mode: Mode): string {
  const out: string[] = []
  if (mode !== 'kcal' && d.tp && d.protein < d.tp * 0.9) out.push(`protein ${r0(d.tp - d.protein)} g short`)
  if (mode !== 'protein' && d.tk) { const r = d.kcal / d.tk; if (r > 1.1) out.push(`energy ${r0((r - 1) * 100)}% above`); else if (r < 0.9) out.push(`energy ${r0((1 - r) * 100)}% below`) }
  return out.length ? `${out.join(' and ')[0].toUpperCase()}${out.join(' and ').slice(1)}.` : 'Off target.'
}

function DayDetail({ d, n, mode, onBack }: { d: CalDay; n: NutritionData | undefined; mode: Mode; onBack: () => void }) {
  const xs = (n?.foodLog ?? []).filter((e) => e.at.slice(0, 10) === d.date).sort((a, b) => a.at.localeCompare(b.at))
  const meals = [...xs.reduce((m, e) => m.set(e.at, [...(m.get(e.at) ?? []), e]), new Map<string, FoodEntry[]>()).entries()]
  const tag = d.mark === 'on' ? 'On target' : d.mark === 'off' ? 'Off target' : 'Today, still open'
  return (
    <div className="fcal">
      <button className="fcal-back" onClick={onBack}>‹ Calendar</button>
      <div className="row"><h2 className="sh-t">{dayLabel(d.date)}</h2><span className={`fcal-tag m-${d.mark}`}>{tag}</span></div>
      <div className="fcal-t">
        {mode !== 'kcal' && d.tp != null && <div><span>Protein</span><b>{r0(d.protein)} g</b><em>of {r0(d.tp)} g</em></div>}
        {mode !== 'protein' && d.tk != null && <div><span>Energy</span><b>≈ {fmtN(d.kcal)} kcal</b><em>of about {fmtN(d.tk)}</em></div>}
      </div>
      {d.mark === 'off' && <p className="fcal-why">{why(d, mode)}</p>}
      {meals.map(([at, es]) => (
        <div key={at} className="fcal-m">
          <div className="fcal-mh"><b>{at.slice(11, 16)}</b><span>{mode === 'protein' ? `${r0(es.reduce((a, e) => a + e.proteinG, 0))} g protein` : `${fmtN(es.reduce((a, e) => a + e.kcal, 0))} kcal`}</span></div>
          {es.map((e) => <div key={e.id} className="fcal-e"><span>{e.source === 'quick' ? e.name : e.name.split(',')[0]}</span><em>{e.qty !== 1 ? `${e.qty} × ` : ''}{e.portion}</em></div>)}
        </div>
      ))}
    </div>
  )
}
