import { useEffect, useMemo, useState } from 'react'
import { Icon, Sheet, Why, haptic } from '../ui/kit'
import { DAY_LONG, DAY_SHORT, fmtDate, lc, todayLocal, weekday } from '../engine/dates'
import { blockWeek, deloadWeek, program, reconcile, sessionFocus, weekPlan, BLOCK_LEN } from '../engine/plan'
import { comeback, fatigue, FATIGUE_THRESHOLD, recurringPain, weeksToRace, zoneLabel } from '../engine/coach'
import type { PlannedSession } from '../engine/types'
import { currentWeek, useStore } from '../store'
import { SessionPreview } from './SessionPreview'
import { HowItWorks } from './Plan'
import { askReminderPermission, daysSince, DEFAULT_REMINDERS, native, saveBackup } from '../native'
import { iso } from '../engine/dates'
import { weekReview } from '../engine/review'
import { openSupport, supportAvailable, useSupportUnread } from '../support'
import { WeekReviewCard } from '../ui/WeekReviewCard'
import { useBack } from '../back'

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
  const physio = recurringPain(s.logs)
  const recapKey = `recap:${w}`
  const last = s.logs.filter((l) => l.week === w - 1)
  const review = useMemo(() => (w > 0 ? weekReview(s, w - 1) : null), [s, w])
  const showRecap = !!review && tIdx <= 2 && (last.length > 0 || review.planned > 0) && !s.dismissed?.[recapKey]
  const doneKeys = new Set(s.logs.map((l) => l.key))
  const today = plan.filter((x) => x.day === tIdx)
  const todo = today.find((x) => !doneKeys.has(x.key))
  const doneToday = today.filter((x) => doneKeys.has(x.key))
  const upcoming = plan.filter((x) => x.day != null && x.day > tIdx && !doneKeys.has(x.key))
  const nextS = upcoming[0]
  const ov = s.weeks[w]
  const bw = blockWeek(w)
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const prog = useMemo(() => program(p, w, s.logs), [p, w, s.logs])
  // Light prompts, one at a time: reminders after the first session, a backup once a month
  const askRemind = native && !s.reminders && s.logs.length >= 1 && !s.dismissed?.['remind-ask']
  const monthKey = `backup:${iso(todayLocal()).slice(0, 7)}`
  const age = daysSince(s.lastBackup)
  const askBackup = s.logs.length >= 6 && (age == null || age > 30) && !s.dismissed?.[monthKey]
  // One message at a time, most important first
  const prompt = ov && !ov.seen && ov.note ? 'adjusted' : physio.length ? 'physio' : showRecap ? 'review' : askRemind ? 'remind' : askBackup ? 'backup' : null

  return (
    <div className="screen">
      <div className="top">
        <div className="stack">
          <span className="small muted">{fmtDate(todayLocal())}</span>
          <span className="display d-m">{greet}{p.name ? `, ${p.name}` : ''}</span>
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

      <div className="stack gap-16 stagger">
        <div className="stack gap-8">
          <button className="row gap-8 small muted" style={{ minHeight: 44, margin: '-13px 0', padding: 0, background: 'none', border: 0, textAlign: 'left', color: 'var(--muted)' }}
            onClick={() => { haptic.tap(); setProgOpen('program') }} aria-label={`${prog.name}${prog.name.endsWith('week') ? '' : `, week ${bw + 1} of ${BLOCK_LEN}`}. What this program does`}>
            <span className="grow">{prog.name}{prog.name.endsWith('week') ? '' : ` · week ${bw + 1} of ${BLOCK_LEN}`}{deloadWeek(p, w) ? ' · deload' : bw === BLOCK_LEN - 2 ? ' · deload next week' : ''}</span>
            <span style={{ color: 'var(--faint)', display: 'flex' }}><Icon n="chevron" s={14} /></span>
          </button>
        <div className="week-strip">
          {DAY_SHORT.map((dn, k) => {
            const ss = plan.filter((x) => x.day === k)
            const x = ss[0]
            const done = x && doneKeys.has(x.key)
            const miss = x && !done && k < tIdx
            return (
              <button key={k} className={`ws-day ${k === tIdx ? 'today' : ''}`} onClick={() => { if (x) { haptic.tap(); setPreview(x) } }}
                aria-label={`${DAY_LONG[k]}${x ? `: ${x.title}${done ? ', done' : ''}` : ', rest day'}`}>
                <span className="tiny" style={{ color: k === tIdx ? '#fff' : 'var(--dim)' }}>{dn[0]}</span>
                <span className={`ws-dot ${x ? (x.kind === 'run' ? 'run' : 'str') : ''} ${done ? 'done' : ''} ${miss ? 'miss' : ''}`}>
                  {x ? (done ? <Icon n="check" s={14} w={3} /> : x.kind === 'run' ? <Icon n="run" s={14} /> : <Icon n="dumbbell" s={14} />) : ''}
                </span>
              </button>
            )
          })}
        </div>
        </div>

        {prompt === 'adjusted' && (
          <div className="card stack gap-12" style={{ borderColor: 'rgba(36,199,214,.35)' }}>
            <div className="row gap-8"><Icon n="calendar" s={18} /><span className="display d-s">Your week, adjusted</span></div>
            <p className="small" style={{ color: 'var(--ink-2)', lineHeight: 1.5 }}>{ov!.note}</p>
            <button className="btn sm" onClick={() => { haptic.tap(); d({ t: 'seen', w }) }}>Got it</button>
          </div>
        )}

        {prompt === 'physio' && <Why tone="warn" icon="warn">Your {physio.map(zoneLabel).join(' and ')} came up in 3 sessions or more over 3 weeks. Book a physical therapist: pain that keeps coming back needs a real check. The plan keeps protecting it meanwhile.</Why>}

        {prompt === 'review' && review && <WeekReviewCard r={review} onClose={() => d({ t: 'dismiss', key: recapKey })} />}

        {todo ? (
          <div className="card hero-card has-media press" onClick={() => { haptic.tap(); setPreview(todo) }}>
            <div className="hero-media"><img src={todo.kind === 'run' ? '/media/run.jpg' : '/media/lunge.jpg'} alt="" /></div>
            <div className="row gap-8"><span className="chip on">Today</span><span className="chip">{todo.durationMin} min</span>{deloadWeek(p, w) && <span className="chip blue">Deload</span>}</div>
            <h2 className="display d-xl mt-12">{todo.title}</h2>
            <p className="muted mt-8 small">{sessionFocus(todo)}</p>
            <div className="mt-12"><Why>{todo.why}</Why></div>
            <button className="btn lime mt-16" onClick={(e) => { e.stopPropagation(); haptic.hit(); onStart(todo) }}><Icon n="play" s={16} /> Start {todo.kind === 'run' ? 'run' : 'session'}</button>
            <button className="btn ghost" style={{ marginTop: 2 }} onClick={(e) => { e.stopPropagation(); haptic.tap(); setCantTrain(true) }}>Can’t train today?</button>
          </div>
        ) : doneToday.length ? (
          <div className="card glow stack gap-8">
            <div className="row gap-12"><div className="sess-badge done"><Icon n="check" w={3} /></div><div className="stack"><span className="eyebrow" style={{ color: 'var(--lime)' }}>Done today</span><span className="display d-m">{doneToday.map((x) => x.title).join(' + ')}</span></div></div>
            <p className="small muted">{nextS ? `Next: ${lc(nextS.title)} on ${DAY_LONG[nextS.day!]}.` : 'Week done. Recover well.'} Sleep and protein do the rest.</p>
          </div>
        ) : (
          <div className="card hero-card stack gap-12">
            <div className="row gap-8"><Icon n="moon" s={20} /><span className="eyebrow">Rest day</span></div>
            <h2 className="display d-xl">Recover</h2>
            <p className="muted small">Muscles and endurance grow while you rest. A 20 to 30 min walk helps.</p>
            {nextS && (
              <div className="card tight row gap-12" style={{ background: '#0c0c0c' }}>
                <div className={`sess-badge ${nextS.kind === 'run' ? 'run' : 'str'}`}><Icon n={nextS.kind === 'run' ? 'run' : 'dumbbell'} /></div>
                <div className="grow stack"><span className="small muted">Next · {DAY_LONG[nextS.day!]}</span><span style={{ fontWeight: 700 }}>{nextS.title}</span></div>
                <button className="btn sm" onClick={() => { haptic.hit(); onStart(nextS) }}>Train today</button>
              </div>
            )}
          </div>
        )}

        {/* Housekeeping prompts sit under the session, so they never compete with it */}
        {prompt === 'remind' && (
          <div className="card stack gap-12">
            <div className="row gap-8"><Icon n="calendar" s={18} /><span className="display d-s">A reminder on training days?</span></div>
            <p className="small muted">One notification at 8:00 on each training morning. Change the time in your profile.</p>
            <div className="row gap-8">
              <button className="btn sm" onClick={async () => { haptic.tap(); const ok = await askReminderPermission(); d({ t: 'set', patch: { reminders: { ...DEFAULT_REMINDERS, on: ok } } }) }}>Turn on</button>
              <button className="btn sm ghost" onClick={() => d({ t: 'dismiss', key: 'remind-ask' })}>Not now</button>
            </div>
          </div>
        )}

        {prompt === 'backup' && (
          <div className="card stack gap-12">
            <div className="row gap-8"><Icon n="download" s={18} /><span className="display d-s">Save a backup</span></div>
            <p className="small muted">{s.logs.length} sessions, stored on this phone only. A backup file keeps them if you change phone.</p>
            <div className="row gap-8">
              <button className="btn sm" onClick={async () => { haptic.tap(); if (await saveBackup(s)) d({ t: 'set', patch: { lastBackup: iso(todayLocal()) } }) }}>Save backup</button>
              <button className="btn sm ghost" onClick={() => d({ t: 'dismiss', key: monthKey })}>Later</button>
            </div>
          </div>
        )}

      </div>

      <Sheet open={!!preview} onClose={() => setPreview(null)}>
        {preview && <SessionPreview s={preview} startLabel={preview.day === tIdx ? 'Start session' : 'Train it today'} onStart={() => { const x = preview; setPreview(null); onStart(x) }} />}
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
            <p className="muted small">{todo.title} moves to your next free training day. If the week is too full, the least important session drops. You never do two sessions in one day to catch up.</p>
            <button className="btn primary" onClick={() => { haptic.hit(); d({ t: 'skip', key: todo.key }); setCantTrain(false) }}>Rework my week</button>
            <button className="btn ghost" onClick={() => setCantTrain(false)}>Cancel</button>
          </div>
        )}
      </Sheet>
    </div>
  )
}
