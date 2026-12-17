// "How much does this race matter?" (founder, Dec 16, 2026): the onboarding question, asked again when a strength-first
// member adds or changes a race the plan trains for in Profile or Progress. Same 2 answers, stored the same way:
// "It's my main goal" makes the plan balanced (race block, lifting at maintenance), "I want to finish it" keeps
// strength first (the endurance run grows, legs 1 set lighter 4 to 2 weeks out).
import { Icon, haptic, type IconName } from './kit'
import type { RaceLead } from '../engine/target'

const ANSWERS: { k: RaceLead; icon: IconName; t: string; s: string }[] = [
  { k: 'finish', icon: 'dumbbell', t: 'I want to finish it', s: 'Strength stays first' },
  { k: 'goal', icon: 'flag', t: "It's my main goal", s: 'Running leads until race day' },
]

export function RaceLeadAsk({ value, onPick }: { value: RaceLead | null; onPick: (x: RaceLead) => void }) {
  return (
    <div className="stack gap-8">
      <p className="small"><b style={{ color: 'var(--ink)' }}>How much does this race matter?</b></p>
      <div className="stack gap-8">
        {ANSWERS.map((a) => {
          const on = value === a.k
          return (
            <button key={a.k} className={`answer-card ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => { haptic.pick(); onPick(a.k) }}>
              <span className="ico"><Icon n={a.icon} s={20} /></span>
              <span className="t">{a.t}<span className="s">{a.s}</span></span>
              <span className="tick"><Icon n="check" s={14} /></span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
