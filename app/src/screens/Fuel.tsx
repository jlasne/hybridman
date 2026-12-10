// Fuel tab (v1.9, prototype v24 "Fuel today"). One scrolling screen, two sections that swap places:
// - Weight: the morning weigh-in (before 11:00, until done or skipped), the trend against the path to the goal.
// - Food: a meal typed in plain words (engine/meal.ts), the day's macros against their goals, 14 days of stacked bars,
//   and the logs.
// Before 11:00 and not weighed yet, Weight comes first; else Food. Rules stay the journal's and the weigh-ins': the gates
// (engine/food.ts foodGate, weighGate), "≈" before every calorie number, amber words only, no red or green on numbers.
// The engine's targets are untouched: this screen reads fuelTarget, weightSummary and the logs, and writes through the
// same patches as screens/Food.tsx and screens/Weight.tsx.
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { Icon, Sheet, Toast, haptic } from '../ui/kit'
import { NutritionNote } from '../ui/HealthForm'
import { useStore } from '../store'
import { addDays, fmtShort, iso, parseIso, todayLocal } from '../engine/dates'
import { fuelTarget, tunePatch, weighInPatch } from '../engine/fuel'
import type { WeighInCheck } from '../engine/nutrition'
import {
  addFoodPatch, fmtN, foodGate, foodMode, journalPatch, loadFoods, recentLogLine, recentLogs, stamp, weighGate,
  type FoodEntry, type FoodItem, type FoodMode,
} from '../engine/food'
import { daySeries, hitOf, macroGoals, parseMeal, paceWord, weeklyRate, type DayMacros, type MacroGoals, type Meal } from '../engine/meal'
import { lastWeight, weighedToday, weightSummary, type WeightSummary } from '../engine/weight'
import { LB_PER_KG, unitsOf } from '../engine/units'
import { TuneSheet } from './Weight'
import { useScreen } from '../analytics'
import './fuel.css'

const BASE = import.meta.env.BASE_URL
const DAY = 86_400_000
const WID = 398
const r0 = Math.round
const dayGap = (a: string, b: string) => r0((parseIso(b).getTime() - parseIso(a).getTime()) / DAY)
const SKIP_KEY = 'hm.fuel.skipWeigh' // the day she tapped "Not this time": UI only, on this phone
const readSkip = () => { try { return localStorage.getItem(SKIP_KEY) } catch { return null } }

export default function Fuel({ onProfile }: { onProfile: () => void }) {
  useScreen('fuel')
  const { s, d } = useStore()
  const today = iso(todayLocal())
  const [hour] = useState(() => new Date().getHours())
  const fuel = useMemo(() => fuelTarget(s, today), [s.profile, s.logs, s.nutrition, today]) // eslint-disable-line
  const gate = foodGate(s, today)
  const wGate = weighGate(s, today)
  const [toast, setToast] = useState<string | null>(null)
  const [skip, setSkip] = useState(readSkip)
  const [weighOpen, setWeighOpen] = useState(false)
  const [tune, setTune] = useState<WeighInCheck | null>(null)

  const weighed = !!weighedToday(s, today)
  const ask = wGate === 'ok' && !weighed && hour < 11 && skip !== today

  if (gate !== 'ok' || !fuel) {
    return (
      <div className="screen fu ph-no-capture">
        <div className="fu-top"><h1 className="fu-ttl">Fuel <em>today</em></h1></div>
        <GateNote gate={gate} onProfile={onProfile} />
      </div>
    )
  }
  const mode = foodMode(fuel.target) ?? 'protein'
  const weight = wGate === 'ok' ? <WeightSection key="w" ask={ask} onWeigh={() => { haptic.tap(); setWeighOpen(true) }} /> : null
  const food = <FoodSection key="f" mode={mode} goals={macroGoals(fuel.target)} onToast={setToast} />
  return (
    <div className="screen fu ph-no-capture">
      <div className="fu-top"><h1 className="fu-ttl">Fuel <em>today</em></h1></div>
      {ask ? [weight, food] : [food, weight]}
      <NutritionNote />
      <WeighSheet open={weighOpen} onClose={() => setWeighOpen(false)}
        onSkip={() => { try { localStorage.setItem(SKIP_KEY, today) } catch { /* private mode: the row comes back on reload */ } setSkip(today); setWeighOpen(false); setToast('Skipped today') }}
        onSave={(kg) => {
          const r = weighInPatch(s, kg, today)
          d({ t: 'fuel', patch: r.patch }); haptic.win(); setWeighOpen(false)
          if (r.check?.needsYes) setTune(r.check)
          else setToast(r.check?.pause ? 'Saved. Your cut is paused.' : r.check?.card === 'fast-loss' ? 'Saved. Your target rises by 150 kcal.' : 'Saved')
        }} />
      <Sheet open={tune != null} onClose={() => setTune(null)} name="sheet_weigh_tune">
        {tune && <TuneSheet check={tune} line={recentLogLine(s, today)} logs={recentLogs(s, today)}
          onAnswer={(yes) => { d({ t: 'fuel', patch: tunePatch(tune, yes, today) }); haptic.win(); setTune(null); setToast(yes ? 'Target updated' : 'Target kept') }} />}
      </Sheet>
      {toast && <Toast msg={toast} onDone={() => setToast(null)} />}
    </div>
  )
}

/** The journal's gate is closed: one calm line, and the way in when there is one. */
function GateNote({ gate, onProfile }: { gate: string; onProfile: () => void }) {
  if (gate === 'no-data' || gate === 'health-screen' || gate === 'off') {
    return (
      <section className="fu-sec">
        <p className="fu-sub">{gate === 'off' ? 'Calorie and protein targets are off.' : 'Add your body numbers to see your fuel.'}</p>
        <button className="fu-btn1" style={{ marginTop: 14 }} onClick={onProfile}>{gate === 'off' ? 'Open profile' : 'Add body numbers'}</button>
      </section>
    )
  }
  return <section className="fu-sec"><p className="fu-sub">Fuel stays off for you. Your training plan keeps going.</p></section>
}

// ---------- Weight ----------
function WeightSection({ ask, onWeigh }: { ask: boolean; onWeigh: () => void }) {
  const { s } = useStore()
  const today = iso(todayLocal())
  const [tip, setTip] = useState(false)
  const [range, setRange] = useState<'goal' | 'all'>('goal')
  const ws = useMemo(() => weightSummary(s, today), [s.profile, s.nutrition, today]) // eslint-disable-line
  const lb = unitsOf(s.profile).weight === 'lb'
  const U = lb ? 'lb' : 'kg'
  const k = lb ? LB_PER_KG : 1
  const last = ws.last
  const rate = weeklyRate(ws.points)
  const word = last ? paceWord(ws.dir, last.trend, rate, ws.goalKg) : 'ok'
  const lose = ws.dir === 'lose'
  const WORD: Record<string, string> = {
    ok: '', slow: lose ? 'Losing slowly' : 'Gaining slowly', fast: lose ? 'Losing too fast' : 'Gaining too fast', drift: 'Drifting', reached: 'Goal reached',
  }
  const rateTxt = rate == null ? null : `${rate * k > 0.04 ? '+' : rate * k < -0.04 ? '−' : ''}${Math.abs(rate * k).toFixed(1)} ${U} a week`
  return (
    <section className="fu-sec">
      {ask && (
        <>
          <div className="fu-wi">
            <button className="fu-why" aria-label="Why every morning" aria-expanded={tip} onClick={() => setTip(!tip)}>!</button>
            <b>Morning weigh-in</b>
            <button className="fu-btn1" onClick={onWeigh}>Weigh in</button>
          </div>
          {tip && <p className="fu-tip">Right after waking, before food or drink: your lightest and steadiest moment. The same moment each day makes every number comparable. Another time of day? Skip it. Not done by 11:00, the day skips on its own.</p>}
        </>
      )}
      <div className="fu-h">
        <span className="fu-lab">Weight</span>
        {ws.points.length > 1 && (
          <div className="fu-seg" role="tablist">
            <button className={range === 'goal' ? 'on' : ''} onClick={() => setRange('goal')}>{ws.goalKg != null ? 'This goal' : '6 weeks'}</button>
            <button className={range === 'all' ? 'on' : ''} onClick={() => setRange('all')}>All</button>
          </div>
        )}
      </div>
      {last ? (
        <>
          <div className="fu-row fu-between" style={{ alignItems: 'flex-end', marginBottom: 8 }}>
            <div className="fu-big">{(last.trend * k).toFixed(1)}<small>{U}</small></div>
            <div className="fu-sub" style={{ textAlign: 'right' }}>
              {WORD[word] && <><span className={word === 'reached' ? 'fu-good' : 'fu-warn'}>{WORD[word]}</span><br /></>}
              {rateTxt && <b>{rateTxt}</b>}
            </div>
          </div>
          {ws.points.length > 1 && <WeightChart ws={ws} range={range} k={k} U={U} today={today} goalSet={s.nutrition?.goalSet ?? null} w0={s.nutrition?.goalStartKg ?? null} />}
          {word === 'reached' && ws.goalKg != null && (
            <div className="fu-reached"><div><b>{(ws.goalKg * k).toFixed(1)} {U} reached</b><span className="fu-sub">It stays in your history.</span></div></div>
          )}
        </>
      ) : (
        <p className="fu-sub">Weigh in each morning: your trend shows from the second day.</p>
      )}
    </section>
  )
}

/** The trend, the tube "your path" from the goal's start weight to the goal on its date, the goal rail and flag, and
 *  where the trend lands at its current pace. Prototype v24 weightChart. */
function WeightChart({ ws, range, k, U, today, goalSet, w0 }: { ws: WeightSummary; range: 'goal' | 'all'; k: number; U: string; today: string; goalSet: string | null; w0: number | null }) {
  const [hov, setHov] = useState<{ i: number; w: number } | null>(null) // the point, and the chart's width in px
  const ref = useRef<SVGSVGElement>(null)
  const last = ws.last!, goal = ws.goalKg
  const T = (iso0: string) => parseIso(iso0).getTime()
  const tNow = T(today)
  // The goal's start and pace: the engine's plan line (past days only), else 0.5% a week down or 0.25% up
  const start = goalSet && goal != null ? goalSet : null
  const startKg = w0 ?? ws.first?.trend ?? last.trend
  let perDay: number | null = null
  if (ws.plan.length >= 2) {
    const a = ws.plan[0], b = ws.plan[ws.plan.length - 1], g = dayGap(a.date, b.date)
    if (g > 0) perDay = (b.kg - a.kg) / g
  }
  if (perDay == null || Math.abs(perDay) < 1e-4) perDay = ws.dir === 'lose' ? (-0.005 * startKg) / 7 : ws.dir === 'gain' ? (0.0025 * startKg) / 7 : 0
  let gDate: number | null = null
  if (start && goal != null && perDay !== 0) {
    const n = (goal - startKg) / perDay
    if (n > 0 && n < 400) gDate = T(start) + n * DAY
  }
  const x0 = range === 'all' ? T(ws.points[0].date) : start && T(start) < tNow ? T(start) : tNow - 42 * DAY
  const x1 = Math.max(gDate ?? 0, tNow + 14 * DAY) + 6 * DAY
  const H = 214, padB = 26, padT = 16, padR = 30, PW = WID - padR, base = H - padB
  const vis = ws.points.filter((p) => T(p.date) >= x0)
  const ys = vis.map((p) => p.trend * k).concat(goal != null ? [goal * k] : []).concat(start ? [startKg * k + 0.7] : [])
  const ymin = Math.floor(Math.min(...ys) - 0.4), ymax = Math.ceil(Math.max(...ys) + 0.2)
  const X = (t: number) => ((t - x0) / (x1 - x0)) * PW
  const Y = (v: number) => padT + (1 - (v - ymin) / (ymax - ymin || 1)) * (H - padT - padB)
  const pt = (t: number, v: number) => `${X(t).toFixed(1)},${Y(v).toFixed(1)}`
  const step = ymax - ymin > 12 ? 4 : ymax - ymin > 6 ? 2 : 1
  const grid: number[] = []
  for (let v = ymin; v <= ymax; v += step) grid.push(v)
  // The tube: narrows from ±0.7 to ±0.2 (kg) as it nears the goal
  let tube: { top: string; bot: string; poly: string; lab: [number, number] | null } | null = null
  if (start && goal != null) {
    const s0 = T(start), end = gDate ?? x1, gEnd = gDate ? goal : startKg
    const plan = (t: number) => startKg + (gEnd - startKg) * Math.min(1, (t - s0) / (end - s0))
    const half = (t: number) => 0.2 + 0.5 * (1 - Math.min(1, (t - s0) / (end - s0)))
    const top: [number, number][] = [], bot: [number, number][] = []
    for (let i = 0; i <= 40; i++) { const t = s0 + ((end - s0) * i) / 40; top.push([t, (plan(t) + half(t)) * k]); bot.push([t, (plan(t) - half(t)) * k]) }
    const lm = s0 + (end - s0) * 0.8
    tube = {
      top: top.map(([t, v]) => pt(t, v)).join(' '), bot: bot.map(([t, v]) => pt(t, v)).join(' '),
      poly: top.concat([...bot].reverse()).map(([t, v]) => pt(t, v)).join(' '),
      lab: range === 'goal' && lm > tNow ? [X(lm), Y((plan(lm) + half(lm)) * k) - 6] : null,
    }
  }
  const cur = vis.filter((p) => !start || p.date >= start), old = vis.filter((p) => start && p.date < start)
  const path = (arr: typeof vis) => arr.map((p, i) => `${i ? 'L' : 'M'}${pt(T(p.date), p.trend * k)}`).join('')
  // Where the trend lands at its current pace
  const rate = weeklyRate(ws.points)
  const word = paceWord(ws.dir, last.trend, rate, goal)
  let proj: { x2: number; y2: number; land: number | null; on: boolean } | null = null
  if (goal != null && rate != null && word !== 'reached' && ws.dir !== 'maintain' && Math.sign(rate) === Math.sign(goal - last.trend) && Math.abs(rate) > 0.02) {
    const pd = T(last.date) + ((goal - last.trend) / rate) * 7 * DAY
    const ed = Math.min(pd, x1)
    const ev = last.trend + (rate * (ed - T(last.date))) / (7 * DAY)
    proj = { x2: X(ed), y2: Y(ev * k), land: pd <= x1 ? X(pd) : null, on: word === 'ok' }
  }
  const gx = gDate ? Math.min(X(gDate), PW) : PW
  const tx = X(T(last.date)), ty = Y(last.trend * k)
  const xl: [number, string, 'start' | 'middle'][] = [[X(x0), fmtShort(new Date(x0)), 'start'], [tx, 'Today', 'middle']]
  if (Math.abs(tx - X(x0)) < 50) xl.shift()
  const below = goal != null && base - Y(goal * k) > 20

  const move = (e: RPointerEvent<SVGRectElement>) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const x = ((e.clientX - r.left) * WID) / r.width
    let best = -1, bd = 1e9
    vis.forEach((p, i) => { const dx = Math.abs(X(T(p.date)) - x); if (dx < bd) { bd = dx; best = i } })
    setHov(best < 0 ? null : { i: best, w: r.width })
  }
  const hp = hov ? vis[hov.i] : null
  const tipLeft = hp && hov ? (X(T(hp.date)) * hov.w) / WID : 0
  return (
    <div className="fu-wwrap">
      <svg ref={ref} className="fu-chart fu-wchart" viewBox={`0 0 ${WID} ${H}`} role="img"
        aria-label={`Weight trend${goal != null ? ` toward ${(goal * k).toFixed(1)} ${U}` : ''}${gDate ? ` by ${fmtShort(new Date(gDate))}` : ''}`}>
        <defs>
          <linearGradient id="fuBand" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#E0FBAC" stopOpacity=".05" /><stop offset="1" stopColor="#E0FBAC" stopOpacity=".12" /></linearGradient>
          <linearGradient id="fuFade" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" /></linearGradient>
          <filter id="fuGlow" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="3" /></filter>
          <radialGradient id="fuHalo"><stop offset="0" stopColor="#E0FBAC" stopOpacity=".45" /><stop offset="1" stopColor="#E0FBAC" stopOpacity="0" /></radialGradient>
          <clipPath id="fuPlot"><rect x="0" y="0" width={PW} height={base} /></clipPath>
        </defs>
        {grid.map((v) => (
          <g key={v}><line x1="0" x2={PW} y1={Y(v)} y2={Y(v)} stroke="rgba(255,255,255,.045)" /><text className="yt" x={WID} y={Y(v) + 3.5} textAnchor="end">{v}</text></g>
        ))}
        {tube && (
          <g clipPath="url(#fuPlot)">
            <polygon points={tube.poly} fill="url(#fuBand)" />
            <polyline points={tube.top} fill="none" stroke="#E0FBAC" strokeOpacity=".28" />
            <polyline points={tube.bot} fill="none" stroke="#E0FBAC" strokeOpacity=".28" />
          </g>
        )}
        {tube?.lab && word !== 'reached' && <text className="band-l" x={tube.lab[0]} y={tube.lab[1]} textAnchor="middle">your path</text>}
        {goal != null && <line x1="0" y1={Y(goal * k)} x2={gx} y2={Y(goal * k)} stroke="#E0FBAC" strokeOpacity=".5" strokeDasharray="2 4" />}
        {old.length > 1 && <path d={path(old)} fill="none" stroke="rgba(255,255,255,.3)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
        {cur.length > 1 && (
          <>
            <path d={path(cur)} fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth="5" filter="url(#fuGlow)" />
            <path d={path(cur)} fill="none" stroke="url(#fuFade)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          </>
        )}
        {proj && goal != null && (
          <>
            <line x1={tx} y1={ty} x2={proj.x2} y2={proj.y2} stroke={proj.on ? '#E0FBAC' : '#fff'} strokeOpacity={proj.on ? 0.85 : 0.5} strokeWidth="2" strokeDasharray="0.1 5" strokeLinecap="round" />
            {proj.land != null && <circle cx={proj.land} cy={Y(goal * k)} r="2.5" fill={proj.on ? '#E0FBAC' : '#fff'} fillOpacity=".8" />}
          </>
        )}
        {goal != null && gDate && (
          <>
            <circle cx={gx} cy={Y(goal * k)} r="9" fill="url(#fuHalo)" />
            <circle cx={gx} cy={Y(goal * k)} r="4" fill="#E0FBAC" stroke="#0C0D0E" strokeWidth="2" />
            <text className="flag" x={gx - 8} y={below ? Y(goal * k) + 16 : Y(goal * k) - 11} textAnchor="end">
              <tspan className="fv">{(goal * k).toFixed(1)} {U}{word === 'reached' ? ' ✓' : ''}</tspan><tspan dx="5">{fmtShort(new Date(gDate))}</tspan>
            </text>
          </>
        )}
        <line x1={tx} x2={tx} y1={ty + 8} y2={base} stroke="rgba(255,255,255,.18)" strokeDasharray="1 3" />
        <circle cx={tx} cy={ty} r="14" fill="url(#fuHalo)" />
        <circle cx={tx} cy={ty} r="5.5" fill="#fff" stroke="#0C0D0E" strokeWidth="2.5" />
        {xl.map(([x, t, a]) => <text key={t} x={x} y={H - 6} textAnchor={a}>{t}</text>)}
        {hp && (
          <>
            <line x1={X(T(hp.date))} x2={X(T(hp.date))} y1={padT - 10} y2={base} stroke="rgba(255,255,255,.35)" />
            <circle cx={X(T(hp.date))} cy={Y(hp.trend * k)} r="4" fill="#fff" stroke="#0C0D0E" strokeWidth="2" />
          </>
        )}
        <rect x="0" y="0" width={PW} height={base} fill="transparent" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHov(null)} />
      </svg>
      {hp && (
        <div className="fu-wtip" style={{ opacity: 1, left: Math.max(0, tipLeft - 80) }}>
          <span>{hp.date === today ? 'Today' : fmtShort(hp.date)}</span><b>{(hp.trend * k).toFixed(1)} {U}</b><em>weighed {(hp.kg * k).toFixed(1)}</em>
        </div>
      )}
    </div>
  )
}

/** Morning weigh-in: a stepper from her last weight, in her unit. */
function WeighSheet({ open, onClose, onSave, onSkip }: { open: boolean; onClose: () => void; onSave: (kg: number) => void; onSkip: () => void }) {
  const { s } = useStore()
  const today = iso(todayLocal())
  const lb = unitsOf(s.profile).weight === 'lb'
  const k = lb ? LB_PER_KG : 1
  const [v, setV] = useState(0)
  useEffect(() => { if (open) { const l = lastWeight(s, today); setV(l ? Math.round(l.kg * k * 10) / 10 : lb ? 170 : 75) } }, [open]) // eslint-disable-line
  const step = (x: number) => { haptic.pick(); setV((p) => Math.round((p + x) * 10) / 10) }
  return (
    <Sheet open={open} onClose={onClose}>
      <h3 className="fu-sh">Morning weigh-in</h3>
      <div className="fu-step">
        <button aria-label="Less" onClick={() => step(-0.1)}>−</button>
        <b>{v.toFixed(1)}<small>{lb ? 'lb' : 'kg'}</small></b>
        <button aria-label="More" onClick={() => step(0.1)}>+</button>
      </div>
      <p className="fu-note">Same time as usual, just after waking?</p>
      <button className="fu-full" onClick={() => onSave(v / k)}>Save</button>
      <button className="fu-full2" onClick={onSkip}>Not this time, skip today</button>
    </Sheet>
  )
}

// ---------- Food ----------
type Rec = { stop: () => void } | null
type SpeechCtor = new () => { lang: string; interimResults: boolean; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void; stop: () => void }
const speech = (): SpeechCtor | null => {
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}
const MAC = [
  { id: 'protein', name: 'Protein', kc: 4, col: 'var(--lime)' },
  { id: 'carbs', name: 'Carbs', kc: 4, col: 'var(--cyan)' },
  { id: 'fat', name: 'Fat', kc: 9, col: 'var(--blue)' },
] as const
type MacId = (typeof MAC)[number]['id']

function FoodSection({ mode, goals, onToast }: { mode: FoodMode; goals: MacroGoals; onToast: (t: string) => void }) {
  const { s, d } = useStore()
  const today = iso(todayLocal())
  const [items, setItems] = useState<FoodItem[] | null>(null)
  const [q, setQ] = useState('')
  const [rec, setRec] = useState<Rec>(null)
  const [logOpen, setLogOpen] = useState(false)
  const [logAll, setLogAll] = useState(false)
  const ta = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { loadFoods(BASE).then(setItems).catch(() => setItems([])) }, [])
  const meal = useMemo(() => (items ? parseMeal(items, q) : null), [items, q])
  const days = useMemo(() => daySeries(s.nutrition, today, 14), [s.nutrition, today])
  const day = days[days.length - 1]
  const grow = () => { const t = ta.current; if (t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px` } }
  useEffect(grow, [q])

  const add = () => {
    if (!meal) return
    haptic.win()
    // One save: the journal turns on with the first meal typed here
    const p = addFoodPatch(s, meal.items, stamp(new Date()))
    d({ t: 'fuel', patch: { ...p, nutrition: { ...(s.nutrition?.journal?.on ? {} : journalPatch(s, true, today).nutrition), ...p.nutrition } } })
    onToast(mode === 'protein' ? `Added ${r0(meal.protein)} g protein` : `Added ≈ ${fmtN(meal.kcal)} kcal`)
    setQ('')
  }
  const Speech = speech()
  const mic = () => {
    if (!Speech) return
    if (rec) { rec.stop(); return }
    const r = new Speech()
    r.lang = 'en-US'; r.interimResults = false
    r.onresult = (e) => { const t = e.results[0]?.[0]?.transcript; if (t) setQ((p) => (p ? `${p}, ${t}` : t)) }
    r.onend = () => setRec(null)
    haptic.tap(); setRec(r); r.start()
  }
  const corr = s.nutrition?.correction
  const corrOn = corr && corr.kcal !== 0 && dayGap(corr.date, today) <= 28 && mode !== 'protein'
  return (
    <section className="fu-sec">
      <div className="fu-h"><span className="fu-lab">Food</span></div>
      <div className="fu-comp">
        <textarea ref={ta} rows={1} placeholder="What did you eat?" aria-label="What did you eat?" value={q}
          onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); add() } }} />
        {Speech && <button className={`fu-mic${rec ? ' rec' : ''}`} aria-label="Dictate" onClick={mic}><Icon n="mic" s={18} /></button>}
        {meal && <button className="fu-send" aria-label="Add" onClick={add}>↑</button>}
      </div>
      <div className="fu-prev" aria-live="polite"><MealLine meal={meal} mode={mode} q={q} loading={!items && q.trim().length > 2} /></div>
      {corrOn && <div className="fu-adj"><b>{corr!.kcal > 0 ? '+' : '−'}{fmtN(Math.abs(corr!.kcal))} kcal a day</b> · {corr!.kcal > 0 ? 'you lose faster than your path' : 'you lose slower than your path'}</div>}
      <Macros day={day} goals={goals} mode={mode} />
      <Bars days={days} goals={goals} mode={mode} />
      <div className="fu-legend">
        <span><i style={{ borderColor: '#fff' }} />7-day trend</span>
        <span><i className="dash" style={{ borderColor: 'var(--lime)' }} />Target</span>
      </div>
      <button className="fu-link" style={{ marginTop: 14 }} onClick={() => setLogOpen(!logOpen)}>{logOpen ? 'Hide logs' : 'See all logs'}</button>
      {logOpen && <Logs mode={mode} all={logAll} onMore={() => setLogAll(true)} onDelete={(ids) => { haptic.tap(); d({ t: 'fuel', patch: { nutrition: { foodLog: (s.nutrition?.foodLog ?? []).filter((e) => !ids.includes(e.id)) } } }) }} />}
    </section>
  )
}

function MealLine({ meal, mode, q, loading }: { meal: Meal | null; mode: FoodMode; q: string; loading: boolean }) {
  if (loading) return <span>Looking it up…</span>
  if (!meal) return q.trim().length > 2 ? <span>No match yet. Try simpler words, like “rice” or “2 eggs”.</span> : null
  const miss = meal.parts.filter((p) => !p.t).map((p) => p.text)
  const head = mode === 'protein' ? <b>{r0(meal.protein)} g protein</b> : <>≈ <b>{fmtN(meal.kcal)} kcal</b></>
  return (
    <span>
      {head}{mode === 'both' && <> · {r0(meal.protein)} g protein · {r0(meal.carbs)} g carbs · {r0(meal.fat)} g fat</>}
      <span className="fu-what">{meal.items.map((t) => `${t.qty > 1 ? `${t.qty} × ` : ''}${t.name.split(',')[0]}`).join(' · ')}{miss.length ? ` · not found: ${miss.join(', ')}` : ''}</span>
    </span>
  )
}

function Macros({ day, goals, mode }: { day: DayMacros; goals: MacroGoals; mode: FoodMode }) {
  const one = (name: string, v: number, g: number | null, col: string | null, unit: string) => (
    <div className="fu-mac" key={name}>
      <span className="mk">{col && <i style={{ background: col }} />}{name}</span>
      <span className="mv">{fmtN(r0(v))}<small>{g ? `/ ${fmtN(g)} ${unit}` : unit}</small></span>
      <span className="mb"><b style={{ width: `${g ? Math.min(100, (v / g) * 100) : 0}%`, background: col ?? 'rgba(255,255,255,.55)' }} /></span>
    </div>
  )
  if (mode === 'protein') return <div className="fu-macs one">{one('Protein', day.protein, goals.protein, 'var(--lime)', 'g')}</div>
  if (mode === 'kcal') return <div className="fu-macs one">{one('Calories', day.kcal, goals.kcal, null, 'kcal')}</div>
  return (
    <div className="fu-macs">
      {one('Calories', day.kcal, goals.kcal, null, '')}
      {MAC.map((m) => one(m.name, day[m.id], goals[m.id], m.col, 'g'))}
    </div>
  )
}

/** 14 days: stacked protein, carbs and fat (calories of each), the target line, a 7-day trend and today's goal outline.
 *  Protein only (calorie number off): protein grams against the protein target. */
function Bars({ days, goals, mode }: { days: DayMacros[]; goals: MacroGoals; mode: FoodMode }) {
  const [hv, setHv] = useState<{ i: number; w: number } | null>(null)
  const hov = hv?.i ?? null
  const ref = useRef<HTMLDivElement>(null)
  const pick = (i: number) => setHv({ i, w: ref.current?.getBoundingClientRect().width ?? WID })
  const unit = mode === 'protein' ? 'g' : 'kcal'
  const valOf = (x: DayMacros) => (mode === 'protein' ? x.protein : x.kcal)
  const target = (mode === 'protein' ? goals.protein : goals.kcal) ?? 0
  const vals = days.map(valOf)
  const GUT = 46, PW = WID - GUT, H = 168, padB = 4, padT = 12, n = days.length, today = n - 1, H2 = H + 20
  const max = Math.max(target * 1.3, ...vals, 1)
  const gw = PW / n, bw = gw * 0.6
  const Y = (v: number) => padT + (1 - v / max) * (H - padT - padB)
  /** One day's segments, bottom to top: [height in chart units, color]. Macro calories scaled to the day's logged kcal. */
  const segs = (x: DayMacros): [number, string][] => {
    if (mode === 'protein') return [[x.protein, 'var(--lime)']]
    if (mode === 'kcal') return [[x.kcal, 'rgba(255,255,255,.7)']]
    const parts = MAC.map((m) => x[m.id] * m.kc), sum = parts.reduce((a, b) => a + b, 0)
    if (!sum) return [[x.kcal, 'rgba(255,255,255,.5)']]
    return MAC.map((m, i) => [(parts[i] / sum) * x.kcal, m.col])
  }
  // 7-day trend over the days with logs, before today
  const tr: [number, number][] = []
  for (let i = 0; i < today; i++) {
    const w = days.slice(Math.max(0, i - 6), i + 1).filter((x) => x.n > 0)
    if (w.length) tr.push([i * gw + gw / 2, w.reduce((a, x) => a + valOf(x), 0) / w.length])
  }
  const labels = days.map((x, i) => (i === today ? 'Today' : 'SMTWTFS'[parseIso(x.date).getDay()]))
  const hd = hov != null ? days[hov] : null
  const mark = (id: MacId, v: number) => ({ ok: '', over: ' ▲', under: ' ▼', open: '' })[hitOf(v, goals[id], hov === today)]
  const w = hv?.w ?? WID
  return (
    <div className="fu-wwrap" ref={ref} onPointerLeave={() => setHv(null)}>
      <svg className="fu-chart" viewBox={`0 0 ${WID} ${H2}`} role="img" aria-label={mode === 'protein' ? 'Protein per day, last 14 days' : 'Calories per day by protein, carbs and fat, last 14 days'}>
        {target > 0 && (
          <>
            <line x1="0" y1={Y(target)} x2={PW} y2={Y(target)} stroke="var(--lime)" strokeDasharray="3 4" opacity=".75" />
            <text x={WID} y={Y(target) + 3.5} textAnchor="end" style={{ fill: 'var(--lime)' }}>{fmtN(target)}</text>
          </>
        )}
        {days.map((x, i) => {
          const bx = i * gw + (gw - bw) / 2, now = i === today
          let y = Y(0), gy = Y(0)
          return (
            <g key={x.date}>
              {now && mode === 'both' && MAC.map((m) => {
                const g = goals[m.id]
                if (!g) return null
                const h = Y(0) - Y(g * m.kc); gy -= h
                return <rect key={m.id} x={bx} y={gy} width={bw} height={h} fill="none" stroke={m.col} strokeOpacity=".45" strokeDasharray="2 3" />
              })}
              <clipPath id={`fub${i}`}><rect x={bx} y={Y(vals[i])} width={bw} height={Math.max(0, Y(0) - Y(vals[i]))} rx="4" /></clipPath>
              <g clipPath={`url(#fub${i})`} opacity={now ? 1 : 0.5}>
                {segs(x).map(([v, col], j) => { const h = Y(0) - Y(v); y -= h; return <rect key={j} x={bx} y={y} width={bw} height={Math.max(0, h - 1.5)} fill={col} /> })}
              </g>
              {(n - 1 - i) % 2 === 0 && <text x={bx + bw / 2} y={H2 - 4} textAnchor="middle">{labels[i]}</text>}
              <rect x={i * gw} y="0" width={gw} height={H2} fill="transparent" onPointerEnter={() => pick(i)} onPointerDown={() => pick(i)} />
            </g>
          )
        })}
        {tr.length > 1 && <polyline points={tr.map(([x, v]) => `${x.toFixed(1)},${Y(v).toFixed(1)}`).join(' ')} fill="none" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" pointerEvents="none" />}
      </svg>
      {hd && (
        <div className="fu-wtip" style={{ opacity: 1, left: Math.max(0, Math.min(w - 230, ((hov! + 0.5) * gw * w) / WID - 115)) }}>
          <span>{hov === today ? 'Today' : fmtShort(hd.date)}</span>
          <b>{mode === 'protein' ? `${r0(hd.protein)} g` : `≈ ${fmtN(hd.kcal)} ${unit}`}</b>
          {mode === 'both' && <em>{MAC.map((m) => `${m.name[0]} ${r0(hd[m.id])}/${goals[m.id] ?? '–'}${mark(m.id, hd[m.id])}`).join(' · ')}</em>}
        </div>
      )}
    </div>
  )
}

/** Logs by day, newest first; one row per meal (the foods saved together share their time). */
function Logs({ mode, all, onMore, onDelete }: { mode: FoodMode; all: boolean; onMore: () => void; onDelete: (ids: string[]) => void }) {
  const { s } = useStore()
  const today = iso(todayLocal())
  const yday = iso(addDays(todayLocal(), -1))
  const log = s.nutrition?.foodLog ?? []
  const byDay = new Map<string, Map<string, FoodEntry[]>>()
  for (const e of log) {
    const dd = e.at.slice(0, 10)
    if (!byDay.has(dd)) byDay.set(dd, new Map())
    const m = byDay.get(dd)!
    m.set(e.at, [...(m.get(e.at) ?? []), e])
  }
  const dates = [...byDay.keys()].sort().reverse()
  const shown = all ? dates : dates.slice(0, 7)
  const num = (xs: FoodEntry[]) => (mode === 'protein' ? `${r0(xs.reduce((a, x) => a + x.proteinG, 0))} g` : `≈ ${fmtN(xs.reduce((a, x) => a + x.kcal, 0))}`)
  if (!dates.length) return <p className="fu-sub" style={{ marginTop: 10 }}>Nothing logged yet.</p>
  return (
    <div className="fu-logl">
      {shown.map((dd) => {
        const meals = [...byDay.get(dd)!.entries()].sort(([a], [b]) => a.localeCompare(b))
        const allE = meals.flatMap(([, xs]) => xs)
        const label = dd === today ? 'Today' : dd === yday ? 'Yesterday' : parseIso(dd).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
        return (
          <div key={dd}>
            <div className="fu-lday"><b>{label}</b><em>{num(allE)}{mode === 'protein' ? ' protein' : ' kcal'}</em></div>
            {meals.map(([at, xs]) => (
              <div className="fu-li" key={at}>
                <em>{at.slice(11, 16)}</em>
                <span>{xs.map((x) => `${x.qty > 1 ? `${x.qty} × ` : ''}${x.source === 'quick' ? x.name : x.name.split(',')[0]}`).join(', ')}</span>
                <em>{num(xs)}</em>
                {dd === today && <button aria-label="Remove" onClick={() => onDelete(xs.map((x) => x.id))}>×</button>}
              </div>
            ))}
          </div>
        )
      })}
      {!all && dates.length > shown.length && <button className="fu-link" style={{ marginTop: 10 }} onClick={onMore}>Older days</button>}
    </div>
  )
}
