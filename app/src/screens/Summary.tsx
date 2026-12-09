import { useState, type CSSProperties, type ReactNode } from 'react'
import { Icon, Qty, haptic, Gloss, type IconName } from '../ui/kit'
import { useCountUp } from '../ui/fx'
import { byId } from '../data/exercises'
import { suggest, TAG_LABEL } from '../engine/progress'
import { blockLen, blockWeek, deloadWeek, planFor, sessionsFor, weekPlan } from '../engine/plan'
import { ZONES } from '../engine/coach'
import { dateOf, fmtClock, fmtDay, fmtDur, lc } from '../engine/dates'
import type { BodyZone, Log, PlannedSession } from '../engine/types'
import { useStore } from '../store'
import { better, defaultMetrics, fmtDelta, fmtValue, series } from '../engine/metrics'
import './summary.css'
import { LB_PER_KG, distIn, distNum, distUnitOf, loadNum, loadUnitOf, paceLabel, paceNum } from '../engine/units'
import { useScreen } from '../analytics'

const GYM = '/media/gym.jpg'
const RUN = '/media/run.jpg'

/** A number that counts up once, 900 ms, as the summary lands: the summary is a checkpoint. */
function Count({ to, fmt }: { to: number; fmt: (v: number) => string }) {
  const v = useCountUp(to, { delay: 300 })
  return <>{fmt(v)}</>
}

/** The session's photo: a run is Diogo on the treadmill; a lift is the poster of its main lift (the first one with
 *  Diogo's clip), else the gym. */
function heroOf(log: Log, session: PlannedSession): string {
  if (log.type === 'run') return RUN
  const main = new Set(session.exercises.filter((e) => e.main).map((e) => e.exId))
  const ids = log.exercises.map((e) => e.exId)
  return [...ids.filter((id) => main.has(id)), ...ids].map((id) => byId(id).poster).find(Boolean) ?? GYM
}

/** One STNDR stat card: an icon, the number with its small unit, its label. */
function Stat({ icon, v, u, label }: { icon: IconName; v: ReactNode; u?: string; label: string }) {
  return (
    <div className="tile stat-tile">
      <Icon n={icon} s={22} />
      <Qty size="m" v={v} u={u} />
      <span className="tile-title">{label}</span>
    </div>
  )
}

// The end of a session is the one checkpoint that congratulates: the photo, the check, the numbers counting up.
// The photo takes the height the cards leave, so the screen is never half empty. The lime element is Done.
export function Summary({ log, session, prs, onClose }: { log: Log; session: PlannedSession; prs: string[]; onClose: () => void }) {
  useScreen('session_summary')
  const { s, d } = useStore()
  const p = s.profile!
  const lu = loadUnitOf(p)
  const du = distUnitOf(p)
  const [pain, setPain] = useState<BodyZone[]>(log.pain ?? [])
  const cur = { ...log, ...(pain.length ? { pain } : { pain: undefined }) } as Log
  const logs = [...s.logs.filter((l) => l.key !== log.key), cur]
  const togglePain = (z: BodyZone | null) => {
    const next = z == null ? [] : pain.includes(z) ? pain.filter((x) => x !== z) : [...pain, z]
    if (next.length > pain.length) haptic.warn(); else haptic.pick() // pain reported is the strong one
    setPain(next)
    d({ t: 'log', log: { ...log, pain: next.length ? next : undefined } as Log })
  }
  const doneThisWeek = logs.filter((l) => l.week === session.week).length
  const planned = sessionsFor(planFor(p, session.week)).length // a goal change waiting for Monday keeps this week's count
  const weekDone = doneThisWeek >= planned
  const bl = blockLen(p, session.week)
  const blockDone = weekDone && blockWeek(p, session.week) === bl - 1
  const nextW = session.week + 1
  const nextSess = weekPlan(p, nextW, s.weeks[nextW], logs).find((x) => x.id === session.id)
  const nextDate = nextSess && nextSess.day != null ? fmtDay(dateOf(p.startDate, nextW, nextSess.day)) : null
  const nextDeload = deloadWeek(p, nextW)
  // Progress feeling: every metric this session moved, against the previous value
  const all = s.metrics ?? defaultMetrics(p)
  const focusIds = (p.focus ?? []).map((f) => f.metricId)
  const moved = all.flatMap((m) => {
    if (m.kind !== 'lift' && m.kind !== 'z2pace' && m.kind !== 'total') return []
    const pts = series(m, { ...s, logs }, all)
    const last = pts[pts.length - 1]
    if (!last || last.date !== log.date) return []
    const prev = [...pts].reverse().find((x) => x.date < log.date)
    return [{ m, value: last.value, delta: prev ? last.value - prev.value : null, focus: focusIds.includes(m.id) }]
  }).sort((a, b) => Number(b.focus) - Number(a.focus) || Number(b.delta != null && b.delta !== 0) - Number(a.delta != null && a.delta !== 0))
  // 3 lines at most: new bests first, then starred metrics, then what moved
  const covered = new Set(moved.map((x) => x.m.exId).filter(Boolean))
  const extraPrs = prs.filter((id) => !covered.has(id)).slice(0, 2)
  const shown = moved.slice(0, 3 - extraPrs.length)

  const eyebrow = blockDone ? `Block complete · ${bl} of ${bl} weeks`
    : weekDone ? `Week complete · ${planned} of ${planned}`
    : `${doneThisWeek} of ${planned} this week`

  return (
    <div className="player sm-screen ph-no-capture">
      <div className="sm-scroll">
        <header className="sm-hero" style={{ ['--img' as string]: `url(${heroOf(log, session)})` } as CSSProperties}>
          <div className="sm-hero-in">
            <span className="set-eyebrow"><span className="ok"><Icon n="check" s={12} /></span>{eyebrow}</span>
            <h1 className="display sm-title">{session.title}</h1>
            <p className="sm-hi">Nice work, <span className="serif">{p.name || 'you'}</span></p>
          </div>
        </header>

        <div className="sm-body">
          {log.type === 'strength' ? (() => {
            const vol = log.exercises.reduce((a, e) => a + e.sets.reduce((b, x) => b + x.w * x.r, 0), 0)
            const reps = log.exercises.reduce((a, e) => a + e.sets.reduce((b, x) => b + x.r, 0), 0)
            const sets = log.exercises.reduce((a, e) => a + e.sets.length, 0)
            return (
              <div className="stat-grid sm-stats">
                {(() => {
                  // "45 min", or "1h05" from an hour (one duration format app-wide)
                  const min = Math.max(1, Math.round(log.durationSec / 60))
                  return min < 60
                    ? <Stat icon="clock" v={<Count to={min} fmt={(v) => `${Math.round(v)}`} />} u="min" label="Duration" />
                    : <Stat icon="clock" v={<Count to={min} fmt={(v) => fmtDur(v)} />} label="Duration" />
                })()}
                <Stat icon="check" v={<Count to={sets} fmt={(v) => `${Math.round(v)}`} />} label="Sets" />
                {vol > 0
                  ? <Stat icon="dumbbell" v={<Count to={lu === 'lb' ? vol * LB_PER_KG : vol} fmt={(v) => Math.round(v).toLocaleString('en-US')} />} u={lu} label="Volume" />
                  : <Stat icon="dumbbell" v={<Count to={reps} fmt={(v) => `${Math.round(v)}`} />} label="Reps" />}
                {/* The lifts behind the count are named in "Your numbers today" */}
                <Stat icon="trophy" v={prs.length} label={prs.length === 1 ? 'New best' : 'New bests'} />
              </div>
            )
          })() : (
            <div className="stat-grid sm-stats">
              <Stat icon="run" v={<Count to={distIn(log.distanceKm, du)} fmt={(v) => v.toFixed(1)} />} u={du} label="Distance" />
              <Stat icon="clock" v={<Count to={log.durationSec} fmt={(v) => fmtClock(Math.round(v))} />} label="Time" />
              <Stat icon="bolt" v={log.distanceKm > 0 ? paceNum(log.durationSec / log.distanceKm, du) : '0:00'} u={paceLabel(du)} label="Average pace" />
              {log.avgHr
                ? <Stat icon="heart" v={log.avgHr} u="bpm" label="Average heart rate" />
                : <Stat icon="flame" v={log.rpe} u="/10" label="Effort" />}
            </div>
          )}

          {(shown.length > 0 || extraPrs.length > 0) && (
            <div className="tile sm-list">
              <span className="tile-label">Your numbers today</span>
              {extraPrs.map((id) => (
                <div key={id} className="li">
                  <span className="grow t">{byId(id).name}</span>
                  <span className="sm-best"><Icon n="trophy" s={14} /> New best</span>
                </div>
              ))}
              {shown.map(({ m, value, delta, focus }) => {
                const good = delta != null && (better(m) === 'up' ? delta > 0 : delta < 0)
                return (
                  <div key={m.id} className="li">
                    <div className="grow stack"><span className="t">{focus ? '★ ' : ''}{m.label}</span><span className="s">{m.kind === 'z2pace' ? 'Zone 2 pace' : m.kind === 'total' ? 'Total' : 'Estimated max'}</span></div>
                    <div className="stack sm-val">
                      <span className="num">{fmtValue(m, value, lu, du)}</span>
                      <span className={`s ${good ? 'up' : ''}`}>{delta == null ? 'Your baseline' : delta === 0 ? 'Same as last time' : `${fmtDelta(m, delta, lu, du)} vs last time`}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Next time, open (P4): built from what she just logged */}
          {log.type === 'strength' && nextSess && nextSess.exercises.length > 0 && (
            <div className="tile sm-list">
              <div className="sm-next-head">
                <span className="tile-label">Next {lc(session.title)}</span>
                {nextDate && <span className="sm-when">{nextDate}</span>}
              </div>
              {nextDeload && <p className="sm-deload">Deload week: half the sets, loads at 80%, so the next block starts fresh.</p>}
              {nextSess.exercises.map((pe) => {
                const sg = suggest(p, logs, pe, nextW)
                const ex = byId(pe.exId)
                // A deload week: the blue line above says it once, so the rows keep only their numbers.
                // Start and first-time tags: the why line already says it, so no chip.
                const plain = nextDeload && sg.tag === 'deload'
                const chip = !plain && sg.tag !== 'start' && sg.tag !== 'calibrate'
                return (
                  <div key={pe.slot} className="li sm-ex">
                    <div className="grow stack gap-4">
                      <span className="t">{ex.name}</span>
                      {!plain && <span className="s"><Gloss text={sg.why} /></span>}
                    </div>
                    <div className="stack sm-val">
                      {sg.weight != null && <Qty size="s" v={`${ex.loadType !== 'weight' ? '+' : ''}${loadNum(sg.weight, lu)}`} u={lu} />}
                      <span className="s">{sg.sets} × {sg.reps}{ex.loadType === 'time' ? ' s' : ''}</span>
                      {chip && <span className={`chip ${sg.tag === 'down' ? 'red' : sg.tag === 'deload' ? 'blue' : 'cyan'}`}>{TAG_LABEL[sg.tag]}</span>}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          {log.type === 'run' && nextSess?.run && (
            <div className="tile sm-list">
              <div className="sm-next-head">
                <span className="tile-label">Next {lc(nextSess.title)}</span>
                {nextDate && <span className="sm-when">{nextDate}</span>}
              </div>
              <div className="li sm-ex">
                <div className="grow stack gap-4">
                  <span className="t">{nextSess.run.summary}</span>
                  <span className="s"><Gloss text={nextSess.run.paceWhy} /></span>
                </div>
                <div className="stack sm-val"><Qty size="s" v={distNum(nextSess.run.distanceKm, du)} u={du} /></div>
              </div>
            </div>
          )}

          <div className="tile sm-pain">
            <span className="tile-title">Any pain?</span>
            <span className="tile-sub">The plan protects a sore zone until 2 sessions in a row are pain-free.</span>
            <div className="chip-row">
              <button className={`chip ${pain.length ? '' : 'on'}`} aria-pressed={!pain.length} onClick={() => togglePain(null)}>No pain</button>
              {ZONES.map((z) => <button key={z.k} className={`chip ${pain.includes(z.k) ? 'red' : ''}`} aria-pressed={pain.includes(z.k)} onClick={() => togglePain(z.k)}>{z.label}</button>)}
            </div>
            {pain.length > 0 && <div className="why warn"><Icon n="warn" s={16} w={2} /><div>Noted. Your next sessions swap or lighten the moves that load it. Sharp pain, swelling or pain at rest: see a physical therapist.</div></div>}
          </div>
        </div>
      </div>
      <div className="player-foot"><button className="btn lime" onClick={() => { haptic.hit(); onClose() }}>Done</button></div>
    </div>
  )
}
