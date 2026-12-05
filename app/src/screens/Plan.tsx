// Program (v1.7, spec 7; v1.8 declutter): the week, the plan and the exercises in one tab, switched by a segmented
// control. Week: day by day, every session with its title and size (the why line lives in the session preview).
// Plan: the program, the next deload, the weeks ahead (deloads, the competition or target), the log and the rules.
// Exercises: the library, her program's moves first (Library.tsx).
// Android Back: Plan or Exercises go back to Week first, then the tab goes back to Today (App.tsx).
import { useMemo, useState, type CSSProperties } from 'react'
import { Icon, Qty, Sheet, Why, haptic, type IconName } from '../ui/kit'
import { DAY_SHORT, dateOf, fmtDay, fmtDur, fmtShort, parseIso, todayLocal, weekday } from '../engine/dates'
import { BLOCK_LEN, META, blockNum, blockWeek, deloadWeek, program, weekFocus, weekPlan } from '../engine/plan'
import { anchorOf } from '../engine/target'
import type { Log, PlannedSession, Profile } from '../engine/types'
import { currentWeek, useStore } from '../store'
import { useBack } from '../back'
import { SessionPreview } from './SessionPreview'
import { ExerciseList } from './Library'
import { LogDetail, logSummary } from '../ui/LogDetail'
import Programs from './Programs'
import { programLabel, visiblePresets } from '../engine/programs'
import './program.css'

type View = 'week' | 'plan' | 'exercises'
const VIEWS: [View, string][] = [['week', 'Week'], ['plan', 'Plan'], ['exercises', 'Exercises']]
/** Weeks listed under "Weeks ahead": this one and the 5 after it (a full block, so a deload is always in it). */
const AHEAD = 6

/** "Dec 7 to 13", "Dec 28 to Jan 3": US dates, no dash. */
function range(a: Date, b: Date): string {
  return a.getMonth() === b.getMonth() ? `${fmtShort(a)} to ${b.getDate()}` : `${fmtShort(a)} to ${fmtShort(b)}`
}

/** A week's training time, one format app-wide (engine/dates.ts fmtDur): "3h45", "55 min". Rounded to 5 min. */
function Hours({ min }: { min: number }) {
  return min < 60 ? <Qty v={Math.round(min)} u="min" size="s" /> : <Qty v={fmtDur(min, 5)} size="s" />
}
/** The program's line, 2 sentences at most: the rest is in the weeks ahead and the rules. */
const short = (line: string) => line.split(/(?<=\.)\s+/).slice(0, 2).join(' ')
const planned = (xs: PlannedSession[]) => xs.filter((x) => x.day != null)
const minutes = (xs: PlannedSession[]) => planned(xs).reduce((a, x) => a + x.durationMin, 0)

export default function Plan({ onStart, onOpen }: { onStart: (s: PlannedSession) => void; onOpen: (exId: string) => void }) {
  const { s } = useStore()
  const p = s.profile!
  const cw = currentWeek(p)
  const [view, setView] = useState<View>('week')
  const [w, setW] = useState(cw)
  const [preview, setPreview] = useState<PlannedSession | null>(null)
  const [rules, setRules] = useState(false)
  const [logOpen, setLogOpen] = useState<Log | null>(null)
  const [history, setHistory] = useState(false)
  const [programs, setPrograms] = useState(false) // v1.8: Programs by goal, over the tab
  const tIdx = weekday(todayLocal())
  // Android Back on Plan or Exercises: the week first
  useBack(view !== 'week', () => setView('week'))
  const show = (v: View) => { if (v === view) return; haptic.pick(); setView(v) }
  const openWeek = (x: number) => { haptic.tap(); setW(x); setView('week') }

  return (
    <div className="screen program">
      <div className="top"><span className="display d-l">Program</span></div>
      <div className="seg prog-seg" role="tablist" aria-label="Program">
        {VIEWS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => show(k)}>{label}</button>
        ))}
      </div>

      {view === 'week' && <WeekView p={p} w={w} cw={cw} setW={setW} onPreview={setPreview} onLog={setLogOpen} />}
      {view === 'plan' && <PlanView p={p} cw={cw} onWeek={openWeek} onRules={() => { haptic.tap(); setRules(true) }} onHistory={() => { haptic.tap(); setHistory(true) }} onPrograms={() => { haptic.tap(); setPrograms(true) }} />}
      {view === 'exercises' && <ExerciseList onOpen={onOpen} />}

      <Sheet open={!!preview} onClose={() => setPreview(null)}>
        {preview && <SessionPreview s={preview} onStart={preview.week === cw ? () => { const x = preview; setPreview(null); onStart(x) } : undefined} startLabel={preview.day === tIdx ? 'Start session' : 'Train it today'} />}
      </Sheet>
      <Sheet open={rules} onClose={() => setRules(false)}><HowItWorks /></Sheet>
      {programs && <Programs onClose={() => setPrograms(false)} />}
      <Sheet open={!!logOpen} onClose={() => setLogOpen(null)}>{logOpen && <LogDetail log={logOpen} />}</Sheet>
      <Sheet open={history} onClose={() => setHistory(false)}>
        <div className="stack gap-12">
          <span className="eyebrow">History</span>
          <h3 className="display d-m">Your sessions</h3>
          <div className="tile" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
            {[...s.logs].sort((a, b) => b.date.localeCompare(a.date)).map((l) => (
              <button key={l.key} className="li" onClick={() => { haptic.tap(); setHistory(false); setLogOpen(l) }}>
                <div className={`sess-badge ${l.type === 'run' ? 'run' : 'str'} done`} style={{ width: 36, height: 36 }}><Icon n={l.type === 'run' ? 'run' : 'dumbbell'} s={17} /></div>
                <div className="grow stack"><span className="tile-title">{META[l.sessionId].title}</span><span className="tile-sub">{fmtDay(parseIso(l.date))} · {logSummary(l)}</span></div>
                <Icon n="chevron" s={16} />
              </button>
            ))}
          </div>
        </div>
      </Sheet>
    </div>
  )
}

// ---------------------------------------------------------------- Week: day by day
function WeekView({ p, w, cw, setW, onPreview, onLog }: { p: Profile; w: number; cw: number; setW: (w: number) => void; onPreview: (x: PlannedSession) => void; onLog: (l: Log) => void }) {
  const { s, d } = useStore()
  const plan = useMemo(() => weekPlan(p, w, s.weeks[w], s.logs), [p, w, s.weeks, s.logs])
  const logOf = new Map(s.logs.map((l) => [l.key, l]))
  const tIdx = weekday(todayLocal())
  const bw = blockWeek(w)
  const deload = deloadWeek(p, w)
  const focus = useMemo(() => weekFocus(p, w, s.logs), [p, w, s.logs])
  const ov = s.weeks[w]
  const away = ov?.setup === 'dumbbells'
  const count = planned(plan).length
  const toggleAway = () => {
    haptic.tap()
    d({ t: 'week', w, ov: { assign: ov?.assign ?? {}, note: ov?.note ?? '', seen: ov?.seen ?? true, setup: away ? undefined : 'dumbbells' } })
  }
  const go = (x: number) => { haptic.tap(); setW(Math.max(0, x)) }

  return (
    <div className="stack gap-12">
      <div className="tile pw-head">
        <div className="row between gap-12">
          <button className="icon-btn" aria-label="Previous week" onClick={() => go(w - 1)} disabled={w === 0}><Icon n="back" s={18} /></button>
          <div className="stack center">
            <span className="display pw-title">{w === cw ? 'This week' : w === cw + 1 ? 'Next week' : w === cw - 1 ? 'Last week' : `Week ${w + 1}`}</span>
            <span className="small muted">{range(dateOf(p.startDate, w, 0), dateOf(p.startDate, w, 6))}</span>
          </div>
          <button className="icon-btn" aria-label="Next week" onClick={() => go(w + 1)}><Icon n="chevron" s={18} /></button>
        </div>
        <div className="block-bar">{Array.from({ length: BLOCK_LEN }, (_, k) => <div key={k} className={`${k < bw ? 'past' : ''} ${k === bw ? 'cur' : ''} ${k === BLOCK_LEN - 1 ? 'deload' : ''}`} />)}</div>
        <div className="tile-foot">
          <Qty v={count} u={count === 1 ? 'session' : 'sessions'} size="s" />
          {deload && <span className="chip blue">Deload week</span>}
          <Hours min={minutes(plan)} />
        </div>
      </div>

      {/* One week line at most: the most important event (an early deload, the race countdown, a comeback, then a goal ramp) */}
      {focus.length > 0 && <Why icon="calendar">{focus[0]}</Why>}
      {w >= cw && plan.some((x) => x.kind === 'strength') && p.setup !== 'dumbbells' && (
        <button className="tile row gap-12 pw-away" role="switch" aria-checked={away} onClick={toggleAway}>
          <Icon n="home" s={18} />
          <span className="grow tile-title">{away ? 'Travel week: dumbbells only' : 'Away or no gym this week?'}</span>
          <span className={`toggle ${away ? 'on' : ''}`} />
        </button>
      )}

      <div className="pw-days stagger" key={w}>
        {DAY_SHORT.map((dn, k) => {
          const ss = plan.filter((x) => x.day === k)
          const isToday = w === cw && k === tIdx
          const before = w === 0 && p.firstDay != null && k < p.firstDay
          return (
            <div key={k} className={`pw-day ${isToday ? 'is-today' : ''}`}>
              <div className="pw-date"><span className="tiny">{dn}</span><span className="num">{dateOf(p.startDate, w, k).getDate()}</span></div>
              {ss.length ? (
                <div className="grow stack gap-8">
                  {ss.map((x) => {
                    const log = logOf.get(x.key)
                    const missed = !log && (w < cw || (w === cw && k < tIdx))
                    return (
                      <button key={x.key} className="tile pw-sess" onClick={() => { haptic.tap(); if (log) onLog(log); else onPreview(x) }}>
                        <div className="row gap-12">
                          <div className={`sess-badge ${x.kind === 'run' ? 'run' : 'str'} ${log ? 'done' : ''}`} style={{ width: 40, height: 40 }}><Icon n={log ? 'check' : x.kind === 'run' ? 'run' : 'dumbbell'} s={19} /></div>
                          <div className="grow stack"><span className="tile-title">{x.title}</span><span className="tile-sub">{log ? logSummary(log) : planSub(x)}</span></div>
                          {log ? <span className="chip cyan">See log</span> : missed ? <span className="chip">Missed</span> : isToday ? <span className="chip on">Today</span> : null}
                        </div>
                      </button>
                    )
                  })}
                </div>
              ) : <div className="pw-rest"><span>{before ? 'Before you joined' : 'Rest'}</span></div>}
            </div>
          )
        })}
        {plan.filter((x) => x.day == null && !logOf.has(x.key)).map((x) => (
          <div key={x.key} className="tile row gap-12 pw-dropped">
            <span className="ico-circle sm"><Icon n="skip" s={18} /></span>
            <div className="grow stack"><span className="tile-title">{x.title}</span><span className="tile-sub">{x.why}</span></div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** "40 min easy" already holds the time: the minutes show once. From 60 min: "5 exercises · 1h10". */
function planSub(x: PlannedSession): string {
  const sum = x.kind === 'run' ? x.run!.summary : `${x.exercises.length} exercises`
  return sum.includes(fmtDur(x.durationMin)) ? sum : `${sum} · ${fmtDur(x.durationMin)}`
}

// ---------------------------------------------------------------- Plan: the program and the weeks ahead
function PlanView({ p, cw, onWeek, onRules, onHistory, onPrograms }: { p: Profile; cw: number; onWeek: (w: number) => void; onRules: () => void; onHistory: () => void; onPrograms: () => void }) {
  const { s } = useStore()
  const prog = useMemo(() => program(p, cw, s.logs), [p, cw, s.logs])
  const bw = blockWeek(cw)
  const anchor = anchorOf(p)
  // The next deload: this week, or the first one after it (an early deload counts)
  const next = Array.from({ length: 2 * BLOCK_LEN }, (_, k) => cw + k).find((x) => deloadWeek(p, x)) ?? cw + BLOCK_LEN - bw - 1
  const toDeload = next - cw
  const weeks = useMemo(() => {
    const xs = Array.from({ length: AHEAD }, (_, k) => cw + k)
    if (anchor && anchor.week >= cw + AHEAD) xs.push(anchor.week)
    return xs.map((x) => ({
      x, deload: deloadWeek(p, x), name: program(p, x, s.logs).name,
      n: planned(weekPlan(p, x, s.weeks[x], s.logs)).length,
    }))
  }, [p, cw, s.weeks, s.logs, anchor?.week]) // eslint-disable-line react-hooks/exhaustive-deps
  const photo = p.mode === 'hybrid' ? '/media/run.jpg' : '/media/gym.jpg'
  const logs = s.logs.length

  return (
    <div className="stack gap-12">
      <div className="tile tile-photo prog-card" style={{ '--img': `url(${photo})` } as CSSProperties}>
        <span className="eyebrow">Block {blockNum(cw) + 1} · week {bw + 1} of {BLOCK_LEN}</span>
        <h2 className="display prog-name">{prog.name}</h2>
        <p className="prog-line">{short(prog.line)}</p>
        <div className="block-bar">{Array.from({ length: BLOCK_LEN }, (_, k) => <div key={k} className={`${k < bw ? 'past' : ''} ${k === bw ? 'cur' : ''} ${k === BLOCK_LEN - 1 ? 'deload' : ''}`} />)}</div>
      </div>

      {/* "This week" (sessions and time) lives on the Week tab: the plan shows what is ahead */}
      <div className="tile-grid">
        <div className={`tile stat-tile tone-blue ${logs > 0 ? '' : 'wide'}`}>
          <Icon n="deload" s={22} />
          {toDeload === 0 ? <Qty v={90} u="% loads" /> : <Qty v={toDeload} u={toDeload === 1 ? 'week' : 'weeks'} />}
          <span className="tile-title">{toDeload === 0 ? 'Deload week' : 'To your deload'}</span>
          <span className="tile-sub">{toDeload === 0 ? '1 set less, shorter runs.' : `${fmtShort(dateOf(p.startDate, next, 0))}: 90% loads, 1 set less.`}</span>
        </div>
        {logs > 0 && (
          <button className="tile stat-tile" onClick={onHistory}>
            <Icon n="list" s={22} />
            <Qty v={logs} u="logged" />
            <span className="tile-title">Your sessions</span>
            <span className="tile-sub">Every set and run</span>
          </button>
        )}
      </div>
      {/* v1.8: the program library and Build your own (Programs.tsx) */}
      <button className="tile li prog-programs" onClick={onPrograms}>
        <span className="ico-circle sm"><Icon n="plan" s={18} /></span>
        <span className="grow stack"><span className="tile-title">Programs by goal</span><span className="tile-sub">{programLabel(p)} · {visiblePresets(s).length} programs, or build your own</span></span>
        <Icon n="chevron" s={16} />
      </button>
      <button className="tile li prog-rules" onClick={onRules}>
        <span className="ico-circle sm"><Icon n="info" s={18} /></span>
        <span className="grow stack"><span className="tile-title">How your plan works</span><span className="tile-sub">{RULES.length} rules behind every load and run</span></span>
        <Icon n="chevron" s={16} />
      </button>

      <h3 className="sec-title">Weeks ahead</h3>
      <div className="tile prog-weeks">
        {weeks.map(({ x, deload, name, n }) => {
          const isAnchor = anchor != null && anchor.week === x
          const icon: IconName = isAnchor ? (anchor.kind === 'race' ? 'trophy' : 'target') : deload ? 'deload' : x === cw ? 'today' : 'calendar'
          const sub = isAnchor ? `${anchor.label} · ${fmtDay(anchor.date)}` : deload ? 'Deload · 90% loads, 1 set less' : name
          return (
            <button key={x} className={`li ${deload && !isAnchor ? 'is-deload' : ''} ${isAnchor ? 'is-anchor' : ''}`} onClick={() => onWeek(x)}>
              <span className="ico-circle sm"><Icon n={icon} s={18} /></span>
              <span className="grow stack">
                <span className="tile-title">{x === cw ? 'This week' : `Week ${x + 1}`} · {fmtShort(dateOf(p.startDate, x, 0))}</span>
                <span className="tile-sub">{sub}</span>
              </span>
              <Qty v={n} u={n === 1 ? 'session' : 'sessions'} size="s" />
              <Icon n="chevron" s={16} />
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- How your plan works (also opened from Today and Profile)
/** The rules behind every suggestion, as the engine applies them (docs/coaching-engine.md). */
const RULES: [string, string][] = [
  ['Start weights', 'Before session 1, the guide asks your best recent set on each main lift, once. Your first load leaves about 3 reps in the tank. “I don’t know” starts light: an empty 20 kg bar (40 kg on deadlifts) or 8 kg dumbbells, then add weight each set until 2 or 3 reps are left.'],
  ['Load goes up', 'Hit the top of the rep range on every set at RPE 8.5 or less: the weight goes up one step (2.5 kg upper body, 5 kg lower body, 2 kg dumbbells).'],
  ['Load holds', 'All reps done but RPE 9 or more: same weight once more. Inside the range: same weight, add reps.'],
  ['Load steps back', 'Missed reps 2 sessions in a row at the same weight: −5%. One bad day is noise, two is a signal.'],
  ['Warm-up', 'Main lifts start with 2 to 3 lighter ramp-up sets, calculated from your work weight. Session times include them, plus 10 min of general warm-up.'],
  ['Deload', 'Every 5th week: 90% of your loads, 1 fewer set, shorter runs. Brought forward if 3 fatigue signals stack up in 10 days: hard lifting sessions, easy runs that felt hard, tired or sore check-ins.'],
  ['Comeback', 'After 12 days off or more, loads restart at 60 to 80% and runs at 40 to 70% of your usual, then climb back about 10% a week.'],
  ['Pain', 'Report pain at the end of a session: moves that load the zone are swapped or lightened, runs shortened, until 2 sessions in a row are pain-free. 3 reports in 3 weeks: see a physical therapist.'],
  ['Lifting and running', 'Never legs two days in a row. No hard run the day after legs. No legs the day after a long run. Easy runs go after leg days to help recovery.'],
  ['Running volume', 'Never more than 10% above your highest weekly run time of the last 2 weeks. Easy runs that felt hard or ran above zone 2: same duration next week.'],
  ['Paces', 'From your 5 km time, then from your real runs: the easy pace guide follows your last 3 easy runs, intervals adjust to how hard they felt.'],
  ['Priority', 'Strength first, balanced or running first. One quality grows while the other holds: about a third less lifting volume keeps strength while running leads.'],
  ['Competition', 'Running and hybrid races: 8 weeks out, a race block with longer long runs and lifting at maintenance. Last 2 weeks: a taper, 30% then 50% less running, no heavy legs 3 days before. Strength meets and physique shows: a countdown, your training stays the same.'],
  ['Target', 'It ends on a deload week, 10, 15 or 20 weeks out, so you test fresh. Lift heavier: your squat goes first with 1 extra set. Run faster: 1 extra interval. Run longer: your long run grows 10% in build weeks. Other targets: your training stays the same.'],
  ['Goal change', 'A new goal starts today if you have not trained this week, else next Monday. Week 1 starts at half the new plan at least, then running or lifting rises about 20% a week over 1 to 3 weeks. Deload and race weeks pause the climb. Less training applies at once.'],
  ['Missed sessions', 'The week reshuffles onto your free days. If it doesn’t fit, the least important session drops. Never two sessions in one day to catch up.'],
]

export function HowItWorks() {
  return (
    <div className="stack gap-8 rules">
      <span className="eyebrow">Transparent by design</span>
      <h3 className="display d-l">How your plan works</h3>
      <div className="tile">
        {RULES.map(([t, c]) => (
          <div key={t} className="li rule-row">
            <span className="tile-title">{t}</span>
            <span className="rule-text">{c}</span>
          </div>
        ))}
      </div>
      <p className="tiny dim mt-8">Method: PHYSIQUE by Diogo</p>
    </div>
  )
}
