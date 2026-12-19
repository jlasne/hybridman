// Program (v1.7, spec 7; v1.8 declutter): the week, the plan and the exercises in one tab, switched by a segmented
// control. Week: day by day from the day she joined, every session with its title and size (the why line lives in the
// session preview), then "Do another session" and "This week is different?" (beta 6, founder R4 and R5).
// Plan (founder R6): the program, the current block's 4 weeks (the next block shows in its last week), the programs
// and the log. The rules live in Profile (HowItWorks, below).
// Exercises: the library, her program's moves first (Library.tsx).
// Founder 2026-12-12: 2 views, Block (the block in progress) and Exercises. A week is a detail of the block: a tap on a week
// opens it, with its arrows to move between weeks. Android Back: the week goes back to Block, Exercises to Block, then Today.
import { useMemo, useState, type CSSProperties } from 'react'
import { Icon, Qty, Sheet, Toast, Why, haptic, type IconName } from '../ui/kit'
import { DAY_LONG, DAY_SHORT, dateOf, fmtDay, fmtDur, fmtShort, iso, parseIso, todayLocal, weekday } from '../engine/dates'
import { AWAY_LABEL, awayRange, currentAway, isOff } from '../engine/away'
import { AwaySheet } from '../ui/AwaySheet'
import { META, blockLen, blockNum, blockPos, blockWeek, deloadWeek, program, weekFocus, weekPlan } from '../engine/plan'
import { blockStory } from '../engine/blockStory'
import { anchorOf } from '../engine/target'
import type { Log, PlannedSession, Profile } from '../engine/types'
import { currentWeek, useStore } from '../store'
import { useBack } from '../back'
import { DoneActions, SessionPreview } from './SessionPreview'
import { ExerciseList } from './Library'
import { LogDetail, logSummary } from '../ui/LogDetail'
import Programs from './Programs'
import './program.css'
import { distUnitOf, loadUnitOf, type LoadUnit } from '../engine/units'

type View = 'week' | 'plan' | 'macro' | 'exercises'
const VIEWS: [View, string][] = [['plan', 'Block'], ['macro', 'Plan'], ['exercises', 'Exercises']]

/** "Dec 7 to 13", "Dec 28 to Jan 3": US dates, no dash. */
function range(a: Date, b: Date): string {
  return a.getMonth() === b.getMonth() ? `${fmtShort(a)} to ${b.getDate()}` : `${fmtShort(a)} to ${fmtShort(b)}`
}

/** A week's training time, one format app-wide (engine/dates.ts fmtDur): "3h45", "55 min". Rounded to 5 min. */
function Hours({ min }: { min: number }) {
  return min < 60 ? <Qty v={Math.round(min)} u="min" size="s" /> : <Qty v={fmtDur(min, 5)} size="s" />
}
const planned = (xs: PlannedSession[]) => xs.filter((x) => x.day != null)
const minutes = (xs: PlannedSession[]) => planned(xs).reduce((a, x) => a + x.durationMin, 0)

export default function Plan({ onStart, onOpen }: { onStart: (s: PlannedSession, resume?: boolean) => void; onOpen: (exId: string) => void }) {
  const { s } = useStore()
  const p = s.profile!
  const cw = currentWeek(p)
  const [view, setView] = useState<View>('plan')
  const [w, setW] = useState(cw)
  const [preview, setPreview] = useState<PlannedSession | null>(null)
  const [logOpen, setLogOpen] = useState<Log | null>(null)
  const [history, setHistory] = useState(false)
  const [programs, setPrograms] = useState<false | 'list' | 'build'>(false) // v1.8: Programs by goal, over the tab; 'build': Build your own (founder R2)
  const tIdx = weekday(todayLocal())
  // Android Back on a week or Exercises: the block first
  useBack(view !== 'plan', () => setView('plan'))
  const show = (v: View) => { if (v === view) return; haptic.pick(); setView(v) }
  const openWeek = (x: number) => { haptic.tap(); setW(x); setView('week') }

  return (
    <div className="screen program">
      <div className="top"><span className="display d-l">Program</span></div>
      <div className="seg prog-seg" role="tablist" aria-label="Program">
        {VIEWS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={view === k || (k === 'plan' && view === 'week')} className={view === k || (k === 'plan' && view === 'week') ? 'on' : ''} onClick={() => show(k)}>{label}</button>
        ))}
      </div>

      {view === 'week' && <button className="link pw-back" onClick={() => { haptic.tap(); setView('plan') }}><Icon n="back" s={14} /> Block</button>}
      {view === 'week' && <WeekView p={p} w={w} cw={cw} setW={setW} onPreview={setPreview} onLog={setLogOpen} onStart={(x) => onStart(x)} />}
      {view === 'plan' && <PlanView p={p} cw={cw} onWeek={openWeek} onHistory={() => { haptic.tap(); setHistory(true) }} onPrograms={(build) => { haptic.tap(); setPrograms(build ? 'build' : 'list') }} />}
      {view === 'macro' && <MacroView p={p} cw={cw} />}
      {view === 'exercises' && <ExerciseList onOpen={onOpen} />}

      <Sheet open={!!preview} onClose={() => setPreview(null)}>
        {preview && <SessionPreview s={preview} onStart={preview.week === cw ? () => { const x = preview; setPreview(null); onStart(x) } : undefined} startLabel={preview.day === tIdx ? 'Start session' : 'Train it today'}
          onReopen={(x) => { setPreview(null); onStart(x, true) }} onEdited={setPreview} />}
      </Sheet>
      {programs && <Programs build={programs === 'build'} onClose={() => setPrograms(false)} />}
      {/* A done session (founder R1): add sets or remove it. Reopening needs its planned session; an old log only removes. */}
      <Sheet open={!!logOpen} onClose={() => setLogOpen(null)}>{logOpen && <>
        <LogDetail log={logOpen} lu={loadUnitOf(p)} du={distUnitOf(p)} />
        <DoneActions log={logOpen} session={weekPlan(p, logOpen.week, s.weeks[logOpen.week], s.logs).find((x) => x.key === logOpen.key)}
          onReopen={(x) => { setLogOpen(null); onStart(x, true) }} onRemoved={() => setLogOpen(null)} />
      </>}</Sheet>
      <Sheet open={history} onClose={() => setHistory(false)}>
        <div className="stack gap-12">
          <span className="eyebrow">History</span>
          <h3 className="display d-m">Your sessions</h3>
          <div className="tile" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
            {[...s.logs].sort((a, b) => b.date.localeCompare(a.date)).map((l) => (
              <button key={l.key} className="li" onClick={() => { haptic.tap(); setHistory(false); setLogOpen(l) }}>
                <div className={`sess-badge ${l.type === 'run' ? 'run' : 'str'} done`} style={{ width: 36, height: 36 }}><Icon n={l.type === 'run' ? 'run' : 'dumbbell'} s={17} /></div>
                <div className="grow stack"><span className="tile-title">{META[l.sessionId].title}</span><span className="tile-sub">{fmtDay(parseIso(l.date))} · {logSummary(l, loadUnitOf(p), distUnitOf(p))}</span></div>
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
function WeekView({ p, w, cw, setW, onPreview, onLog, onStart }: { p: Profile; w: number; cw: number; setW: (w: number) => void; onPreview: (x: PlannedSession) => void; onLog: (l: Log) => void; onStart: (x: PlannedSession) => void }) {
  const { s } = useStore()
  const plan = useMemo(() => weekPlan(p, w, s.weeks[w], s.logs), [p, w, s.weeks, s.logs])
  const logOf = new Map(s.logs.map((l) => [l.key, l]))
  const tIdx = weekday(todayLocal())
  const bw = blockWeek(p, w), bl = blockLen(p, w)
  const deload = deloadWeek(p, w)
  const focus = useMemo(() => weekFocus(p, w, s.logs), [p, w, s.logs])
  const count = planned(plan).length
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
        <div className="block-bar">{Array.from({ length: bl }, (_, k) => <div key={k} className={`${k < bw ? 'past' : ''} ${k === bw ? 'cur' : ''} ${k === bl - 1 ? 'deload' : ''}`} />)}</div>
        <div className="tile-foot">
          <Qty v={count} u={count === 1 ? 'session' : 'sessions'} size="s" />
          {deload && <span className="chip blue">Deload week</span>}
          <Hours min={minutes(plan)} />
        </div>
      </div>

      {/* One week line at most: the most important event (an early deload, the race countdown, a comeback, then a goal ramp) */}
      {focus.length > 0 && <Why icon="calendar">{focus[0]}</Why>}

      <div className="pw-days stagger" key={w}>
        {DAY_SHORT.map((dn, k) => {
          const ss = plan.filter((x) => x.day === k)
          const isToday = w === cw && k === tIdx
          // Founder R5: the days before she joined are not shown; rest days stay
          if (w === 0 && p.firstDay != null && k < p.firstDay && !ss.length) return null
          return (
            <div key={k} className={`pw-day ${isToday ? 'is-today' : ''} ${ss.length ? '' : 'is-rest'}`}>
              <div className="pw-date"><span className="tiny">{dn}</span><span className="num">{dateOf(p.startDate, w, k).getDate()}</span></div>
              {ss.length ? (
                <div className="grow stack gap-8">
                  {ss.map((x) => {
                    const log = logOf.get(x.key)
                    const missed = !log && (w < cw || (w === cw && k < tIdx))
                    return (
                      <button key={x.key} className="tile pw-sess" onClick={() => { haptic.tap(); if (log) onLog(log); else onPreview(x) }}>
                        <div className="row gap-12">
                          <div className={`sess-badge ${x.kind === 'run' ? 'run' : 'str'} ${log ? 'done' : ''}`} style={{ width: 36, height: 36 }}><Icon n={log ? 'check' : x.kind === 'run' ? 'run' : 'dumbbell'} s={19} /></div>
                          {/* Founder 2026-12-12: a done session is its name and the check; a tap opens the details */}
                          <div className="grow stack"><span className="tile-title">{x.title}</span>{!log && <span className="tile-sub">{planSub(x)}</span>}</div>
                          {log ? <Icon n="chevron" s={16} /> : missed ? <span className="chip">Missed</span> : isToday ? <span className="chip on">Today</span> : null}
                        </div>
                      </button>
                    )
                  })}
                </div>
              ) : <div className="pw-rest"><span>Rest</span></div>}
            </div>
          )
        })}
      </div>
      {/* Founder R5: one button instead of the list of sessions left over; it opens a picker */}
      {w === cw && <DoAnother plan={plan} done={logOf} tIdx={tIdx} onStart={onStart} />}
      {w >= cw && <AwayEntry p={p} runs={plan.some((x) => x.kind === 'run')} />}
    </div>
  )
}

/** "This week is different" (founder R4): a discreet button at the very bottom of the week. A period set or to come
 *  reads as its summary. The sheet and the rules: ui/AwaySheet.tsx, engine/away.ts. */
function AwayEntry({ p, runs }: { p: Profile; runs: boolean }) {
  const { d } = useStore()
  const [open, setOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const today = iso(todayLocal())
  const cur = currentAway(p, today)
  return (
    <>
      <button className={`pw-diff ${cur ? 'on' : ''}`} onClick={() => { haptic.tap(); setOpen(true) }}>
        <Icon n={cur?.kind === 'off' ? 'moon' : 'calendar'} s={16} />
        {cur ? <><span className="grow">{AWAY_LABEL[cur.kind]} · {awayRange(cur)}</span><span>Change</span></> : <span>This week is different?</span>}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)}>
        <AwaySheet p={p} today={today} runs={runs} onClose={() => setOpen(false)}
          onSave={(away, msg) => { d({ t: 'patch', p: { away } }); setOpen(false); setToast(msg) }} />
      </Sheet>
      {toast && <Toast msg={toast} onDone={() => setToast(null)} />}
    </>
  )
}

/** "Do another session" (founder R5): this week's sessions still to come, plus the ones that did not fit the week. A
 *  missed one is not listed: the week's rework moves it. A pick starts it now, as "Train it today" does: logged today, it
 *  sits on today and the rest of the week reworks around it (engine/plan.ts weekPlan, reconcile). Nothing left: no button. */
function DoAnother({ plan, done, tIdx, onStart }: { plan: PlannedSession[]; done: Map<string, Log>; tIdx: number; onStart: (x: PlannedSession) => void }) {
  const { s } = useStore()
  const [open, setOpen] = useState(false)
  // "No training" (founder R4): nothing to pick on a day off, and a paused session is not "Not in your week"
  const left = plan.filter((x) => !done.has(x.key) && x.away !== 'off' && !x.sick && (x.day == null || x.day > tIdx)).sort((a, b) => (a.day ?? 7) - (b.day ?? 7))
  if (!left.length || isOff(s.profile!, iso(todayLocal()))) return null
  const when = (x: PlannedSession) => x.day == null ? 'Not in your week' : DAY_LONG[x.day]
  return (
    <>
      <button className="tile pw-another" onClick={() => { haptic.tap(); setOpen(true) }}>
        <Icon n="plus" s={18} /><span>Do another session</span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)}>
        <div className="stack gap-12">
          <span className="eyebrow">Do another session</span>
          <h3 className="display d-m">Pick one for today</h3>
          <p className="small muted">It starts now. Your week reworks around it.</p>
          <div className="tile">
            {left.map((x) => (
              <button key={x.key} className="li" onClick={() => { haptic.tap(); setOpen(false); onStart(x) }}>
                <div className={`sess-badge ${x.kind === 'run' ? 'run' : 'str'}`} style={{ width: 36, height: 36 }}><Icon n={x.kind === 'run' ? 'run' : 'dumbbell'} s={17} /></div>
                <div className="grow stack"><span className="tile-title">{x.title}</span><span className="tile-sub">{when(x)} · {planSub(x)}</span></div>
                {s.drafts?.[x.key] ? <span className="chip cyan">Resume</span> : <Icon n="chevron" s={16} />}
              </button>
            ))}
          </div>
        </div>
      </Sheet>
    </>
  )
}

/** "40 min easy" already holds the time: the minutes show once. From 60 min: "5 exercises · 1h10". */
function planSub(x: PlannedSession): string {
  const sum = x.kind === 'run' ? x.run!.summary : `${x.exercises.length} exercises`
  return sum.includes(fmtDur(x.durationMin)) ? sum : `${sum} · ${fmtDur(x.durationMin)}`
}

// ---------------------------------------------------------------- Plan: the program and the weeks ahead
function PlanView({ p, cw, onWeek, onHistory, onPrograms }: { p: Profile; cw: number; onWeek: (w: number) => void; onHistory: () => void; onPrograms: (build?: boolean) => void }) {
  const { s } = useStore()
  const prog = useMemo(() => program(p, cw, s.logs), [p, cw, s.logs])
  const bw = blockWeek(p, cw), bl = blockLen(p, cw)
  const b0 = cw - bw // the block's first week
  const last = bw === bl - 1 // the block's last week: the next block shows, with its intro line
  // Only a dated competition marks its week; a target stays out of the weeks (founder, Dec 13), as in the Plan view
  const a0 = anchorOf(p)
  const anchor = a0?.kind === 'race' ? a0 : null
  const rows = (from: number) => Array.from({ length: blockLen(p, from) }, (_, k) => from + k).map((x) => ({
    x, deload: deloadWeek(p, x),
    n: planned(weekPlan(p, x, s.weeks[x], s.logs)).length,
    logged: new Set(s.logs.filter((l) => l.week === x).map((l) => l.key)).size,
  }))
  const weeks = useMemo(() => rows(b0), [p, b0, s.weeks, s.logs]) // eslint-disable-line react-hooks/exhaustive-deps
  const nextWeeks = useMemo(() => (last ? rows(b0 + bl) : []), [p, b0, last, s.weeks, s.logs]) // eslint-disable-line react-hooks/exhaustive-deps
  const photo = p.mode === 'hybrid' ? '/media/run.jpg' : '/media/gym.jpg'

  const list = (xs: typeof weeks) => (
    <div className="tile prog-weeks">
      {xs.map(({ x, deload, n, logged }) => {
        const isAnchor = anchor != null && anchor.week === x
        const past = x < cw
        // A check only on a week whose sessions were all logged; this week's row keeps the "today" mark (one blue deload shape)
        const icon: IconName = isAnchor ? (anchor.kind === 'race' ? 'trophy' : 'target') : past ? (n > 0 && logged >= n ? 'check' : 'calendar') : x === cw ? 'today' : deload ? 'deload' : 'calendar'
        // The icon says deload or this week; the card above names the block. A line only for her race or target week
        const sub = isAnchor ? `${anchor.label} · ${fmtDay(anchor.date)}` : null
        return (
          <button key={x} className={`li ${deload && !isAnchor && x !== cw ? 'is-deload' : ''} ${isAnchor ? 'is-anchor' : ''} ${past ? 'is-past' : ''}`} onClick={() => onWeek(x)}>
            <span className="ico-circle sm"><Icon n={icon} s={18} /></span>
            <span className="grow stack">
              <span className="tile-title">{x === cw ? 'This week' : `Week ${blockWeek(p, x) + 1}`} · {fmtShort(dateOf(p.startDate, x, 0))}</span>
              {sub && <span className="tile-sub">{sub}</span>}
            </span>
            {past ? <Qty v={logged} u="done" size="s" /> : <Qty v={n} u={n === 1 ? 'session' : 'sessions'} size="s" />}
            <Icon n="chevron" s={16} />
          </button>
        )
      })}
    </div>
  )

  // Founder R6: the current block only (4 weeks). The next one appears in the block's last week, introduced in one line.
  return (
    <div className="stack gap-12">
      <div className="tile tile-photo prog-card" style={{ '--img': `url(${photo})` } as CSSProperties}>
        <h2 className="display prog-name">{prog.name}</h2>
        <div className="block-bar">{Array.from({ length: bl }, (_, k) => <div key={k} className={`${k < bw ? 'past' : ''} ${k === bw ? 'cur' : ''} ${k === bl - 1 ? 'deload' : ''}`} />)}</div>
      </div>

      {/* The card names the block; a title only when the next block shows under it */}
      {last && <h3 className="sec-title">Block {blockNum(p, cw) + 1}</h3>}
      {list(weeks)}

      {last && <>
        <h3 className="sec-title">Block {blockNum(p, cw) + 2}</h3>
        <Why icon="calendar">Starts {fmtDay(dateOf(p.startDate, b0 + bl, 0))}. Full sets again, and your loads pick up from your last build week.</Why>
        {list(nextWeeks)}
      </>}

      {/* v1.8: the program library and Build your own (Programs.tsx); every logged session */}
      <div className="tile prog-links">
        <button className="li" onClick={() => onPrograms()}>
          <span className="ico-circle sm"><Icon n="plan" s={18} /></span>
          <span className="grow tile-title">Programs by goal</span>
          <Icon n="chevron" s={16} />
        </button>
        {/* Founder R2: Build your own, one tap from Plan */}
        <button className="li" onClick={() => onPrograms(true)}>
          <span className="ico-circle sm"><Icon n="pencil" s={18} /></span>
          <span className="grow tile-title">Build your own</span>
          <Icon n="chevron" s={16} />
        </button>
        {s.logs.length > 0 && (
          <button className="li" onClick={onHistory}>
            <span className="ico-circle sm"><Icon n="list" s={18} /></span>
            <span className="grow tile-title">Your sessions</span>
            <Icon n="chevron" s={16} />
          </button>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- How your plan works (also opened from Today and Profile)
/** The rules behind every suggestion, as the engine applies them (docs/coaching-engine.md). */
/** The rules, with loads in her unit (kg or lb). */
const rulesOf = (lu: LoadUnit): [string, string][] => [
  ['Start weights', `Before session 1, the guide asks your best recent set on up to 3 main lifts, once. Related lifts start from those. Your first load leaves about 3 reps in the tank. “I don’t know” starts light: ${lu === 'lb' ? 'an empty 45 lb bar (95 lb on deadlifts) or 15 lb dumbbells' : 'an empty 20 kg bar (40 kg on deadlifts) or 8 kg dumbbells'}, then add weight each set until 3 or 4 reps are left.`],
  ['Load goes up', `Hit the top of the rep range on every set at RPE 8.5 or less: the weight goes up one step (${lu === 'lb' ? '5 lb on upper-body barbells, 10 lb on lower-body barbells and most machines, 5 lb dumbbells, 2.5 lb on curls and raises, 20 lb on the leg press' : '2.5 kg on upper-body barbells, 5 kg on lower-body barbells and most machines, 2 kg dumbbells, 1 kg on curls and raises, 10 kg on the leg press'}). Body-weight moves add 1 rep up to the top of the range, then hold: pull-ups and dips then take a belt load, single-leg calf raises a dumbbell.`],
  ['Load goes up faster', `Every set with 4 reps or more left (RPE 6.5 or less): the weight jumps to what leaves 2 reps, 10% at most. New to lifting, your first 12 weeks: your main lifts go up each week while every set moves at RPE 8 or less.${lu === 'lb' ? '' : ' Under 67.5 kg on a lower-body barbell, at RPE 7.5 or more: 2.5 kg at a time.'}`],
  ['Load holds', 'All reps done but RPE 9 or more: same weight once more. Inside the range: same weight, add reps.'],
  ['Load steps back', 'Missed reps 2 sessions in a row at the same weight: −5%, one load step at least. One bad day is noise, two is a signal.'],
  ['Warm-up', 'Each session opens with 3 min of easy cardio (none after a run in the last 2 hours), then 1 drill per joint you train, about 5 min. A painful zone gets 1 more drill and 1 more ramp set at 40%. The first main lift of each area (legs, push, pull) starts with 2 to 5 ramp-up sets, up to 75 to 85% of your work weight. Every other move gets one lighter set first: 60% of the work weight, same reps. The first time on a move: the empty bar, or a light weight. Session times include the whole warm-up.'],
  ['Calves and jumps', 'Hybrid plans add single-leg calf raises to Full body B and Lower body B: 3 sets of 10 to 15. Balanced and running-first plans open Full body A and Lower body with 2 short sets of jumps: 5 squat jumps or 20 s of pogo hops. No jumps in run-walk, in a beginner’s first 4 weeks, in deload weeks, with knee or ankle pain, or in pregnancy.'],
  ['Deload', 'Week 4 of a block when you need it: 2 tired or sore days the week before, a lift down 2 sessions in a row, or the same weight 1 RPE harder. Otherwise after 8 weeks of building at most. Every 4th week from 60 and in pregnancy. Half the sets, same weights, 3 reps left in the tank, runs 35% shorter (25% under 150 min a week). Brought forward if 3 fatigue signals stack up in 10 days, on 2 different days or more: hard lifting sessions, easy runs that felt hard, intervals at max effort, tired or sore check-ins. Then loads are at 80%, runs 40% shorter and easy only. No deload in the taper week, race week or week after.'],
  ['Comeback', 'After 7 days off or more, loads restart at 60 to 90% of your usual and climb back about 10% a week. Runs restart at 40 to 80% and climb back 15 to 20% a week.'],
  ['Still tired', 'Tired or sore at 4 check-ins in 2 weeks, or 2 in the week after a deload: 7 easy days. No load increases, intervals become easy runs.'],
  ['Sick', 'Fever or chest symptoms: rest, your sessions pause until a day with no symptoms. Then as many easy days as days sick, 2 at least. Above the neck only: an easy session of 30 min at most.'],
  ['Pain', 'Report pain at the end of a session: moves that load the zone are swapped or kept at 80% of your last pain-free load, runs shortened, until 2 sessions that load it are pain-free or 10 days pass with no new report. Then 7 days lighter: runs 15% shorter, 25% fewer interval reps, moves at 90%. The load climbs back to 100% on the next session. If a comeback and a pain both apply, the lighter load wins. 3 reports in 3 weeks, or the same pain back within 14 days: see a physical therapist.'],
  ['Pregnancy', 'Effort 7 out of 10 at most: no load increase after a set at 8 out of 10. Intervals become controlled efforts: you can still say a short sentence. No jumps or burpees. Weekly run time holds. Breastfeeding with a baby born in the last 12 weeks: running restarts with run-walk.'],
  ['Lifting and running', 'The same muscle group never trains two days in a row, except when 5 or 6 days in a row leave no gap. No hard run within 48 hours of a leg day, before or after: a hard run on a leg day becomes a 30 min easy run. No legs the day after a long run. Easy runs go after leg days to help recovery.'],
  ['Running volume', 'Your plan starts from what you run today. Weekly run time grows 10% a week at most (20% under 10 km a week, 5% from age 60, none during pregnancy). One run is never more than 10% longer than your longest run of the last 30 days. Easy runs that felt hard or ran above zone 2: same duration next week.'],
  ['Quality runs', 'One quality run a week, picked for your goal: threshold, 4 × 4 min intervals, hills, then race pace for a 5K or 10K, longer runs just under threshold and race pace for a half or a marathon, race-pace km for HYROX. The session changes each build week; the deload week runs short reps and the taper week your race-pace session. Hard running stays at 20% of your run time at most: 80% stays easy. New to training: easy runs with strides in your first block.'],
  ['Paces', 'From your 5K time, then from your real runs: the easy pace guide follows your last 3 easy runs, quality runs adjust to how hard they felt.'],
  ['Priority', 'Strength first, balanced or running first. One quality grows while the other holds: about a third less lifting volume keeps strength while running leads.'],
  ['Competition', 'Running and hybrid races: your longest run grows from 10 weeks out. Balanced and Running first: a race block 8 weeks out, lifting at maintenance. Strength first: lighter leg sessions 4 to 2 weeks out. Last 2 weeks: a taper, 30% then 50% less running, no heavy legs 3 days before. Strength meets and physique shows: a countdown, your training stays the same.'],
  ['Target', 'It ends on a deload week, 8, 12 or 16 weeks out, so you test fresh. Lift heavier: your squat goes first with 1 extra set. Run faster: 1 extra rep on your quality run. Run longer: your long run grows 10% in build weeks. Other targets: your training stays the same.'],
  ['Goal change', 'A new goal starts today if you have not trained this week and a training day is left, else next Monday. Week 1 starts at half the new plan at least, then running or lifting rises about 20% a week over 1 to 3 weeks. Deload and race weeks pause the climb. Less training applies at once.'],
  ['Missed sessions', 'The week reshuffles onto your free days. If it doesn’t fit, the least important session drops. The coach never puts two sessions in one day to catch up. You can, when you choose it.'],
  ['Your edits', 'Edit any session to come: swap, add or remove a move, change sets, reps or load, or move it to another day. Just this session or all next ones. Deloads, the taper and progression still apply on what you chose.'],
  ['Undo a session', 'A done session can be reopened to add sets, or removed. Leave mid-session and your sets wait as a draft. Your next loads follow what stays logged.'],
  ['This week is different', 'No training, bodyweight only, another gym or less time, for this week or chosen dates. No training: sessions move or pause, nothing counts as missed, the first session back is lighter. Back to normal on its own after.'],
]

export function HowItWorks() {
  const { s } = useStore()
  const RULES = rulesOf(loadUnitOf(s.profile))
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

// ---------------------------------------------------------------- Plan: the macro view (founder 2026-12-12)
/** Every block from the first to the date she trains for (or the next 3 without one): its dates, its name and what it
 *  is for, in the engine's own words (engine/blockStory.ts). Past blocks done, the current one lit, the next ones ahead. */
function MacroView({ p, cw }: { p: Profile; cw: number }) {
  const { s } = useStore()
  const anchor = anchorOf(p)
  const race = anchor?.kind === 'race' && anchor.week >= cw ? anchor : null
  const blocks = useMemo(() => {
    const out: { start: number; len: number; n: number; title: string; goal: string; now: boolean; past: boolean; done: number; total: number; anchorIn: boolean }[] = []
    const cur = blockPos(p, cw)
    const end = race ? Math.min(race.week, cw + 52) : cur.start + cur.len + 3 * 4 - 1
    let w = blockPos(p, p.planFrom ?? 0).start
    while (w <= end && out.length < 20) {
      const b = blockPos(p, w)
      const st = blockStory(p, b.start, s.logs)
      const weeks = Array.from({ length: b.len }, (_, k) => b.start + k)
      out.push({
        start: b.start, len: b.len, n: b.n + 1, title: st.title, goal: st.goal,
        now: b.start === cur.start, past: b.start + b.len <= cw,
        done: s.logs.filter((l) => weeks.includes(l.week)).length,
        total: weeks.reduce((a, x) => a + planned(weekPlan(p, x, s.weeks[x], s.logs)).length, 0),
        anchorIn: !!race && race.week >= b.start && race.week < b.start + b.len,
      })
      w = b.start + b.len
    }
    return out
  }, [p, cw, s.logs, s.weeks, race?.week]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="stack gap-12">
      {/* Founder, Dec 13: a header only for a dated competition (its name and the weeks left). A target is no deadline
          she set herself: it stays out of this view, and no date sits on top */}
      {race && <div className="tile mc-head"><h2 className="display mc-title">{race.label} in {Math.max(0, race.week - cw)} weeks</h2></div>}
      <div className="mc-line">
        {blocks.map((b, i) => (
          <div key={b.start} className={`mc-blk ${b.now ? 'now' : ''} ${b.past ? 'past' : ''}`}>
            <span className="mc-dot">{b.past ? <Icon n="check" s={12} w={2.6} /> : null}</span>
            <div className="tile mc-card">
              <div className="mc-top">
                <span className="mc-n">Block {b.n}{b.now ? ' · now' : ''}</span>
                <span className="mc-d">{fmtShort(iso(dateOf(p.startDate, b.start, 0)))} to {fmtShort(iso(dateOf(p.startDate, b.start + b.len - 1, 6)))}</span>
              </div>
              <span className="tile-title">{b.title}</span>
              {/* The block's purpose once, where it changes: the same line on every block says nothing */}
              {(i === 0 || blocks[i - 1].goal !== b.goal) && <span className="tile-sub">{b.goal}</span>}
              {b.past && b.total > 0 && <span className="mc-done">{b.done} of {b.total} sessions done</span>}
              {b.anchorIn && race && <span className="mc-anchor"><Icon n="trophy" s={14} /> {race.label} · {fmtDay(race.date)}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
