import { useRef, useState } from 'react'
import { Icon, Sheet, haptic } from '../ui/kit'
import { SETUP_LABEL, type EquipmentSetup } from '../data/exercises'
import { DAY_SHORT, fmtClock, fmtPace } from '../engine/dates'
import type { AppState, Experience, Mode, Priority, Profile as P, RaceKind } from '../engine/types'
import { RACE_LABEL, walkStage, WALK_STAGES } from '../engine/coach'
import { isDeload, program } from '../engine/plan'
import { addDays, iso, todayLocal } from '../engine/dates'
import { buildDemo, currentWeek, devMode, useStore } from '../store'
import { HowItWorks } from './Plan'
import { HrSetupForm, ZoneTable } from '../ui/HrZones'
import { METHOD_LABEL, hrMethod } from '../engine/hr'
import { DEFAULT_REMINDERS, askReminderPermission, daysSince, native, readBackup, saveBackup } from '../native'
import { GLOSSARY } from '../data/glossary'
import { fmtDate, parseIso } from '../engine/dates'

export const COACH_URL = 'https://www.physiquebydiogo.com/?apply=1#coach'

// The app version, read from package.json at build time: Vite inlines the "version" field.
// The glob form keeps TypeScript out of JSON imports. Bump "version" in package.json for each release.
const APP_VERSION = Object.values(import.meta.glob<string>('../../package.json', { eager: true, import: 'version' }))[0] ?? ''

const EXP_LABEL: Record<Experience, string> = { beginner: 'New', intermediate: 'Regular', advanced: 'Advanced' }

export default function Profile() {
  const { s, d } = useStore()
  const p = s.profile!
  const w = currentWeek(p)
  const [sheet, setSheet] = useState<null | 'rules' | 'reset' | 'demo' | 'hr' | 'glossary' | 'restore'>(null)
  const [remMsg, setRemMsg] = useState<string | null>(null)
  const [restoreErr, setRestoreErr] = useState<string | null>(null)
  const [restore, setRestore] = useState<AppState | null>(null)
  const [dayWarn, setDayWarn] = useState(false)
  const [set5k, setSet5k] = useState(false) // "I know it" tapped: the slider shows, nothing saved until it moves
  const fileRef = useRef<HTMLInputElement>(null)
  const rem = s.reminders ?? DEFAULT_REMINDERS
  const setRem = async (x: Partial<typeof rem>) => {
    haptic.pick()
    if (x.on && !(await askReminderPermission())) { setRemMsg('Notifications are off for Hybridman. Turn them on in your phone settings, then try again.'); return }
    setRemMsg(null); d({ t: 'set', patch: { reminders: { ...rem, ...x } } })
  }
  const backupAge = daysSince(s.lastBackup)
  const dev = devMode()

  // Changing the week shape clears this week's adjustments
  const patch = (x: Partial<P>) => { haptic.pick(); d({ t: 'patch', p: x }); d({ t: 'week', w, ov: { assign: {}, note: '', seen: true } }) }
  const toggleDay = (k: number) => {
    const days = p.days.includes(k) ? p.days.filter((x) => x !== k) : [...p.days, k]
    if (days.length < 2 || days.length > 6) { haptic.warn(); setDayWarn(true); return }
    setDayWarn(false); patch({ days: days.sort() })
  }
  // The program in one line, from the same source as Today and Plan. A build week of this block, without a race
  // or an early deload, so the line describes the choice above it, not this week's event.
  const programLine = (x: Partial<P>) => program({ ...p, ...x, race: null, deloads: [] }, isDeload(w) ? w - 1 : w, s.logs).line
  const prio = p.priority ?? 'balanced'

  return (
    <div className="screen">
      <div className="stack gap-16 stagger">
        <div className="card glow row gap-12">
          <div className="me-btn" style={{ width: 52, height: 52 }}><Icon n="profile" s={24} /></div>
          <div className="stack grow">
            <span className="display d-m">{p.name || 'Hybridman'}</span>
            <span className="small muted">{p.mode === 'hybrid' ? 'Strength + running' : 'Strength only'} · {p.days.length} days · {SETUP_LABEL[p.setup]}</span>
          </div>
        </div>

        <Section t="Your coach">
          <div className="coach-card">
            <img src="/media/diogo-coach.jpg" alt="Diogo" />
            <div className="stack gap-8" style={{ padding: 16 }}>
              <span className="display d-s">Diogo · PHYSIQUE by Diogo</span>
              <span className="small muted">Your plan follows Diogo’s coaching method: how loads rise, when to deload, how lifting and running share your week. Every rule explains itself in your sessions.</span>
              <a className="btn" href={COACH_URL} target="_blank" rel="noopener noreferrer" onClick={() => haptic.tap()}>Train 1-to-1 with Diogo</a>
            </div>
          </div>
        </Section>

        <Section t="Training">
          <div className="stack gap-12" style={{ padding: 16 }}>
            <span className="small muted">What you train</span>
            <div className="seg">
              {(['strength', 'hybrid'] as Mode[]).map((m) => <button key={m} className={p.mode === m ? 'on' : ''} onClick={() => patch({ mode: m })}>{m === 'strength' ? 'Strength only' : 'Strength + running'}</button>)}
            </div>
            <span className="small muted mt-8">Training days</span>
            <div className="days">
              {DAY_SHORT.map((dn, k) => <button key={k} className={`day-btn ${p.days.includes(k) ? 'on' : ''}`} style={{ height: 44 }} onClick={() => toggleDay(k)}>{dn.slice(0, 2)}</button>)}
            </div>
            {dayWarn && <span className="small" role="status">Pick 2 to 6 days.</span>}
            <span className="small muted mt-8">Lifting experience</span>
            <div className="seg">
              {(['beginner', 'intermediate', 'advanced'] as Experience[]).map((x) => <button key={x} className={p.experience === x ? 'on' : ''} onClick={() => patch({ experience: x, ...(p.signup ? { signup: { ...p.signup, experienceFrom: 'profile' as const } } : {}) })}>{EXP_LABEL[x]}</button>)}
            </div>
            {p.mode === 'strength' && <span className="small muted">{programLine({})}</span>}
            <span className="small muted mt-8">Equipment</span>
            <div className="seg">
              {(['gym', 'home', 'dumbbells'] as EquipmentSetup[]).map((x) => <button key={x} className={p.setup === x ? 'on' : ''} onClick={() => patch({ setup: x })}>{SETUP_LABEL[x]}</button>)}
            </div>
            {p.mode === 'hybrid' && (
              <>
                <div className="row between mt-8">
                  <span className="small muted">Recent 5 km time</span>
                  {p.fiveK != null
                    ? <button className="chip" onClick={() => { haptic.pick(); setSet5k(false); d({ t: 'patch', p: { fiveK: null } }) }}>I don’t know it</button>
                    : !set5k && <button className="chip" onClick={() => { haptic.pick(); setSet5k(true) }}>I know it</button>}
                </div>
                {p.fiveK != null || set5k ? (
                  <>
                    <div className="row between">
                      <span className="num n-s">{p.fiveK != null ? fmtClock(p.fiveK) : 'Slide to set'}</span>
                      {p.fiveK != null && <span className="small muted">{fmtPace(p.fiveK / 5)} /km</span>}
                    </div>
                    <input className="slider" type="range" min={900} max={2700} step={15} value={p.fiveK ?? 1650} aria-label="5 km time" aria-valuetext={p.fiveK != null ? fmtClock(p.fiveK) : 'Not set'} style={{ ['--p' as string]: ((p.fiveK ?? 1650) - 900) / 1800 }} onChange={(e) => d({ t: 'patch', p: { fiveK: +e.target.value } })} />
                  </>
                ) : <span className="small muted">Your runs go by feel. Add a recent time to get your paces in min per km.</span>}
              </>
            )}
          </div>
        </Section>

        {p.mode === 'hybrid' && (
          <Section t="Goal">
            <div className="stack gap-12" style={{ padding: 16 }}>
              <span className="small muted">What matters most right now</span>
              <div className="seg">
                {(['strength', 'balanced', 'run'] as Priority[]).map((x) => <button key={x} className={prio === x ? 'on' : ''} onClick={() => patch({ priority: x })}>{x === 'strength' ? 'Strength' : x === 'balanced' ? 'Balanced' : 'Running'}</button>)}
              </div>
              <span className="small muted">{programLine({ priority: prio })}</span>
              <div className="row between mt-8">
                <span className="small muted">Target race</span>
                {p.race ? <button className="chip" onClick={() => patch({ race: null })}>Remove</button> : <button className="chip cyan" onClick={() => patch({ race: { kind: '10k', date: iso(addDays(todayLocal(), 70)) } })}>Add a race</button>}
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
            <button className="li" onClick={() => { haptic.tap(); setSheet('hr') }}>
              <Icon n="heart" s={18} />
              <div className="grow stack"><span style={{ fontWeight: 700 }}>Heart-rate zones</span><span className="small muted">{hrMethod(p.hr) ? METHOD_LABEL[hrMethod(p.hr)!].name : 'Not set: easy runs use the talk test'}</span></div>
              <span className={`chip ${hrMethod(p.hr) === 'lthr' ? 'on' : hrMethod(p.hr) === 'reserve' ? 'cyan' : ''}`}>{hrMethod(p.hr) ? METHOD_LABEL[hrMethod(p.hr)!].accuracy.split(',')[0] : 'Set up'}</span>
            </button>
            {hrMethod(p.hr) && <div style={{ padding: '4px 12px 12px' }}><ZoneTable hr={p.hr} highlight={2} /></div>}
          </Section>
        )}

        {/* Reminders are local notifications: the phone app only. The web build has no way to send them. */}
        {native && (
          <Section t="Reminders">
            <button className="li" onClick={() => setRem({ on: !rem.on })}>
              <Icon n="calendar" s={18} />
              <div className="grow stack"><span style={{ fontWeight: 700 }}>Training-day reminder</span><span className="small muted">One notification on the morning of each session.</span></div>
              <span className={`toggle ${rem.on ? 'on' : ''}`} />
            </button>
            {rem.on && (
              <>
                <div className="li">
                  <Icon n="clock" s={18} />
                  <span className="grow" style={{ fontWeight: 700 }}>Time</span>
                  <div className="row gap-8">
                    <button className="icon-btn" style={{ width: 44, height: 44 }} aria-label="1 hour earlier" onClick={() => setRem({ hour: (rem.hour + 23) % 24 })}><Icon n="minus" s={14} /></button>
                    <span className="num" style={{ width: 54, textAlign: 'center' }}>{String(rem.hour).padStart(2, '0')}:{String(rem.minute).padStart(2, '0')}</span>
                    <button className="icon-btn" style={{ width: 44, height: 44 }} aria-label="1 hour later" onClick={() => setRem({ hour: (rem.hour + 1) % 24 })}><Icon n="plus" s={14} /></button>
                  </div>
                </div>
                <button className="li" onClick={() => setRem({ weekly: !rem.weekly })}>
                  <Icon n="plan" s={18} />
                  <div className="grow stack"><span style={{ fontWeight: 700 }}>Sunday evening preview</span><span className="small muted">Your sessions for the week ahead, at 19:00.</span></div>
                  <span className={`toggle ${rem.weekly ? 'on' : ''}`} />
                </button>
              </>
            )}
            {remMsg && <p className="small" role="status" style={{ padding: '4px 0 12px' }}>{remMsg}</p>}
          </Section>
        )}

        <Section t="Your data">
          <div className="stack gap-8" style={{ padding: 16 }}>
            <span className="small muted">Your plan and history are saved on this phone only. Save a backup file to keep them if you change or reset your phone.</span>
            <span className="small">{s.lastBackup ? `Last backup: ${fmtDate(parseIso(s.lastBackup))}${backupAge && backupAge > 30 ? `, ${backupAge} days ago` : ''}.` : 'No backup yet.'}</span>
          </div>
          <button className="li" onClick={async () => { haptic.tap(); if (await saveBackup(s)) { haptic.win(); d({ t: 'set', patch: { lastBackup: iso(todayLocal()) } }) } }}><Icon n="download" s={18} /><span className="grow" style={{ fontWeight: 700 }}>Save a backup</span><Icon n="chevron" s={16} /></button>
          <button className="li" onClick={() => { haptic.tap(); fileRef.current?.click() }}><Icon n="upload" s={18} /><span className="grow" style={{ fontWeight: 700 }}>Restore from a backup</span><Icon n="chevron" s={16} /></button>
          <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ''
            if (!f) return
            const r = await readBackup(f)
            if (r.error) { setRestoreErr(r.error); setRestore(null) } else { setRestoreErr(null); setRestore(r.state!) }
            setSheet('restore')
          }} />
        </Section>

        <Section t="About">
          <button className="li" onClick={() => { haptic.tap(); setSheet('rules') }}><Icon n="info" s={18} /><span className="grow" style={{ fontWeight: 700 }}>How your plan works</span><Icon n="chevron" s={16} /></button>
          <button className="li" onClick={() => { haptic.tap(); setSheet('glossary') }}><Icon n="library" s={18} /><span className="grow" style={{ fontWeight: 700 }}>Glossary</span><Icon n="chevron" s={16} /></button>
          {dev && <button className="li" onClick={() => { haptic.tap(); setSheet('demo') }}><Icon n="spark" s={18} /><span className="grow" style={{ fontWeight: 700 }}>Load 3 weeks of demo training</span><span className="chip">Dev</span></button>}
          <button className="li" onClick={() => { haptic.tap(); setSheet('reset') }}><Icon n="close" s={18} /><span className="grow" style={{ fontWeight: 700, color: 'var(--red)' }}>Start over</span></button>
        </Section>
        <p className="center tiny dim"><span style={{ whiteSpace: 'nowrap' }}>Hybridman: Muscles &amp; Miles</span> · <span style={{ whiteSpace: 'nowrap' }}>Method PHYSIQUE by Diogo</span>{APP_VERSION && APP_VERSION !== '0.0.0' ? <><br />v{APP_VERSION}</> : null}</p>
      </div>

      <Sheet open={sheet === 'hr'} onClose={() => setSheet(null)}><HrSetupForm value={p.hr} onSave={(h) => { d({ t: 'patch', p: { hr: h } }); setSheet(null) }} /></Sheet>
      <Sheet open={sheet === 'rules'} onClose={() => setSheet(null)}><HowItWorks /></Sheet>
      <Sheet open={sheet === 'glossary'} onClose={() => setSheet(null)}>
        <div className="stack gap-12">
          <span className="eyebrow">Glossary</span>
          <h3 className="display d-m">Words in your plan</h3>
          <div className="stack gap-12" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
            {GLOSSARY.map((t) => <div key={t.k} className="stack gap-4"><span style={{ fontWeight: 700 }}>{t.word}</span><span className="small muted">{t.def}</span></div>)}
          </div>
        </div>
      </Sheet>
      <Sheet open={sheet === 'restore'} onClose={() => { setSheet(null); setRestore(null) }}>
        <div className="stack gap-12">
          <span className="eyebrow">Restore</span>
          {restore ? (
            <>
              <h3 className="display d-m">Replace your data?</h3>
              <p className="small muted">This backup holds {restore.logs.length} logged session{restore.logs.length > 1 ? 's' : ''}{restore.profile?.name ? ` for ${restore.profile.name}` : ''}. It replaces everything on this phone.</p>
              <button className="btn lime" onClick={() => { d({ t: 'replace', s: restore }); haptic.win(); setSheet(null); setRestore(null) }}>Restore this backup</button>
            </>
          ) : <p className="small">{restoreErr}</p>}
        </div>
      </Sheet>
      {dev && (
        <Sheet open={sheet === 'demo'} onClose={() => setSheet(null)}>
          <div className="stack gap-12">
            <span className="eyebrow">Dev mode</span>
            <h3 className="display d-m">Load demo training?</h3>
            <p className="small muted">Replaces your history with 3 weeks of sample sessions, built by the real engine. There is no undo: save a backup first to keep your own.</p>
            <button className="btn lime" onClick={() => { d({ t: 'replace', s: buildDemo(p) }); haptic.win(); setSheet(null) }}>Load demo</button>
          </div>
        </Sheet>
      )}
      <Sheet open={sheet === 'reset'} onClose={() => setSheet(null)}>
        <div className="stack gap-12">
          <h3 className="display d-m">Start over?</h3>
          <p className="small muted">Deletes your plan and every logged session on this phone.</p>
          <button className="btn" style={{ color: 'var(--red)' }} onClick={() => { haptic.tap(); d({ t: 'reset' }); setSheet(null) }}>Delete everything</button>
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
