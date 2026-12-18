import { useState, type CSSProperties, type ReactNode } from 'react'
import { Icon, Qty, haptic, Gloss, type IconName } from '../ui/kit'
import { useCountUp } from '../ui/fx'
import { byId } from '../data/exercises'
import { suggest, tagLabel } from '../engine/progress'
import { blockLen, blockNum, blockWeek, deloadWeek, earlyDeload, planFor, program, sessionsFor, weekPlan } from '../engine/plan'
import { ShareStudio, type ScanRow, type ShareFrame, type ShareStat } from '../ui/ShareStudio'
import { goalMetrics, goalView, goodOf } from '../engine/goals'
import { ZONES } from '../engine/coach'
import { dateOf, fmtClock, fmtDay, lc } from '../engine/dates'
import type { BodyZone, Log, PlannedSession } from '../engine/types'
import { useStore } from '../store'
import { better, defaultMetrics, fmtDelta, fmtValue, series } from '../engine/metrics'
import './summary.css'
import { distIn, distNum, distUnitOf, loadNum, loadUnitOf, paceLabel, paceNum } from '../engine/units'
import { useScreen } from '../analytics'

/** "126.6 kg" -> 126.6 and kg: the number big, the unit small on the share image. */
const stat = (s: string, l: string): ShareStat => { const i = s.lastIndexOf(' '); return i > 0 ? { v: s.slice(0, i), u: s.slice(i + 1).replace(/^\//, '/'), l } : { v: s, l } }
const lastWord = (s: string) => s.trim().split(' ').pop()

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
  const [sharing, setSharing] = useState(false)
  const [at] = useState(() => { const t = new Date(); return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}` }) // the time on the share image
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
  // What went up today, biggest first (a pace counts when it got faster); the rest are first marks or same as last time
  const up = (x: (typeof moved)[number]) => x.delta != null && x.delta !== 0 && (better(x.m) === 'up' ? x.delta > 0 : x.delta < 0)
  const gains = shown.filter(up).sort((x, y) => Number(y.focus) - Number(x.focus) || Math.abs(y.delta!) / y.value - Math.abs(x.delta!) / x.value)
  const marks = shown.filter((x) => !up(x) && (x.delta == null || x.delta === 0))
  const gainLine = (g: (typeof moved)[number]) => g.m.kind === 'z2pace' ? `Faster at the same easy effort: ${fmtValue(g.m, g.value, lu, du)}.`
    : `${g.m.label}, estimated max ${fmtValue(g.m, g.value, lu, du)}. You got stronger today.`

  const eyebrow = blockDone ? `Block complete · ${bl} of ${bl} weeks`
    : weekDone ? `Week complete · ${planned} of ${planned}`
    : null // founder 2026-12-12: "1 of 4 this week" said nothing here; only a finished week or block is worth a line

  // Share (founder Dec 16, 2026): the session frame, and a "New best" frame when a lift max went up today
  const context = [fmtDay(log.date), program(p, session.week, logs).name]
  const top = gains[0] ?? shown[0]
  const frames: ShareFrame[] = [{
    k: 'session', chip: 'Session', eyebrow: eyebrow ?? 'Session done', title: session.title, accent: lastWord(session.title), context,
    stats: log.type === 'run'
      ? [stat(`${distIn(log.distanceKm, du).toFixed(1)} ${du}`, 'Distance'),
        ...(log.distanceKm > 0 ? [stat(`${paceNum(log.durationSec / log.distanceKm, du)} ${paceLabel(du)}`, 'Average\npace')] : []),
        log.avgHr ? stat(`${log.avgHr} bpm`, 'Average\nheart rate') : stat(`${log.rpe} /10`, 'Effort')]
      : [...(top ? [stat(fmtValue(top.m, top.value, lu, du), top.m.kind === 'z2pace' ? 'Easy\npace' : `${top.m.label}\nestimated max`)] : []),
        ...(gains[0] ? [stat(fmtDelta(gains[0].m, gains[0].delta!, lu, du), 'Since last\nsession')] : []),
        { v: `${doneThisWeek}/${planned}`, l: 'Sessions\nthis week' }],
  }]
  // My numbers (concept A, founder Dec 16, 2026): her tracked numbers with a value, in her order, 5 at most. Training
  // numbers only: custom metrics can be about the body, they stay off the image.
  const rows: ScanRow[] = goalMetrics(all, p).filter((m) => m.kind !== 'custom').map((m) => goalView(m, { ...s, logs }, all, p, log.date))
    .filter((g) => !g.learning).slice(0, 5).map((g) => {
      const val = stat(fmtValue(g.m, g.v, lu, du), '')
      const d = Math.round((g.v - g.start) * 10) / 10
      const dt = fmtDelta(g.m, d, lu, du)
      return { label: g.m.label, v: val.v, u: val.u, delta: dt.includes(' ') ? dt.slice(0, dt.indexOf(' ')) : dt, good: goodOf(g.m, d) > 0, progress: g.progress }
    })
  if (rows.length) frames.unshift({ k: 'scan', chip: 'My numbers', eyebrow: '', title: '', stats: [], rows,
    context: [fmtDay(log.date), at, `Block ${blockNum(p, session.week) + 1} · week ${blockWeek(p, session.week) + 1}/${bl}`] })
  const best = gains.find((g) => g.m.kind === 'lift')
  if (best) frames.push({ k: 'best', chip: 'New best', eyebrow: 'New best', title: best.m.label, accent: lastWord(best.m.label), context: [fmtDay(log.date)],
    stats: [stat(fmtValue(best.m, best.value, lu, du), 'Estimated\nmax'), stat(fmtDelta(best.m, best.delta!, lu, du), 'Since last\ntime')] })

  return (
    <div className="player sm-screen ph-no-capture">
      <div className="sm-scroll">
        <header className="sm-hero" style={{ ['--img' as string]: `url(${heroOf(log, session)})` } as CSSProperties}>
          <div className="sm-hero-in">
            {eyebrow && <span className="set-eyebrow"><span className="ok"><Icon n="check" s={12} /></span>{eyebrow}</span>}
            <h1 className="display sm-title">{session.title}</h1>
          </div>
        </header>

        <div className="sm-body">
          {/* Founder 2026-12-12: no duration, sets or volume tiles for a lifting session. What counts is the max she just
              moved: "+10 kg" on her estimated squat max says progress better than any total. A run keeps its 4 numbers. */}
          {log.type === 'run' && (
            <div className="stat-grid sm-stats">
              <Stat icon="run" v={<Count to={distIn(log.distanceKm, du)} fmt={(v) => v.toFixed(1)} />} u={du} label="Distance" />
              <Stat icon="clock" v={<Count to={log.durationSec} fmt={(v) => fmtClock(Math.round(v))} />} label="Time" />
              <Stat icon="bolt" v={log.distanceKm > 0 ? paceNum(log.durationSec / log.distanceKm, du) : '0:00'} u={paceLabel(du)} label="Average pace" />
              {log.avgHr
                ? <Stat icon="heart" v={log.avgHr} u="bpm" label="Average heart rate" />
                : <Stat icon="flame" v={log.rpe} u="/10" label="Effort" />}
            </div>
          )}

          {gains.length > 0 && (() => {
            const [top, ...rest] = gains
            return (
              <div className="tile sm-gain">
                <span className="tile-label">{top.m.kind === 'z2pace' ? 'Your easy pace' : 'Your max'}</span>
                <div className="sm-gain-top">
                  <span className="sm-gain-n num">{fmtDelta(top.m, top.delta!, lu, du)}</span>
                  <span className="sm-gain-t">{gainLine(top)}</span>
                </div>
                {rest.map((g) => (
                  <div key={g.m.id} className="li sm-gain-row">
                    <span className="grow t">{g.focus ? '★ ' : ''}{g.m.label}</span>
                    <span className="s">{fmtValue(g.m, g.value, lu, du)}</span>
                    <span className="sm-up num">{fmtDelta(g.m, g.delta!, lu, du)}</span>
                  </div>
                ))}
              </div>
            )
          })()}
          {gains.length === 0 && (marks.length > 0 || extraPrs.length > 0) && (
            <div className="tile sm-list">
              <span className="tile-label">Your max</span>
              {extraPrs.map((id) => <div key={id} className="li"><span className="grow t">{byId(id).name}</span><span className="sm-best"><Icon n="trophy" s={14} /> New best</span></div>)}
              {marks.map(({ m, value, delta }) => (
                <div key={m.id} className="li">
                  <span className="grow t">{m.label}</span>
                  <span className="s">{delta == null ? 'First mark' : 'Same as last time'}</span>
                  <span className="sm-val num">{fmtValue(m, value, lu, du)}</span>
                </div>
              ))}
            </div>
          )}

          {/* Next time (P4), compact (founder 2026-12-12): one line per move, the numbers and a chip, no why lines */}
          {log.type === 'strength' && nextSess && nextSess.exercises.length > 0 && (
            <div className="tile sm-list sm-next">
              <div className="sm-next-head">
                <span className="tile-label">Next {lc(session.title)}</span>
                {nextDate && <span className="sm-when">{nextDate}</span>}
              </div>
              {nextDeload && <p className="sm-deload">Deload: half the sets, {earlyDeload(p, nextW) ? '80% loads' : 'same weights'}.</p>}
              {nextSess.exercises.map((pe) => {
                const sg = suggest(p, logs, pe, nextW)
                const ex = byId(pe.exId)
                const chip = !(nextDeload && sg.tag === 'deload') && (sg.tag === 'up' || sg.tag === 'reps' || sg.tag === 'down')
                const reps = ex.loadType === 'time' ? `${sg.reps} s` : `${sg.reps}`
                return (
                  <div key={pe.slot} className="li sm-nx">
                    <span className="grow t">{ex.name}</span>
                    {chip && <span className={`sm-tag ${sg.tag === 'down' ? 'dn' : ''}`}>{tagLabel(sg.tag, ex)}</span>}
                    <span className="sm-nx-v num">{sg.weight != null ? `${ex.loadType !== 'weight' ? '+' : ''}${loadNum(sg.weight, lu)} ${lu} · ` : ''}{sg.sets} × {reps}</span>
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
            <span className="tile-sub">The plan protects a sore zone until 2 sessions that load it are pain-free.</span>
            <div className="chip-row">
              <button className={`chip ${pain.length ? '' : 'on'}`} aria-pressed={!pain.length} onClick={() => togglePain(null)}>No pain</button>
              {ZONES.map((z) => <button key={z.k} className={`chip ${pain.includes(z.k) ? 'red' : ''}`} aria-pressed={pain.includes(z.k)} onClick={() => togglePain(z.k)}>{z.label}</button>)}
            </div>
            {pain.length > 0 && <div className="why warn"><Icon n="warn" s={16} w={2} /><div>Noted. Your next sessions swap or lighten the moves that load it. Sharp pain, swelling or pain at rest: see a physical therapist.</div></div>}
          </div>
        </div>
      </div>
      <div className="player-foot sm-foot">
        <button className="btn sm-share" onClick={() => { haptic.tap(); setSharing(true) }} aria-label="Share"><Icon n="share" s={20} /></button>
        <button className="btn lime" onClick={() => { haptic.hit(); onClose() }}>Done</button>
      </div>
      {sharing && <ShareStudio frames={frames} photo={heroOf(log, session)} onClose={() => setSharing(false)} />}
    </div>
  )
}
