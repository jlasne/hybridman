import { useEffect, useState } from 'react'
import { Icon, Ring, Sheet, Stepper, Why, haptic, useNow, Gloss } from '../ui/kit'
import { HrSetupForm, HrWhy } from '../ui/HrZones'
import { ZONE_INFO, zoneOf, zoneText, zones } from '../engine/hr'
import { fmtClock, fmtPace, iso, todayLocal } from '../engine/dates'
import { CoachNotes } from '../ui/CoachNotes'
import type { PlannedSession, RunLog } from '../engine/types'
import { useStore } from '../store'
import { Summary } from './Summary'
import { useBack } from '../back'
import { completesWeek } from '../engine/plan'

export default function RunSession({ session, onClose }: { session: PlannedSession; onClose: () => void }) {
  const { s, d } = useStore()
  const p = s.profile!
  const run = session.run!
  const hasZones = !!zones(p.hr)
  const [sheet, setSheet] = useState<null | 'zones' | 'why' | 'leave'>(null)
  const [hr, setHr] = useState<number | null>(null)
  const now = useNow(250)
  const [mode, setMode] = useState<'brief' | 'live' | 'log'>('brief')
  const [idx, setIdx] = useState(0)
  const [stepStart, setStepStart] = useState(0)
  const [startAt, setStartAt] = useState(0)
  const [paused, setPaused] = useState<number | null>(null)
  const [pausedTotal, setPausedTotal] = useState(0)
  const [dist, setDist] = useState<number | null>(run.distanceKm)
  const [mins, setMins] = useState<number | null>(run.totalMin)
  const [rpe, setRpe] = useState<number>(run.type === 'intervals' ? 8 : 5)
  const [done, setDone] = useState<RunLog | null>(null)

  const t = paused ?? now
  const elapsed = startAt ? (t - startAt - pausedTotal) / 1000 : 0
  const step = run.steps[idx]
  const stepEl = startAt ? (t - stepStart - (paused ? 0 : 0)) / 1000 : 0
  const stepTarget = step?.durationSec ?? (step?.distanceM && step.pace ? (step.distanceM / 1000) * step.pace : null)
  const stepLeft = stepTarget != null ? stepTarget - stepEl : null

  useEffect(() => {
    if (mode !== 'live' || paused || !step?.durationSec) return
    if (stepLeft != null && stepLeft <= 0) next()
  }) // eslint-disable-line

  const next = () => {
    haptic.win()
    if (idx >= run.steps.length - 1) { setMins(Math.max(1, Math.round(elapsed / 60))); setMode('log'); return }
    setIdx(idx + 1); setStepStart(Date.now())
  }
  const begin = () => { haptic.hit(); const n = Date.now(); setStartAt(n); setStepStart(n); setMode('live') }
  const togglePause = () => {
    haptic.tap()
    if (paused) { const gap = Date.now() - paused; setPausedTotal(pausedTotal + gap); setStepStart(stepStart + gap); setPaused(null) } else setPaused(Date.now())
  }
  const save = () => {
    const log: RunLog = { type: 'run', key: session.key, week: session.week, sessionId: session.id, date: iso(todayLocal()), durationSec: Math.round((mins ?? run.totalMin) * 60), distanceKm: dist ?? run.distanceKm, rpe, ...(hr ? { avgHr: hr } : {}), ...(session.readiness ? { readiness: session.readiness } : {}), ...(run.walk != null ? { stage: run.walk } : {}) }
    d({ t: 'log', log }); if (completesWeek(s.profile!, s.logs, session)) haptic.big(); else haptic.win(); setDone(log)
  }

  // Close and Android Back: a started run asks before it is lost. Brief: close. Summary: same as Done.
  const leave = () => (done || mode === 'brief' ? onClose() : setSheet('leave'))
  useBack(true, leave)
  const logNow = () => { haptic.hit(); setSheet(null); setMins(Math.max(1, Math.round(elapsed / 60))); setMode('log') }

  if (done) return <Summary log={done} session={session} prs={[]} onClose={onClose} />

  return (
    <div className="player">
      <div className="player-top">
        <button className="icon-btn" onClick={() => { haptic.tap(); leave() }} aria-label="Close"><Icon n="close" s={18} /></button>
        <div className="grow stack gap-4">
          <span className="display d-s">{session.title}</span>
          <div className="progress-line"><i style={{ width: `${(mode === 'log' ? 1 : idx / run.steps.length) * 100}%`, background: 'linear-gradient(90deg, var(--cyan), var(--blue))' }} /></div>
        </div>
        {mode === 'live' && <span className="num" style={{ fontSize: 18 }}>{fmtClock(elapsed)}</span>}
      </div>

      <div className="player-body stack gap-16">
        {mode === 'brief' && (
          <div className="stack gap-16 stagger">
            <div className="card hero-card has-media" style={{ minHeight: 220 }}>
              <div className="hero-media"><img src="/media/run.jpg" alt="" /></div>
              <span className="eyebrow">{run.walk != null ? `Run-walk · stage ${run.walk + 1}` : session.deload ? 'Deload week' : `${run.distanceKm} km planned`}</span>
              <h2 className="display d-xl mt-8">{run.summary}</h2>
              <p className="muted mt-8">{ZONE_INFO[run.zone].name} in zone {run.zone}</p>
            </div>
            {session.adjustNote && <Why tone="lime" icon="spark">{session.adjustNote}</Why>}
            <CoachNotes notes={session.notes} />
            <div className="goal-card">
              <span className="eyebrow">Coach’s goal</span>
              <p style={{ lineHeight: 1.5 }}><Gloss text={run.goal} /></p>
            </div>
            <div className="target-grid">
              <Target lead={run.lead === 'hr'} label="Heart rate" val={hasZones ? `Zone ${run.zone}` : `Zone ${run.zone}`}
                sub={hasZones ? zoneText(p.hr, run.zone) : 'Set your zones'} onClick={() => { haptic.tap(); setSheet('zones') }} />
              <Target lead={run.lead === 'pace'} label={run.type === 'intervals' ? 'Rep pace' : 'Pace guide'}
                val={run.steps.find((x) => x.kind === 'run')?.pace ? `${fmtPace(run.steps.find((x) => x.kind === 'run')!.pace!)}` : 'By feel'} sub={run.lead === 'pace' ? 'per km, every rep' : 'per km, changes with the day'} />
              <Target label={run.type === 'intervals' ? 'Distance' : 'Time'} val={run.type === 'intervals' ? `${run.distanceKm} km` : `${run.totalMin} min`} sub={run.type === 'intervals' ? `about ${run.totalMin} min` : `about ${run.distanceKm} km`} />
            </div>
            {!hasZones && (
              <button className="card tight row gap-12" style={{ textAlign: 'left', color: 'inherit' }} onClick={() => { haptic.tap(); setSheet('zones') }}>
                <Icon n="heart" s={20} />
                <span className="grow small"><b>Set your heart-rate zones.</b> <span className="muted">30 seconds. Until then, use the talk test: {ZONE_INFO[run.zone].feel.toLowerCase()}.</span></span>
                <Icon n="chevron" s={16} />
              </button>
            )}
            <Why>{run.paceWhy}</Why>
            <button className="link small" style={{ alignSelf: 'flex-start' }} onClick={() => { haptic.tap(); setSheet('why') }}>Why your heart rate moves from day to day</button>
            <Why tone="lime" icon="calendar">{session.why}</Why>
            <div className="stack gap-8">
              <span className="display d-s">Steps</span>
              <ul className="step-list">
                {run.steps.map((st, k) => (
                  <li key={k}><span className={`step-bar ${st.kind}`} /><div className="grow stack"><span style={{ fontWeight: 700 }}>{st.label}</span><span className="small muted">{st.zone ? `Zone ${st.zone} · ` : ''}{st.effort}</span></div>
                    <span className="num small">{st.distanceM ? `${st.distanceM} m` : fmtClock(st.durationSec ?? 0)}{st.pace ? <span className="dim"> · {fmtPace(st.pace)}</span> : null}</span></li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {mode === 'live' && step && (
          <div className="stack gap-24" style={{ alignItems: 'center', paddingTop: 10 }}>
            <span className={`chip ${step.kind === 'run' ? 'cyan' : step.kind === 'recover' ? '' : 'blue'}`}>{step.label}</span>
            <Ring pct={stepTarget ? Math.min(1, stepEl / stepTarget) : 0} size={250} stroke={10} color={step.kind === 'run' ? 'var(--cyan)' : step.kind === 'recover' ? 'var(--faint)' : 'var(--blue)'}>
              <div className="stack" style={{ alignItems: 'center' }}>
                <span className="run-clock" style={{ fontSize: 64 }}>{stepLeft != null ? fmtClock(Math.max(0, stepLeft)) : fmtClock(stepEl)}</span>
                <span className="small muted">{step.distanceM ? `${step.distanceM} m · target time` : step.durationSec ? 'left' : 'elapsed'}</span>
              </div>
            </Ring>
            <div className="stack center gap-8" style={{ alignItems: 'center' }}>
              {(run.lead === 'hr' && step.kind === 'run') || !step.pace ? (
                <>
                  {step.zone && <span className={`zone-pill z${step.zone}`}><Icon n="heart" s={14} /> Zone {step.zone} · {zoneText(p.hr, step.zone)}</span>}
                  <span className="muted small">{step.pace ? `Pace guide ${fmtPace(step.pace)} /km · ` : ''}{step.effort}</span>
                </>
              ) : (
                <>
                  <span className="display d-m">{fmtPace(step.pace)} /km</span>
                  {step.zone && <span className={`zone-pill z${step.zone}`}><Icon n="heart" s={14} /> Zone {step.zone} · {zoneText(p.hr, step.zone)}</span>}
                  <span className="muted small">{step.effort}</span>
                </>
              )}
            </div>
            {run.steps[idx + 1] && <p className="small dim">Next: {run.steps[idx + 1].label}{run.steps[idx + 1].distanceM ? ` · ${run.steps[idx + 1].distanceM} m` : run.steps[idx + 1].durationSec ? ` · ${fmtClock(run.steps[idx + 1].durationSec!)}` : ''}</p>}
          </div>
        )}

        {mode === 'log' && (
          <div className="stack gap-16 stagger">
            <h2 className="display d-l">Log your run</h2>
            <p className="muted small">Ran with your watch? Enter its distance, time and average heart rate.</p>
            <div className="card stack gap-12">
              <div className="row between"><span className="muted">Distance (km)</span><div style={{ width: 160 }}><Stepper value={dist} step={0.1} decimals={1} onChange={setDist} /></div></div>
              <div className="row between"><span className="muted">Time (min)</span><div style={{ width: 160 }}><Stepper value={mins} step={1} onChange={setMins} /></div></div>
              {dist && mins ? <div className="row between"><span className="muted">Average pace</span><span className="num lime">{fmtPace((mins * 60) / dist)} /km</span></div> : null}
              <div className="row between"><span className="muted">Avg heart rate <span className="tiny dim">optional</span></span><div style={{ width: 160 }}><Stepper value={hr} step={1} placeholder="bpm" onChange={setHr} /></div></div>
              {hr && hasZones ? (() => { const z = zoneOf(p.hr, hr)!; const ok = run.lead === 'hr' ? z <= run.zone : true
                return <div className="row between"><span className="muted">Zone</span><span className={`zone-pill z${z}`}>Zone {z}{run.lead === 'hr' ? (ok ? ' · on target' : ` · above zone ${run.zone}`) : ''}</span></div> })() : null}
            </div>
            {hr && hasZones && run.lead === 'hr' && zoneOf(p.hr, hr)! > run.zone && <Why tone="warn" icon="warn">Above zone {run.zone} on average. Next time, start slower and walk the hills: the pace will come down by itself as your base grows.</Why>}
            <div className="stack gap-8">
              <span className="small">How did it feel?</span>
              <div className="rpe-row">
                {[[3, 'Very easy'], [5, 'Easy'], [7, 'Steady'], [8, 'Hard'], [10, 'All out']].map(([v, l]) => (
                  <button key={v} className={`rpe ${rpe === v ? 'on' : ''}`} onClick={() => { haptic.pick(); setRpe(v as number) }}>{v}<small>{l}</small></button>
                ))}
              </div>
              {run.type !== 'intervals' && rpe >= 7 && <Why tone="warn" icon="warn">Easy runs should feel easy. If this was hard, slow down next time: the easy pace protects your next lift.</Why>}
            </div>
          </div>
        )}
      </div>

      <div className="player-foot stack gap-8">
        {mode === 'brief' && <>
          <button className="btn lime" onClick={begin}><Icon n="play" s={16} /> Start guided run</button>
          <button className="btn ghost" onClick={() => { haptic.tap(); setMode('log') }}>I ran with my watch · log it</button>
        </>}
        {mode === 'live' && <div className="row gap-8">
          <button className="btn" style={{ width: 64, flex: 'none' }} onClick={togglePause} aria-label="Pause">{paused ? <Icon n="play" s={18} /> : <Icon n="pause" s={18} />}</button>
          <button className="btn primary grow" onClick={next}>{step?.distanceM ? 'Rep done' : idx >= run.steps.length - 1 ? 'Finish' : 'Next step'} <Icon n="skip" s={16} /></button>
        </div>}
        {mode === 'log' && <button className="btn lime" onClick={save}>Save run</button>}
      </div>
      <Sheet open={sheet === 'zones'} onClose={() => setSheet(null)}><HrSetupForm value={p.hr} onSave={(h) => { d({ t: 'patch', p: { hr: h } }); setSheet(null) }} /></Sheet>
      <Sheet open={sheet === 'why'} onClose={() => setSheet(null)}><HrWhy /></Sheet>
      <Sheet open={sheet === 'leave'} onClose={() => setSheet(null)}>
        <div className="stack gap-12">
          <h3 className="display d-m">Leave this run?</h3>
          <p className="muted small">{mode === 'live' ? `${fmtClock(elapsed)} done so far. Log it and your next runs adapt to it.` : 'Save it and your next runs adapt to it.'}</p>
          <button className="btn lime" onClick={mode === 'live' ? logNow : () => { setSheet(null); save() }}>{mode === 'live' ? 'Log this run' : 'Save run'}</button>
          <button className="btn ghost" style={{ color: 'var(--red)' }} onClick={() => { haptic.tap(); onClose() }}>Discard run</button>
        </div>
      </Sheet>
    </div>
  )
}

function Target({ label, val, sub, lead, onClick }: { label: string; val: string; sub: string; lead?: boolean; onClick?: () => void }) {
  return (
    <button className={`target ${lead ? 'lead' : ''}`} onClick={onClick} style={{ textAlign: 'left', color: 'inherit' }}>
      {lead && <span className="lead-tag">Lead</span>}
      <span className="tiny dim">{label}</span>
      <span className="val">{val}</span>
      <span className="sub">{sub}</span>
    </button>
  )
}
