// Today (v1.7, spec 6): today's session. The greeting, the program and its week strip in one tile, then one photo
// hero that fills the screen: the session with the lime Start, the gate before the numbers guide, the day done, or the
// rest day with the next session. Profile sits behind the avatar, Support beside it. Progress lives in Dashboard.
import { useEffect, useMemo, useState } from 'react'
import { Icon, Qty, Sheet, Why, haptic } from '../ui/kit'
import { DAY_LONG, DAY_SHORT, dateOf, fmtDate, fmtDay, iso, todayLocal, weekday } from '../engine/dates'
import { blockWeek, deloadWeek, program, reconcile, sessionFocus, weekPlan, BLOCK_LEN } from '../engine/plan'
import { comeback, fatigue, FATIGUE_THRESHOLD, recurringPain, weeksToRace, zoneLabel } from '../engine/coach'
import { firstSession, guideSteps, upcomingSessions } from '../engine/guide'
import { byId } from '../data/exercises'
import type { Log, PlannedSession } from '../engine/types'
import { currentWeek, useStore } from '../store'
import { SessionPreview } from './SessionPreview'
import { HowItWorks } from './Plan'
import { askReminderPermission, daysSince, DEFAULT_REMINDERS, native, saveBackup } from '../native'
import { weekReview } from '../engine/review'
import { openSupport, supportAvailable, useSupportUnread } from '../support'
import { WeekReviewCard } from '../ui/WeekReviewCard'
import { useBack } from '../back'
import './today.css'

/** The session's photo: its first exercise with a poster (Diogo's clip frame), the run photo, else the gym. */
const poster = (x: PlannedSession) => (x.kind === 'run' ? '/media/run.jpg' : x.exercises.map((e) => byId(e.exId).poster).find(Boolean) ?? '/media/gym.jpg')

export default function Today({ onStart, onProfile }: { onStart: (s: PlannedSession) => void; onProfile: () => void }) {
  const { s, d } = useStore()
  const p = s.profile!
  const w = currentWeek(p)
  const tIdx = weekday(todayLocal())
  const [preview, setPreview] = useState<PlannedSession | null>(null)
  const [cantTrain, setCantTrain] = useState(false)
  const [progOpen, setProgOpen] = useState<'program' | 'rules' | null>(null)
  // Android Back inside the program sheet: the rules go back to the program view first, then the sheet closes
  useBack(progOpen === 'rules', () => setProgOpen('program'))
  const unread = useSupportUnread()

  const skippedToday = Object.keys(s.skipped).filter((k) => k.startsWith(`${w}:`))
  useEffect(() => {
    const ov = reconcile(p, w, tIdx, s.weeks[w], s.logs, skippedToday)
    if (ov) d({ t: 'week', w, ov })
  }, [w, tIdx, s.logs.length, skippedToday.length]) // eslint-disable-line

  // Fatigue check: several signals over 10 days bring the deload forward, automatically
  useEffect(() => {
    if (w < 1 || deloadWeek(p, w) || deloadWeek(p, w - 1) || deloadWeek(p, w - 2) || comeback(p, s.logs, w)) return
    const wtr = weeksToRace(p, w)
    if (wtr != null && wtr >= -1 && wtr <= 1) return
    const f = fatigue(s.logs)
    if (f.score >= FATIGUE_THRESHOLD) d({ t: 'patch', p: { deloads: [...(p.deloads ?? []), { w, why: f.reasons.join(', ') }] } })
  }, [w, s.logs.length]) // eslint-disable-line

  const plan = useMemo(() => weekPlan(p, w, s.weeks[w], s.logs), [p, w, s.weeks, s.logs])
  // The hard gate: no session until the numbers guide is done (engine/guide.ts). A v1.6 member with numbers or logs never sees it.
  const steps = useMemo(() => guideSteps(p, s.logs), [p, s.logs])
  const physio = recurringPain(s.logs)
  const recapKey = `recap:${w}`
  const last = s.logs.filter((l) => l.week === w - 1)
  const review = useMemo(() => (w > 0 ? weekReview(s, w - 1) : null), [s, w])
  const showRecap = !!review && tIdx <= 2 && (last.length > 0 || review.planned > 0) && !s.dismissed?.[recapKey]
  const doneKeys = new Set(s.logs.map((l) => l.key))
  const today = plan.filter((x) => x.day === tIdx)
  const todo = today.find((x) => !doneKeys.has(x.key))
  const doneToday = today.filter((x) => doneKeys.has(x.key))
  // The next session after today, this week or next (a Sunday rest day points at Monday)
  const nextS = useMemo(() => upcomingSessions(p, s.logs, s.weeks).find((x) => !(x.week === w && x.day === tIdx)) ?? null, [p, s.logs, s.weeks, w, tIdx])
  const first = steps.length ? firstSession(p, s.logs, s.weeks) ?? todo ?? plan.find((x) => x.day != null) ?? null : null
  const ov = s.weeks[w]
  const bw = blockWeek(w)
  const deload = deloadWeek(p, w)
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const prog = useMemo(() => program(p, w, s.logs), [p, w, s.logs])
  const weekCount = plan.filter((x) => x.day != null).length
  const weekDone = plan.filter((x) => doneKeys.has(x.key)).length
  // Light prompts, one at a time: reminders after the first session, a backup once a month
  const askRemind = native && !s.reminders && s.logs.length >= 1 && !s.dismissed?.['remind-ask']
  const monthKey = `backup:${iso(todayLocal()).slice(0, 7)}`
  const age = daysSince(s.lastBackup)
  const askBackup = s.logs.length >= 6 && (age == null || age > 30) && !s.dismissed?.[monthKey]
  // One message at a time, most important first
  const prompt = ov && !ov.seen && ov.note ? 'adjusted' : physio.length ? 'physio' : showRecap ? 'review' : askRemind ? 'remind' : askBackup ? 'backup' : null
  /** "Today", "Tomorrow", else "Thu, Dec 10". */
  const when = (x: PlannedSession) => (x.day == null ? '' : x.week === w && x.day === tIdx ? 'Today' : x.week * 7 + x.day === w * 7 + tIdx + 1 ? 'Tomorrow' : fmtDay(dateOf(p.startDate, x.week, x.day)))
  const open = (x: PlannedSession) => { haptic.tap(); setPreview(x) }

  return (
    <div className="screen today">
      <div className="top">
        <div className="stack">
          <span className="td-date">{fmtDate(todayLocal())}</span>
          <span className="display td-greet">{greet}{p.name ? `, ${p.name}` : ''}</span>
        </div>
        <div className="row gap-8">
          {supportAvailable && (
            <button className="me-btn has-badge" onClick={() => { haptic.tap(); openSupport() }} aria-label={unread > 0 ? `Support, ${unread} unread` : 'Support'}>
              <Icon n="chat" s={20} />
              {unread > 0 && <span className="badge">{unread}</span>}
            </button>
          )}
          <button className="me-btn" onClick={onProfile} aria-label="Your profile"><Icon n="profile" s={20} /></button>
        </div>
      </div>

      <div className="td-body stagger">
        <div className="tile td-week">
          <button className="td-prog" onClick={() => { haptic.tap(); setProgOpen('program') }}
            aria-label={`${prog.name}, week ${bw + 1} of ${BLOCK_LEN}. What this program does`}>
            <span className="grow stack">
              <span className="tile-title">{prog.name}</span>
              <span className="tile-sub">Week {bw + 1} of {BLOCK_LEN}{deload ? ' · deload' : bw === BLOCK_LEN - 2 ? ' · deload next week' : ''}</span>
            </span>
            <Qty v={`${weekDone}/${weekCount}`} u="this week" size="s" />
            <Icon n="chevron" s={16} />
          </button>
          <div className="week-strip">
            {DAY_SHORT.map((dn, k) => {
              const x = plan.find((y) => y.day === k)
              const done = x && doneKeys.has(x.key)
              const miss = x && !done && k < tIdx
              return (
                <button key={k} className={`ws-day ${k === tIdx ? 'today' : ''}`} onClick={() => { if (x) open(x) }} disabled={!x}
                  aria-label={`${DAY_LONG[k]}${x ? `: ${x.title}${done ? ', done' : ''}` : ', rest day'}`}>
                  <span className="tiny" style={{ color: k === tIdx ? 'var(--ink)' : 'var(--dim)' }}>{dn[0]}</span>
                  <span className={`ws-dot ${x ? (x.kind === 'run' ? 'run' : 'str') : ''} ${done ? 'done' : ''} ${miss ? 'miss' : ''}`}>
                    {x ? (done ? <Icon n="check" s={14} /> : <Icon n={x.kind === 'run' ? 'run' : 'dumbbell'} s={14} />) : ''}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {prompt === 'adjusted' && (
          <div className="tile td-note">
            <div className="row gap-12"><span className="ico-circle sm"><Icon n="calendar" s={18} /></span><span className="tile-title grow">Your week, adjusted</span></div>
            <p className="td-line">{ov!.note}</p>
            <button className="btn soft sm" onClick={() => { haptic.tap(); d({ t: 'seen', w }) }}>Got it</button>
          </div>
        )}

        {prompt === 'physio' && <div className="tile"><Why tone="warn" icon="warn">Your {physio.map(zoneLabel).join(' and ')} came up in 3 sessions or more over 3 weeks. Book a physical therapist: pain that keeps coming back needs a real check. The plan keeps protecting it meanwhile.</Why></div>}

        {prompt === 'review' && review && <WeekReviewCard r={review} onClose={() => d({ t: 'dismiss', key: recapKey })} />}

        {first ? (
          // Before the guide: her first session, locked, and the one lime button to the guide (the shell opens it)
          <div className="td-hero td-gate-hero">
            <div className="td-photo" aria-hidden><img src={poster(first)} alt="" /></div>
            <div className="td-hero-top"><span className="td-tag"><Icon n="lock" s={13} /> Locked</span></div>
            <span className="eyebrow">First session · {when(first)}</span>
            <h2 className="td-title">{first.title}</h2>
            <SessionQty x={first} />
            <div className="td-gate">
              <span className="ico-circle sm"><Icon n="lock" s={18} /></span>
              <span className="grow stack">
                <span className="tile-title">Set your starting numbers</span>
                <span className="tile-sub">{steps.length} question{steps.length > 1 ? 's' : ''}. Each one has “I don’t know”.</span>
              </span>
            </div>
            <button className="btn lime" onClick={() => { haptic.hit(); onStart(first) }}>Set my numbers</button>
          </div>
        ) : todo ? (
          <div className="td-hero press" onClick={() => open(todo)}>
            <div className="td-photo" aria-hidden><img src={poster(todo)} alt="" /></div>
            <div className="td-hero-top">
              <span className="td-tag on">Today</span>
              {deload && <span className="td-tag blue">Deload</span>}
              <span className="grow" />
              <button className="td-round" onClick={(e) => { e.stopPropagation(); open(todo) }} aria-label="The whole session"><Icon n="list" s={18} /></button>
            </div>
            <h2 className="td-title">{todo.title}</h2>
            <SessionQty x={todo} />
            <p className="td-line">{sessionFocus(todo)}</p>
            <Why>{todo.why}</Why>
            <button className="btn lime" onClick={(e) => { e.stopPropagation(); haptic.hit(); onStart(todo) }}><Icon n="play" s={16} /> Start {todo.kind === 'run' ? 'run' : 'session'}</button>
            <button className="btn ghost" onClick={(e) => { e.stopPropagation(); haptic.tap(); setCantTrain(true) }}>Can’t train today?</button>
          </div>
        ) : doneToday.length ? (
          <div className="td-hero">
            <div className="td-photo" aria-hidden><img src={poster(doneToday[0])} alt="" /></div>
            <div className="td-hero-top"><span className="td-tag on"><Icon n="check" s={13} /> Done</span></div>
            <span className="eyebrow">Done today</span>
            <h2 className="td-title">{doneToday.map((x) => x.title).join(' + ')}</h2>
            <LogQty logs={s.logs.filter((l) => doneToday.some((x) => x.key === l.key))} />
            <p className="td-line">{weekDone} of {weekCount} sessions done this week. Sleep and protein do the rest.</p>
            {nextS && <NextRow x={nextS} label={when(nextS)} onOpen={() => open(nextS)} />}
          </div>
        ) : (
          <div className="td-hero td-rest">
            <div className="td-photo" aria-hidden><img src="/media/gym.jpg" alt="" /></div>
            <div className="td-hero-top"><span className="td-tag blue"><Icon n="moon" s={13} /> Rest day</span></div>
            <h2 className="td-title">Recover</h2>
            <p className="td-line">Muscle and endurance grow on rest days. A 20 to 30 min walk helps.</p>
            <div className="td-qtys"><Qty v={`${weekDone}/${weekCount}`} u="sessions this week" size="m" /></div>
            {nextS && <NextRow x={nextS} label={when(nextS)} onOpen={() => open(nextS)} />}
          </div>
        )}

        {/* Housekeeping prompts sit under the session, so they never compete with it */}
        {prompt === 'remind' && (
          <div className="tile td-note">
            <div className="row gap-12"><span className="ico-circle sm"><Icon n="calendar" s={18} /></span><span className="tile-title grow">A reminder on training days?</span></div>
            <p className="tile-sub">One notification at 8:00 on each training morning. Change the time in your profile.</p>
            <div className="row gap-8">
              <button className="btn soft sm" onClick={async () => { haptic.tap(); const ok = await askReminderPermission(); d({ t: 'set', patch: { reminders: { ...DEFAULT_REMINDERS, on: ok } } }) }}>Turn on</button>
              <button className="btn sm ghost" onClick={() => d({ t: 'dismiss', key: 'remind-ask' })}>Not now</button>
            </div>
          </div>
        )}

        {prompt === 'backup' && (
          <div className="tile td-note">
            <div className="row gap-12"><span className="ico-circle sm"><Icon n="download" s={18} /></span><span className="tile-title grow">Save a backup</span></div>
            <p className="tile-sub">{s.logs.length} sessions, stored on this phone only. A backup file keeps them if you change phone.</p>
            <div className="row gap-8">
              <button className="btn soft sm" onClick={async () => { haptic.tap(); if (await saveBackup(s)) d({ t: 'set', patch: { lastBackup: iso(todayLocal()) } }) }}>Save backup</button>
              <button className="btn sm ghost" onClick={() => d({ t: 'dismiss', key: monthKey })}>Later</button>
            </div>
          </div>
        )}
      </div>

      <Sheet open={!!preview} onClose={() => setPreview(null)}>
        {preview && <SessionPreview s={preview} startLabel={preview.week === w && preview.day === tIdx ? 'Start session' : 'Train it today'}
          onStart={preview.week === w ? () => { const x = preview; setPreview(null); onStart(x) } : undefined} />}
      </Sheet>

      <Sheet open={!!progOpen} onClose={() => setProgOpen(null)}>
        {progOpen === 'rules' ? <HowItWorks /> : (
          <div className="stack gap-12">
            <span className="eyebrow">Your program · week {bw + 1} of {BLOCK_LEN}</span>
            <h3 className="display d-m">{prog.name}</h3>
            <p className="lead">{prog.line}</p>
            <button className="btn ghost" style={{ alignSelf: 'flex-start', width: 'auto', padding: 0 }} onClick={() => { haptic.tap(); setProgOpen('rules') }}>How your plan works</button>
          </div>
        )}
      </Sheet>

      <Sheet open={cantTrain} onClose={() => setCantTrain(false)}>
        {todo && (
          <div className="stack gap-12">
            <span className="eyebrow">No stress</span>
            <h3 className="display d-m">We’ll rework your week</h3>
            <p className="muted small">{todo.title} moves to your next free training day. If the week is too full, the least important session drops. You never do 2 sessions in one day to catch up.</p>
            <button className="btn primary" onClick={() => { haptic.hit(); d({ t: 'skip', key: todo.key }); setCantTrain(false) }}>Rework my week</button>
            <button className="btn ghost" onClick={() => setCantTrain(false)}>Cancel</button>
          </div>
        )}
      </Sheet>
    </div>
  )
}

/** The session in numbers: minutes, then exercises or kilometres. */
function SessionQty({ x }: { x: PlannedSession }) {
  return (
    <div className="td-qtys">
      <Qty v={x.durationMin} u="min" size="m" />
      {x.run ? <Qty v={+x.run.distanceKm.toFixed(1)} u="km" size="m" /> : <Qty v={x.exercises.length} u={x.exercises.length === 1 ? 'exercise' : 'exercises'} size="m" />}
    </div>
  )
}

/** What she logged today: minutes, then sets or kilometres. */
function LogQty({ logs }: { logs: Log[] }) {
  // 1 min at least, as the summary shows it: a session logged in seconds still took a minute
  const min = Math.max(logs.length ? 1 : 0, Math.round(logs.reduce((a, l) => a + l.durationSec, 0) / 60))
  const sets = logs.reduce((a, l) => a + (l.type === 'strength' ? l.exercises.reduce((b, e) => b + e.sets.filter((x) => x.done).length, 0) : 0), 0)
  const km = logs.reduce((a, l) => a + (l.type === 'run' ? l.distanceKm : 0), 0)
  return (
    <div className="td-qtys">
      <Qty v={min} u="min" size="m" />
      {sets > 0 && <Qty v={sets} u="sets" size="m" />}
      {km > 0 && <Qty v={+km.toFixed(1)} u="km" size="m" />}
    </div>
  )
}

/** The next session, as a row inside the hero: its photo, when, its name and minutes. Opens its preview. */
function NextRow({ x, label, onOpen }: { x: PlannedSession; label: string; onOpen: () => void }) {
  return (
    <button className="td-next" onClick={onOpen}>
      <img src={poster(x)} alt="" />
      <span className="grow stack">
        <span className="td-next-when">Next · {label}</span>
        <span className="tile-title">{x.title}</span>
        <span className="tile-sub">{x.durationMin} min · {x.run ? `${+x.run.distanceKm.toFixed(1)} km` : `${x.exercises.length} exercises`}</span>
      </span>
      <Icon n="chevron" s={16} />
    </button>
  )
}

