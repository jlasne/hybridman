// The daily calorie and protein target on the Dashboard (docs/nutrition.md R6 to R14, section 8 "App wiring").
// One tile: the 2 numbers ("about" before kcal), the reason when a safety rule holds the target, one button per thing the
// target needs, and the disclaimer under every number. v1.8 beta 6 (founder R7): the range line, the deficit or surplus
// line, the protein rate and "Why this number" sit behind the info icon in the header (one sheet). The
// helpline tile follows whenever the target says so. v1.8: rows to the food journal and the weekly weigh-ins (opt-in, gated). No red or green, no streaks,
// no "calories burned". Body and nutrition data stay on the phone: nothing here logs or leaves the device.
// Reads: fuelTarget (engine/fuel.ts). Writes: d({ t: 'fuel', patch }). Styles: screens/dashboard.css (.fuel-).
import { useMemo, useState, type ReactNode } from 'react'
import { Icon, Sheet, haptic } from './kit'
import { HealthForm, NutritionNote } from './HealthForm'
import { CheckInForm } from './CheckInForm'
import { useStore } from '../store'
import { DAY_LONG, addDays, fmtDay, fmtShort, iso, parseIso, todayLocal, weekday } from '../engine/dates'
import { dayTotals, entriesOn, foodGate, foodMode, journalOn, journalPatch, journalPaused } from '../engine/food'
import { checkInDueDate, checkInPatch, checkInStatus, doctorOkPatch, fuelTarget, healthPatch, weighDayOf } from '../engine/fuel'
import { GRACE_DAYS, HELPLINE, type Need, type NutritionTarget } from '../engine/nutrition'
import { LB_PER_KG, unitsOf } from '../engine/units'

/** "2,650": en-US grouping. */
const fmt = (n: number) => n.toLocaleString('en-US')
/** A number with its unit inside a card line ("250 kcal", "0.2 kg", "195 g") reads in white bold, like the why lines.
 *  A rate ("2.2 g per kg", "2.2 g of protein per kg") stays plain. "4-week" never breaks at its hyphen. */
const NUM = /\d[\d,.]*(?: to \d[\d,.]*)? (?:kcal|kg|lb|g)\b(?! per\b)(?! of protein per\b)|\d+-week/g
function Strong({ text }: { text: string }) {
  const out: ReactNode[] = []
  let at = 0
  for (const m of text.matchAll(NUM)) {
    out.push(text.slice(at, m.index), m[0].endsWith('-week') ? <span key={m.index} className="nowrap">{m[0]}</span> : <b key={m.index}>{m[0]}</b>)
    at = m.index + m[0].length
  }
  out.push(text.slice(at))
  return <>{out}</>
}

type Cell = { k: string; lbl: string; v: string; u: string; range: boolean; pre?: string }
/** The headline: kcal (never when hidden; the maintenance range only for an eating disorder opted in) and protein.
 *  The calorie cell is labelled "Calories" and its number reads "about 2,850 kcal". */
function cellsOf(t: NutritionTarget): Cell[] {
  const out: Cell[] = []
  if (!t.kcalHidden && t.kcal != null) out.push({ k: 'kcal', lbl: 'Calories', pre: 'about', v: fmt(t.kcal), u: 'kcal', range: false })
  else if (!t.kcalHidden && t.kcalRange) out.push({ k: 'kcal', lbl: 'Calories', pre: 'about', v: `${fmt(t.kcalRange[0])}–${fmt(t.kcalRange[1])}`, u: 'kcal', range: true })
  if (t.proteinG != null) out.push({ k: 'p', lbl: 'Protein', v: String(t.proteinG), u: 'g', range: false })
  else if (t.proteinRange) out.push({ k: 'p', lbl: 'Protein', v: `${t.proteinRange[0]}–${t.proteinRange[1]}`, u: 'g', range: true })
  return out
}

/** One action per need. The health screen and the check-in unlock the plan: the first of them takes the lime when the
 *  Dashboard has no other next action. "My doctor said OK" and the body numbers stay second actions: a safety gate or an
 *  optional opt-in is never pushed in lime. */
const UNLOCKS: Need[] = ['health-screen', 'check-in']

/** onFood, onWeight (v1.8): open the food journal and the weekly weigh-ins (Progress.tsx holds those screens). Their rows
 *  show only when engine/food.ts foodGate is open: never under 18, with an eating disorder, in pregnancy, with the targets
 *  off or before the health question. Both are opt-in: the rows say "optional" until she turns them on. */
export function FuelCard({ lime, onProfile, onFood, onWeight }: { lime: boolean; onProfile: () => void; onFood?: () => void; onWeight?: () => void }) {
  const { s, d } = useStore()
  const todayIso = iso(todayLocal())
  const fuel = useMemo(() => fuelTarget(s, todayIso), [s.profile, s.logs, s.nutrition, todayIso]) // eslint-disable-line
  const [sheet, setSheet] = useState<null | 'why' | 'health' | 'check'>(null)
  // No profile, or the targets are switched off in Profile: no card. The eating-disorder support card stays reachable.
  if (!fuel) return s.profile && s.nutrition?.off && s.nutrition.health?.flags.includes('eating-disorder') ? <Helpline /> : null
  const t = fuel.target
  const body = s.profile?.body
  const sex = body?.sex ?? 'both'
  const close = () => setSheet(null)
  const open = (k: 'why' | 'health' | 'check') => { haptic.tap(); setSheet(k) }

  const cells = cellsOf(t)
  const rangeHead = cells.some((c) => c.k === 'kcal' && c.range)
  const stacked = cells.length < 2 || cells.some((c) => c.range)
  // R7: the card shows the 2 targets only. A safety rule still names the case in one line on the card (flagged members);
  // every other line (range, deficit or surplus, protein rate, meet pace) moves to the info sheet.
  const lines = t.excluded && t.exclusionLine ? [t.exclusionLine] : []
  const more = [...(t.rangeLine && !rangeHead ? [t.rangeLine] : []), ...t.card.filter((l) => !lines.includes(l))]
  const status = checkInStatus(t)
  // Due: the cut runs 7 more days, then she eats at maintenance until she answers (R14)
  const dueBy = status === 'due' ? checkInDueDate(s) : null
  const shown = dueBy ? [...lines, `Your 4-week check-in is due. Answer it by ${fmtDay(addDays(parseIso(dueBy), GRACE_DAYS))} to keep your current target.`] : lines
  const first = t.needs.find((n) => UNLOCKS.includes(n))
  const whyTitle = t.why.length ? 'Why this number' : more.length ? 'About your target' : 'Fueling tips' // the number hidden: tips only
  const hasInfo = more.length > 0 || t.why.length > 0 || t.tips.length > 0

  const acts: { k: string; label: string; lime: boolean; go: () => void }[] = t.needs.map((n) => ({
    k: n,
    lime: lime && n === first,
    label: n === 'health-screen' ? 'Answer the health question'
      : n === 'check-in' ? 'Start the check-in'
      : n === 'doctor-ok' ? 'My doctor said OK'
      : 'Add my body numbers',
    go: n === 'health-screen' ? () => open('health')
      : n === 'check-in' ? () => open('check')
      : n === 'doctor-ok' ? () => { haptic.win(); d({ t: 'fuel', patch: doctorOkPatch(todayIso) }) }
      : () => { haptic.tap(); onProfile() },
  }))
  // A goal under the supported range: no minimum is offered, she types a new one in Profile
  if (t.goalRefused && !t.needs.length) acts.push({ k: 'goal', label: 'Change my goal', lime: false, go: () => { haptic.tap(); onProfile() } })

  return (
    <>
      <section className="tile fuel ph-no-capture" aria-label="Daily fuel">
        <div className="fuel-top">
          <span className="fuel-name">Daily fuel</span>
          <span className="fuel-tools">
            {t.rough && cells.some((c) => c.k === 'kcal') && <span className="chip">Rough estimate</span>}
            {hasInfo && <button type="button" className="icon-btn fuel-info" aria-label="About this number" onClick={() => open('why')}><Icon n="info" s={18} /></button>}
          </span>
        </div>

        {cells.length > 0 && (
          <div className={`fuel-nums ${stacked ? 'stack' : ''}`}>
            {cells.map((c) => (
              <div key={c.k} className="fuel-num">
                <span className="tile-sub">{c.lbl}</span>
                <span className={`qty ${c.range ? 'q-range' : ''}`}>{c.pre && <span className="u pre">{c.pre}</span>}<span className="num">{c.v}</span><span className="u">{c.u}</span></span>
              </div>
            ))}
          </div>
        )}
        {shown.length > 0 && (
          <div className="fuel-lines">
            {shown.map((l, i) => <p key={i}><Strong text={l} /></p>)}
          </div>
        )}

        {acts.length > 0 && (
          <div className="fuel-acts">
            {acts.map((a) => <button key={a.k} type="button" className={`btn ${a.lime ? 'lime' : 'soft'}`} onClick={a.go}>{a.label}</button>)}
          </div>
        )}

        {onFood && onWeight && <FoodRows onFood={onFood} onWeight={onWeight} />}

        <NutritionNote />
      </section>

      {t.helpline && <Helpline />}

      <Sheet open={sheet === 'why'} onClose={close} name="sheet_fuel_why">
        {sheet === 'why' && <WhySheet t={t} title={whyTitle} more={more} />}
      </Sheet>
      <Sheet open={sheet === 'health'} onClose={close} name="sheet_fuel_health">
        {/* Opened only when the target asks for the health screen (a first answer, or a new loss goal): nothing is
            pre-selected (docs/nutrition.md section 3). Profile's "Health answers" editor shows the stored answer. */}
        {sheet === 'health' && (
          <HealthForm sex={sex} value={null} layout="sheet"
            onDone={(flags) => { d({ t: 'fuel', patch: healthPatch(s, flags, todayIso) }); haptic.win(); close() }} />
        )}
      </Sheet>
      <Sheet open={sheet === 'check'} onClose={close} name="sheet_fuel_check">
        {sheet === 'check' && (
          <CheckInForm sex={sex} contraception={s.nutrition?.contraception} kg={body?.weightKg ?? null} layout="sheet" lb={unitsOf(s.profile).weight === 'lb'}
            onDone={(r) => { d({ t: 'fuel', patch: checkInPatch(s, r, todayIso) }); haptic.win(); close() }} />
        )}
      </Sheet>
    </>
  )
}

/** The journal and weigh-in rows (v1.8 entry points, samples 02 and 04). Cyan second actions, never lime: an opt-in is
 *  never pushed. Turning the journal on happens here, with one tap, and opens it. */
function FoodRows({ onFood, onWeight }: { onFood: () => void; onWeight: () => void }) {
  const { s, d } = useStore()
  const todayIso = iso(todayLocal())
  if (foodGate(s, todayIso) !== 'ok') return null
  const n = s.nutrition
  const fuel = fuelTarget(s, todayIso)
  const mode = fuel ? foodMode(fuel.target) : null
  const tot = dayTotals(entriesOn(n, todayIso))
  const lb = unitsOf(s.profile).weight === 'lb'
  const ws = n?.weighIns ?? []
  const lastW = ws.length ? [...ws].sort((a, b) => a.date.localeCompare(b.date))[ws.length - 1] : null
  const foodSub = !journalOn(n) ? 'Protein first, offline, on this phone.'
    : journalPaused(n, todayIso) ? `Paused until ${fmtDay(n!.journal!.pausedUntil!)}`
    : mode === 'kcal' ? `About ${Math.round(tot.kcal / 10) * 10} kcal logged today`
    : `${Math.round(tot.protein)} of ${fuel?.target.proteinG ?? 0} g protein today`
  // "Next: today" on her weigh-in day until she weighs in, then the date a week on, "Monday, Dec 14" (review F7)
  const wd = weighDayOf(n)
  const isDay = wd === weekday(todayLocal())
  const nextDay = isDay && lastW?.date !== todayIso ? 'today' : isDay ? `${DAY_LONG[wd]}, ${fmtShort(iso(addDays(todayLocal(), 7)))}` : DAY_LONG[wd]
  const weighSub = !n?.log ? 'One typed weight a week. Your target learns from it.'
    : lastW ? `Last: ${lb ? (Math.round(lastW.kg * LB_PER_KG * 10) / 10).toFixed(1) : lastW.kg.toFixed(1)} ${lb ? 'lb' : 'kg'}, ${fmtShort(lastW.date)}. Next: ${nextDay}.`
    : `Next: ${nextDay === 'today' ? 'today' : `${nextDay} morning`}, before food.`
  return (
    <div className="fuel-rows">
      <button type="button" className="li fuel-whyrow" onClick={() => { haptic.tap(); if (!journalOn(n)) d({ t: 'fuel', patch: journalPatch(s, true, todayIso) }); onFood() }}>
        <span className="ico-circle sm"><Icon n="food" s={16} /></span>
        <span className="grow stack"><span className="t">{journalOn(n) ? 'Food journal' : 'Track what you eat (optional)'}</span><span className="s">{foodSub}</span></span>
        <Icon n="chevron" s={16} />
      </button>
      <button type="button" className="li fuel-whyrow" onClick={() => { haptic.tap(); onWeight() }}>
        <span className="ico-circle sm"><Icon n="scale" s={16} /></span>
        <span className="grow stack"><span className="t">{n?.log ? 'Weekly weigh-in' : 'Weekly weigh-ins (optional)'}</span><span className="s">{weighSub}</span></span>
        <Icon n="chevron" s={16} />
      </button>
    </div>
  )
}

/** The info sheet (R7): the lines the card used to show (range, deficit or surplus, protein rate), then "Why this number"
 *  (the split with her own numbers), the fueling tips, the disclaimer. "Fueling tips" when the number is hidden. */
function WhySheet({ t, title, more }: { t: NutritionTarget; title: string; more: string[] }) {
  const row = (l: string, i: number) => {
    // "Resting burn: about 2,100 kcal a day, ..." reads as a label and its line; long sentences stay whole
    const m = /^([^:]{2,14}): (.+)$/.exec(l)
    const rest = m ? m[2].charAt(0).toUpperCase() + m[2].slice(1) : l
    return (
      <div key={i} className="fuel-why">
        {m && <span className="tile-title">{m[1]}</span>}
        <span className="fuel-why-t"><Strong text={rest} /></span>
      </div>
    )
  }
  return (
    <div className="stack gap-16 fuel-sheet ph-no-capture">
      <h3 className="display d-m">{title}</h3>
      {more.length > 0 && <div className="fuel-lines fuel-more">{more.map((l, i) => <p key={i}><Strong text={l} /></p>)}</div>}
      {t.why.length > 0 && (
        <div className="stack gap-8">
          {more.length > 0 && <span className="tiny dim">How we got there</span>}
          <div className="fuel-whylist">{t.why.map(row)}</div>
        </div>
      )}
      {t.tips.length > 0 && (
        <div className="stack gap-8">
          {t.why.length > 0 && <span className="tiny dim">Fueling tips</span>}
          <div className="fuel-whylist">{t.tips.map((x, i) => <div key={i} className="fuel-why"><span className="fuel-why-t"><Strong text={x} /></span></div>)}</div>
        </div>
      )}
      <NutritionNote />
    </div>
  )
}

/** The eating-disorder support card (docs/nutrition.md section 3): the US line first with a call link and its hours,
 *  then the French line, other countries, the crisis and emergency numbers. Calm and grey like any tile. Also shown
 *  with the targets switched off. */
export function Helpline() {
  const us = HELPLINE.us
  const fr = HELPLINE.france
  const usTel = `+1${us.phone.replace(/\D/g, '').slice(1)}` // "1-888-375-7767" -> +18883757767
  const tel = `+33${fr.phone.replace(/\s/g, '').slice(1)}` // "09 69 325 900" -> +33969325900
  return (
    <div className="tile fuel-help">
      <div className="row gap-12">
        <span className="ico-circle sm"><Icon n="chat" s={18} /></span>
        <span className="tile-title grow">Talk to someone</span>
      </div>
      <a className="li" href={`tel:${usTel}`} onClick={() => haptic.tap()}>
        <span className="grow stack">
          <span className="t">{us.name}</span>
          <span className="fuel-tel">{us.phone}</span>
          <span className="s">US. {us.hours}.</span>
        </span>
        <Icon n="chevron" s={16} />
      </a>
      <a className="li" href={`tel:${tel}`} onClick={() => haptic.tap()}>
        <span className="grow stack">
          <span className="t">{fr.name}</span>
          <span className="fuel-tel">{fr.phone}</span>
          <span className="s">France. {fr.hours}.</span>
        </span>
        <Icon n="chevron" s={16} />
      </a>
      <a className="li" href={`https://${HELPLINE.other}`} target="_blank" rel="noopener noreferrer" onClick={() => haptic.tap()}>
        <span className="grow stack">
          <span className="t">Other countries</span>
          <span className="s">{HELPLINE.other}</span>
        </span>
        <Icon n="link" s={16} />
      </a>
      <div className="li fuel-sos">
        <span className="grow s">{HELPLINE.emergency}</span>
        {HELPLINE.calls.map((n) => <a key={n} className="chip" href={`tel:${n}`} aria-label={`Call ${n}`} onClick={() => haptic.tap()}>{n}</a>)}
      </div>
    </div>
  )
}
