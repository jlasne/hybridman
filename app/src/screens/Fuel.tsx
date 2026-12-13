// Fuel tab (v1.9, prototype "Fuel today", Dec 9). One screen, three cards and a composer:
// - Your weight trend: the morning weigh-in, the verdict (right pace, too fast, drifting), the pace track, the goal with
//   its date at this pace, fat and muscle, this week's one line, and the weight trend on tap.
// - Today: one sentence, still to eat with one meal idea, the energy bar and the macro rows against their zones.
// - Eaten today: the meals, each one editable.
// - The composer above the tab bar: type or dictate a meal; food words light up, each line can be tuned, Add logs it.
// Rules stay the journal's and the weigh-ins' (engine/food.ts foodGate, weighGate, fuel.ts patches): "≈" before
// calorie numbers, the target moves only through the engine. Data stays on the phone.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Sheet, Toast, haptic, Icon } from '../ui/kit'
import { NutritionNote } from '../ui/HealthForm'
import { CheckInForm } from '../ui/CheckInForm'
import { currentWeek, useStore } from '../store'
import { iso, todayLocal, weekday } from '../engine/dates'
import { bodyPatch, checkInPatch, checkInStatus, fuelTarget, logPatch, tunePatch, weighInPatch } from '../engine/fuel'
import type { WeighInCheck } from '../engine/nutrition'
import { addFoodPatch, fmtN, foodGate, foodMode, journalPatch, loadFoods, recentLogLine, recentLogs, stamp, weighGate, type FoodEntry, type FoodItem, type FoodTemplate } from '../engine/food'
import {
  actionOf, atGrams, bodyTiles, energyStatus, gramsOf, macroGoals, mealIdea, mealOf, pacePos, parseParts, verdictOf, weeksTxt,
  zoneStatus, zonesOf, type Macros, type MealPart, type Verdict, type Zone, type ZoneKey,
} from '../engine/meal'
import { lastWeight, weighedToday, weightSummary } from '../engine/weight'
import { LB_PER_KG, unitsOf } from '../engine/units'
import { weekPlan } from '../engine/plan'
import { TuneSheet } from './Weight'
import { GUIDE, INFO } from './fuelGuide'
import { SCENARIOS, scenarioPatch } from './fuelDemo'
import { useScreen } from '../analytics'
import { FuelCalendar } from './FuelCalendar'
import './fuelz.css'

const BASE = import.meta.env.BASE_URL
const r0 = Math.round
const r5 = (x: number) => Math.max(0, Math.round(x / 5) * 5)
const r10 = (x: number) => Math.max(0, Math.round(x / 10) * 10)
const DAY = 86_400_000
const dayIn = (w: number) => new Date(Date.now() + w * 7 * DAY).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const hh = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`
const mealName = (h: number) => (h < 10 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 18 ? 'Snack' : 'Dinner')
const ls = { get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } } }
const SKIP_KEY = 'hm.fuel.skipWeigh', IDEAS_KEY = 'hm.fuel.ideas', OK_KEY = 'hm.fuel.okSeen'
const tot = (xs: Pick<FoodTemplate, 'kcal' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG'>[]): Macros => xs.reduce((a, x) => ({ k: a.k + x.kcal, p: a.p + x.proteinG, c: a.c + (x.carbsG ?? 0), f: a.f + (x.fatG ?? 0), fib: a.fib + (x.fiberG ?? 0) }), { k: 0, p: 0, c: 0, f: 0, fib: 0 })
const plus = (a: Macros, b: Macros): Macros => ({ k: a.k + b.k, p: a.p + b.p, c: a.c + b.c, f: a.f + b.f, fib: a.fib + b.fib })
const DEMO = import.meta.env.VITE_DEMO === '1'
/** One logged entry at a new weight: its numbers scale with the grams. */
function scaleEntry(e: FoodEntry, g: number): FoodEntry {
  const k = g / Math.max(1, gramsOf(e))
  const r1 = (x: number) => Math.round(x * 10) / 10
  return { ...e, portion: `${g} g`, grams: g, qty: 1, kcal: Math.round(e.kcal * k), proteinG: r1(e.proteinG * k), ...(e.carbsG != null ? { carbsG: r1(e.carbsG * k) } : {}), ...(e.fatG != null ? { fatG: r1(e.fatG * k) } : {}), ...(e.fiberG != null ? { fiberG: r1(e.fiberG * k) } : {}) }
}
const shortName = (t: Pick<FoodTemplate, 'name' | 'source'>) => (t.source === 'quick' ? t.name : t.name.split(',')[0])

export default function Fuel({ onProfile }: { onProfile: () => void }) {
  useScreen('fuel')
  const { s, d } = useStore()
  const today = iso(todayLocal())
  const [hour, setHour] = useState(() => new Date().getHours() + new Date().getMinutes() / 60)
  const [draft, setDraft] = useState<Macros | null>(null) // the meal being typed: the bars show it as a ghost
  const fuel = useMemo(() => fuelTarget(s, today), [s.profile, s.logs, s.nutrition, today]) // eslint-disable-line
  const gate = foodGate(s, today)
  const wGate = weighGate(s, today)
  const [toast, setToast] = useState<string | null>(null)
  const [sheet, setSheet] = useState<null | 'weigh' | 'goal' | 'guide' | 'check' | 'cal' | { tune: WeighInCheck }>(null)
  const [skip, setSkip] = useState(() => ls.get(SKIP_KEY))
  const [grow, setGrow] = useState<{ k: number; n: number } | null>(null) // the meal that just landed: the bars fill
  const p = s.profile
  const lb = unitsOf(p).weight === 'lb'

  if (gate !== 'ok' || !fuel || !p) {
    return (
      <div className="screen fz ph-no-capture">
        <div className="top"><h1 className="ttl">Fuel <em>today</em></h1></div>
        <section className="card"><p className="vd-l">{gate === 'no-data' || gate === 'health-screen' ? 'Add your body numbers to see your fuel.' : gate === 'off' ? 'Calorie and protein targets are off.' : 'Fuel stays off for you. Your training plan keeps going.'}</p>
          {(gate === 'no-data' || gate === 'health-screen' || gate === 'off') && <button className="btn1" style={{ marginTop: 12 }} onClick={onProfile}>Open profile</button>}</section>
      </div>
    )
  }
  const mode = foodMode(fuel.target) ?? 'protein'
  const goals = macroGoals(fuel.target)
  const kg = p.body?.weightKg ?? 75
  const Z = zonesOf(goals, kg)
  const eatenEntries = (s.nutrition?.foodLog ?? []).filter((e) => e.at.slice(0, 10) === today)
  const eaten = tot(eatenEntries)
  // Today's session: what the sentence and the idea lean on
  const w = currentWeek(p), plan = weekPlan(p, w, s.weeks[w], s.logs).filter((x) => x.day === weekday(todayLocal()))
  const done = new Set(s.logs.map((l) => l.key))
  const todo = plan.find((x) => !done.has(x.key)), did = plan.find((x) => done.has(x.key))
  const check = checkInStatus(fuel.target)
  // Morning first: the weigh-in (or Skip today) leads the screen. Once it is in, food leads and the weight card waits
  // below, compact, until the next morning. A check-in to answer keeps the card on top.
  const checkDue = check === 'needed' || check === 'due' ? check : null
  const weighFirst = wGate === 'ok' && !!s.nutrition?.log && (!!checkDue || (!weighedToday(s, today) && skip !== today))
  const weight = wGate === 'ok' && (
    <VerdictCard lb={lb} check={checkDue} skip={skip === today} hour={hour} compact={!weighFirst}
      onWeigh={() => { haptic.tap(); setSheet('weigh') }} onSkip={() => { haptic.tap(); ls.set(SKIP_KEY, today); setSkip(today) }}
      onGoal={() => { haptic.tap(); setSheet('goal') }} onCheck={() => setSheet('check')}
      onTrackOn={() => { haptic.tap(); d({ t: 'fuel', patch: logPatch(true) }) }} />
  )

  const saveWeigh = (kgIn: number) => {
    const r = weighInPatch(s, kgIn, today)
    d({ t: 'fuel', patch: r.patch }); haptic.win()
    setSheet(null); setToast(r.check?.pause ? 'Saved. Your cut is paused.' : r.check?.card === 'fast-loss' ? 'Saved. Your target rises by 150 kcal.' : r.check?.tuned ? `Saved. Your target ${r.check.tuned > 0 ? 'rises' : 'drops'} by ${Math.abs(r.check.tuned)} kcal.` : '✓ Weigh-in saved')
  }
  const addMeal = (items: FoodTemplate[]) => {
    const pt = addFoodPatch(s, items, stamp(new Date()))
    d({ t: 'fuel', patch: { ...pt, nutrition: { ...(s.nutrition?.journal?.on ? {} : journalPatch(s, true, today).nutrition), ...pt.nutrition } } })
    haptic.win(); setGrow({ k: tot(items).k, n: Date.now() })
  }
  return (
    <>
      <div className="screen fz fz-pad ph-no-capture">
        {DEMO && <DemoBar hour={hour} setHour={setHour} />}
        <div className="top">
          <h1 className="ttl">Fuel <em>today</em></h1>
          <span className="topB">
            <button className="calB" onClick={() => { haptic.tap(); setSheet('cal') }} aria-label="Fuel history"><Icon n="calendar" s={16} /></button>
            <button className="guideB" onClick={() => { haptic.tap(); setSheet('guide') }} aria-label="Fuel guide"><i>i</i>Guide</button>
          </span>
        </div>
        {weighFirst && weight}
        <Composer mode={mode} Z={Z} kcal={goals.kcal} eaten={eaten} hour={hour} onAdd={addMeal} onDraft={setDraft} />
        <TodayCard mode={mode} Z={Z} kcal={goals.kcal} eaten={eaten} hour={hour} todo={todo?.title ?? null} did={did?.title ?? null} kind={(todo ?? did)?.kind ?? null} grow={grow} draft={draft} />
        <MealsCard entries={eatenEntries} mode={mode} onToast={setToast} />
        {!weighFirst && weight}
        <NutritionNote />
      </div>
      <Sheet open={sheet === 'weigh'} onClose={() => setSheet(null)}>{sheet === 'weigh' && <WeighSheet lb={lb} onSave={saveWeigh} />}</Sheet>
      <Sheet open={sheet === 'goal'} onClose={() => setSheet(null)} name="sheet_goal">
        {sheet === 'goal' && <GoalSheet lb={lb} onSave={(goalKg) => {
          if (!p.body) { setSheet(null); onProfile(); return }
          const next = { ...p.body }; if (goalKg == null) delete next.goalKg; else next.goalKg = goalKg
          const pt = bodyPatch(s, next, today)
          d({ t: 'fuel', patch: pt }); haptic.win()
          // A new loss goal starts after the quick check-in, as everywhere in the app
          const after = fuelTarget({ ...s, profile: { ...p, body: pt.body ?? next }, nutrition: { ...s.nutrition, ...pt.nutrition } }, today)
          if (after && checkInStatus(after.target) === 'needed') setSheet('check'); else { setSheet(null); setToast('✓ Goal saved') }
        }} />}
      </Sheet>
      <Sheet open={sheet === 'check'} onClose={() => setSheet(null)} name="sheet_fuel_check">
        {sheet === 'check' && p.body && <CheckInForm sex={p.body.sex} contraception={s.nutrition?.contraception} kg={p.body.weightKg} layout="sheet" lb={lb}
          onDone={(r) => { d({ t: 'fuel', patch: checkInPatch(s, r, today) }); haptic.win(); setSheet(null); setToast('✓ Check-in saved') }} />}
      </Sheet>
      <Sheet open={sheet != null && typeof sheet === 'object'} onClose={() => setSheet(null)} name="sheet_weigh_tune">
        {sheet != null && typeof sheet === 'object' && <TuneSheet check={sheet.tune} line={recentLogLine(s, today)} logs={recentLogs(s, today)}
          onAnswer={(yes) => { d({ t: 'fuel', patch: tunePatch(sheet.tune, yes, today) }); haptic.win(); setSheet(null); setToast(yes ? 'Target updated' : 'Target kept') }} />}
      </Sheet>
      <Sheet open={sheet === 'cal'} onClose={() => setSheet(null)} name="sheet_fuel_history">{sheet === 'cal' && <div className="fz"><FuelCalendar n={s.nutrition} today={today} goals={goals} mode={mode} /></div>}</Sheet>
      <Sheet open={sheet === 'guide'} onClose={() => setSheet(null)} name="sheet_fuel_why">{sheet === 'guide' && <Guide prog={p.mode} />}</Sheet>
      {toast && <Toast msg={toast} onDone={() => setToast(null)} />}
    </>
  )
}

// ---------- Your weight trend ----------
function VerdictCard({ lb, check, skip, hour, compact, onWeigh, onSkip, onGoal, onCheck, onTrackOn }: {
  lb: boolean; check: string | null; skip: boolean; hour: number; compact: boolean; onWeigh: () => void; onSkip: () => void; onGoal: () => void; onCheck: () => void; onTrackOn: () => void
}) {
  const { s } = useStore()
  const today = iso(todayLocal())
  const [open, setOpen] = useState(false)
  const [full, setFull] = useState(false)
  const ws = useMemo(() => weightSummary(s, today), [s.profile, s.nutrition, today]) // eslint-disable-line
  const v = verdictOf({ logOn: !!s.nutrition?.log, points: ws.points, dir: ws.dir, goalKg: ws.goalKg, goalStartKg: s.nutrition?.goalStartKg ?? null, today })
  const k = lb ? LB_PER_KG : 1, U = lb ? 'lb' : 'kg'
  const wt = (x: number) => (x * k).toFixed(1)
  const weighed = weighedToday(s, today)
  // "Keep going, nothing to change" is good news, not a task: it pops on the first visit of the day, then leaves.
  const goodNews = v.stage === 'full' && v.kind === 'good' && !!actionOf(v)
  const [okPop, setOkPop] = useState(() => ls.get(OK_KEY) !== today)
  useEffect(() => {
    if (!goodNews || !okPop) return
    ls.set(OK_KEY, today)
    const t = setTimeout(() => setOkPop(false), 4000)
    return () => clearTimeout(t)
  }, [goodNews, okPop, today])
  if (v.stage === 'off') {
    return (
      <section className="card vd vd-wait" aria-label="Your trend">
        <div className="vd-t">Weight trend off</div>
        <p className="vd-l">Weigh in each morning to see if you lose fat or muscle.</p>
        <button className="btn2" style={{ marginTop: 12 }} onClick={onTrackOn}>Turn on</button>
      </section>
    )
  }
  // A target the weigh-ins just moved (fuel.ts weighInPatch): say what was done, not what to do
  const corr = s.nutrition?.correction
  const moved = corr && (Date.parse(today) - Date.parse(corr.date)) / DAY <= 7 ? Math.round(corr.kcal - (corr.prev?.kcal ?? 0)) : 0
  const tiles = bodyTiles(v), act = moved && v.kind !== 'good' ? `Done for you: ${moved > 0 ? '+' : '−'}${Math.abs(moved)} kcal a day since ${new Date(corr!.date + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}.` : actionOf(v)
  const tile = (label: string, [word, kk]: [string, string]) => <div className={`tile t-${kk}`}><span className="eyebrow">{label}</span><b>{kk === 'ok' ? '✓ ' : '! '}{word}</b></div>
  const pace = v.zone && v.rate != null && (
    <div className="pace">
      <div className="pace-tr"><span /><span /><span /></div>
      <span className="pace-dot" style={{ left: `${pacePos(v.rate, v.zone)}%` }} />
      <div className="pace-l">{(v.dir === 'lose' ? ['Losing slowly', 'Right pace', 'Losing too fast'] : ['Gaining slowly', 'Right pace', 'Gaining too fast']).map((t) => <span key={t}>{t}</span>)}</div>
    </div>
  )
  const n = ws.points.length
  if (compact && !full && (v.stage === 'early' || v.stage === 'full')) {
    return (
      <section className={`card vd vd-${v.kind} vd-mini`} aria-label="Your trend">
        {!check && weighed && <div className="wrow done"><span className="wok">✓</span><b>Weighed today</b><span className="num">{wt(weighed.kg)} {U}</span></div>}
        {!check && !weighed && skip && <div className="wrow done"><b>Skipped today</b><button className="btn1 sm" onClick={onWeigh}>Weigh in</button></div>}
        <button className="vd-open" onClick={() => { haptic.tap(); setFull(true) }} aria-label={`${v.title}. See the details`}>
          <span className="vd-t">{v.title}</span>{pace}
        </button>
      </section>
    )
  }
  return (
    <section className={`card vd vd-${v.kind}`} aria-label="Your trend">
      {check && (
        <div className="wrow"><span className="wdot" /><b>{check === 'needed' ? 'Quick check-in to start your goal' : 'Your 4-week check-in'}</b><button className="btn1 sm" onClick={onCheck}>Answer</button></div>
      )}
      {!check && !skip && !weighed && v.stage !== 'start' && (
        <div className="wrow"><span className="wdot" /><b>{hour < 11 ? 'Morning weigh-in' : 'Today’s weigh-in'}</b><button className="skip" onClick={onSkip}>Skip today</button><button className="btn1 sm" onClick={onWeigh}>Weigh in</button></div>
      )}
      {!check && weighed && <div className="wrow done"><span className="wok">✓</span><b>Weighed today</b><span className="num">{wt(weighed.kg)} {U}</span></div>}
      {!check && !weighed && skip && <div className="wrow done"><b>Skipped today</b><button className="btn1 sm" onClick={onWeigh}>Weigh in</button></div>}
      {v.stage === 'early' && <div className="row"><span className="tag t-learn">Early read</span></div>}
      <div className="vd-t">{v.title}</div>
      {v.stage === 'start' && <><p className="vd-l">Your trend starts with your first weigh-in.</p>{!weighed && <button className="btn1" style={{ marginTop: 12 }} onClick={onWeigh}>Weigh in</button>}</>}
      {v.stage === 'learn' && (
        <><div className="wait"><div><span>Weigh-ins</span><i className="dots">{[0, 1, 2, 3].map((i) => <b key={i} className={i < n ? 'on' : ''} />)}</i></div></div>
          <p className="vd-l">Your first read comes after 4 weigh-ins.</p></>
      )}
      {v.stage === 'paused' && <p className="vd-l">No weigh-in for {Math.round((Date.parse(today) - Date.parse(v.lastDate!)) / DAY)} days. One weigh-in restarts it.</p>}
      {(v.stage === 'early' || v.stage === 'full') && (
        <>
          {pace}
          <GoalRow v={v} k={k} U={U} early={v.stage === 'early'} onGoal={onGoal} />
          {v.stage === 'early' ? <p className="vd-l">Fat and muscle show from week 3.</p> : (
            <>
              <div className="bc">{tile('Fat', tiles.fat)}{tile('Muscle', tiles.muscle)}</div>
              {act && (!goodNews || okPop) && <div className={`do do-${v.kind}${goodNews ? ' pop' : ''}`}><span className="do-i">{v.kind === 'good' ? '✓' : '→'}</span><div><b>{act}</b></div></div>}
            </>
          )}
        </>
      )}
      {v.stage !== 'start' && n > 1 && (
        <>
          <div className={`more${open ? ' open' : ''}`}><div>
            <div className="fig"><TrendSvg pts={ws.points.slice(-42)} /></div>
            <p className="note">Line: your weight trend. Dots: single weigh-ins.</p>
          </div></div>
          <button className={`link${open ? ' open' : ''}`} onClick={() => setOpen(!open)}><span>{open ? 'Hide' : 'See'} weight trend</span> <i>⌄</i></button>
        </>
      )}
    </section>
  )
}

function GoalRow({ v, k, U, early, onGoal }: { v: Verdict; k: number; U: string; early: boolean; onGoal: () => void }) {
  const now = v.trend!
  if (v.dir === 'maintain' || v.goalKg == null) {
    const c = v.startKg ?? now, lo = c - 1, hi = c + 1
    const r = v.rate ?? 0
    const out = r > 0.1 ? (hi - now) / r : r < -0.1 ? (now - lo) / -r : null
    return (
      <button className="gline" onClick={onGoal}>
        <span>{out == null || out < 0 ? <><b>In your range</b> {(lo * k).toFixed(0)} to {(hi * k).toFixed(0)} {U}</> : <><b>Out of range in {weeksTxt(out)}</b> at this pace</>}</span><i>›</i>
      </button>
    )
  }
  const dir = v.dir === 'lose' ? -1 : 1, g = v.goalKg
  const left = (g - now) * dir
  const r = (v.rate ?? 0) * dir
  const right = (v.dir === 'lose' ? 0.005 : 0.0025) * now
  let txt: ReactNode
  if (left <= 0.2) txt = <><b>Goal reached</b>. Time to hold it?</>
  else if (r <= 0.05) txt = <><b>Not moving yet</b> · {weeksTxt(left / right)} at the right pace</>
  else if (v.word === 'fast' || v.word === 'slow') txt = <><b>{weeksTxt(left / r)}</b> at this pace · <b>{weeksTxt(left / right)}</b> at the right one</>
  else txt = <><b>{early ? 'About ' : ''}{weeksTxt(left / r)}</b> to go · around {dayIn(left / r)}</>
  return (
    <button className="gline" onClick={onGoal}>
      <span><b>🏁 {(g * k).toFixed(1)} {U}</b> · {txt}</span><i>›</i>
    </button>
  )
}

function TrendSvg({ pts }: { pts: { kg: number; trend: number }[] }) {
  const W = 360, H = 100
  const all = pts.flatMap((p) => [p.kg, p.trend])
  const lo = Math.min(...all) - 0.3, hi = Math.max(...all) + 0.3
  const x = (i: number) => 6 + (i * (W - 12)) / Math.max(1, pts.length - 1), y = (v: number) => 8 + ((hi - v) / (hi - lo)) * (H - 16)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      {pts.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.kg)} r="2.4" fill="rgba(255,255,255,.25)" />)}
      {pts.length > 3 && <path d={pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.trend).toFixed(1)}`).join('')} fill="none" stroke="var(--lime)" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
    </svg>
  )
}

// ---------- Today ----------
type Zs = ReturnType<typeof zonesOf>
function Bar({ v, v1 = v, z, max, color, big = false }: { v: number; v1?: number; z: [number, number]; max: number; color: string; big?: boolean }) {
  const pct = (x: number) => Math.max(0, Math.min(100, (x / max) * 100))
  return (
    <span className={`bar${big ? ' big' : ''}`}>
      <span className="zone" style={{ left: `${pct(z[0])}%`, width: `${pct(z[1]) - pct(z[0])}%` }} />
      <span className="fill" style={{ background: color, width: `${pct(v)}%` }} />
      <span className="ghost" style={{ ['--c' as string]: color, left: `${pct(v)}%`, width: `${Math.max(0, pct(v1) - pct(v))}%` }} />
    </span>
  )
}
/** Today's sentence (prototype todaySay). drafting: what this meal changes. */
function todaySay(o: { t: Macros; base: Macros; Z: Zs; kcal: number | null; drafting: boolean; todo: string | null; did: string | null; kind: string | null; hour: number }): ReactNode {
  const keys = (['p', 'c', 'f', 'fib'] as ZoneKey[]).filter((x) => o.Z[x])
  if (o.drafting) {
    const ch = keys.filter((x) => zoneStatus(o.t[x], o.Z[x]!.z)[0] !== zoneStatus(o.base[x], o.Z[x]!.z)[0])
    return ch.length ? <>After this: {ch.map((x, i) => <span key={x}>{i ? ', ' : ''}{o.Z[x]!.name.toLowerCase()} <b>{zoneStatus(o.t[x], o.Z[x]!.z)[0].toLowerCase()}</b></span>)}.</> : <>After this: <b>still on track</b>.</>
  }
  if (o.kcal && o.kcal - o.t.k < -150) return <>A bit over today. <b>No stress</b>: the week evens it out.</>
  if (o.todo) return o.kind === 'run' ? <>{o.todo} today: <b>a light carb snack</b> 1 to 2 hours before.</> : <>{o.todo} today: <b>protein and carbs</b> at the meal before.</>
  if (o.did && o.Z.p && o.t.p < o.Z.p.z[0] - 15) return <>{o.did} done: <b>protein and carbs</b> at your next meal to recover.</>
  if (o.Z.p && o.t.p < o.Z.p.z[0] * 0.5 && o.hour >= 14) return <>Protein first: <b>25 to 40 g</b> at your next meal.</>
  return <>All good today. <b>Keep it like this.</b></>
}
function TodayCard({ mode, Z, kcal, eaten, hour, todo, did, kind, grow, draft }: { mode: string; Z: Zs; kcal: number | null; eaten: Macros; hour: number; todo: string | null; did: string | null; kind: string | null; grow: { k: number; n: number } | null; draft: Macros | null }) {
  const [openMac, setOpenMac] = useState<ZoneKey | null>(null)
  const [size, setSize] = useState<'snack' | 'meal' | null>(null)
  const ideas = ls.get(IDEAS_KEY) !== 'off'
  const [ideaOpen, setIdeaOpen] = useState(false) // the meal idea is a helper on demand, closed by default
  const [growing, setGrowing] = useState<number | null>(null)
  useEffect(() => {
    if (!grow) return
    const a = setTimeout(() => setGrowing(grow.n), 0), b = setTimeout(() => setGrowing(null), 1600)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [grow])
  const proj = draft ? plus(eaten, draft) : eaten
  const kLeft = kcal != null ? kcal - proj.k : null
  const idea = kcal != null && ideas && !draft ? mealIdea({ eaten, zones: Z, kcal, hour, size, trainToday: !!todo }) : null
  const ew = kLeft != null ? energyStatus(kLeft) : null
  const rows = (['p', 'c', 'f', 'fib'] as ZoneKey[]).filter((x) => Z[x])
  const pLeft = Z.p ? [r5(Z.p.z[0] - proj.p), r5(Z.p.z[1] - proj.p)] : null
  const fillIdea = () => window.dispatchEvent(new CustomEvent('fz-type', { detail: idea?.list.join(', ') }))
  return (
    <section className={`card hero${growing ? ' grow' : ''}${draft ? ' drafting' : ''}`} aria-label="Today">
      <div className="row"><span className="eyebrow">Today</span><span className="muted">{todo ? `Training: ${todo}` : did ? `Done: ${did} ✓` : 'Rest day'}</span></div>
      <p className="say">{todaySay({ t: proj, base: eaten, Z, kcal, drafting: !!draft, todo, did, kind, hour })}</p>
      <div className="left">
        <div className="left-h">
          <span className="eyebrow">{draft ? 'Still to eat after this meal' : 'Still to eat today'}</span>
          <b className="num">{mode === 'protein' ? (pLeft && pLeft[1] > 0 ? `${pLeft[0]}–${pLeft[1]} g protein` : 'Done for today') : kLeft != null && kLeft > 0 ? `≈ ${fmtN(r10(kLeft))} kcal` : 'Done for today'}</b>
        </div>
        {idea && !ideaOpen && <button className="ideaB" onClick={() => setIdeaOpen(true)}>💡 Suggest a meal</button>}
        {idea && ideaOpen && (
          <div className="idea">
            <div className="idea-h"><span>{idea.name} · {hh(idea.h)}, like most days</span>
              <span><span className="seg"><button className={idea.kind === 'snack' ? 'on' : ''} onClick={() => setSize('snack')}>Snack</button><button className={idea.kind === 'meal' ? 'on' : ''} onClick={() => setSize('meal')}>Meal</button></span>
                <button className="ihide" aria-label="Close the idea" onClick={() => setIdeaOpen(false)}>×</button></span>
            </div>
            <b>{idea.list.join(' · ')}</b>
            <div className="idea-f"><span>≈ {fmtN(idea.t.k)} kcal · {r0(idea.t.p)} g protein</span><button className="btn2" onClick={fillIdea}>Log it</button></div>
          </div>
        )}
      </div>
      {Z.k && kLeft != null && ew && (
        <div className="en">
          <div className="row"><span className="mac-n">Energy{growing && grow && <em className="kplus" style={{ opacity: 1 }}>+{fmtN(grow.k)} kcal</em>}</span><span className={`pill p-${ew[1]}`}>{ew[0]}</span></div>
          <Bar v={eaten.k} v1={proj.k} z={Z.k.z} max={Z.k.max} color="var(--lime)" big />
        </div>
      )}
      <div>
        {rows.map((x, i) => {
          const z = Z[x] as Zone, [wd, c] = zoneStatus(proj[x], z.z), lo = r5(z.z[0] - proj[x]), hi = r5(z.z[1] - proj[x])
          return (
            <button key={x} className={`mac-r${openMac === x ? ' open' : ''}`} style={{ ['--d' as string]: `${140 + i * 110}ms` }} onClick={() => setOpenMac(openMac === x ? null : x)}>
              <span className="mac-n">{z.name}</span>
              <Bar v={eaten[x]} v1={proj[x]} z={z.z} max={z.max} color={z.color} />
              <span className={`pill p-${c}`}>{wd}</span>
              <span className="mac-d">{r0(proj[x])} g {draft ? 'with this meal' : 'eaten'} · {hi <= 0 ? 'zone reached' : lo <= 0 ? `up to ${hi} g more` : `${lo}–${hi} g still to eat`}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

// ---------- Eaten today ----------
function MealsCard({ entries, mode, onToast }: { entries: FoodEntry[]; mode: string; onToast: (t: string) => void }) {
  const { s, d } = useStore()
  const [open, setOpen] = useState(false)
  const [edit, setEdit] = useState<string | null>(null)
  const meals = [...entries.reduce((m, e) => m.set(e.at, [...(m.get(e.at) ?? []), e]), new Map<string, FoodEntry[]>()).entries()].sort(([a], [b]) => a.localeCompare(b))
  const t = tot(entries)
  const put = (fn: (log: FoodEntry[]) => FoodEntry[]) => d({ t: 'fuel', patch: { nutrition: { foodLog: fn(s.nutrition?.foodLog ?? []) } } })
  const num = (xs: FoodEntry[]) => (mode === 'protein' ? `${r0(tot(xs).p)} g protein` : `${fmtN(tot(xs).k)} kcal`)
  return (
    <section className="card" aria-label="Eaten today">
      <button className={`mhead${open ? ' open' : ''}`} onClick={() => setOpen(!open)}>
        <span>Eaten today · {meals.length} {meals.length === 1 ? 'meal' : 'meals'}</span><span className="muted">{mode === 'protein' ? `${r0(t.p)} g protein` : `${fmtN(t.k)} kcal`} <i>⌄</i></span>
      </button>
      <div className={`more${open ? ' open' : ''}`}><div>
        {!meals.length && <p className="note" style={{ padding: '10px 0' }}>Nothing yet. Type what you ate below.</p>}
        {meals.map(([at, xs]) => {
          const h = Number(at.slice(11, 13)) + Number(at.slice(14, 16)) / 60, ed = edit === at
          return (
            <div key={at} className={`meal-w${ed ? ' open' : ''}`}>
              <button className="meal" onClick={() => setEdit(ed ? null : at)}>
                <div><div className="meal-n">{mealName(h)} <span className="muted">{at.slice(11, 16)}</span></div><div className="meal-s">{xs.map(shortName).join(', ')}</div></div>
                <span className="meal-k">{num(xs)}<i className="ed">{ed ? 'Done' : 'Edit'}</i></span>
              </button>
              {ed && (
                <div className="med">
                  {xs.map((e) => {
                    const g = gramsOf(e), step = g >= 100 ? 10 : 5
                    return (
                      <div className="med-r" key={e.id}>
                        <span className="med-n">{shortName(e)}</span>
                        {g > 0 ? <span className="qty"><button aria-label="Less" onClick={() => put((l) => l.map((x) => (x.id === e.id ? scaleEntry(x, Math.max(step, g - step)) : x)))}>−</button><span className="num">{g} g</span><button aria-label="More" onClick={() => put((l) => l.map((x) => (x.id === e.id ? scaleEntry(x, g + step) : x)))}>+</button></span> : <span />}
                        <span className="med-k num">{mode === 'protein' ? `${r0(e.proteinG)} g` : `${fmtN(e.kcal)} kcal`}</span>
                        <button className="med-x" aria-label="Remove" onClick={() => { haptic.tap(); put((l) => l.filter((x) => x.id !== e.id)) }}>×</button>
                      </div>
                    )
                  })}
                  <button className="med-del" onClick={() => { haptic.tap(); put((l) => l.filter((x) => x.at !== at)); setEdit(null); onToast(`${mealName(h)} removed`) }}>Delete this meal</button>
                </div>
              )}
            </div>
          )
        })}
      </div></div>
    </section>
  )
}

// ---------- Composer ----------
type SpeechCtor = new () => { lang: string; interimResults: boolean; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void; stop: () => void }
const speech = (): SpeechCtor | null => { const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }; return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null }
const TRY = ['200 g skyr with a scoop of whey and 30 g blueberries', '2 eggs, 2 slices of toast with butter and a black coffee', 'chicken breast 180g with 150g of rice and broccoli']

function Composer({ mode, Z, kcal, eaten, hour, onAdd, onDraft }: { mode: string; Z: Zs; kcal: number | null; eaten: Macros; hour: number; onAdd: (items: FoodTemplate[]) => void; onDraft: (m: Macros | null) => void }) {
  const [foods, setFoods] = useState<FoodItem[] | null>(null)
  const [text, setText] = useState('')
  const [atEnd, setAtEnd] = useState(true)
  const [ov, setOv] = useState<Record<string, { from: number; g: number }>>({}) // - and + on a line
  const [rec, setRec] = useState<{ stop: () => void } | null>(null)
  const ta = useRef<HTMLTextAreaElement>(null)
  const mirror = useRef<HTMLDivElement>(null)
  const [h, setH] = useState(44)
  useEffect(() => { loadFoods(BASE).then(setFoods).catch(() => setFoods([])) }, [])
  // "Log it" on the meal idea types it here
  useEffect(() => {
    const f = (e: Event) => { const t = (e as CustomEvent<string>).detail; if (t) { setText(t); setOv({}); setAtEnd(false); ta.current?.focus() } }
    window.addEventListener('fz-type', f); return () => window.removeEventListener('fz-type', f)
  }, [])
  const parts: MealPart[] = useMemo(() => {
    if (!foods) return []
    return parseParts(foods, text, atEnd).map((x) => {
      const o = ov[x.key]
      return x.f && x.t && o && o.from === gramsOf(x.t) ? { ...x, t: atGrams(x.f, o.g) } : x
    })
  }, [foods, text, atEnd, ov])
  const shown = parts.filter((x) => !x.pending)
  const known = shown.filter((x) => x.t).map((x) => x.t!)
  const t = tot(known)
  const proj = plus(eaten, t)
  const draftKey = known.length ? `${t.k}|${t.p}|${t.c}|${t.f}|${t.fib}` : ''
  useEffect(() => { onDraft(draftKey ? t : null) }, [draftKey]) // eslint-disable-line
  useEffect(() => { const m = mirror.current; if (m) setH(Math.min(Math.max(44, m.offsetHeight), 140)) }, [text])
  // Character classes for the mirror: food words lime, amounts cyan, unknown parts wavy amber
  const cls: string[] = new Array(text.length).fill('')
  for (const x of parts) {
    if (x.t && x.food) { for (let i = x.food[0]; i < x.food[1]; i++) cls[i] = 'hl-food'; for (const [a, b] of x.qty) for (let i = a; i < b; i++) cls[i] = 'hl-qty' }
    else if (!x.pending) for (let i = x.seg[0]; i < x.seg[1]; i++) cls[i] = 'hl-unk'
  }
  const toks = [...text.matchAll(/\s+|\S+/g)]
  const step = (x: MealPart, dir: number) => {
    if (!x.t || !x.f || !foods) return
    const g = gramsOf(x.t), st = g >= 100 ? 10 : 5
    const base = parseParts(foods, text).find((y) => y.key === x.key)?.t
    haptic.pick(); setOv({ ...ov, [x.key]: { from: base ? gramsOf(base) : g, g: Math.max(st, g + st * dir) } })
  }
  const add = () => {
    if (!known.length) return
    onAdd(known); setText(''); setOv({}); ta.current?.blur()
  }
  const Speech = speech()
  const mic = () => {
    if (!Speech) return
    if (rec) { rec.stop(); return }
    const r = new Speech(); r.lang = 'en-US'; r.interimResults = false
    r.onresult = (e) => { const tr = e.results[0]?.[0]?.transcript; if (tr) setText((p) => (p ? `${p}, ${tr}` : tr)) }
    r.onend = () => setRec(null)
    haptic.tap(); setRec(r); r.start()
  }
  const meal = mealOf(shown)
  return (
    <div className="fz fz-eat">
      <div className={`eat-in${rec ? ' rec' : ''}`}>
        <div className={`parse${shown.length ? ' open' : ''}`}><div><div className="pbox">
          <div id="lines">
            {shown.map((x) => (
              <div key={x.key} className={`li in${x.t ? ' done' : ' unk'}`}><div><div className="li-b">
                <div className="li-r"><span className="li-n">{x.t ? shortName(x.t) : `“${x.text}”`}</span>
                  <span className="li-k">{x.t ? <><b className="num">{mode === 'protein' ? `${r0(x.t.proteinG)} g` : fmtN(x.t.kcal)}</b>{mode === 'protein' ? '' : ' kcal'}<span className="chk">✓</span></> : '?'}</span></div>
                {x.t ? (
                  <div className="li-m"><span className="qty"><button aria-label="Less" onClick={() => step(x, -1)}>−</button><span className="gv num">{gramsOf(x.t)} g</span><button aria-label="More" onClick={() => step(x, 1)}>+</button></span>
                    <span className="mm num">P {r0(x.t.proteinG)} · C {r0(x.t.carbsG ?? 0)} · F {r0(x.t.fatG ?? 0)} · Fiber {(x.t.fiberG ?? 0).toFixed(1)}</span></div>
                ) : <div className="li-m">Not found. Try a simpler word, like “rice” or “2 eggs”.</div>}
              </div></div></div>
            ))}
          </div>
          <div className="tot">
            <span className="tot-m"><i>P {r0(t.p)}</i> · C {r0(t.c)} · F {r0(t.f)} · <i>Fiber {t.fib.toFixed(1)}</i></span>
            {known.length > 0 && <span className="after">{todaySay({ t: proj, base: eaten, Z, kcal, drafting: true, todo: null, did: null, kind: null, hour })}</span>}
            <button className="add" disabled={!known.length} onClick={add}>{known.length ? `Add to ${mealName(hour).toLowerCase()} · ${mode === 'protein' ? `${r0(meal.protein)} g protein` : `${fmtN(meal.kcal)} kcal`}` : 'Add'}</button>
          </div>
        </div></div></div>
        <div className="comp">
          <div className="ta" style={{ height: h }}>
            <div className="mirror" ref={mirror} aria-hidden="true">
              {toks.map((m, i) => {
                const a = m.index!, tok = m[0], sp = /^\s/.test(tok)
                const c = sp ? (cls[a - 1] && cls[a - 1] === cls[a + tok.length] && cls[a - 1] !== 'hl-qty' ? cls[a - 1] : '') : cls[a]
                return <span key={i} className={`w ${c}`}>{tok}</span>
              })}{'​'}
            </div>
            <textarea ref={ta} rows={1} placeholder="What did you eat?" aria-label="What did you eat?" enterKeyHint="done" value={text}
              onChange={(e) => { setText(e.target.value); setAtEnd(e.target.selectionEnd === e.target.value.length) }}
              onBlur={() => setAtEnd(false)} onFocus={(e) => setAtEnd(e.target.selectionEnd === e.target.value.length)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); add() } }}
              onScroll={(e) => { if (mirror.current) mirror.current.style.transform = `translateY(${-e.currentTarget.scrollTop}px)` }} />
          </div>
          <div className="cb">
            {text && <button className="clr" aria-label="Clear" onClick={() => { setText(''); setOv({}); ta.current?.focus() }}>×</button>}
            {Speech && <button className="mic" aria-label="Dictate" onClick={mic}><Icon n="mic" s={20} /></button>}
          </div>
        </div>
        {!text && !rec && (
          <div className="hint"><span>Try</span>
            {['Skyr + whey', 'Eggs on toast', 'Chicken & rice'].map((l, i) => <button key={l} onClick={() => { setText(TRY[i]); setOv({}); setAtEnd(false) }}>{l}</button>)}
          </div>
        )}
      </div>
    </div>
  )
}

// ---------- Sheets ----------
function WeighSheet({ lb, onSave }: { lb: boolean; onSave: (kg: number) => void }) {
  const { s } = useStore()
  const today = iso(todayLocal())
  const k = lb ? LB_PER_KG : 1
  const [v, setV] = useState(() => { const l = lastWeight(s, today); return l ? Math.round(l.kg * k * 10) / 10 : lb ? 170 : 75 })
  const step = (x: number) => { haptic.pick(); setV((p) => Math.round((p + x) * 10) / 10) }
  return (
    <div className="fz">
      <span className="eyebrow">Morning weigh-in</span>
      <h3 className="fz-h3">Weigh <em>in</em></h3>
      <div className="tipb">On waking, after the toilet, before eating or drinking.</div>
      <div className="wi"><button aria-label="Less" onClick={() => step(-0.1)}>−</button><b className="num">{v.toFixed(1)}<small> {lb ? 'lb' : 'kg'}</small></b><button aria-label="More" onClick={() => step(0.1)}>+</button></div>
      <button className="full" onClick={() => onSave(v / k)}>Save</button>
    </div>
  )
}

function GoalSheet({ lb, onSave }: { lb: boolean; onSave: (goalKg: number | null) => void }) {
  const { s } = useStore()
  const today = iso(todayLocal())
  const k = lb ? LB_PER_KG : 1, U = lb ? 'lb' : 'kg'
  const ws = weightSummary(s, today)
  const now = ws.last?.trend ?? s.profile?.body?.weightKg ?? 75
  const g0 = s.profile?.body?.goalKg
  const t0: 'lose' | 'keep' | 'gain' = g0 == null ? 'keep' : g0 < now ? 'lose' : 'gain'
  const def = (t: string) => (t === 'keep' ? Math.round(now * 2) / 2 : Math.round((now + (t === 'lose' ? -3.5 : 3.5)) * 2) / 2)
  const [gd, setGd] = useState<{ type: 'lose' | 'keep' | 'gain'; to: number }>({ type: t0, to: g0 ?? def(t0) })
  const right = gd.type === 'lose' ? 0.005 * now : 0.0025 * now
  const left = Math.abs(gd.to - now)
  const stepG = (x: number) => {
    let v = Math.round((gd.to + x) * 2) / 2
    if (gd.type === 'lose') v = Math.min(v, Math.floor((now - 0.5) * 2) / 2)
    if (gd.type === 'gain') v = Math.max(v, Math.ceil((now + 0.5) * 2) / 2)
    haptic.pick(); setGd({ ...gd, to: v })
  }
  const GD_LABEL = { lose: 'Lose fat', keep: 'Maintain', gain: 'Build muscle' } as const
  return (
    <div className="fz">
      <h3 className="fz-h3">Your <em>goal</em></h3>
      <div className="gseg">{(['lose', 'keep', 'gain'] as const).map((t) => <button key={t} className={gd.type === t ? 'on' : ''} onClick={() => setGd({ type: t, to: def(t) })}>{GD_LABEL[t]}</button>)}</div>
      {gd.type !== 'keep' && <div className="wi"><button aria-label="Less" onClick={() => stepG(-0.5)}>−</button><b className="num">{(gd.to * k).toFixed(1)}<small> {U}</small></b><button aria-label="More" onClick={() => stepG(0.5)}>+</button></div>}
      <p className="g-prev">{gd.type === 'keep' ? <>We keep you within <b>1 {U}</b> of {(now * k).toFixed(1)} {U}.</> : <>At the right pace: <b>{weeksTxt(left / right)}</b>, around {dayIn(left / right)}.<br />{gd.type === 'lose' ? 'Mostly fat, muscle kept.' : 'Mostly muscle, little fat.'}</>}</p>
      <button className="full" onClick={() => onSave(gd.type === 'keep' ? null : Math.round(gd.to * 10) / 10)}>Save</button>
    </div>
  )
}

function Guide({ prog }: { prog: 'hybrid' | 'strength' }) {
  const [open, setOpen] = useState<string | null>('mix')
  return (
    <div className="fz">
      <h3 className="fz-h3">Fuel <em>guide</em></h3>
      {GUIDE.map(([key, ic, title, sub]) => {
        const x = INFO[key], on = open === key
        return (
          <div key={key} className={`gs${on ? ' open' : ''}`}>
            <button className="gs-h" onClick={() => setOpen(on ? null : key)}><i>{ic}</i><span><b>{title}</b><small>{sub}</small></span><em>⌄</em></button>
            <div className="gs-b"><div>
              <div className="iv" dangerouslySetInnerHTML={{ __html: x.v(prog) }} />
              <div className="ib">{x.b.map(([i, tx]) => <div key={tx}><span>{i}</span><p>{tx}</p></div>)}</div>
              <div className="iyou"><span className="eyebrow">For {prog}</span><p>{x.you[prog]}</p></div>
              <p className="isrc">Source: {x.src}</p>
            </div></div>
          </div>
        )
      })}
    </div>
  )
}

// ---------- Web preview only: the prototype's state chips ----------
function DemoBar({ hour, setHour }: { hour: number; setHour: (h: number) => void }) {
  const { s, d } = useStore()
  const [sc, setSc] = useState('cut')
  // The preview opens with 6 weeks of food history, so the calendar has something to show
  useEffect(() => { if (!(s.nutrition?.foodLog ?? []).some((e) => e.at.slice(0, 10) < iso(todayLocal()))) d({ t: 'fuel', patch: scenarioPatch(s, 'cut', todayLocal()) }) }, []) // eslint-disable-line
  return (
    <div className="demo" aria-label="Preview states">
      <b>Preview</b>
      {SCENARIOS.map(([k, label]) => <button key={k} className={sc === k ? 'on' : ''} onClick={() => { setSc(k); d({ t: 'fuel', patch: scenarioPatch(s, k, todayLocal()) }) }}>{label}</button>)}
      <span className="dlab">Time</span>
      {([[7.5, '07:30'], [13, '13:00'], [16, '16:00'], [20, '20:00']] as const).map(([h, l]) => <button key={l} className={Math.floor(hour) === Math.floor(h) ? 'on' : ''} onClick={() => setHour(h)}>{l}</button>)}
    </div>
  )
}
