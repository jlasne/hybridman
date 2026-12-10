// Weekly weigh-ins (v1.8, samples 04, 04b, 04c). Opened from the Dashboard's weight tile and the daily fuel card.
// One screen, no scroll: today's weigh-in as a typed field (last week's value as grey placeholder, never prefilled), one card
// slot (the fast-loss pause, the low-intake card, a weight rising at the floor), the trend against the plan for today, and
// the weekly bars from the scale (deficit for a loss goal, surplus for a gain goal) with the logs as a tick. Lime: "Save
// weigh-in". Units follow her kg or lb choice; the engine keeps kg. Numbers only: no "ahead", "behind", red or green.
// Safety: hidden when engine/food.ts weighGate is closed. The engine runs its own checks on each save (fuel.ts weighInPatch).
import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon, Sheet, Toast, haptic } from '../ui/kit'
import { CheckInForm } from '../ui/CheckInForm'
import { useBack } from '../back'
import { useStore } from '../store'
import { DAY_LONG, DAY_SHORT, addDays, fmtShort, iso, parseIso, todayLocal } from '../engine/dates'
import { asksContraception, checkInPatch, fuelState, fuelTarget, fuelWeek, logPatch, tunePatch, weighDayOf, weighDayPatch, weighInPatch, weighInsOf } from '../engine/fuel'
import { redsQuestions, weighInCheck, type WeighInCheck } from '../engine/nutrition'
import { foodMode, fmtN, lowIntake, recentLogLine, recentLogs, weighGate } from '../engine/food'
import { barsHeader, lastWeight, weekBars, weighedToday, weightSummary, type WeekBar, type WeightSummary } from '../engine/weight'
import { kgToLb, LB_PER_KG, unitsOf } from '../engine/units'
import { UnitChip } from '../ui/UnitChip'
import './food.css'
import { useScreen } from '../analytics'

const one = (x: number) => (Math.round(x * 10) / 10).toFixed(1)

export default function Weight({ onClose, focus = false }: { onClose: () => void; focus?: boolean }) {
  useScreen('weight')
  const short = useShort() // under 780 px tall: the compact trend, so the screen never scrolls
  const { s, d } = useStore()
  const todayIso = iso(todayLocal())
  const lb = unitsOf(s.profile).weight === 'lb'
  const U = lb ? 'lb' : 'kg'
  const show = (kg: number) => one(lb ? kg * LB_PER_KG : kg)
  const toKg = (v: number) => (lb ? v / LB_PER_KG : v)
  const done = weighedToday(s, todayIso)
  const [txt, setTxt] = useState(done ? show(done.kg) : '')
  const [sheet, setSheet] = useState<null | 'day' | 'check' | { tune: WeighInCheck }>(null)
  const [toast, setToast] = useState<string | null>(null)
  const typedKg = useRef<number | null>(null) // the kg of her last typed number: a unit switch converts from it
  useBack(true, onClose)
  const gate = weighGate(s, todayIso)
  useEffect(() => { if (gate !== 'ok') onClose() }, [gate]) // eslint-disable-line
  const fuel = useMemo(() => fuelTarget(s, todayIso), [s.profile, s.logs, s.nutrition, todayIso]) // eslint-disable-line
  const sum = useMemo(() => weightSummary(s, todayIso), [s.profile, s.nutrition, todayIso]) // eslint-disable-line
  const bars = useMemo(() => weekBars(s, todayIso), [s.profile, s.nutrition, todayIso]) // eslint-disable-line
  const head = useMemo(() => barsHeader(s, todayIso), [s.profile, s.nutrition, todayIso]) // eslint-disable-line
  if (gate !== 'ok' || !fuel || !s.profile?.body) return null
  const t = fuel.target
  const mode = foodMode(t)
  const kcalShown = mode === 'both' || mode === 'kcal'
  const last = lastWeight(s, todayIso)
  const v = parseFloat(txt.replace(',', '.'))
  const kg = Number.isFinite(v) ? toKg(v) : NaN
  const valid = kg >= 30 && kg <= 300
  const changed = !done || Math.abs(done.kg - kg) >= 0.05
  const day = weighDayOf(s.nutrition)
  const p = s.profile
  const body = p.body!

  // The card slot (spec 3, rule 11): one card at a time. A pause first, then a weight rising at the floor, then low intake.
  const low = lowIntake(s, todayIso)
  const check = s.nutrition?.log ? weighInCheck(body, p, fuelWeek(p, todayIso), s.logs, weighInsOf(s.nutrition), fuelState(s.nutrition, todayIso)) : null
  const nq = redsQuestions(body.sex, s.nutrition?.contraception).length + (asksContraception(body.sex, s.nutrition?.contraception) ? 1 : 0) + 1
  const card = t.excluded === 'paused' ? { icon: 'pause' as const, title: 'Your cut is paused', text: t.exclusionLine ?? '' }
    : check?.card === 'rising-at-floor' ? { icon: 'info' as const, title: 'Your weight rises at a low target', text: 'Your target is already at its floor. Check with a dietitian or doctor before eating less.' }
    : low ? { icon: 'deload' as const, title: `Your logs: about ${fmtN(low.avg)} kcal a day`, text: `${fmtN(low.gap)} under your target for 2 weeks. Your training needs that fuel. Ate more than you logged? Ignore this.`, act: `Answer ${nq} quick questions` }
    : null

  const save = () => {
    if (!valid) return
    const r = weighInPatch(s, kg, todayIso)
    d({ t: 'fuel', patch: r.patch })
    haptic.win()
    setToast(r.check?.pause ? 'Saved. Your cut is paused.' : r.check?.card === 'fast-loss' ? 'Saved. Your target rises by 150 kcal.' : r.check?.tuned ? `Saved. Your target ${r.check.tuned > 0 ? 'rises' : 'drops'} by ${Math.abs(r.check.tuned)} kcal.` : 'Weigh-in saved')
  }

  return (
    <div className="player push fd ph-no-capture">
      <div className="fd-bar">
        <button className="icon-btn" onClick={() => { haptic.tap(); onClose() }} aria-label="Back"><Icon n="back" s={18} /></button>
        <button className="fd-bar-t fd-link" style={{ color: 'var(--muted)' }} onClick={() => { haptic.tap(); setSheet('day') }}>Weekly on {DAY_LONG[day]}</button>
        <span className="fd-bar-end" />
      </div>
      <div className="fd-body">
        <h1 className="fd-title">Weight <em>trend</em></h1>
        <section className="tile wt-in">
          <div className="stack gap-4" style={{ minWidth: 0 }}>
            <span className="tile-title">Today's weigh-in</span>
            <span className="fd-sub">{done ? `Saved today: ${show(done.kg)} ${U}.` : last ? `Last ${last.date >= iso(addDays(parseIso(todayIso), -9)) ? 'week' : `time (${fmtShort(last.date)})`} ${show(last.kg)} ${U}. Tap to type.` : 'Morning, before food. Tap to type.'}</span>
          </div>
          <div className="wt-side">
            <label className="wt-field">
              <input inputMode="decimal" enterKeyHint="done" autoFocus={focus && !done} value={txt} placeholder={last ? show(last.kg) : ''} aria-label={`Today's weight in ${U}`}
                onChange={(e) => { typedKg.current = null; setTxt(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5)) }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
              <span className="u">{U}</span>
            </label>
            {/* kg or lb on the spot (app-wide): a number already typed converts, from what she typed (no drift on a round trip) */}
            <UnitChip dim="weight" onSwitch={(nu) => {
              if (!Number.isFinite(kg)) return
              const base = typedKg.current ?? kg
              typedKg.current = base
              setTxt(one(nu === 'lb' ? base * LB_PER_KG : base))
            }} />
          </div>
        </section>

        {card && (
          <section className="tile wt-card">
            <span className="ico-circle"><Icon n={card.icon} s={18} /></span>
            <div className="stack gap-4 grow">
              <span className="tile-title">{card.title}</span>
              <span className="fd-sub">{card.text}</span>
              {'act' in card && card.act && <button className="fd-link" onClick={() => { haptic.tap(); setSheet('check') }}>{card.act}</button>}
            </div>
          </section>
        )}

        {/* R15: a goal paced to a strength meet adds one short line (nutrition.ts meetLineOf) */}
        {sum.points.length >= 2 ? <TrendTile sum={sum} show={show} U={U} compact={!!card || short} note={t.meetLine} />
          : (
            <section className="tile">
              <span className="tile-title">How it works</span>
              <p className="fd-sub">Weigh in once a week, on {DAY_LONG[day]} morning, before food. Your trend shows from the second weigh-in. One weigh-in moves it about halfway, so a salty dinner never decides alone.</p>
              {t.meetLine && <p className="fd-sub wt-meet"><Icon n="trophy" s={14} />{t.meetLine}</p>}
            </section>
          )}
        {/* A card takes the bars' place: one message at a time, and the screen never scrolls */}
        {!card && kcalShown && head && bars.some((b) => b.scale != null) && <BarsTile bars={bars} head={head} compact={false} short={short} />}
      </div>
      <div className="fd-foot">
        <button className="btn lime" disabled={!valid || !changed} onClick={save}>{done ? 'Update weigh-in' : 'Save weigh-in'}</button>
      </div>

      <Sheet open={sheet === 'day'} onClose={() => setSheet(null)} name="sheet_weigh_day">
        {sheet === 'day' && (
          <div className="stack gap-16">
            <div className="stack gap-8">
              <h3 className="display d-m">Your weigh-in day</h3>
              <p className="fd-sub">Same day, same morning, before food. Weight peaks on Sunday and Monday, so midweek reads truer.</p>
            </div>
            <div className="wt-days">{DAY_SHORT.map((x, i) => <button key={x} className={`chip ${day === i ? 'on' : ''}`} aria-pressed={day === i} onClick={() => { haptic.pick(); d({ t: 'fuel', patch: weighDayPatch(i) }) }}>{x}</button>)}</div>
            <button className="btn ghost" onClick={() => { haptic.tap(); d({ t: 'fuel', patch: logPatch(false) }); setSheet(null); onClose() }}>Stop weekly weigh-ins</button>
            <p className="fd-fine">Stopping keeps every weigh-in. Your target goes back to a starting estimate.</p>
          </div>
        )}
      </Sheet>
      <Sheet open={sheet === 'check'} onClose={() => setSheet(null)} name="sheet_weigh_check">
        {sheet === 'check' && (
          <CheckInForm sex={body.sex} contraception={s.nutrition?.contraception} kg={body.weightKg} layout="sheet" lb={lb}
            onDone={(r) => { d({ t: 'fuel', patch: checkInPatch(s, r, todayIso) }); haptic.win(); setSheet(null) }} />
        )}
      </Sheet>
      <Sheet open={sheet != null && typeof sheet === 'object'} onClose={() => setSheet(null)} name="sheet_weigh_tune">
        {sheet != null && typeof sheet === 'object' && <TuneSheet check={sheet.tune} line={recentLogLine(s, todayIso)} logs={recentLogs(s, todayIso)}
          onAnswer={(yes) => { d({ t: 'fuel', patch: tunePatch(sheet.tune, yes, todayIso) }); haptic.win(); setSheet(null); setToast(yes ? 'Target updated' : 'Target kept') }} />}
      </Sheet>
      {toast && <Toast msg={toast} onDone={() => setToast(null)} />}
    </div>
  )
}

/** The fine-tune question (R13): asked before the engine moves the target, at most every 14 days. */
export function TuneSheet({ check, line, logs, onAnswer }: { check: WeighInCheck; line: string | null; logs: ReturnType<typeof recentLogs>; onAnswer: (yes: boolean) => void }) {
  // Safety (review U4): a lower target while her logs sit more than 10% under it asks to keep it, with Keep as the default.
  // Otherwise both answers weigh the same: no lime nudge toward either.
  const under = check.step < 0 && logs != null && logs.avg < 0.9 * logs.target
  if (under) {
    return (
      <div className="stack gap-16">
        <div className="stack gap-8">
          <span className="eyebrow">Your weigh-ins</span>
          <h3 className="display d-m">Keep your target as it is?</h3>
          <p className="fd-sub">{check.why}</p>
          {line && <p className="fd-sub">{line}</p>}
          <p className="fd-sub">Your logs are already under your target. Your next weigh-ins decide.</p>
        </div>
        <button className="btn lime" onClick={() => onAnswer(false)}>Keep my target</button>
        <button className="btn soft" onClick={() => onAnswer(true)}>Lower it</button>
      </div>
    )
  }
  return (
    <div className="stack gap-16">
      <div className="stack gap-8">
        <span className="eyebrow">Your weigh-ins</span>
        <h3 className="display d-m">Did you eat close to your target most days?</h3>
        <p className="fd-sub">{check.why}</p>
        {line && <p className="fd-sub">{line}</p>}
        <p className="fd-sub">Yes: your target moves. No: it stays, and your next weigh-ins decide.</p>
      </div>
      <button className="btn soft" onClick={() => onAnswer(true)}>Yes, most days</button>
      <button className="btn soft" onClick={() => onAnswer(false)}>No</button>
    </div>
  )
}

/** The trend tile: 3 numbers (trend since the first weigh-in, the plan for today, what is left), then the chart: raw dots,
 *  the trend line, the dashed plan line, the goal hairline. White and grey only. */
function TrendTile({ sum, show, U, compact, note }: { sum: WeightSummary; show: (kg: number) => string; U: string; compact: boolean; note?: string | null }) {
  const toU = (kg: number) => Number(show(kg))
  const pts = sum.points
  const ch = sum.change ?? 0
  const up = sum.dir === 'gain' ? ch >= 0 : ch > 0
  const W = 320, H = compact ? 96 : 140, pl = 0, pr = 34, pt = 8, pb = 22
  const vals = [...pts.flatMap((x) => [x.kg, x.trend]), ...sum.plan.map((x) => x.kg), ...(sum.goalKg != null ? [sum.goalKg] : [])].map(toU)
  const step = U === 'lb' ? 4 : 2
  // The goal reads as Profile and the goal sheet write it: whole lb, kg to 0.1.
  const goalTxt = (kg: number) => (U === 'lb' ? String(kgToLb(kg)) : show(kg).replace(/\.0$/, ''))
  const lo = Math.floor(Math.min(...vals) / step) * step, hi = Math.ceil(Math.max(...vals) / step) * step
  const span = Math.max(step, hi - lo)
  const d0 = parseIso(sum.plan[0]?.date && sum.plan[0].date < pts[0].date ? sum.plan[0].date : pts[0].date).getTime()
  const d1 = parseIso(iso(todayLocal())).getTime()
  const x = (date: string) => pl + ((parseIso(date).getTime() - d0) / Math.max(1, d1 - d0)) * (W - pl - pr - 6)
  const y = (u: number) => pt + (1 - (u - lo) / span) * (H - pt - pb)
  const line = (xs: { date: string; v: number }[]) => xs.map((q, i) => `${i ? 'L' : 'M'}${x(q.date).toFixed(1)},${y(q.v).toFixed(1)}`).join(' ')
  const ticks = Array.from({ length: Math.floor(span / step) + 1 }, (_, i) => lo + i * step)
  const lastT = pts[pts.length - 1]
  const labels = [pts[0].date, ...(pts.length > 3 ? [pts[Math.floor(pts.length / 3)].date, pts[Math.floor((2 * pts.length) / 3)].date] : []), lastT.date]
  return (
    <section className="tile wt-trend">
      <div className={`wt-nums ${sum.planToday == null && sum.toGo == null ? 'two' : ''}`}>
        <div><span className="qty"><span className="num">{show(Math.abs(ch))}</span><span className="u">{U} {up ? 'up' : 'down'}</span></span><span className="fd-sub">trend, since {fmtShort(sum.since!)}</span></div>
        {sum.planToday != null
          ? <div><span className="qty"><span className="num">{show(sum.planToday)}</span><span className="u">{U}</span></span><span className="fd-sub">plan for today</span></div>
          : <div><span className="qty"><span className="num">{show(lastT.trend)}</span><span className="u">{U}</span></span><span className="fd-sub">trend today</span></div>}
        {sum.toGo != null && <div><span className="qty"><span className="num">{show(sum.toGo)}</span><span className="u">{U} to go</span></span><span className="fd-sub">to {goalTxt(sum.goalKg!)} {U}</span></div>}
      </div>
      <svg className="wt-chart" viewBox={`0 0 ${W} ${H}`} width="100%" height={H} aria-label={`Trend ${show(lastT.trend)} ${U}`}>
        {ticks.map((v) => <g key={v}><line x1={0} x2={W - pr} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,.07)" /><text x={W - pr + 6} y={y(v) + 3.5}>{v}</text></g>)}
        {sum.goalKg != null && <g><line x1={0} x2={W - pr} y1={y(toU(sum.goalKg))} y2={y(toU(sum.goalKg))} stroke="rgba(255,255,255,.4)" /><text className="strong" x={0} y={y(toU(sum.goalKg)) - 5}>Goal {goalTxt(sum.goalKg)} {U}</text></g>}
        {sum.plan.length > 1 && <path d={line(sum.plan.map((q) => ({ date: q.date, v: toU(q.kg) })))} fill="none" stroke="#959595" strokeWidth="1.5" strokeDasharray="4 4" />}
        {pts.map((q) => <circle key={q.date} cx={x(q.date)} cy={y(toU(q.kg))} r={2.8} fill="#8A8F96" />)}
        <path d={line(pts.map((q) => ({ date: q.date, v: toU(q.trend) })))} fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={x(lastT.date)} cy={y(toU(lastT.trend))} r={4.5} fill="#fff" />
        {labels.map((dd, i) => <text key={dd + i} x={Math.min(W - pr - 30, x(dd))} y={H - 4}>{fmtShort(dd)}</text>)}
      </svg>
      {note && <p className="fd-sub wt-meet"><Icon n="trophy" s={14} />{note}</p>}
      {/* The meet line takes the legend's place, so the screen never scrolls */}
      {!compact && !note && <div className="wt-legend"><span><i className="wt-lg-dot" />Weigh-in</span><span><i className="wt-lg-line" />Trend {show(lastT.trend)} {U}</span>{sum.plan.length > 1 && <span><i className="wt-lg-dash" />Plan</span>}</div>}
    </section>
  )
}

/** The weekly bars (spec 3, rule 4): from the scale, the logs as a white tick, the plan as a band (plan +/- 100 kcal).
 *  A week above maintenance (loss goal) draws under the axis in the same grey. Bars never change color. */
function BarsTile({ bars, head, compact, short = false }: { bars: WeekBar[]; head: NonNullable<ReturnType<typeof barsHeader>>; compact: boolean; short?: boolean }) {
  const loss = head.dir === 'lose'
  const W = 320, H = compact ? 64 : short ? 78 : 92, pr = 34, pt = 6, pb = 18
  const vals = bars.flatMap((b) => [b.scale ?? 0, b.logs ?? 0, (b.plan ?? 0) + 100])
  const top = Math.max(250, Math.ceil(Math.max(...vals) / 250) * 250)
  const bottom = Math.min(0, Math.floor(Math.min(...vals) / 250) * 250)
  const y = (v: number) => pt + ((top - v) / (top - bottom)) * (H - pt - pb)
  const n = Math.max(bars.length, 4)
  const slot = (W - pr) / n
  const bw = Math.min(26, slot * 0.55)
  const ticks = Array.from({ length: Math.round((top - bottom) / 250) + 1 }, (_, i) => bottom + i * 250).filter((v) => v !== 0 || bottom < 0)
  return (
    <section className="tile wt-bars">
      <div className="fd-head" style={{ paddingBottom: 0 }}><span className="tile-title">Your weekly {loss ? 'deficit' : 'surplus'}</span><span className="fd-sub">kcal a day</span></div>
      <p className="fd-sub">From your scale, last 4 weeks: about <b>{fmtN(Math.abs(head.scale))}</b> a day {(head.scale >= 0) === loss ? 'under' : 'above'} maintenance.{head.plan != null && <> Plan: <b>{fmtN(head.plan)}</b>.</>}{head.logs != null && <> Your logs: about {fmtN(head.logs)}.</>}</p>
      <svg className="wt-chart" viewBox={`0 0 ${W} ${H}`} width="100%" height={H} aria-hidden>
        {ticks.map((v) => <g key={v}><line x1={0} x2={W - pr} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,.07)" /><text x={W - pr + 6} y={y(v) + 3.5}>{v}</text></g>)}
        {bars.map((b, i) => {
          const cx = slot * i + slot / 2
          return (
            <g key={b.monday}>
              {b.plan != null && b.plan > 0 && <rect x={slot * i + 1} y={y(b.plan + 100)} width={slot - 2} height={Math.max(2, y(Math.max(0, b.plan - 100)) - y(b.plan + 100))} fill="rgba(255,255,255,.08)" />}
              {b.scale != null && <rect x={cx - bw / 2} y={Math.min(y(b.scale), y(0))} width={bw} height={Math.max(2, Math.abs(y(b.scale) - y(0)))} rx={4} fill="#8A8F96" />}
              {b.logs != null && <line x1={cx - bw / 2 - 3} x2={cx + bw / 2 + 3} y1={y(b.logs)} y2={y(b.logs)} stroke="#fff" strokeWidth="2" strokeLinecap="round" />}
              {(i % 2 === 0 || bars.length <= 4) && <text x={cx} y={H - 3} textAnchor="middle">{fmtShort(b.monday)}</text>}
            </g>
          )
        })}
        <line x1={0} x2={W - pr} y1={y(0)} y2={y(0)} stroke="rgba(255,255,255,.3)" />
      </svg>
      {!compact && <div className="wt-legend"><span><i className="wt-lg-bar" />From your scale</span>{bars.some((b) => b.logs != null) && <span><i className="wt-lg-line" />From your logs</span>}{bars.some((b) => b.plan) && <span><i className="wt-lg-band" />Planned {loss ? 'cut' : 'surplus'}</span>}</div>}
      <p className="fd-fine">{bars.some((b) => b.logs != null) ? 'Logs often miss some food. Your scale decides, and only weigh-ins change your target.' : 'Only weigh-ins change your target.'}</p>
    </section>
  )
}

function useShort(): boolean {
  const [h, setH] = useState(() => window.innerHeight)
  useEffect(() => { const f = () => setH(window.innerHeight); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f) }, [])
  return h < 780
}
