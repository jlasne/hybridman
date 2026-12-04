import { useMemo, useState } from 'react'
import { Icon, Sheet, Why } from '../ui/kit'
import { DAY_SHORT, dateOf, todayLocal, weekday } from '../engine/dates'
import { BLOCK_LEN, blockKind, blockWeek, deloadWeek, program, weekFocus, weekPlan } from '../engine/plan'
import { haptic } from '../ui/kit'
import type { PlannedSession } from '../engine/types'
import { currentWeek, useStore } from '../store'
import { SessionPreview } from './SessionPreview'
import { LogDetail, logSummary } from '../ui/LogDetail'
import { fmtDate, parseIso } from '../engine/dates'
import { META } from '../engine/plan'
import type { Log } from '../engine/types'

export default function Plan({ onStart }: { onStart: (s: PlannedSession) => void }) {
  const { s, d } = useStore()
  const p = s.profile!
  const cw = currentWeek(p)
  const [w, setW] = useState(cw)
  const [preview, setPreview] = useState<PlannedSession | null>(null)
  const [rules, setRules] = useState(false)
  const [logOpen, setLogOpen] = useState<Log | null>(null)
  const [history, setHistory] = useState(false)
  const logOf = (key: string) => s.logs.find((l) => l.key === key)
  const plan = useMemo(() => weekPlan(p, w, s.weeks[w], s.logs), [p, w, s.weeks, s.logs])
  const doneKeys = new Set(s.logs.map((l) => l.key))
  const tIdx = weekday(todayLocal())
  const mon = dateOf(p.startDate, w, 0)
  const sun = dateOf(p.startDate, w, 6)
  const fmt = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  const bw = blockWeek(w)
  const deload = deloadWeek(p, w)
  const focus = useMemo(() => weekFocus(p, w, s.logs), [p, w, s.logs])
  const prog = useMemo(() => program(p, w, s.logs), [p, w, s.logs])
  const ov = s.weeks[w]
  const away = ov?.setup === 'dumbbells'
  const toggleAway = () => {
    haptic.tap()
    d({ t: 'week', w, ov: { assign: ov?.assign ?? {}, note: ov?.note ?? '', seen: ov?.seen ?? true, setup: away ? undefined : 'dumbbells' } })
  }

  return (
    <div className="screen">
      <div className="top">
        <div className="stack"><span className="display d-l">Plan</span><span className="tiny dim">Built on Diogo’s method</span></div>
        <button className="btn sm" onClick={() => { haptic.tap(); setRules(true) }}><Icon n="info" s={16} /> How it works</button>
      </div>

      <div className="stack gap-16">
        <div className="stack gap-4">
          <span className="eyebrow">Your program</span>
          <span className="display d-m">{prog.name}</span>
          <span className="small muted" style={{ lineHeight: 1.45 }}>{prog.line}</span>
        </div>
        {s.logs.length > 0 && <button className="card tight row gap-12" style={{ textAlign: 'left', color: 'inherit' }} onClick={() => { haptic.tap(); setHistory(true) }}><Icon n="check" s={18} /><span className="grow small"><b>Your sessions</b> <span className="muted">{s.logs.length} logged: tap to see every set and run</span></span><Icon n="chevron" s={16} /></button>}
        <div className="card stack gap-12">
          <div className="row between">
            <button className="icon-btn" aria-label="Previous week" onClick={() => { haptic.tap(); setW(Math.max(0, w - 1)) }} disabled={w === 0} style={{ opacity: w === 0 ? .3 : 1 }}><Icon n="back" s={18} /></button>
            <div className="stack center">
              <span className="display d-m">{w === cw ? 'This week' : w === cw + 1 ? 'Next week' : `Week ${w + 1}`}</span>
              <span className="small muted">{fmt(mon)} – {fmt(sun)}</span>
            </div>
            <button className="icon-btn" aria-label="Next week" onClick={() => { haptic.tap(); setW(w + 1) }}><Icon n="chevron" s={18} /></button>
          </div>
          <div className="block-bar">{Array.from({ length: BLOCK_LEN }, (_, k) => <div key={k} className={`${k < bw ? 'past' : ''} ${k === bw ? 'cur' : ''} ${k === BLOCK_LEN - 1 ? 'deload' : ''}`} />)}</div>
          <div className="row between small"><span className="muted">Block {Math.floor(w / BLOCK_LEN) + 1}{p.mode === 'hybrid' && p.experience !== 'beginner' ? ` · ${blockKind(p, w)}` : ''} · week {bw + 1} of {BLOCK_LEN}</span>{deload ? <span className="chip blue">Deload</span> : <span className="muted">{bw === 3 ? 'Peak week' : 'Build'}</span>}</div>
        </div>

        {focus.map((f, k) => <Why key={k} icon="calendar">{f}</Why>)}
        {w >= cw && plan.some((x) => x.kind === 'strength') && p.setup !== 'dumbbells' && (
          <button className="card tight row gap-12" style={{ textAlign: 'left', color: 'inherit' }} onClick={toggleAway}>
            <Icon n="calendar" s={18} />
            <span className="grow small">{away ? <><b>Travel week on.</b> <span className="muted">Dumbbell version of every session. Tap to switch back.</span></> : <><b>Away or no gym this week?</b> <span className="muted">Switch to a dumbbell version in 1 tap.</span></>}</span>
            <span className={`toggle ${away ? 'on' : ''}`} />
          </button>
        )}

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
                        <button key={x.key} className="card tight press stack gap-8" style={{ textAlign: 'left', borderColor: isToday ? '#3a3a3a' : undefined }} onClick={() => { haptic.tap(); const l = done ? logOf(x.key) : undefined; if (l) setLogOpen(l); else setPreview(x) }}>
                          <div className="row gap-12">
                            <div className={`sess-badge ${x.kind === 'run' ? 'run' : 'str'} ${done ? 'done' : ''}`} style={{ width: 40, height: 40 }}><Icon n={done ? 'check' : x.kind === 'run' ? 'run' : 'dumbbell'} s={19} w={done ? 3 : 1.8} /></div>
                            <div className="grow stack"><span style={{ fontWeight: 700 }}>{x.title}</span><span className="small muted">{done && logOf(x.key) ? logSummary(logOf(x.key)!) : planSub(x)}</span></div>
                            {done ? <span className="chip lime-o">See log</span> : missed ? <span className="chip red">Missed</span> : isToday && !done ? <span className="chip on">Today</span> : null}
                          </div>
                          <span className="small dim" style={{ lineHeight: 1.4 }}>{x.why}</span>
                        </button>
                      )
                    })}
                  </div>
                ) : <div className="grow row" style={{ minHeight: 48, borderBottom: '1px dashed #222' }}><span className="small dim">{w === 0 && p.firstDay != null && k < p.firstDay ? 'Before you joined' : 'Rest'}</span></div>}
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
      <Sheet open={!!logOpen} onClose={() => setLogOpen(null)}>{logOpen && <LogDetail log={logOpen} />}</Sheet>
      <Sheet open={history} onClose={() => setHistory(false)}>
        <div className="stack gap-12">
          <span className="eyebrow">History</span>
          <h3 className="display d-m">Your sessions</h3>
          {s.logs.length ? (
            <div className="list" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
              {[...s.logs].sort((a, b) => b.date.localeCompare(a.date)).map((l) => (
                <button key={l.key} className="li" onClick={() => { haptic.tap(); setHistory(false); setLogOpen(l) }}>
                  <div className={`sess-badge ${l.type === 'run' ? 'run' : 'str'} done`} style={{ width: 36, height: 36 }}><Icon n={l.type === 'run' ? 'run' : 'dumbbell'} s={17} /></div>
                  <div className="grow stack"><span style={{ fontWeight: 700 }}>{META[l.sessionId].title}</span><span className="small muted">{fmtDate(parseIso(l.date))} · {logSummary(l)}</span></div>
                  <Icon n="chevron" s={14} />
                </button>
              ))}
            </div>
          ) : <p className="small muted">Your logged sessions show up here.</p>}
        </div>
      </Sheet>
    </div>
  )
}

function R({ t, c }: { t: string; c: string }) {
  return (
    <div className="stack gap-4" style={{ padding: '12px 0', borderBottom: '1px solid #1f1f1f' }}>
      <span className="display d-xs lime">{t}</span>
      <span className="small" style={{ color: '#d6d6d6', lineHeight: 1.5 }}>{c}</span>
    </div>
  )
}

/** "40 min easy" already holds the time: the minutes show once. */
function planSub(x: PlannedSession): string {
  const sum = x.kind === 'run' ? x.run!.summary : `${x.exercises.length} exercises`
  return sum.includes(`${x.durationMin} min`) ? sum : `${sum} · ${x.durationMin} min`
}

export function HowItWorks() {
  return (
    <div className="stack gap-8">
      <span className="eyebrow">Transparent by design</span>
      <h3 className="display d-l">How your plan works</h3>
      <p className="small muted">No black box. These are the rules behind every suggestion.</p>
      <R t="Start weights" c="A main lift with no history gets 1 question before the session: your heaviest recent set. The first load leaves about 3 reps in the tank. New lifters start with an empty 20 kg bar (40 kg on deadlifts) or 8 to 10 kg dumbbells." />
      <R t="Load goes up" c="Hit the top of the rep range on every set at RPE 8.5 or less: the weight goes up one step (2.5 kg upper body, 5 kg lower body, 2 kg dumbbells)." />
      <R t="Load holds" c="All reps done but RPE 9 or more: same weight once more. Inside the range: same weight, add reps." />
      <R t="Load steps back" c="Missed reps 2 sessions in a row at the same weight: −5%. One bad day is noise, two is a signal." />
      <R t="Warm-up" c="Main lifts start with 2 to 3 lighter ramp-up sets, calculated from your work weight." />
      <R t="Deload" c="Every 5th week: 90% of your loads, 1 fewer set, shorter runs. Brought forward if 3 fatigue signals stack up in 10 days: hard lifting sessions, easy runs that felt hard, tired or sore check-ins." />
      <R t="Comeback" c="After 12 days off or more, loads restart at 60 to 80% and runs at 40 to 70% of your usual, then climb back about 10% a week." />
      <R t="Pain" c="Report pain at the end of a session: moves that load the zone are swapped or lightened, runs shortened, until 2 sessions in a row are pain-free. 3 reports in 3 weeks: see a physical therapist." />
      <R t="Lifting and running" c="Never legs two days in a row. No hard run the day after legs. No legs the day after a long run. Easy runs go after leg days to help recovery." />
      <R t="Running volume" c="Never more than 10% above your highest weekly run time of the last 2 weeks. Easy runs that felt hard or ran above zone 2: same duration next week." />
      <R t="Paces" c="From your 5 km time, then from your real runs: the easy pace guide follows your last 3 easy runs, intervals adjust to how hard they felt." />
      <R t="Priority" c="Strength first, balanced or running first. One quality grows while the other holds: about a third less lifting volume keeps strength while running leads." />
      <R t="Race" c="8 weeks out: race block, longer long runs, lifting at maintenance. Last 2 weeks: taper, 30% then 50% less running, no heavy legs 3 days before." />
      <R t="Missed sessions" c="The week reshuffles onto your free days. If it doesn’t fit, the least important session drops. Never two sessions in one day to catch up." />
      <p className="tiny dim mt-8">Method: PHYSIQUE by Diogo</p>
    </div>
  )
}
