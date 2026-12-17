// The safety and trust pieces of the daily calorie and protein target (docs/nutrition.md R6 to R14, section 8 "App
// wiring"). v1.8 put them in one Dashboard tile; since the Fuel tab (v1.9) and Dec 17, 2026 they sit on Fuel
// (screens/Fuel.tsx): the 2 numbers when food logging is closed (engine/fuel.ts cellsOf), the lines and buttons when a safety rule holds
// the target (Notice, engine/fuel.ts fuelNotice), the care card (engine/food.ts careCard), "Why this number" (WhySheet)
// and the eating-disorder support card (Helpline). No red or green, no streaks, no "calories burned". Body and nutrition
// data stay on the phone: nothing here logs or leaves the device. Styles: screens/dashboard.css (.fuel-), Fuel's fuelz.css.
import { type ReactNode } from 'react'
import { Icon, haptic } from './kit'
import { NutritionNote } from './HealthForm'
import { NOTICE_ACT, type Cell, type NoticeAct } from '../engine/fuel'
import type { CareCard } from '../engine/food'
import { HELPLINE, type NutritionTarget } from '../engine/nutrition'
/** A number with its unit inside a card line ("250 kcal", "0.2 kg", "195 g") reads in white bold, like the why lines.
 *  A rate ("2.2 g per kg", "2.2 g of protein per kg") stays plain. "4-week" never breaks at its hyphen. */
const NUM = /\d[\d,.]*(?: to \d[\d,.]*)? (?:kcal|kg|lb|g)\b(?! per\b)(?! of protein per\b)|\d+-week/g
export function Strong({ text }: { text: string }) {
  const out: ReactNode[] = []
  let at = 0
  for (const m of text.matchAll(NUM)) {
    out.push(text.slice(at, m.index), m[0].endsWith('-week') ? <span key={m.index} className="nowrap">{m[0]}</span> : <b key={m.index}>{m[0]}</b>)
    at = m.index + m[0].length
  }
  out.push(text.slice(at))
  return <>{out}</>
}

/** The lines and buttons a safety rule puts above the food on Fuel (engine/fuel.ts fuelNotice). The first button that
 *  unlocks the plan (the health question, the check-in) takes the lime; "My doctor said OK" and the others stay second
 *  actions: a safety gate is never pushed in lime. Inside Fuel's .fz screen. */
export function Notice({ lines, acts, onAct, cells }: { lines: string[]; acts: NoticeAct[]; onAct: (a: NoticeAct) => void; cells?: Cell[] }) {
  if (!lines.length && !acts.length && !cells?.length) return null
  const first = acts.find((a) => a === 'health-screen' || a === 'check-in')
  return (
    <section className="card fz-note" aria-label="Your target">
      {!!cells?.length && (
        <div className="fz-cells">
          {cells.map((c) => <div key={c.k}><span className="eyebrow">{c.lbl}</span><b className="num">{c.pre ? '≈ ' : ''}{c.v}<small> {c.u}</small></b></div>)}
        </div>
      )}
      {lines.map((l, i) => <p key={i} className="vd-l"><Strong text={l} /></p>)}
      {acts.length > 0 && (
        <div className="fz-acts">
          {acts.map((a) => <button key={a} type="button" className={a === first ? 'btn1' : 'btn2'} onClick={() => { haptic.tap(); onAct(a) }}>{NOTICE_ACT[a]}</button>)}
        </div>
      )}
    </section>
  )
}

/** The care card (engine/food.ts careCard): low intake, or a weight rising at the floor. act opens the check-in. */
export function Care({ card, onCheck }: { card: CareCard; onCheck: () => void }) {
  return (
    <section className="card fz-note" aria-label={card.title}>
      <div className="vd-t fz-note-t">{card.title}</div>
      <p className="vd-l">{card.text}</p>
      {card.act && <div className="fz-acts"><button type="button" className="btn2" onClick={() => { haptic.tap(); onCheck() }}>{card.act}</button></div>}
    </section>
  )
}

/** The info sheet (R7): the lines the card used to show (range, deficit or surplus, protein rate), then "Why this number"
 *  (the split with her own numbers), the fueling tips, the disclaimer. "Fueling tips" when the number is hidden. */
export function WhySheet({ t, title, more }: { t: NutritionTarget; title: string; more: string[] }) {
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
