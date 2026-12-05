// "This week is different" (v1.8 beta 6, founder R4): the sheet behind the button at the bottom of the Week screen.
// Step 1, what changes: No training, Bodyweight only, Another gym, Less time. Another gym asks its equipment first.
// Step 2, when: this week (today to Sunday) or chosen dates, 28 days at most. The plan goes back to normal on its own.
// A period already set opens on its summary: change it, or back to normal now. Rules: engine/away.ts.
import { useState } from 'react'
import { Icon, haptic, type IconName } from './kit'
import { SETUP_LABEL, type EquipmentSetup } from '../data/exercises'
import { addDays, fmtDay, iso, parseIso } from '../engine/dates'
import { AWAY_LABEL, AWAY_MAX_DAYS, awayRange, currentAway, endAway, thisWeek, validAway, withAway } from '../engine/away'
import type { Away, AwayKind, Profile } from '../engine/types'
import './away.css'

const KINDS: [AwayKind, IconName][] = [['off', 'moon'], ['bodyweight', 'fist'], ['gym', 'gym'], ['short', 'clock']]
const KITS: [EquipmentSetup, IconName][] = [['gym', 'gym'], ['home', 'home'], ['dumbbells', 'lift'], ['bodyweight', 'fist']]
const plus = (d: string, n: number) => iso(addDays(parseIso(d), n))

/** The second line of each kind. Strength-only plans never read about runs. */
function kindSub(k: AwayKind, runs: boolean): string {
  const kept = runs ? ' Runs stay.' : ''
  if (k === 'off') return 'Your plan pauses. Nothing counts as missed.'
  if (k === 'bodyweight') return `Bodyweight versions of your lifts.${kept}`
  if (k === 'gym') return `Moves picked for its equipment.${kept}`
  return `Main lifts kept, extra moves dropped.${kept}`
}

/** What the period does, in one line, with its dates. */
function effect(a: Pick<Away, 'kind' | 'from' | 'to' | 'setup'>): string {
  const back = fmtDay(plus(a.to, 1))
  if (a.kind === 'off') return `No training ${awayRange(a)}. Your plan picks up on ${back}, the first session a little lighter.`
  if (a.kind === 'gym') return `Another gym, ${SETUP_LABEL[a.setup ?? 'gym'].toLowerCase()}: ${awayRange(a)}. Back to normal on ${back}.`
  return `${AWAY_LABEL[a.kind]}: ${awayRange(a)}. Back to normal on ${back}.`
}

export function AwaySheet({ p, today, runs, onSave, onClose }: {
  p: Profile
  today: string
  /** The plan has runs: the copy says they stay. */
  runs: boolean
  onSave: (away: Away[] | undefined, toast: string) => void
  onClose: () => void
}) {
  const cur = currentAway(p, today)
  const [step, setStep] = useState<'now' | 'kind' | 'kit' | 'dates'>(cur ? 'now' : 'kind')
  const [kind, setKind] = useState<AwayKind | null>(null)
  const [kit, setKit] = useState<EquipmentSetup | null>(null)
  const [viaKit, setViaKit] = useState(false) // came through "What does it have?": Back goes there
  const wk = thisWeek(today)
  const [own, setOwn] = useState(false)
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(wk.to)
  const range = own ? { from, to } : wk
  const ok = validAway(range, today)
  const draft: Pick<Away, 'kind' | 'from' | 'to' | 'setup'> | null = kind ? { kind, ...range, ...(kind === 'gym' && kit ? { setup: kit } : {}) } : null

  const pickKind = (k: AwayKind) => { haptic.pick(); setKind(k); setViaKit(false); setStep(k === 'gym' ? 'kit' : 'dates') }
  const pickKit = (x: EquipmentSetup) => {
    haptic.pick()
    setViaKit(true)
    // Bodyweight at another place is the bodyweight week
    if (x === 'bodyweight') { setKind('bodyweight'); setKit(null) } else setKit(x)
    setStep('dates')
  }
  const save = () => {
    if (!draft || !ok) return
    haptic.hit()
    const a: Away = { ...draft, set: today }
    onSave(withAway(p, a, today), a.kind === 'off' ? 'Plan paused' : 'Week adjusted')
  }
  const backTo = (s: typeof step) => { haptic.tap(); setStep(s) }

  if (step === 'now' && cur) {
    const started = cur.from <= today
    return (
      <div className="away-sheet stack gap-12">
        <span className="eyebrow">This week is different</span>
        <h3 className="display d-m">{AWAY_LABEL[cur.kind]}</h3>
        <p className="away-line">{effect(cur)}</p>
        <button className="btn" onClick={() => { haptic.tap(); setStep('kind') }}>Change it</button>
        <button className="btn ghost" onClick={() => { haptic.tap(); onSave(endAway(p, today), 'Back to your usual plan') }}>
          {started ? 'Back to normal now' : 'Cancel it'}
        </button>
      </div>
    )
  }

  if (step === 'kind') {
    return (
      <div className="away-sheet stack gap-12">
        <div className="alt-head">
          {cur ? <button className="icon-btn" onClick={() => backTo('now')} aria-label="Back"><Icon n="back" s={18} /></button> : null}
          <span className="eyebrow">This week is different</span>
        </div>
        <h3 className="display d-m">What changes?</h3>
        <div className="answer-list">
          {KINDS.map(([k, ic]) => (
            <button key={k} className="answer-card" onClick={() => pickKind(k)}>
              <span className="ico"><Icon n={ic} s={20} /></span>
              <span className="t">{AWAY_LABEL[k]}<span className="s">{kindSub(k, runs)}</span></span>
              <Icon n="chevron" s={16} />
            </button>
          ))}
        </div>
      </div>
    )
  }

  if (step === 'kit') {
    return (
      <div className="away-sheet stack gap-12">
        <div className="alt-head">
          <button className="icon-btn" onClick={() => backTo('kind')} aria-label="Back"><Icon n="back" s={18} /></button>
          <span className="eyebrow">Another gym</span>
        </div>
        <h3 className="display d-m">What does it have?</h3>
        <div className="answer-list">
          {KITS.map(([x, ic]) => (
            <button key={x} className="answer-card" onClick={() => pickKit(x)}>
              <span className="ico"><Icon n={ic} s={20} /></span>
              <span className="t">{SETUP_LABEL[x]}</span>
              <Icon n="chevron" s={16} />
            </button>
          ))}
        </div>
      </div>
    )
  }

  // step 'dates'
  const last = plus(from, AWAY_MAX_DAYS - 1)
  return (
    <div className="away-sheet stack gap-12">
      <div className="alt-head">
        <button className="icon-btn" onClick={() => backTo(viaKit ? 'kit' : 'kind')} aria-label="Back"><Icon n="back" s={18} /></button>
        <span className="eyebrow">{kind === 'gym' && kit ? `Another gym · ${SETUP_LABEL[kit]}` : kind ? AWAY_LABEL[kind] : ''}</span>
      </div>
      <h3 className="display d-m">When?</h3>
      <div className="answer-list">
        <button className={`answer-card ${!own ? 'on' : ''}`} aria-pressed={!own} onClick={() => { haptic.pick(); setOwn(false) }}>
          <span className="ico"><Icon n="calendar" s={20} /></span>
          <span className="t">This week<span className="s">{awayRange(wk)}</span></span>
          <span className="tick"><Icon n="check" s={14} /></span>
        </button>
        <button className={`answer-card ${own ? 'on' : ''}`} aria-pressed={own} onClick={() => { haptic.pick(); setOwn(true) }}>
          <span className="ico"><Icon n="plan" s={20} /></span>
          <span className="t">Pick dates<span className="s">Up to {AWAY_MAX_DAYS / 7} weeks</span></span>
          <span className="tick"><Icon n="check" s={14} /></span>
        </button>
      </div>
      {own && (
        <div className="away-dates">
          <label className="away-field"><span className="tiny">From</span>
            <input type="date" value={from} min={today} onChange={(e) => { const v = e.target.value; if (!v) return; setFrom(v); if (to < v) setTo(v) }} />
          </label>
          <label className="away-field"><span className="tiny">To</span>
            <input type="date" value={to} min={from} max={last} onChange={(e) => { if (e.target.value) setTo(e.target.value) }} />
          </label>
        </div>
      )}
      <p className="away-line" role="status">{draft && ok ? effect(draft) : `Pick dates from today on, ${AWAY_MAX_DAYS / 7} weeks at most.`}</p>
      <button className="btn lime" disabled={!draft || !ok} onClick={save}>{kind === 'off' ? 'Pause my plan' : 'Adjust my plan'}</button>
      <button className="btn ghost" onClick={() => { haptic.tap(); onClose() }}>Keep my usual plan</button>
    </div>
  )
}
