import { useState } from 'react'
import { Icon, Mark, Sheet, haptic } from '../ui/kit'
import { SETUP_LABEL, type EquipmentSetup } from '../data/exercises'
import { DAY_SHORT, fmtClock, fmtPace } from '../engine/dates'
import type { AppState, Experience, Mode, Priority, Profile as P, RaceKind } from '../engine/types'
import { RACE_LABEL, walkStage, WALK_STAGES } from '../engine/coach'
import { addDays, iso, todayLocal } from '../engine/dates'
import { buildDemo, currentWeek, useStore } from '../store'
import { HowItWorks } from './Plan'
import { HrSetupForm, ZoneTable } from '../ui/HrZones'
import { METHOD_LABEL, hrMethod } from '../engine/hr'

export default function Profile() {
  const { s, d } = useStore()
  const p = s.profile!
  const w = currentWeek(p)
  const [sheet, setSheet] = useState<null | 'rules' | 'connect' | 'reset' | 'demo' | 'hr'>(null)
  const [connectKey, setConnectKey] = useState<keyof AppState['connections']>('garmin')

  // Changing the week shape clears this week's adjustments
  const patch = (x: Partial<P>) => { haptic.tap(); d({ t: 'patch', p: x }); d({ t: 'week', w, ov: { assign: {}, note: '', seen: true } }) }

  const CONN: [keyof AppState['connections'], string, string][] = [
    ['health', 'Health Connect', 'Workouts and heart rate on Android'],
    ['garmin', 'Garmin', 'Runs import, sessions to your watch'],
    ['strava', 'Strava', 'Runs import, sessions shared'],
  ]

  return (
    <div className="screen">
      <div className="top"><span className="display d-l">Profile</span></div>
      <div className="stack gap-16 stagger">
        <div className="card glow row gap-12">
          <Mark s={46} />
          <div className="stack grow">
            <span className="display d-m">{p.name || 'Hybridman'}</span>
            <span className="small muted">{p.mode === 'hybrid' ? 'Strength + running' : 'Strength only'} · {p.days.length} days · {SETUP_LABEL[p.setup]}</span>
          </div>
        </div>

        <Section t="Training">
          <div className="stack gap-12" style={{ padding: 16 }}>
            <span className="small muted">What you train</span>
            <div className="seg">
              {(['strength', 'hybrid'] as Mode[]).map((m) => <button key={m} className={p.mode === m ? 'on' : ''} onClick={() => patch({ mode: m, fiveK: m === 'hybrid' ? p.fiveK ?? 1650 : p.fiveK })}>{m === 'strength' ? 'Strength only' : 'Strength + run'}</button>)}
            </div>
            <span className="small muted mt-8">Training days</span>
            <div className="days">
              {DAY_SHORT.map((dn, k) => <button key={k} className={`day-btn ${p.days.includes(k) ? 'on' : ''}`} style={{ height: 44 }} onClick={() => {
                const days = p.days.includes(k) ? p.days.filter((x) => x !== k) : [...p.days, k]
                if (days.length >= 2 && days.length <= 6) patch({ days: days.sort() })
              }}>{dn.slice(0, 2)}</button>)}
            </div>
            <span className="small muted mt-8">Lifting experience</span>
            <div className="seg">
              {(['beginner', 'intermediate', 'advanced'] as Experience[]).map((x) => <button key={x} className={p.experience === x ? 'on' : ''} onClick={() => patch({ experience: x })}>{x === 'beginner' ? '< 1 yr' : x === 'intermediate' ? '1–3 yrs' : '3+ yrs'}</button>)}
            </div>
            <span className="small muted mt-8">Equipment</span>
            <div className="seg">
              {(['gym', 'home', 'dumbbells'] as EquipmentSetup[]).map((x) => <button key={x} className={p.setup === x ? 'on' : ''} onClick={() => patch({ setup: x })}>{SETUP_LABEL[x]}</button>)}
            </div>
            {p.mode === 'hybrid' && (
              <>
                <div className="row between mt-8"><span className="small muted">5 km time</span><span className="num">{p.fiveK ? `${fmtClock(p.fiveK)} · ${fmtPace(p.fiveK / 5)}/km` : 'By feel'}</span></div>
                <input className="slider" type="range" min={900} max={2700} step={15} value={p.fiveK ?? 1650} onChange={(e) => d({ t: 'patch', p: { fiveK: +e.target.value } })} />
              </>
            )}
          </div>
        </Section>

        {p.mode === 'hybrid' && (
          <Section t="Goal">
            <div className="stack gap-12" style={{ padding: 16 }}>
              <span className="small muted">What matters most right now</span>
              <div className="seg">
                {(['strength', 'balanced', 'run'] as Priority[]).map((x) => <button key={x} className={(p.priority ?? 'balanced') === x ? 'on' : ''} onClick={() => patch({ priority: x })}>{x === 'strength' ? 'Strength' : x === 'balanced' ? 'Balanced' : 'Running'}</button>)}
              </div>
              <span className="small dim">{(p.priority ?? 'balanced') === 'strength' ? 'Runs stay short and easy, legs recover for heavy lifting.' : (p.priority ?? 'balanced') === 'run' ? 'More running, lifting at maintenance: about a third less volume keeps your strength.' : 'Lifting and running grow together, at a steady pace.'}</span>
              <div className="row between mt-8">
                <span className="small muted">Target race</span>
                {p.race ? <button className="chip" onClick={() => patch({ race: null })}>Remove</button> : <button className="chip on" onClick={() => patch({ race: { kind: '10k', date: iso(addDays(todayLocal(), 70)) } })}>Add a race</button>}
              </div>
              {p.race && (
                <>
                  <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
                    {(['5k', '10k', 'half', 'marathon', 'hyrox'] as RaceKind[]).map((k) => <button key={k} className={`chip ${p.race!.kind === k ? 'on' : ''}`} onClick={() => patch({ race: { ...p.race!, kind: k } })}>{RACE_LABEL[k]}</button>)}
                  </div>
                  <input className="text-input" type="date" value={p.race.date} min={iso(todayLocal())} onChange={(e) => e.target.value && patch({ race: { ...p.race!, date: e.target.value } })} />
                  <span className="small dim">8 weeks out: race block. Last 2 weeks: taper. No heavy legs 3 days before.</span>
                </>
              )}
              <div className="row between mt-8">
                <span className="small muted">Run 30 min non-stop</span>
                <div className="seg" style={{ width: 170 }}>
                  <button className={p.runBase !== false ? 'on' : ''} onClick={() => patch({ runBase: true })}>Yes</button>
                  <button className={p.runBase === false ? 'on' : ''} onClick={() => patch({ runBase: false })}>Not yet</button>
                </div>
              </div>
              {p.runBase === false && <span className="small dim">{walkStage(p, s.logs) == null ? 'Run-walk complete: you now run continuously.' : `Run-walk stage ${walkStage(p, s.logs)! + 1} of ${WALK_STAGES.length}.`}</span>}
            </div>
          </Section>
        )}

        {p.mode === 'hybrid' && (
          <Section t="Heart rate">
            <button className="li" onClick={() => setSheet('hr')}>
              <Icon n="heart" s={18} />
              <div className="grow stack"><span style={{ fontWeight: 700 }}>Heart-rate zones</span><span className="small muted">{hrMethod(p.hr) ? METHOD_LABEL[hrMethod(p.hr)!].name : 'Not set: easy runs use the talk test'}</span></div>
              <span className={`chip ${hrMethod(p.hr) === 'lthr' ? 'on' : hrMethod(p.hr) === 'reserve' ? 'cyan' : ''}`}>{hrMethod(p.hr) ? METHOD_LABEL[hrMethod(p.hr)!].accuracy.split(',')[0] : 'Set up'}</span>
            </button>
            {hrMethod(p.hr) && <div style={{ padding: '4px 12px 12px' }}><ZoneTable hr={p.hr} highlight={2} /></div>}
          </Section>
        )}

        <Section t="Connections">
          {CONN.map(([k, name, sub]) => (
            <button key={k} className="li" onClick={() => { setConnectKey(k); setSheet('connect') }}>
              <Icon n="link" s={18} />
              <div className="grow stack"><span style={{ fontWeight: 700 }}>{name}</span><span className="small muted">{sub}</span></div>
              <span className={`chip ${s.connections[k] ? 'on' : ''}`}>{s.connections[k] ? 'On' : 'Beta'}</span>
            </button>
          ))}
        </Section>

        <Section t="About">
          <button className="li" onClick={() => setSheet('rules')}><Icon n="info" s={18} /><span className="grow" style={{ fontWeight: 700 }}>How your plan works</span><Icon n="chevron" s={16} /></button>
          <button className="li" onClick={() => setSheet('demo')}><Icon n="spark" s={18} /><span className="grow" style={{ fontWeight: 700 }}>Load 3 weeks of demo training</span><Icon n="chevron" s={16} /></button>
          <button className="li" onClick={() => setSheet('reset')}><Icon n="close" s={18} /><span className="grow" style={{ fontWeight: 700, color: 'var(--red)' }}>Start over</span></button>
        </Section>
        <p className="center tiny dim">Hybridman: Muscles &amp; Miles · V1 beta · Method PHYSIQUE by Diogo</p>
      </div>

      <Sheet open={sheet === 'hr'} onClose={() => setSheet(null)}><HrSetupForm value={p.hr} onSave={(h) => { d({ t: 'patch', p: { hr: h } }); setSheet(null) }} /></Sheet>
      <Sheet open={sheet === 'rules'} onClose={() => setSheet(null)}><HowItWorks /></Sheet>
      <Sheet open={sheet === 'connect'} onClose={() => setSheet(null)}>
        <div className="stack gap-12">
          <span className="eyebrow">Coming with the beta</span>
          <h3 className="display d-m">{CONN.find((c) => c[0] === connectKey)?.[1]}</h3>
          <p className="small muted">This link needs partner access that we are requesting now. Once live, runs import automatically and each workout counts once, even if it reaches us from two sources.</p>
          <button className="btn" onClick={() => { d({ t: 'connect', k: connectKey }); setSheet(null) }}>{s.connections[connectKey] ? 'Turn off' : 'Notify me when it’s live'}</button>
        </div>
      </Sheet>
      <Sheet open={sheet === 'demo'} onClose={() => setSheet(null)}>
        <div className="stack gap-12">
          <h3 className="display d-m">Load demo training?</h3>
          <p className="small muted">Replaces your history with 3 weeks of sample sessions, built by the real engine. Useful to see progress charts and load explanations right away.</p>
          <button className="btn lime" onClick={() => { d({ t: 'replace', s: buildDemo(p) }); haptic.win(); setSheet(null) }}>Load demo</button>
        </div>
      </Sheet>
      <Sheet open={sheet === 'reset'} onClose={() => setSheet(null)}>
        <div className="stack gap-12">
          <h3 className="display d-m">Start over?</h3>
          <p className="small muted">Deletes your plan and every logged session on this phone.</p>
          <button className="btn" style={{ color: 'var(--red)' }} onClick={() => { d({ t: 'reset' }); setSheet(null) }}>Delete everything</button>
        </div>
      </Sheet>
    </div>
  )
}

function Section({ t, children }: { t: string; children: React.ReactNode }) {
  return (
    <div className="stack gap-8">
      <span className="tiny dim" style={{ paddingLeft: 4 }}>{t}</span>
      <div className="list">{children}</div>
    </div>
  )
}
