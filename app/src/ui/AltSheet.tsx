// The in-workout alternative (v1.8 beta 5): one tap from the set screen. Step 1, why: Taken right now, Not in my gym,
// Can't do it today. Step 2, 2 to 4 moves of the same pattern that fit her equipment, best first, each with its first
// load. "Taken right now" can also move the exercise to the end of the session; "Can't do it today" can skip it.
import { Icon, haptic, type IconName } from './kit'
import { isPerHand, type Exercise } from '../data/exercises'
import { fmtClock } from '../engine/dates'
import { SWAP_REASON_LABEL, type SwapReason } from '../engine/swap'
import type { Suggestion } from '../engine/progress'
import './alt.css'
import { loadIn, type LoadUnit } from '../engine/units'

const GYM = '/media/gym.jpg'
const REASONS: [SwapReason, IconName, string][] = [
  ['taken', 'clock', 'Swap it for today'],
  ['missing', 'gym', 'Swap it and leave it out of your plans'],
  ['cant', 'heart', 'Pain or anything else. Today only'],
]

export interface AltOption { ex: Exercise; sets: number; sg: Suggestion }

/** "22 kg × 8 · 3 sets": the first load of the move, as the set screen will show it. */
function loadLine(o: AltOption, lu: LoadUnit): string {
  const { ex, sg } = o
  const work = ex.loadType === 'time' ? `${fmtClock(sg.reps)} hold`
    : ex.loadType === 'bodyweight' ? `${sg.reps} reps`
      : sg.weight != null ? `${loadIn(sg.weight, lu)} ${isPerHand(ex) ? `${lu} each` : lu} × ${sg.reps}` : `${sg.reps} reps, find your weight`
  return `${work} · ${o.sets} ${o.sets === 1 ? 'set' : 'sets'}`
}

export function AltSheet({ name, reason, options, canLater, canSkip, away = false, lu = 'kg', onReason, onPick, onLater, onSkip }: {
  name: string
  lu?: LoadUnit // her load unit
  /** A "This week is different" session (engine/away.ts): "Not in my gym" holds for that period only. */
  away?: boolean
  reason: SwapReason | null
  options: AltOption[]
  canLater: boolean
  canSkip: boolean
  onReason: (r: SwapReason | null) => void
  onPick: (k: number) => void
  onLater: () => void
  onSkip: () => void
}) {
  if (!reason) {
    return (
      <div className="alt-sheet stack gap-12">
        <span className="eyebrow">Swap · {name}</span>
        <h3 className="display d-m">What’s in the way?</h3>
        <div className="answer-list">
          {REASONS.map(([r, ic, sub0]) => { const sub = away && r === 'missing' ? 'Swap it until you are back' : sub0; return (
            <button key={r} className="answer-card" onClick={() => { haptic.pick(); onReason(r) }}>
              <span className="ico"><Icon n={ic} s={20} /></span>
              <span className="t">{SWAP_REASON_LABEL[r]}<span className="s">{sub}</span></span>
              <Icon n="chevron" s={16} />
            </button>
          ) })}
        </div>
      </div>
    )
  }
  return (
    <div className="alt-sheet stack gap-12">
      <div className="alt-head">
        <button className="icon-btn" onClick={() => { haptic.tap(); onReason(null) }} aria-label="Back to the reasons"><Icon n="back" s={18} /></button>
        <span className="eyebrow">{SWAP_REASON_LABEL[reason]}</span>
      </div>
      <h3 className="display d-m">Do this instead</h3>
      {options.length ? (
        <div className="answer-list">
          {options.map((o, k) => (
            <button key={o.ex.id} className="answer-card alt-opt" onClick={() => onPick(k)}>
              <span className="ex-thumb alt-thumb"><img src={o.ex.poster ?? GYM} alt="" /></span>
              <span className="t">
                {o.ex.name}
                <span className="s">{loadLine(o, lu)}</span>
              </span>
              {k === 0 && <span className="alt-best">Best match</span>}
            </button>
          ))}
        </div>
      ) : <p className="small muted">No other move of this pattern fits your equipment.</p>}
      <p className="small muted alt-note">
        {reason === 'missing' && !away ? `${name} leaves your future plans. You can bring it back in Profile.` : reason === 'missing' ? 'Until you are back. Your usual plan stays the same.' : 'For this session only. Your plan stays the same.'}
      </p>
      {reason === 'taken' && canLater && <button className="btn ghost" onClick={() => { haptic.tap(); onLater() }}><Icon n="repeat" s={16} /> Do it later in the session</button>}
      {reason === 'cant' && canSkip && <button className="btn ghost" onClick={() => { haptic.tap(); onSkip() }}><Icon n="skip" s={16} /> Skip it today</button>}
    </div>
  )
}
