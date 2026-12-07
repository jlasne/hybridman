// The under-fueling check-in (docs/nutrition.md R14): asked before the first cut, then every 28 days while it runs.
// One question per step, each answered with one tap (Yes, No, and the skip answer where the engine gives one: "Not for me"
// for "Show me both", "I don't get periods for another reason" for the female formula), then one current weight. The
// birth control question comes first, once, for the female formula and "Show me both" while it is unknown.
// A skip never counts as yes. The host saves the result:
//   d({ t: 'fuel', patch: checkInPatch(s, result, today) })   (engine/fuel.ts)
// Calm on purpose: no red, no warning, every answer the same cyan choice. Styles: ./nutrition.css.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon, haptic } from './kit'
import { useHold } from './MaxAsk'
import { useBack } from '../back'
import { CONTRACEPTION_Q, CONTRACEPTION_SUB, asksContraception, type CheckInAnswer, type CheckInAnswers, type CheckInResult } from '../engine/fuel'
import { redsQuestions, type FormulaSex, type RedsQuestion } from '../engine/nutrition'
import { kgToLb, lbToKg } from '../engine/units'
import './nutrition.css'

const KG_MIN = 30, KG_MAX = 250, KG_STEP = 0.1
const PICK_MS = 280 // the tapped answer shows its ring, then the next step comes
const r1 = (x: number) => Math.round(x * 10) / 10
const okKg = (x: number | null): x is number => x != null && x >= KG_MIN && x <= KG_MAX
type Step = 'bc' | RedsQuestion | 'kg'
type Opt<T> = { k: T; t: string; s?: string }

/** "I don't get periods for another reason (contraception, menopause, pregnancy)" reads as a label and a second line. */
function skipOpt(skip: string): Opt<CheckInAnswer> {
  const m = /^(.*) \((.*)\)$/.exec(skip)
  return m ? { k: 'skip', t: m[1], s: m[2].charAt(0).toUpperCase() + m[2].slice(1) + '.' } : { k: 'skip', t: skip }
}

/** The check-in. kg: the last weight, prefilled. contraception: the stored answer (undefined: not asked yet).
 *  title: the small line over the steps (null for none). cta: the last step's button.
 *  askKg false: no weight step, kg is sent as given (the onboarding asked it 3 screens before); the last answer finishes.
 *  backLink false: no Back link, the host's own back control steps back through the questions through stepBack
 *  (it returns false on the first step, so the host leaves the check-in). */
export function CheckInForm({ sex, contraception, kg, onDone, layout, title = 'Quick check-in', cta = 'Done', askKg = true, backLink = true, stepBack, lb = false }: {
  sex: FormulaSex
  lb?: boolean // the weight step in whole lb (Profile.units); the result stays kg
  contraception?: boolean
  kg: number | null
  onDone: (r: CheckInResult) => void
  layout: 'screen' | 'sheet'
  title?: ReactNode | null
  cta?: string
  askKg?: boolean
  backLink?: boolean
  stepBack?: { current: (() => boolean) | null }
}) {
  const askBc = asksContraception(sex, contraception)
  const [bc, setBc] = useState<boolean | undefined>(undefined)
  const [answers, setAnswers] = useState<CheckInAnswers>({})
  const [w, setW] = useState<number | null>(kg != null && kg > 0 ? r1(kg) : null)
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState<1 | -1>(1)
  const [picked, setPicked] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const withKg = askKg || !okKg(kg) // no usable weight given: the weight step stays
  const qs = redsQuestions(sex, askBc ? bc : contraception)
  const steps: Step[] = [...(askBc ? ['bc' as const] : []), ...qs, ...(withKg ? ['kg' as const] : [])]
  const at = Math.min(step, steps.length - 1)
  const cur = steps[at]
  const key = typeof cur === 'string' ? cur : cur.id

  const submit = (a: CheckInAnswers, kgv: number | null) => {
    if (!okKg(kgv)) { haptic.warn(); return }
    haptic.hit()
    const asked: CheckInAnswers = Object.fromEntries(qs.flatMap((q) => (a[q.id] ? [[q.id, a[q.id]]] : [])))
    onDone({ answers: asked, kg: r1(kgv), ...(askBc && bc != null ? { contraception: bc } : {}) })
  }
  const done = () => submit(answers, w)
  const go = (to: number, d: 1 | -1) => { setPicked(null); setDir(d); setStep(to) }
  /** One tap answers: the ring shows, then the next step. last: what the final step does instead (no weight step). */
  const choose = (k: string, apply: () => void, last?: () => void) => {
    if (picked) return
    apply(); haptic.pick(); setPicked(k)
    timer.current = window.setTimeout(() => (last && at + 1 >= steps.length ? last() : go(at + 1, 1)), PICK_MS)
  }
  const back = () => { if (picked || at === 0) return; haptic.tap(); go(at - 1, -1) }
  // Android Back steps back through the questions first. Active only from step 2, so it always registers above its host
  // (the Dashboard sheet, the onboarding step): back.ts, "a parent layer and its child must not open in the same click".
  useBack(at > 0 && !picked, back)
  // The host's back control (the onboarding's top circle): a step back while there is one, mid-pick it waits
  useEffect(() => {
    if (!stepBack) return
    stepBack.current = () => { if (picked) return true; if (at === 0) return false; back(); return true }
    return () => { stepBack.current = null }
  })

  const yesNo: Opt<'yes' | 'no'>[] = [{ k: 'yes', t: 'Yes' }, { k: 'no', t: 'No' }]
  let body: ReactNode
  if (cur === 'bc') {
    body = <Question text={CONTRACEPTION_Q} sub={CONTRACEPTION_SUB} opts={yesNo} value={bc == null ? null : bc ? 'yes' : 'no'} picked={picked}
      fill={layout === 'screen'} onPick={(k) => choose(k, () => setBc(k === 'yes'))} />
  } else if (cur === 'kg') {
    body = (
      <>
        <p className="nu-q nu-in" style={{ ['--i' as string]: 0 }}>Your weight today?</p>
        <p className="nu-sub nu-in" style={{ ['--i' as string]: 1 }}>Morning, before breakfast.</p>
        <div className="nu-kg-wrap nu-in" style={{ ['--i' as string]: 2 }}>
          <KgField value={w} anchor={sex === 'female' ? 65 : 80} onChange={setW} lb={lb} />
        </div>
      </>
    )
  } else {
    const opts: Opt<CheckInAnswer>[] = [...yesNo, ...(cur.skip ? [skipOpt(cur.skip)] : [])]
    body = <Question text={cur.text} opts={opts} value={answers[cur.id] ?? null} picked={picked} fill={layout === 'screen'}
      onPick={(k) => { const next = { ...answers, [cur.id]: k }; choose(k, () => setAnswers(next), () => submit(next, w)) }} />
  }

  return (
    <div className={`nu nu-${layout} nu-check ph-no-capture`}>
      <div className="nu-head">
        {title != null ? <span className="eyebrow">{title}</span> : <span />}
        <div className="nu-dots" role="progressbar" aria-label="Check-in progress" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={at + 1}>
          {steps.map((_, i) => <i key={i} className={i < at ? 'done' : i === at ? 'cur' : ''} />)}
        </div>
      </div>
      <div key={key} className={`nu-step ${dir < 0 ? 'back' : ''}`}>{body}</div>
      <div className="nu-foot">
        {cur === 'kg' && <button type="button" className="btn lime" disabled={!okKg(w)} onClick={done}>{cta}</button>}
        {backLink && at > 0 && <button type="button" className="btn ghost" onClick={back}>Back</button>}
      </div>
    </div>
  )
}

/** One question and its answers: one tap picks and moves on. */
function Question<T extends string>({ text, sub, opts, value, picked, fill, onPick }: { text: string; sub?: string; opts: Opt<T>[]; value: T | null; picked: string | null; fill: boolean; onPick: (k: T) => void }) {
  return (
    <>
      <p className="nu-q nu-in" style={{ ['--i' as string]: 0 }}>{text}</p>
      {sub && <p className="nu-sub nu-in" style={{ ['--i' as string]: 1 }}>{sub}</p>}
      <div className={`answer-list ${fill ? 'fill' : ''}`} role="radiogroup" aria-label={text}>
        {opts.map((o, i) => {
          const on = picked ? picked === o.k : value === o.k
          return (
            <button key={o.k} type="button" className={`answer-card nu-opt nu-in ${on ? 'on' : ''}`} style={{ ['--i' as string]: i + 2 }}
              role="radio" aria-checked={on} onClick={() => onPick(o.k)}>
              <span className="t">{o.t}{o.s && <span className="s">{o.s}</span>}</span>
              <span className="tick"><Icon n="check" s={14} /></span>
            </button>
          )
        })}
      </div>
    </>
  )
}

/** The weight: round minus and plus (press and hold runs), the number itself is the field. The first press on an empty
 *  field lands on a typical weight. Kept between 30 and 250 kg. lb: shown and stepped in whole lb, given back in kg. */
function KgField({ value, anchor, onChange, lb = false }: { value: number | null; anchor: number; onChange: (v: number | null) => void; lb?: boolean }) {
  const show = (v: number | null) => (v == null ? '' : lb ? String(kgToLb(v)) : String(r1(v)))
  const [txt, setTxt] = useState(show(value))
  const [seen, setSeen] = useState(value)
  if (value !== seen) { setSeen(value); setTxt(show(value)) } // a + or - press rewrites the field
  const clampKg = (v: number) => Math.min(KG_MAX, Math.max(KG_MIN, v))
  const bump = (d: number) => {
    haptic.pick()
    if (value == null) { onChange(lb ? lbToKg(kgToLb(anchor)) : anchor); return }
    onChange(lb ? clampKg(lbToKg(kgToLb(value) + d)) : clampKg(r1(value + d * KG_STEP)))
  }
  const less = useHold(() => bump(-1))
  const more = useHold(() => bump(1))
  const type = (raw: string) => {
    const t = raw.replace(',', '.').replace(/[^\d.]/g, '').slice(0, 5)
    setTxt(t)
    const v = parseFloat(t)
    onChange(isNaN(v) || v <= 0 ? null : lb ? Math.min(KG_MAX, lbToKg(v)) : Math.min(KG_MAX, v))
  }
  return (
    <div className="nu-kg">
      <button type="button" className="nu-round" aria-label="Less weight" {...less}><Icon n="minus" s={24} /></button>
      <label className="nu-kg-val">
        <input inputMode="decimal" enterKeyHint="done" value={txt} placeholder="--" aria-label={`Weight in ${lb ? 'lb' : 'kg'}`} onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
        <span className="u">{lb ? 'lb' : 'kg'}</span>
      </label>
      <button type="button" className="nu-round" aria-label="More weight" {...more}><Icon n="plus" s={24} /></button>
    </div>
  )
}
