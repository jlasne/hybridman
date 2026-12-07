// The health screen (docs/nutrition.md section 3): one multi-select, nothing pre-selected, "None of these" exclusive.
// Until it is answered the target stays at maintenance, with no protein and no cut or surplus. Full screen in the
// onboarding (layout 'screen'), in a <Sheet> from the Dashboard and Profile (layout 'sheet'). The host saves the answer:
//   d({ t: 'fuel', patch: healthPatch(s, flags, today) })   (engine/fuel.ts; [] = "None of these")
// The answers stay on the phone: never in support metadata, logs or any network call. Styles: ./nutrition.css.
import { useState, type ReactNode } from 'react'
import { Icon, haptic } from './kit'
import { HEALTH_LABEL, HEALTH_NONE, HEALTH_SUB, healthOptions, healthStart, toggleHealth, type HealthPick } from '../engine/fuel'
import { NUTRITION_DISCLAIMER, type FormulaSex, type HealthFlag } from '../engine/nutrition'
import './nutrition.css'

/** The disclaimer, shown wherever a calorie number or the health screen is. privacy adds "Stays on this phone." first. */
export function NutritionNote({ privacy = false }: { privacy?: boolean }) {
  return (
    <p className="nu-note">
      <Icon n={privacy ? 'lock' : 'info'} s={14} />
      <span>{privacy ? 'Stays on this phone. ' : ''}{NUTRITION_DISCLAIMER}</span>
    </p>
  )
}

/** The options alone, controlled: for a host that brings its own title and button (the onboarding's Frame).
 *  fill: the cards grow to fill the height and sit low (a full screen). */
export function HealthChoices({ sex, value, onChange, fill = false }: { sex: FormulaSex; value: HealthPick; onChange: (v: HealthPick) => void; fill?: boolean }) {
  const opts = healthOptions(sex)
  const card = (k: HealthFlag | 'none', t: string, sub: string | undefined, i: number) => {
    const on = k === 'none' ? value != null && value.length === 0 : !!value?.includes(k)
    return (
      <button key={k} type="button" className={`answer-card nu-opt nu-in ${k === 'none' ? 'nu-none' : ''} ${on ? 'on' : ''}`} style={{ ['--i' as string]: i }}
        role="checkbox" aria-checked={on} onClick={() => { haptic.pick(); onChange(toggleHealth(value, k)) }}>
        <span className="t">{t}{sub && <span className="s">{sub}</span>}</span>
        <span className="tick"><Icon n="check" s={14} /></span>
      </button>
    )
  }
  return (
    <div className={`answer-list nu-health ph-no-capture ${fill ? 'fill' : ''}`} role="group" aria-label="Health conditions">
      {opts.map((f, i) => card(f, HEALTH_LABEL[f], HEALTH_SUB[f], i + 1))}
      {card('none', HEALTH_NONE, undefined, opts.length + 1)}
    </div>
  )
}

/** The health screen: title, options, the disclaimer, one lime button (on once something is picked).
 *  value: the stored answer to show again (null or undefined: nothing picked). title: null to leave it to the host. */
export function HealthForm({ sex, value, onDone, layout, title = 'Any of these?', cta }: {
  sex: FormulaSex
  value?: HealthFlag[] | null
  onDone: (flags: HealthFlag[]) => void
  layout: 'screen' | 'sheet'
  title?: ReactNode | null
  cta?: string
}) {
  const [v, setV] = useState<HealthPick>(() => healthStart(value, sex))
  const done = () => { if (v == null) return; haptic.hit(); onDone(v) }
  return (
    <div className={`nu nu-${layout}`}>
      {title != null && (layout === 'screen' ? <h2 className="nu-title nu-in">{title}</h2> : <h3 className="display d-m">{title}</h3>)}
      <HealthChoices sex={sex} value={v} onChange={setV} fill={layout === 'screen'} />
      <NutritionNote privacy />
      <div className="nu-foot">
        <button type="button" className="btn lime" disabled={v == null} onClick={done}>{cta ?? (layout === 'screen' ? 'Continue' : 'Save')}</button>
      </div>
    </div>
  )
}
