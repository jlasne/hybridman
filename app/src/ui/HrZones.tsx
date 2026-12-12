import { useState } from 'react'
import { Icon, Stepper, Why, haptic } from './kit'
import { HR_DISCLAIMER, METHOD_LABEL, ZONE_INFO, hrMethod, maxFromAge, zones } from '../engine/hr'
import type { HrSetup } from '../engine/types'

/** Zone table: 5 rows with bpm, name and talk test. */
export function ZoneTable({ hr, highlight }: { hr?: HrSetup; highlight?: number }) {
  const zs = zones(hr)
  return (
    <div className="zone-table">
      {[1, 2, 3, 4, 5].map((n) => (
        <div key={n} className={`zone-row z${n} ${highlight === n ? 'on' : ''}`}>
          <span className="zone-tag">Z{n}</span>
          <div className="grow stack"><span style={{ fontWeight: 700 }}>{ZONE_INFO[n].name}</span><span className="tiny dim">{ZONE_INFO[n].feel}</span></div>
          <span className="num small">{zs ? `${zs[n - 1].lo}–${zs[n - 1].hi}` : '–'}</span>
        </div>
      ))}
    </div>
  )
}

/** Guided zone setup: each extra number makes the zones more personal. */
export function HrSetupForm({ value, birthAge, onSave }: { value?: HrSetup; birthAge?: number; onSave: (h: HrSetup) => void }) {
  // With a birthday in Profile the age comes from it and moves on its own (founder 2026-12-12): no age field here
  const [h, setH] = useState<HrSetup>(() => ({ ...(value ?? {}), ...(birthAge != null ? { age: birthAge } : {}) }))
  const [test, setTest] = useState(false)
  const m = hrMethod(h)
  const set = (k: keyof HrSetup) => (v: number | null) => setH({ ...h, [k]: v ?? undefined })
  return (
    <div className="stack gap-16">
      <div className="stack gap-4">
        <span className="eyebrow">Heart-rate zones</span>
        <h3 className="display d-m">Run by heart rate</h3>
        <p className="small muted">Easy and long runs are ruled by heart rate, not pace. Give one number to start. Each extra number makes your zones more accurate.</p>
      </div>

      <div className="card stack gap-12">
        <Field n={1} t="Your age" s={birthAge != null ? 'From your birthday in Profile' : 'Gives an estimate of your max heart rate'}>
          {birthAge != null ? <span className="num">{birthAge}</span> : <Stepper value={h.age ?? null} step={1} placeholder="Age" onChange={set('age')} />}
        </Field>
        <Field n={2} t="Resting heart rate" s="Your watch shows it, or count 60 s in bed after waking">
          <Stepper value={h.rest ?? null} step={1} placeholder="bpm" onChange={set('rest')} />
        </Field>
        <Field n={3} t="Max heart rate, if known" s={`From a race finish or an all-out hill. ${h.age && !h.max ? `Estimate from age: ${maxFromAge(h.age)} bpm.` : ''}`}>
          <Stepper value={h.max ?? null} step={1} placeholder="bpm" onChange={set('max')} />
        </Field>
        <Field n={4} t="Threshold heart rate" s="Best method: from a 30 min solo test">
          <Stepper value={h.lthr ?? null} step={1} placeholder="bpm" onChange={set('lthr')} />
        </Field>
        <button className="link small" style={{ alignSelf: 'flex-start' }} onClick={() => setTest(!test)}>{test ? 'Hide the test' : 'How to do the 30 min test'}</button>
        {test && (
          <ol className="small muted test-steps">
            <li>Warm up 15 min easy.</li>
            <li>Run 30 min alone, as hard as you can hold steadily. Flat route, no race.</li>
            <li>Press lap at minute 10. Your average heart rate over the last 20 min is your threshold.</li>
            <li>Cool down 10 min. Redo the test every 8 to 12 weeks.</li>
          </ol>
        )}
      </div>

      {m && (
        <div className="stack gap-8">
          <div className="row between"><span className="small" style={{ fontWeight: 700 }}>{METHOD_LABEL[m].name}</span><span className={`chip ${METHOD_LABEL[m].tone === 'best' ? 'on' : METHOD_LABEL[m].tone === 'ok' ? 'cyan' : ''}`}>{METHOD_LABEL[m].accuracy}</span></div>
          <ZoneTable hr={h} highlight={2} />
        </div>
      )}
      <Why icon="info">{HR_DISCLAIMER[3]} {HR_DISCLAIMER[4]}</Why>
      <button className="btn lime" disabled={!m} onClick={() => { haptic.win(); onSave(h) }}>{m ? 'Save my zones' : 'Enter at least your age'}</button>
    </div>
  )
}

function Field({ n, t, s, children }: { n: number; t: string; s: string; children: React.ReactNode }) {
  return (
    <div className="row gap-12" style={{ alignItems: 'center' }}>
      <span className="field-n">{n}</span>
      <div className="grow stack"><span style={{ fontWeight: 700 }}>{t}</span><span className="tiny dim">{s}</span></div>
      <div style={{ width: 132, flex: 'none' }}>{children}</div>
    </div>
  )
}

/** Why heart rate moves: shared disclaimer list. */
export function HrWhy() {
  return (
    <div className="stack gap-12">
      <span className="eyebrow">Good to know</span>
      <h3 className="display d-m">Why your heart rate moves</h3>
      {HR_DISCLAIMER.map((t, i) => <div key={i} className="row gap-12" style={{ alignItems: 'flex-start' }}><Icon n={i === 4 ? 'warn' : 'info'} s={16} /><span className="small" style={{ lineHeight: 1.5 }}>{t}</span></div>)}
    </div>
  )
}
