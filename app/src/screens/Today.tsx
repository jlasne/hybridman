import { useEffect, useMemo, useState } from 'react'
import { Icon, Mark, Sheet, Why, haptic } from '../ui/kit'
import { byId } from '../data/exercises'
import { DAY_LONG, DAY_SHORT, fmtDate, todayLocal, weekday } from '../engine/dates'
import { blockWeek, isDeload, reconcile, weekPlan, BLOCK_LEN } from '../engine/plan'
import { fatigueFlag } from '../engine/progress'
import type { PlannedSession } from '../engine/types'
import { currentWeek, useStore } from '../store'
import { SessionPreview } from './SessionPreview'

export default function Today({ onStart }: { onStart: (s: PlannedSession) => void }) {
  const { s, d } = useStore()
  const p = s.profile!
  const w = currentWeek(p)
  const tIdx = weekday(todayLocal())
  const [preview, setPreview] = useState<PlannedSession | null>(null)
  const [cantTrain, setCantTrain] = useState(false)

  const skippedToday = Object.keys(s.skipped).filter((k) => k.startsWith(`${w}:`))
  useEffect(() => {
    const ov = reconcile(p, w, tIdx, s.weeks[w], s.logs, skippedToday)
    if (ov) d({ t: 'week', w, ov })
  }, [w, tIdx, s.logs.length, skippedToday.length]) // eslint-disable-line

  const plan = useMemo(() => weekPlan(p, w, s.weeks[w], s.logs), [p, w, s.weeks, s.logs])
  const doneKeys = new Set(s.logs.map((l) => l.key))
  const today = plan.filter((x) => x.day === tIdx)
  const todo = today.find((x) => !doneKeys.has(x.key))
  const doneToday = today.filter((x) => doneKeys.has(x.key))
  const upcoming = plan.filter((x) => x.day != null && x.day > tIdx && !doneKeys.has(x.key))
  const nextS = upcoming[0]
  const ov = s.weeks[w]
  const fatigue = fatigueFlag(s.logs)
  const bw = blockWeek(w)
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const doneCount = plan.filter((x) => doneKeys.has(x.key)).length
  const activeCount = plan.filter((x) => x.day != null || doneKeys.has(x.key)).length

  return (
    <div className="screen">
      <div className="top">
        <div className="stack">
          <span className="small muted">{fmtDate(todayLocal())}</span>
          <span className="display d-m">{greet}{p.name ? `, ${p.name}` : ''}</span>
        </div>
        <Mark s={34} />
      </div>

      <div className="stack gap-16 stagger">
        <div className="week-strip">
          {DAY_SHORT.map((dn, k) => {
            const ss = plan.filter((x) => x.day === k)
            const x = ss[0]
            const done = x && doneKeys.has(x.key)
            const miss = x && !done && k < tIdx
            return (
              <button key={k} className={`ws-day ${k === tIdx ? 'today' : ''}`} onClick={() => x && setPreview(x)}>
                <span className="tiny" style={{ color: k === tIdx ? '#fff' : 'var(--gray-2)' }}>{dn[0]}</span>
                <span className={`ws-dot ${x ? (x.kind === 'run' ? 'run' : 'str') : ''} ${done ? 'done' : ''} ${miss ? 'miss' : ''}`}>
                  {x ? (done ? <Icon n="check" s={14} w={3} /> : x.kind === 'run' ? <Icon n="run" s={14} /> : <Icon n="dumbbell" s={14} />) : ''}
                </span>
              </button>
            )
          })}
        </div>

        {ov && !ov.seen && ov.note && (
          <div className="card stack gap-12" style={{ borderColor: 'rgba(36,199,214,.35)' }}>
            <div className="row gap-8"><Icon n="calendar" s={18} /><span className="display d-s">Your week, adjusted</span></div>
            <p className="small" style={{ color: '#cfe9ec', lineHeight: 1.5 }}>{ov.note}</p>
            <button className="btn sm" onClick={() => { haptic.tap(); d({ t: 'seen', w }) }}>Got it</button>
          </div>
        )}

        {fatigue && <Why tone="warn" icon="warn">{fatigue}</Why>}

        {todo ? (
          <div className="card hero-card has-media press" onClick={() => setPreview(todo)}>
            <div className="hero-media"><img src={todo.kind === 'run' ? '/media/run.jpg' : '/media/lunge.jpg'} alt="" /></div>
            <div className="row gap-8"><span className="chip on">Today</span><span className="chip">{todo.durationMin} min</span>{isDeload(w) && <span className="chip blue">Deload</span>}</div>
            <h2 className="display mt-12" style={{ fontSize: 46 }}>{todo.title}</h2>
            <p className="muted mt-8 small">{todo.kind === 'run' ? `${todo.run!.summary} · ${todo.run!.distanceKm} km` : todo.exercises.map((e) => byId(e.exId).name).join(' · ')}</p>
            <div className="mt-12"><Why>{todo.why}</Why></div>
            <button className="btn lime mt-16" onClick={(e) => { e.stopPropagation(); haptic.hit(); onStart(todo) }}><Icon n="play" s={16} /> Start {todo.kind === 'run' ? 'run' : 'session'}</button>
            <button className="btn ghost" style={{ marginTop: 2 }} onClick={(e) => { e.stopPropagation(); setCantTrain(true) }}>Can’t train today?</button>
          </div>
        ) : doneToday.length ? (
          <div className="card glow stack gap-8">
            <div className="row gap-12"><div className="sess-badge done"><Icon n="check" w={3} /></div><div className="stack"><span className="eyebrow" style={{ color: 'var(--lime)' }}>Done today</span><span className="display d-m">{doneToday.map((x) => x.title).join(' + ')}</span></div></div>
            <p className="small muted">{nextS ? `Next: ${nextS.title.toLowerCase()} on ${DAY_LONG[nextS.day!]}.` : 'Week done. Recover well.'} Sleep and protein do the rest.</p>
          </div>
        ) : (
          <div className="card hero-card stack gap-12">
            <div className="row gap-8"><Icon n="moon" s={20} /><span className="eyebrow">Rest day</span></div>
            <h2 className="display d-xl">Recover</h2>
            <p className="muted small">Muscles grow and endurance builds between sessions, not during them. A 20 to 30 min walk helps.</p>
            {nextS && (
              <div className="card tight row gap-12" style={{ background: '#0c0c0c' }}>
                <div className={`sess-badge ${nextS.kind === 'run' ? 'run' : 'str'}`}><Icon n={nextS.kind === 'run' ? 'run' : 'dumbbell'} /></div>
                <div className="grow stack"><span className="small muted">Next · {DAY_LONG[nextS.day!]}</span><span style={{ fontWeight: 700 }}>{nextS.title}</span></div>
                <button className="btn sm" onClick={() => { haptic.hit(); onStart(nextS) }}>Train today</button>
              </div>
            )}
          </div>
        )}

        <div className="card stack gap-12">
          <div className="row between">
            <span className="display d-xs">Block {Math.floor(w / BLOCK_LEN) + 1} · week {bw + 1} of {BLOCK_LEN}</span>
            <span className="small muted">{doneCount}/{activeCount} sessions</span>
          </div>
          <div className="block-bar">{Array.from({ length: BLOCK_LEN }, (_, k) => <div key={k} className={`${k < bw ? 'past' : ''} ${k === bw ? 'cur' : ''} ${k === BLOCK_LEN - 1 ? 'deload' : ''}`} />)}</div>
          <span className="small muted">{isDeload(w) ? 'Deload week: lighter loads, shorter runs. You come back stronger next week.' : `Deload in ${BLOCK_LEN - 1 - bw} week${BLOCK_LEN - 1 - bw > 1 ? 's' : ''}: 4 weeks of build, then 1 to absorb it.`}</span>
        </div>

        {upcoming.length > 0 && (
          <div className="stack gap-8">
            <span className="display d-s">Coming up</span>
            <div className="list">
              {upcoming.map((x) => (
                <button key={x.key} className="li" onClick={() => setPreview(x)}>
                  <div className={`sess-badge ${x.kind === 'run' ? 'run' : 'str'}`}><Icon n={x.kind === 'run' ? 'run' : 'dumbbell'} /></div>
                  <div className="grow stack"><span style={{ fontWeight: 700 }}>{x.title}</span><span className="small muted">{DAY_LONG[x.day!]} · {x.durationMin} min</span></div>
                  <Icon n="chevron" s={16} />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <Sheet open={!!preview} onClose={() => setPreview(null)}>
        {preview && <SessionPreview s={preview} startLabel={preview.day === tIdx ? 'Start session' : 'Train it today'} onStart={() => { const x = preview; setPreview(null); onStart(x) }} />}
      </Sheet>

      <Sheet open={cantTrain} onClose={() => setCantTrain(false)}>
        {todo && (
          <div className="stack gap-12">
            <span className="eyebrow">No stress</span>
            <h3 className="display d-m">We’ll rework your week</h3>
            <p className="muted small">{todo.title} moves to your next free training day. If the week is too full, the least important session drops. You never do two sessions in one day to catch up.</p>
            <button className="btn primary" onClick={() => { haptic.tap(); d({ t: 'skip', key: todo.key }); setCantTrain(false) }}>Rework my week</button>
            <button className="btn ghost" onClick={() => setCantTrain(false)}>Cancel</button>
          </div>
        )}
      </Sheet>
    </div>
  )
}
