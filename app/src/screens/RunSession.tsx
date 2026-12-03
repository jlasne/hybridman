import { useEffect, useState } from 'react'
import { Icon, Ring, Stepper, Why, haptic, useNow } from '../ui/kit'
import { fmtClock, fmtPace, iso, todayLocal } from '../engine/dates'
import { isDeload } from '../engine/plan'
import type { PlannedSession, RunLog } from '../engine/types'
import { useStore } from '../store'
import { Summary } from './Summary'

export default function RunSession({ session, onClose }: { session: PlannedSession; onClose: () => void }) {
  const { d } = useStore()
  const run = session.run!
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
    const log: RunLog = { type: 'run', key: session.key, week: session.week, sessionId: session.id, date: iso(todayLocal()), durationSec: Math.round((mins ?? run.totalMin) * 60), distanceKm: dist ?? run.distanceKm, rpe }
    d({ t: 'log', log }); haptic.win(); setDone(log)
  }

  if (done) return <Summary log={done} session={session} prs={[]} onClose={onClose} />

  return (
    <div className="player">
      <div className="player-top">
        <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon n="close" s={18} /></button>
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
              <span className="eyebrow">{isDeload(session.week) ? 'Deload week' : `${run.distanceKm} km planned`}</span>
              <h2 className="display d-xl mt-8">{run.summary}</h2>
              <p className="muted mt-8">About {run.totalMin} min</p>
            </div>
            <Why>{run.paceWhy}</Why>
            <Why tone="lime" icon="calendar">{session.why}</Why>
            <div className="stack gap-8">
              <span className="display d-s">Steps</span>
              <ul className="step-list">
                {run.steps.map((st, k) => (
                  <li key={k}><span className={`step-bar ${st.kind}`} /><div className="grow stack"><span style={{ fontWeight: 700 }}>{st.label}</span><span className="small muted">{st.effort}</span></div>
                    <span className="num small">{st.distanceM ? `${st.distanceM} m` : fmtClock(st.durationSec ?? 0)}{st.pace ? <span className="dim"> · {fmtPace(st.pace)}</span> : null}</span></li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {mode === 'live' && step && (
          <div className="stack gap-24" style={{ alignItems: 'center', paddingTop: 10 }}>
            <span className={`chip ${step.kind === 'run' ? 'cyan' : step.kind === 'recover' ? '' : 'lime-o'}`}>{step.label}</span>
            <Ring pct={stepTarget ? Math.min(1, stepEl / stepTarget) : 0} size={250} stroke={10} color={step.kind === 'run' ? 'var(--cyan)' : step.kind === 'recover' ? '#666' : 'var(--lime)'}>
              <div className="stack" style={{ alignItems: 'center' }}>
                <span className="run-clock" style={{ fontSize: 64 }}>{stepLeft != null ? fmtClock(Math.max(0, stepLeft)) : fmtClock(stepEl)}</span>
                <span className="small muted">{step.distanceM ? `${step.distanceM} m · target time` : step.durationSec ? 'left' : 'elapsed'}</span>
              </div>
            </Ring>
            <div className="stack center gap-4">
              <span className="display d-m">{step.pace ? `${fmtPace(step.pace)} /km` : 'By feel'}</span>
              <span className="muted small">{step.effort}</span>
            </div>
            {run.steps[idx + 1] && <p className="small dim">Next: {run.steps[idx + 1].label}{run.steps[idx + 1].distanceM ? ` · ${run.steps[idx + 1].distanceM} m` : run.steps[idx + 1].durationSec ? ` · ${fmtClock(run.steps[idx + 1].durationSec!)}` : ''}</p>}
          </div>
        )}

        {mode === 'log' && (
          <div className="stack gap-16 stagger">
            <h2 className="display d-l">Log your run</h2>
            <p className="muted small">Ran with your watch? Enter its numbers. Once Garmin or Strava is linked, this fills itself.</p>
            <div className="card stack gap-12">
              <div className="row between"><span className="muted">Distance (km)</span><div style={{ width: 160 }}><Stepper value={dist} step={0.1} decimals={1} onChange={setDist} /></div></div>
              <div className="row between"><span className="muted">Time (min)</span><div style={{ width: 160 }}><Stepper value={mins} step={1} onChange={setMins} /></div></div>
              {dist && mins ? <div className="row between"><span className="muted">Average pace</span><span className="num lime">{fmtPace((mins * 60) / dist)} /km</span></div> : null}
            </div>
            <div className="stack gap-8">
              <span className="small">How did it feel?</span>
              <div className="rpe-row">
                {[[3, 'Very easy'], [5, 'Easy'], [7, 'Steady'], [8, 'Hard'], [10, 'All out']].map(([v, l]) => (
                  <button key={v} className={`rpe ${rpe === v ? 'on' : ''}`} onClick={() => { haptic.tap(); setRpe(v as number) }}>{v}<small>{l}</small></button>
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
          <button className="btn ghost" onClick={() => setMode('log')}>I ran with my watch · log it</button>
        </>}
        {mode === 'live' && <div className="row gap-8">
          <button className="btn" style={{ width: 64, flex: 'none' }} onClick={togglePause} aria-label="Pause">{paused ? <Icon n="play" s={18} /> : <Icon n="pause" s={18} />}</button>
          <button className="btn primary grow" onClick={next}>{step?.distanceM ? 'Rep done' : idx >= run.steps.length - 1 ? 'Finish' : 'Next step'} <Icon n="skip" s={16} /></button>
        </div>}
        {mode === 'log' && <button className="btn lime" onClick={save}>Save run</button>}
      </div>
    </div>
  )
}
