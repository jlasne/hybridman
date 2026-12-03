import { useMemo, useState } from 'react'
import { Icon, Sheet, Why } from '../ui/kit'
import { DAY_SHORT, dateOf, todayLocal, weekday } from '../engine/dates'
import { BLOCK_LEN, blockWeek, isDeload, weekPlan } from '../engine/plan'
import type { PlannedSession } from '../engine/types'
import { currentWeek, useStore } from '../store'
import { SessionPreview } from './SessionPreview'

export default function Plan({ onStart }: { onStart: (s: PlannedSession) => void }) {
  const { s } = useStore()
  const p = s.profile!
  const cw = currentWeek(p)
  const [w, setW] = useState(cw)
  const [preview, setPreview] = useState<PlannedSession | null>(null)
  const [rules, setRules] = useState(false)
  const plan = useMemo(() => weekPlan(p, w, s.weeks[w], s.logs), [p, w, s.weeks, s.logs])
  const doneKeys = new Set(s.logs.map((l) => l.key))
  const tIdx = weekday(todayLocal())
  const mon = dateOf(p.startDate, w, 0)
  const sun = dateOf(p.startDate, w, 6)
  const fmt = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  const bw = blockWeek(w)

  return (
    <div className="screen">
      <div className="top">
        <span className="display d-l">Plan</span>
        <button className="btn sm" onClick={() => setRules(true)}><Icon n="info" s={16} /> How it works</button>
      </div>

      <div className="stack gap-16">
        <div className="card stack gap-12">
          <div className="row between">
            <button className="icon-btn" onClick={() => setW(Math.max(0, w - 1))} disabled={w === 0} style={{ opacity: w === 0 ? .3 : 1 }}><Icon n="back" s={18} /></button>
            <div className="stack center">
              <span className="display d-m">{w === cw ? 'This week' : w === cw + 1 ? 'Next week' : `Week ${w + 1}`}</span>
              <span className="small muted">{fmt(mon)} – {fmt(sun)}</span>
            </div>
            <button className="icon-btn" onClick={() => setW(w + 1)}><Icon n="chevron" s={18} /></button>
          </div>
          <div className="block-bar">{Array.from({ length: BLOCK_LEN }, (_, k) => <div key={k} className={`${k < bw ? 'past' : ''} ${k === bw ? 'cur' : ''} ${k === BLOCK_LEN - 1 ? 'deload' : ''}`} />)}</div>
          <div className="row between small"><span className="muted">Block {Math.floor(w / BLOCK_LEN) + 1} · week {bw + 1} of {BLOCK_LEN}</span>{isDeload(w) ? <span className="chip blue">Deload</span> : <span className="muted">{bw === 3 ? 'Peak week' : 'Build'}</span>}</div>
        </div>

        {isDeload(w) && <Why tone="lime" icon="moon"><b>Deload week.</b> Weights at 90%, one set less, shorter runs. After 4 weeks of build, this is where fatigue drops and fitness shows up.</Why>}

        <div className="stack gap-8 stagger" key={w}>
          {DAY_SHORT.map((dn, k) => {
            const ss = plan.filter((x) => x.day === k)
            const isToday = w === cw && k === tIdx
            return (
              <div key={k} className="row gap-12" style={{ alignItems: 'stretch' }}>
                <div className="stack" style={{ width: 38, alignItems: 'center', paddingTop: 14 }}>
                  <span className="tiny" style={{ color: isToday ? 'var(--lime)' : 'var(--gray-2)' }}>{dn}</span>
                  <span className="num" style={{ fontSize: 16, color: isToday ? 'var(--lime)' : '#bbb' }}>{dateOf(p.startDate, w, k).getDate()}</span>
                </div>
                {ss.length ? (
                  <div className="grow stack gap-8">
                    {ss.map((x) => {
                      const done = doneKeys.has(x.key)
                      const missed = !done && (w < cw || (w === cw && k < tIdx))
                      return (
                        <button key={x.key} className="card tight press stack gap-8" style={{ textAlign: 'left', borderColor: isToday ? '#3a3a3a' : undefined }} onClick={() => setPreview(x)}>
                          <div className="row gap-12">
                            <div className={`sess-badge ${x.kind === 'run' ? 'run' : 'str'} ${done ? 'done' : ''}`} style={{ width: 40, height: 40 }}><Icon n={done ? 'check' : x.kind === 'run' ? 'run' : 'dumbbell'} s={19} w={done ? 3 : 1.8} /></div>
                            <div className="grow stack"><span style={{ fontWeight: 700 }}>{x.title}</span><span className="small muted">{x.kind === 'run' ? x.run!.summary : `${x.exercises.length} exercises`} · {x.durationMin} min</span></div>
                            {missed ? <span className="chip red">Missed</span> : isToday && !done ? <span className="chip on">Today</span> : null}
                          </div>
                          <span className="small dim" style={{ lineHeight: 1.4 }}>{x.why}</span>
                        </button>
                      )
                    })}
                  </div>
                ) : <div className="grow row" style={{ minHeight: 48, borderBottom: '1px dashed #222' }}><span className="small dim">Rest</span></div>}
              </div>
            )
          })}
          {plan.filter((x) => x.day == null && !doneKeys.has(x.key)).map((x) => (
            <div key={x.key} className="card tight row gap-12" style={{ opacity: .6 }}>
              <Icon n="skip" s={18} /><div className="grow stack"><span style={{ fontWeight: 700 }}>{x.title}</span><span className="small muted">{x.why}</span></div>
            </div>
          ))}
        </div>
      </div>

      <Sheet open={!!preview} onClose={() => setPreview(null)}>
        {preview && <SessionPreview s={preview} onStart={w === cw ? () => { const x = preview; setPreview(null); onStart(x) } : undefined} startLabel={preview.day === tIdx ? 'Start session' : 'Train it today'} />}
      </Sheet>

      <Sheet open={rules} onClose={() => setRules(false)}><HowItWorks /></Sheet>
    </div>
  )
}

export function HowItWorks() {
  const R = ({ t, c }: { t: string; c: string }) => (
    <div className="stack gap-4" style={{ padding: '12px 0', borderBottom: '1px solid #1f1f1f' }}>
      <span className="display d-xs lime">{t}</span>
      <span className="small" style={{ color: '#d6d6d6', lineHeight: 1.5 }}>{c}</span>
    </div>
  )
  return (
    <div className="stack gap-8">
      <span className="eyebrow">Transparent by design</span>
      <h3 className="display d-l">How your plan works</h3>
      <p className="small muted">No black box. These are the rules behind every suggestion.</p>
      <R t="Load goes up" c="Hit the top of the rep range on every set at RPE 8.5 or less: the weight goes up one step (2.5 kg upper body, 5 kg lower body, 2 kg dumbbells)." />
      <R t="Load holds" c="All reps done but RPE 9 or more: same weight once more. Inside the range: same weight, add reps." />
      <R t="Load steps back" c="2 sets under the bottom of the range, or 1 at RPE 9.5+: −5%. Clean reps before heavy reps." />
      <R t="Deload" c="Every 5th week: 90% of your loads, one set less, shorter runs. 4 weeks of build, 1 week to absorb it." />
      <R t="Lifting and running" c="Never legs two days in a row. No hard run the day after legs. No legs the day after a long run. Easy runs go after leg days to help recovery." />
      <R t="Paces" c="From your 5 km time: easy runs about 25% slower, long runs 30% slower, intervals at 5 km pace." />
      <R t="Missed sessions" c="The week reshuffles onto your free days. If it doesn’t fit, the least important session drops. Never two sessions in one day to catch up." />
      <R t="Fatigue guard" c="2 sessions in a row averaging RPE 9.5+: the app flags it and suggests an early deload." />
      <p className="tiny dim mt-8">Method: PHYSIQUE by Diogo</p>
    </div>
  )
}
