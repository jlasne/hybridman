import { useEffect, useRef, useState } from 'react'
import { Icon, Qty, Sheet, Stepper, Why, haptic, useNow, Gloss } from '../ui/kit'
import { UnitChip } from '../ui/UnitChip'
import { HrSetupForm, HrWhy } from '../ui/HrZones'
import { ZONE_INFO, zoneOf, zoneText, zones } from '../engine/hr'
import { fmtClock, fmtDur, iso, todayLocal } from '../engine/dates'
import { distFrom, distNum, distUnitOf, paceLabel, paceNum, perDist, repaceText, type DistUnit } from '../engine/units'
import { CoachNotes } from '../ui/CoachNotes'
import { WALK_STAGES } from '../engine/coach'
import type { PlannedSession, RunLog, RunStep } from '../engine/types'
import { useStore } from '../store'
import { localStamp } from '../engine/nudge'
import { Summary } from './Summary'
import { useBack } from '../back'
import { completesWeek } from '../engine/plan'
import type { RunDraft } from '../engine/draft'
import { reducedMotion } from '../ui/fx'
import './session.css'
import { track, useScreen } from '../analytics'

/** The first sentence of a coaching text: the one tip the screen shows. The whole text sits in the run sheet. */
const firstSentence = (t: string) => t.split(/(?<=[.!?])\s+/)[0]
const FEEL: [number, string][] = [[3, 'Very easy'], [5, 'Easy'], [7, 'Steady'], [8, 'Hard'], [10, 'All out']]

// v1.7 run player: the set screen's frame (Workout.tsx). Diogo's run clip behind, the current step in big numbers,
// 1 tip, one lime action. The whole run (steps, zones, the coach's goal, why) is one tap away in a sheet.
export default function RunSession({ session, onClose }: { session: PlannedSession; onClose: () => void }) {
  useScreen('run_session')
  const { s, d } = useStore()
  const p = s.profile!
  const hasZones = !!zones(p.hr)
  // Distance and pace in her unit (km or mi); the log stores km. Target paces show on 5 s steps in miles.
  const du = distUnitOf(p)
  // The coach copy was written when the session opened. A unit chip tapped here (v1.8 beta 11) reads its paces in the new
  // unit, converted from the original text each time.
  const run0 = session.run!
  const textDu: DistUnit = run0.paceWhy.includes(perDist('mi')) ? 'mi' : 'km'
  const run = textDu === du ? run0 : { ...run0, paceWhy: repaceText(run0.paceWhy, textDu, du) }
  const tp = (sec: number) => paceNum(sec, du, true)
  const [sheet, setSheet] = useState<null | 'zones' | 'why' | 'leave' | 'steps'>(null)
  const [hr, setHr] = useState<number | null>(() => { const dr = s.drafts?.[session.key]; return dr?.kind === 'run' ? dr.hr : null })
  const now = useNow(250)
  // v1.8 beta 6 (engine/draft.ts): a run left half done comes back paused on its step; a done run reopened opens its log
  const [draft0] = useState<RunDraft | null>(() => { const dr = s.drafts?.[session.key]; return dr?.kind === 'run' ? dr : null })
  const reopen = !!draft0?.base
  const [t0] = useState(() => Date.now())
  const clocked = !!draft0 && !reopen && draft0.elapsedSec > 0 // a guided run already under way
  const [mode, setMode] = useState<'brief' | 'live' | 'log'>(draft0?.mode ?? 'brief')
  const [idx, setIdx] = useState(draft0?.idx ?? 0)
  const [stepStart, setStepStart] = useState(clocked ? t0 - draft0!.stepSec * 1000 : 0)
  const [startAt, setStartAt] = useState(clocked ? t0 - draft0!.elapsedSec * 1000 : 0)
  const [paused, setPaused] = useState<number | null>(clocked ? t0 : null)
  const [pausedTotal, setPausedTotal] = useState(0)
  const [dist, setDist] = useState<number | null>(draft0 ? draft0.dist : run.distanceKm)
  const [mins, setMins] = useState<number | null>(draft0 ? draft0.mins : run.totalMin)
  const [rpe, setRpe] = useState<number>(draft0?.rpe ?? (run.type === 'intervals' ? 8 : 5))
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
  // the start tap: coach messages learn the usual training time from it (engine/nudge.ts)
  const begin = () => { haptic.hit(); const n = Date.now(); setStartAt(n); setStepStart(n); setMode('live'); d({ t: 'sessionStart', at: localStamp(new Date(n)) }) }
  const togglePause = () => {
    haptic.tap()
    if (paused) { const gap = Date.now() - paused; setPausedTotal(pausedTotal + gap); setStepStart(stepStart + gap); setPaused(null) } else setPaused(Date.now())
  }
  const base = draft0?.base
  const startHm = draft0?.start ?? base?.start ?? (startAt ? localStamp(new Date(startAt)).slice(11) : undefined)
  const readiness = session.readiness ?? draft0?.readiness ?? base?.readiness
  const save = () => {
    const log: RunLog = { type: 'run', key: session.key, week: session.week, sessionId: session.id, date: base?.date ?? iso(todayLocal()), durationSec: Math.round((mins ?? run.totalMin) * 60), ...(startHm ? { start: startHm } : {}), distanceKm: dist ?? run.distanceKm, rpe, ...(hr ? { avgHr: hr } : {}), ...(readiness ? { readiness } : {}), ...(base?.pain ? { pain: base.pain } : {}), ...(run.walk != null ? { stage: run.walk } : {}), ...(session.id === 'intervals' && run.type !== 'intervals' ? { easy: true as const } : {}) }
    d({ t: 'log', log }); track('session_completed', { session_type: 'run' }); track('run_logged') // no distance, time or pace
    if (completesWeek(s.profile!, s.logs.filter((l) => l.key !== session.key), session)) haptic.big(); else haptic.win(); setSheet(null); setDone(log)
  }
  const draftNow = (): RunDraft => ({
    kind: 'run', key: session.key, week: session.week, sessionId: session.id, saved: iso(todayLocal()), mode: mode === 'log' ? 'log' : 'live',
    elapsedSec: Math.round(elapsed), idx, stepSec: Math.round(stepEl), dist, mins, hr, rpe,
    ...(startHm ? { start: startHm } : {}), ...(readiness ? { readiness } : {}), ...(base ? { base } : {}),
  })
  // A guided run is kept as a draft at each step: closed by Android or left, it comes back paused where she was
  useEffect(() => { if (!done && startAt && mode !== 'brief') d({ t: 'draft', dr: draftNow() }) }, [idx, mode]) // eslint-disable-line react-hooks/exhaustive-deps
  /** Resume later (founder R1): the run stays to do, the time so far waits. */
  const later = () => { haptic.tap(); d({ t: 'draft', dr: draftNow() }); onClose() }
  const discard = () => { haptic.tap(); d({ t: 'draftDrop', key: session.key }); onClose() }

  // Close and Android Back: a started run asks before it is lost. Brief: close. Summary: same as Done.
  const leave = () => (done || mode === 'brief' ? onClose() : setSheet('leave'))
  useBack(true, leave)
  const logNow = () => { haptic.hit(); setSheet(null); setMins(Math.max(1, Math.round(elapsed / 60))); setMode('log') }
  const openSteps = () => { haptic.tap(); setSheet('steps') }
  const openZones = () => { haptic.tap(); setSheet('zones') }

  if (done) return <Summary log={done} session={session} prs={[]} onClose={onClose} />

  const runs = run.steps.filter((x) => x.kind === 'run')
  const lead = runs[0]
  const n = run.steps.length
  const after = run.steps[idx + 1]
  // The zone as a quiet glass chip: the zone colors would put lime on the screen next to the one lime action
  const zoneChip = (z: number) => (
    <button className="chip glass rs-zone" onClick={openZones} aria-label={`Zone ${z}. Your heart-rate zones`}>
      <Icon n="heart" s={14} /> Zone {z}{hasZones ? ` · ${zoneText(p.hr, z)}` : ''}
    </button>
  )
  const stepAmount = (st: RunStep) => (st.reps ? `${st.reps} reps` : st.distanceM ? `${st.distanceM} m` : fmtClock(st.durationSec ?? 0))

  return (
    <div className={`player set-screen run-screen ph-no-capture rs-${mode} ${paused ? 'paused' : ''}`}>
      <RunMedia paused={!!paused} />

      <div className="set-top">
        <button className="glass-btn" onClick={() => { haptic.tap(); leave() }} aria-label="Close"><Icon n="close" s={20} /></button>
        <button className="set-line" onClick={openSteps} aria-label={`Step ${Math.min(idx + 1, n)} of ${n}. Open the run`}>
          {run.steps.map((_, k) => {
            const isDone = mode === 'log' || k < idx
            const cur = mode === 'live' && k === idx
            return <i key={k} className={isDone ? 'done' : cur ? 'cur' : ''} style={cur ? { ['--k' as string]: stepTarget ? Math.min(1, stepEl / stepTarget) : 0 } : undefined} />
          })}
        </button>
        {mode === 'live' && <span className="set-clock">{fmtClock(elapsed)}</span>}
        <button className="glass-btn" onClick={openSteps} aria-label="The whole run"><Icon n="list" s={20} /></button>
      </div>

      <div className="rs-scroll">
        {mode === 'brief' && (
          <div className="set-body rs-body" key="brief">
            <span className="set-eyebrow">{run.walk != null ? `Run-walk · stage ${run.walk + 1} of ${WALK_STAGES.length}` : session.deload ? 'Deload week' : run.stations ? 'HYROX' : ZONE_INFO[run.zone].name}</span>
            <h2 className="display d-xl set-name">{session.title}</h2>
            <div className="set-qty">
              {run.type === 'intervals' && lead?.distanceM ? <Qty size="xxl" v={runs.length} x={lead.distanceM} xu="m" />
                : run.walk != null && lead?.durationSec ? <Qty size="xxl" v={runs.length} x={fmtClock(lead.durationSec)} xu="run" />
                : <Qty size="xxl" v={run.totalMin} u="min" />}
            </div>
            <div className="rs-facts">
              {(run.type === 'intervals' || run.walk != null) && <Qty size="s" v={run.totalMin} u="min" />}
              <Qty size="s" v={distNum(run.distanceKm, du)} u={du} />
              {lead?.pace ? <Qty size="s" v={tp(lead.pace)} u={paceLabel(du)} /> : null}
              {zoneChip(run.zone)}
            </div>
            <p className="set-tip"><Gloss text={firstSentence(run.walk != null ? run.goal : run.paceWhy)} /></p>
            <button className="btn lime" onClick={begin}><Icon n="play" s={16} /> Start guided run</button>
            <button className="btn ghost" onClick={() => { haptic.tap(); setMode('log') }}>I ran with my watch · log it</button>
          </div>
        )}

        {mode === 'live' && step && (
          <div className="set-body rs-body" key={`live-${idx}`}>
            <span className="set-eyebrow">{paused ? 'Paused' : `Step ${idx + 1} of ${n}`}</span>
            <h2 className="display d-xl set-name">{step.label}</h2>
            <div className="set-qty rs-clock">
              {step.kind === 'station'
                ? <Qty size="xxl" v={step.reps ?? step.distanceM ?? 0} u={step.reps ? 'reps' : 'm'} />
                : <Qty size="xxl" v={stepLeft != null ? fmtClock(Math.max(0, stepLeft)) : fmtClock(stepEl)}
                  u={step.distanceM ? `left · ${step.distanceM} m` : step.durationSec ? 'left' : 'elapsed'} />}
            </div>
            <div className="rs-facts">
              {step.pace ? <Qty size={run.lead === 'pace' && step.kind === 'run' ? 'l' : 's'} v={tp(step.pace)} u={paceLabel(du)} /> : null}
              {step.zone ? zoneChip(step.zone) : null}
            </div>
            <p className="set-tip">{step.effort}</p>
            {after && <p className="rs-next">Next: <b>{after.label}</b> · {stepAmount(after)}</p>}
            <div className="rs-ctl">
              <button className="glass-btn" onClick={togglePause} aria-label={paused ? 'Resume' : 'Pause'}>{paused ? <Icon n="play" s={20} /> : <Icon n="pause" s={20} />}</button>
              <button className="btn lime" onClick={next}>{step.kind === 'station' ? 'Station done' : step.distanceM ? (run.stations ? 'Run done' : 'Rep done') : idx >= n - 1 ? 'Finish' : 'Next step'} <Icon n="skip" s={16} /></button>
            </div>
          </div>
        )}

        {mode === 'log' && (
          <div className="set-body rs-body" key="log">
            <span className="set-eyebrow">{reopen ? 'Logged run' : startAt ? <><span className="ok"><Icon n="check" s={12} /></span>{fmtClock(elapsed)} run</> : 'Your watch'}</span>
            <h2 className="display d-l set-name">{reopen ? 'Edit your run' : 'Log your run'}</h2>
            <div className="tile rs-form">
              <div className="rs-row"><span className="lbl">Distance</span><Stepper value={dist == null ? null : distNum(dist, du)} step={0.1} decimals={1} placeholder={du} onChange={(v) => setDist(v == null ? null : distFrom(v, du))} /><UnitChip dim="distance" /></div>
              <div className="rs-row"><span className="lbl">Time</span><Stepper value={mins} step={1} placeholder="min" onChange={setMins} /><span className="u">min</span></div>
              {dist && mins ? <div className="rs-row"><span className="lbl">Average pace</span><Qty size="s" v={paceNum((mins * 60) / dist, du)} u={paceLabel(du)} /></div> : null}
              <div className="rs-row"><span className="lbl">Avg heart rate</span><Stepper value={hr} step={1} placeholder="bpm" onChange={setHr} /><span className="u">bpm</span></div>
              {hr && hasZones ? (() => {
                const z = zoneOf(p.hr, hr)!
                const ok = run.lead === 'hr' ? z <= run.zone : true
                return <div className="rs-row"><span className="lbl">Zone</span><span className={`rs-tag ${ok ? '' : 'warn'}`}>Zone {z}{run.lead === 'hr' ? (ok ? ' · on target' : ` · above zone ${run.zone}`) : ''}</span></div>
              })() : null}
            </div>
            {hr && hasZones && run.lead === 'hr' && zoneOf(p.hr, hr)! > run.zone && <Why tone="warn" icon="warn">Above zone {run.zone} on average. Next time, start slower and walk the hills: the pace comes down as your base grows.</Why>}
            <span className="rs-lbl">How did it feel?</span>
            <div className="rpe-row rs-rpe">
              {FEEL.map(([v, l]) => (
                <button key={v} className={`rpe ${rpe === v ? 'on' : ''}`} aria-pressed={rpe === v} onClick={() => { haptic.pick(); setRpe(v) }}>{v}<small>{l}</small></button>
              ))}
            </div>
            {run.type !== 'intervals' && rpe >= 7 && <Why tone="warn" icon="warn">Easy runs should feel easy. If this was hard, slow down next time: the easy pace protects your next lift.</Why>}
            <button className="btn lime" onClick={save}>Save run</button>
          </div>
        )}
      </div>

      {/* The whole run: what the v1.6 brief showed, one tap away */}
      <Sheet open={sheet === 'steps'} onClose={() => setSheet(null)}>
        <div className="set-sheet stack gap-12">
          <div className="row between gap-12">
            <span className="display d-m">{session.title}</span>
            <Qty size="s" v={distNum(run.distanceKm, du)} u={du} />
          </div>
          <Why icon="calendar">{session.why}</Why>
          {session.adjustNote && <Why tone="lime" icon="spark">{session.adjustNote}</Why>}
          <CoachNotes notes={session.notes} />
          <div className="goal-card">
            <span className="eyebrow">Coach’s goal</span>
            <p style={{ lineHeight: 1.5 }}><Gloss text={run.goal} /></p>
          </div>
          <div className="target-grid">
            <Target lead={run.lead === 'hr'} label="Heart rate" val={`Zone ${run.zone}`}
              sub={hasZones ? zoneText(p.hr, run.zone) : 'Set your zones'} onClick={openZones} />
            <Target lead={run.lead === 'pace'} label={run.stations ? 'Race pace' : run.type === 'intervals' ? 'Rep pace' : 'Pace guide'}
              val={lead?.pace ? tp(lead.pace) : 'By feel'} sub={run.lead === 'pace' ? `${perDist(du)}, every ${run.stations ? 'run' : 'rep'}` : `${perDist(du)}, changes with the day`} />
            <Target label={run.type === 'intervals' ? 'Distance' : 'Time'} val={run.type === 'intervals' ? `${distNum(run.distanceKm, du)} ${du}` : fmtDur(run.totalMin)} sub={run.type === 'intervals' ? `about ${fmtDur(run.totalMin)}` : `about ${distNum(run.distanceKm, du)} ${du}`} />
          </div>
          {!hasZones && (
            <button className="tile row gap-12" onClick={openZones}>
              <span className="ico-circle sm"><Icon n="heart" s={18} /></span>
              <span className="grow small"><b>Set your heart-rate zones.</b> <span className="muted">30 seconds. Until then, the talk test: {ZONE_INFO[run.zone].feel.toLowerCase()}.</span></span>
              <Icon n="chevron" s={16} />
            </button>
          )}
          <Why>{run.paceWhy}</Why>
          <button className="link small" style={{ alignSelf: 'flex-start' }} onClick={() => { haptic.tap(); setSheet('why') }}>Why your heart rate moves from day to day</button>
          <div className="tile rs-steps">
            {run.steps.map((st, k) => (
              <div key={k} className={`li ${mode === 'live' && k === idx ? 'cur' : ''} ${mode === 'log' || (mode === 'live' && k < idx) ? 'done' : ''}`}>
                <span className={`step-bar ${st.kind}`} />
                <div className="grow stack"><span className="t">{st.label}</span><span className="s">{st.zone ? `Zone ${st.zone} · ` : ''}{st.effort}</span></div>
                <span className="num small">{stepAmount(st)}{st.pace ? <span className="dim"> · {tp(st.pace)} {paceLabel(du)}</span> : null}</span>
              </div>
            ))}
          </div>
        </div>
      </Sheet>
      <Sheet open={sheet === 'zones'} onClose={() => setSheet(null)}><HrSetupForm value={p.hr} birthAge={p.body?.birth ? p.body.age : undefined} onSave={(h) => { d({ t: 'patch', p: { hr: h } }); setSheet(null) }} /></Sheet>
      <Sheet open={sheet === 'why'} onClose={() => setSheet(null)}><HrWhy /></Sheet>
      <Sheet open={sheet === 'leave'} onClose={() => setSheet(null)}>
        <div className="stack gap-12">
          <h3 className="display d-m">Leave this run?</h3>
          <p className="muted small">{reopen ? 'Your changes wait here until you save.'
            : mode === 'live' ? `${fmtClock(elapsed)} done so far. It waits for you, and the run stays on your plan.` : 'Your numbers wait for you, and the run stays on your plan.'}</p>
          <button className="btn lime" onClick={later}>Resume later</button>
          <button className="btn ghost" onClick={mode === 'live' ? logNow : save}>Finish now</button>
          <button className="btn ghost" style={{ color: 'var(--red)' }} onClick={discard}>{reopen ? 'Discard changes' : 'Discard run'}</button>
        </div>
      </Sheet>
    </div>
  )
}

/** Diogo on the treadmill, full bleed behind the run. It pauses with the run; reduced motion keeps the still. */
function RunMedia({ paused }: { paused: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (paused) v.pause(); else v.play().catch(() => {})
  }, [paused])
  return (
    <div className="set-media rs-media" aria-hidden="true">
      {reducedMotion()
        ? <img src="/media/run.jpg" alt="" />
        : <video ref={ref} src="/media/run.mp4" poster="/media/run.jpg" muted loop playsInline autoPlay preload="auto" />}
    </div>
  )
}

/** One target of the run. Only the heart-rate one does something (it opens the zones), so only it is a button. */
function Target({ label, val, sub, lead, onClick }: { label: string; val: string; sub: string; lead?: boolean; onClick?: () => void }) {
  const inner = (
    <>
      {lead && <span className="lead-tag">Lead</span>}
      <span className="tiny dim">{label}</span>
      <span className="val">{val}</span>
      <span className="sub">{sub}</span>
    </>
  )
  return onClick
    ? <button className={`target ${lead ? 'lead' : ''}`} onClick={onClick} style={{ textAlign: 'left', color: 'inherit' }}>{inner}</button>
    : <div className={`target ${lead ? 'lead' : ''}`}>{inner}</div>
}
