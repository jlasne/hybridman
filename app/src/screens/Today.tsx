// Today (v1.8, spec 6): today's session, on one screen with no scroll. The greeting, then one tile with the program, its
// week strip, the countdown to the competition or target and the daily fuel (both open the Dashboard), at most one
// one-line prompt, then one photo hero that fills the rest: the session with the lime Start, the gate before the numbers
// guide, the day done, or the rest day with the next session. Profile sits behind the avatar, Support beside it.
import { useEffect, useMemo, useState } from 'react'
import { Icon, Qty, Sheet, Why, haptic } from '../ui/kit'
import { DAY_LONG, DAY_SHORT, addDays, dateOf, fmtDate, fmtDay, fmtDur, fmtShort, iso, parseIso, todayLocal, weekIndexOf, weekday } from '../engine/dates'
import { awayOn, isOff } from '../engine/away'
import { blockWeek, deloadWeek, firstChoices, firstMove, firstPending, firstRoll, program, rampNow, reconcile, weekPlan, blockLen } from '../engine/plan'
import { comeback, fatigue, FATIGUE_THRESHOLD, RACE_FAMILY, RACE_LABEL, recurringPain, weeksToRace, zoneLabel } from '../engine/coach'
import { countdown, pendingRace } from '../engine/target'
import { fuelTarget, weighDayOf } from '../engine/fuel'
import { foodGate, journalOn, journalPaused } from '../engine/food'
import { weighedToday } from '../engine/weight'
import Food from './Food'
import Weight from './Weight'
import { firstSession, guideCount, guideSteps, upcomingSessions } from '../engine/guide'
import { byId } from '../data/exercises'
import type { Log, PlannedSession, RaceKind } from '../engine/types'
import type { IconName } from '../ui/kit'
import { currentWeek, useStore } from '../store'
import { SessionPreview } from './SessionPreview'
import { HowItWorks } from './Plan'
import { askReminderPermission, daysSince, DEFAULT_REMINDERS, native, notifPermission, saveBackup } from '../native'
import { weekReview } from '../engine/review'
import { openSupport, supportAvailable, useSupportUnread } from '../support'
import { track } from '../analytics'
import { WeekReviewCard } from '../ui/WeekReviewCard'
import { distNum, distUnitOf, unitsNoteText, unitsOf, UNITS_NOTE } from '../engine/units'
import { useBack } from '../back'
import './today.css'

/** The session's photo: its first exercise with a poster (Diogo's clip frame), the run photo, else the gym. */
const poster = (x: PlannedSession) => (x.kind === 'run' ? '/media/run.jpg' : x.exercises.map((e) => byId(e.exId).poster).find(Boolean) ?? '/media/gym.jpg')

/** The Dashboard card a Today row opens: the countdown tiles or the daily fuel card. */
export type DashCard = 'countdown' | 'fuel'

const raceIcon = (k: RaceKind): IconName => (RACE_FAMILY[k] === 'hybrid' ? 'flag' : RACE_FAMILY[k] === 'run' ? 'run' : RACE_FAMILY[k] === 'physique' ? 'physique' : k === 'streetlifting' ? 'fist' : 'lift')
/** "12 weeks", "9 days", "1 day": weeks from 14 days out, as the Dashboard counts them. */
const away = (days: number, weeks: number) => (days >= 14 ? `${weeks} weeks` : `${days} day${days === 1 ? '' : 's'}`)
/** "2,650": en-US grouping, as the fuel card. */
const fmtN = (n: number) => n.toLocaleString('en-US')

export default function Today({ onStart, onProfile, onUnits, onDashboard }: { onStart: (s: PlannedSession, resume?: boolean) => void; onProfile: () => void; onUnits?: () => void; onDashboard?: (card: DashCard) => void }) {
  const { s, d } = useStore()
  const p = s.profile!
  const w = currentWeek(p)
  const tIdx = weekday(todayLocal())
  const todayIso = iso(todayLocal())
  const [preview, setPreview] = useState<PlannedSession | null>(null)
  const [cantTrain, setCantTrain] = useState(false)
  // "Not today" on her first session (v1.8 beta 5): the day picked in the sheet, null when the sheet is closed
  const [later, setLater] = useState<string | null>(null)
  const [progOpen, setProgOpen] = useState<'program' | 'rules' | null>(null)
  const [noteOpen, setNoteOpen] = useState<'adjusted' | 'physio' | 'review' | 'remind' | null>(null)
  // Coach messages on, but Android reset the permission to "ask" (an app unused for months): the prompt comes back
  const [perm, setPerm] = useState<string | null>(null)
  useEffect(() => { if (s.reminders?.on) notifPermission().then(setPerm) }, [s.reminders?.on])
  // Android Back inside the program sheet: the rules go back to the program view first, then the sheet closes
  useBack(progOpen === 'rules', () => setProgOpen('program'))
  const unread = useSupportUnread()

  const skippedToday = Object.keys(s.skipped).filter((k) => k.startsWith(`${w}:`))
  // Her first session is still ahead (engine/plan.ts firstPending). When its day passed with nothing logged, it rolls to
  // today, quietly: no "week adjusted" note, no miss on the strip. The week then starts today.
  const pendingFirst = firstPending(p, s.logs, todayIso)
  const offNow = isOff(p, todayIso) ? awayOn(p, todayIso) : null
  const roll = firstRoll(p, s.logs, todayIso)
  useEffect(() => { if (roll) d({ t: 'patch', p: firstMove(p, roll) }) }, [roll]) // eslint-disable-line
  useEffect(() => {
    if (roll) return // the roll above rebuilds the week: nothing was missed
    const ov = reconcile(p, w, tIdx, s.weeks[w], s.logs, skippedToday)
    if (ov) d({ t: 'week', w, ov })
  }, [w, tIdx, s.logs.length, skippedToday.length]) // eslint-disable-line

  // Fatigue check: several signals over 10 days bring the deload forward, automatically
  useEffect(() => {
    if (w < 1 || deloadWeek(p, w) || deloadWeek(p, w - 1) || deloadWeek(p, w - 2) || comeback(p, s.logs, w)) return
    const wtr = weeksToRace(p, w)
    if (wtr != null && wtr >= -1 && wtr <= 1) return
    const f = fatigue(s.logs)
    if (f.score >= FATIGUE_THRESHOLD) d({ t: 'patch', p: { deloads: [...(p.deloads ?? []), { w, why: f.reasons.join(', '), at: iso(todayLocal()) }] } })
  }, [w, s.logs.length]) // eslint-disable-line

  const plan = useMemo(() => weekPlan(p, w, s.weeks[w], s.logs), [p, w, s.weeks, s.logs])
  // The hard gate: no session until the numbers guide is done (engine/guide.ts). A v1.6 member with numbers or logs never
  // sees it. The count reads the whole guide (guideCount: the lifts, pull-ups and dips, running, the 5 km), the gate guideSteps.
  const steps = useMemo(() => guideSteps(p, s.logs), [p, s.logs])
  const asks = useMemo(() => (steps.length ? guideCount(p, s.logs).left : 0), [p, s.logs, steps.length])
  const physio = recurringPain(s.logs)
  const recapKey = `recap:${w}`
  const last = s.logs.filter((l) => l.week === w - 1)
  const review = useMemo(() => (w > 0 ? weekReview(s, w - 1) : null), [s, w])
  const showRecap = !!review && tIdx <= 2 && (last.length > 0 || review.planned > 0) && !s.dismissed?.[recapKey]
  const doneKeys = new Set(s.logs.map((l) => l.key))
  // The strip: 2 days back, today, 4 days ahead (founder), across week edges
  const strip = useMemo(() => {
    const plans = new Map<number, ReturnType<typeof weekPlan>>([[w, plan]])
    const planOf = (wk: number) => { if (!plans.has(wk)) plans.set(wk, wk < 0 ? [] : weekPlan(p, wk, s.weeks[wk], s.logs)); return plans.get(wk)! }
    return [-2, -1, 0, 1, 2, 3, 4].map((o) => {
      const i = tIdx + o
      const wk = w + Math.floor(i / 7)
      const k = ((i % 7) + 7) % 7
      return { o, k, x: planOf(wk).find((y) => y.day === k) }
    })
  }, [p, w, tIdx, plan, s.weeks, s.logs])
  const today = plan.filter((x) => x.day === tIdx)
  const todo = today.find((x) => !doneKeys.has(x.key))
  const doneToday = today.filter((x) => doneKeys.has(x.key))
  // The next session after today, this week or next (a Sunday rest day points at Monday)
  const nextS = useMemo(() => upcomingSessions(p, s.logs, s.weeks).find((x) => !(x.week === w && x.day === tIdx)) ?? null, [p, s.logs, s.weeks, w, tIdx])
  const first = steps.length ? firstSession(p, s.logs, s.weeks) ?? todo ?? plan.find((x) => x.day != null) ?? null : null
  const ov = s.weeks[w]
  const bw = blockWeek(p, w), bl = blockLen(p, w)
  const deload = deloadWeek(p, w)
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const prog = useMemo(() => program(p, w, s.logs), [p, w, s.logs])
  const weekCount = plan.filter((x) => x.day != null).length
  const weekDone = plan.filter((x) => doneKeys.has(x.key)).length
  // The program line: a goal change waiting for Monday, then a ramp week, then the block week (engine/retarget.ts)
  const rt = p.retarget
  const ramp = useMemo(() => rampNow(p, w, s.logs), [p, w, s.logs]) // only when the ramp trims this week
  const progSub = rt && w < rt.from ? `New plan from ${fmtDay(dateOf(p.startDate, rt.from, 0))}`
    : ramp ? `Ramping in · week ${ramp.k + 1} of ${ramp.weeks}`
    : `Week ${bw + 1} of ${bl}${deload ? ' · deload' : ''}`

  // The countdown (engine/target.ts): a competition with a date, else the target; a competition with no date asks for it
  const cd = countdown(p)
  const pend = pendingRace(p)
  const cdRow = cd && cd.days >= 0
    ? cd.anchor.kind === 'race'
      ? { icon: raceIcon(cd.anchor.race), t: cd.days === 0 ? `${cd.anchor.label} today` : `${cd.anchor.label} in ${away(cd.days, cd.weeks)}`, s: fmtShort(cd.anchor.date) }
      : { icon: 'target' as IconName, t: `${cd.anchor.label}: ${away(cd.days, cd.weeks)} left`, s: `by ${fmtShort(cd.anchor.date)}` }
    : pend ? { icon: raceIcon(pend), t: `Add your ${RACE_LABEL[pend]} date`, s: '' } : null
  // The daily fuel (engine/fuel.ts): only a plain number. Hidden when she hides it, or a safety rule holds the target.
  const fu = useMemo(() => fuelTarget(s, todayIso), [s.profile, s.logs, s.nutrition, todayIso]) // eslint-disable-line react-hooks/exhaustive-deps
  const ft = fu?.target
  const fuelRow = ft && !ft.excluded && !ft.kcalHidden && ft.kcal != null && ft.proteinG != null ? { kcal: ft.kcal, g: ft.proteinG } : null
  // Cyan shortcuts on the fuel line (reviews U5, U6): "+ Food" while the journal runs, "Weigh in" on her weigh-in day only.
  // Same safety gate as the Dashboard rows (engine/food.ts foodGate). Never lime.
  const [food, setFood] = useState(false)
  const [weigh, setWeigh] = useState(false)
  const nu = s.nutrition
  const gateOk = !!fuelRow && foodGate(s, todayIso) === 'ok'
  const foodLink = gateOk && journalOn(nu) && !journalPaused(nu, todayIso)
  const weighLink = gateOk && nu?.log === true && weighDayOf(nu) === tIdx && !weighedToday(s, todayIso)

  // Light prompts, one at a time: reminders after the first session, a backup once a month
  const resetKey = `remind-reset:${todayIso.slice(0, 7)}`
  const askRemind = native && ((!s.reminders && s.logs.length >= 1 && !s.dismissed?.['remind-ask']) || (!!s.reminders?.on && !!perm?.startsWith('prompt') && !s.dismissed?.[resetKey]))
  const turnOn = async () => {
    haptic.tap()
    const ok = await askReminderPermission()
    if (ok) setPerm('granted')
    // a first opt-in starts Smart with the Sunday recap; a reset keeps the member's own settings
    if (!s.reminders?.on) d({ t: 'set', patch: { reminders: { ...DEFAULT_REMINDERS, on: ok } } })
    setNoteOpen(null)
  }
  const closeRemind = () => d({ t: 'dismiss', key: s.reminders?.on ? resetKey : 'remind-ask' })
  const monthKey = `backup:${todayIso.slice(0, 7)}`
  const age = daysSince(s.lastBackup)
  const askBackup = s.logs.length >= 6 && (age == null || age > 30) && !s.dismissed?.[monthKey]
  // v1.8 beta 10: an old save given lb loads or miles (engine/units.ts migrateUnits) says so once, first, until closed
  const unitsLine = s.unitsNote && !s.dismissed?.[UNITS_NOTE] ? unitsNoteText(unitsOf(p), p.mode) : null
  const closeUnits = () => { haptic.tap(); d({ t: 'dismiss', key: UNITS_NOTE }) }
  // One message at a time, most important first
  const prompt = unitsLine ? 'units' : ov && !ov.seen && ov.note ? 'adjusted' : physio.length ? 'physio' : showRecap ? 'review' : askRemind ? 'remind' : askBackup ? 'backup' : null
  /** "Today", "Tomorrow", else "Thu, Dec 10". */
  const when = (x: PlannedSession) => (x.day == null ? '' : x.week === w && x.day === tIdx ? 'Today' : x.week * 7 + x.day === w * 7 + tIdx + 1 ? 'Tomorrow' : fmtDay(dateOf(p.startDate, x.week, x.day)))
  const open = (x: PlannedSession) => { haptic.tap(); setPreview(x) }
  // "Not today": tomorrow and the 3 days after it. Her first session moves to the day she picks and the week starts there.
  const laterDays = firstChoices(todayIso)
  const openLater = () => { haptic.tap(); setLater(laterDays[0]) }
  const laterWeek = useMemo(() => {
    if (!later) return []
    const q = { ...p, ...firstMove(p, later) }
    const lw = weekIndexOf(p.startDate, parseIso(later))
    return weekPlan(q, lw, undefined, s.logs).filter((x) => x.day != null).sort((a, b) => a.day! - b.day!)
  }, [later, p, s.logs])
  const moveFirst = () => {
    if (!later) return
    haptic.hit()
    d({ t: 'patch', p: firstMove(p, later) })
    // a week reworked before (an older version) would pin the old days: the new start rebuilds them
    for (let k = 0; k <= weekIndexOf(p.startDate, parseIso(later)); k++) if (s.weeks[k]) d({ t: 'week', w: k, ov: { ...s.weeks[k], assign: {}, note: '', seen: true } })
    setLater(null)
  }
  const dayName = (x: string) => (x === laterDays[0] ? 'Tomorrow' : DAY_LONG[weekday(parseIso(x))])
  const dash = (k: DashCard) => { haptic.tap(); onDashboard?.(k) }
  const zones = physio.map(zoneLabel).join(' and ')

  return (
    <div className="screen today">
      <div className="top">
        <div className="stack">
          <span className="td-date">{fmtDate(todayLocal())}</span>
          <span className="display td-greet">{greet}{p.name ? `, ${p.name}` : ''}</span>
        </div>
        <div className="row gap-8">
          {supportAvailable && (
            <button className="me-btn has-badge" onClick={() => { haptic.tap(); track('support_opened', { from: 'today' }); openSupport() }} aria-label={unread > 0 ? `Support, ${unread} unread` : 'Support'}>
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
            aria-label={`${prog.name}, ${progSub}. What this program does`}>
            <span className="grow stack">
              <span className="tile-title">{prog.name}</span>
              <span className="tile-sub">{progSub}</span>
            </span>
            <Qty v={`${weekDone}/${weekCount}`} u="this week" size="s" />
            <Icon n="chevron" s={16} />
          </button>
          <div className="week-strip">
            {strip.map(({ o, k, x }) => {
              const done = x && doneKeys.has(x.key)
              const miss = x && !done && o < 0 && !pendingFirst
              return (
                <button key={o} className={`ws-day ${o === 0 ? 'today' : ''}`} onClick={() => { if (x) open(x) }} disabled={!x}
                  aria-label={`${DAY_LONG[k]}${x ? `: ${x.title}${done ? ', done' : ''}` : ', rest day'}`}>
                  <span className="tiny" style={{ color: o === 0 ? 'var(--ink)' : 'var(--dim)' }}>{DAY_SHORT[k][0]}</span>
                  <span className={`ws-dot ${x ? (x.kind === 'run' ? 'run' : 'str') : ''} ${done ? 'done' : ''} ${miss ? 'miss' : ''}`}>
                    {x ? (done ? <Icon n="check" s={14} /> : <Icon n={x.kind === 'run' ? 'run' : 'dumbbell'} s={14} />) : ''}
                  </span>
                </button>
              )
            })}
          </div>
          {cdRow && (
            <button className="td-fact" onClick={() => dash('countdown')} aria-label={`${cdRow.t}${cdRow.s ? `, ${cdRow.s}` : ''}. Open the Dashboard`}>
              <Icon n={cdRow.icon} s={16} />
              <span className={`t ${cdRow.s ? '' : 'grow'}`}>{cdRow.t}</span>
              {cdRow.s && <span className="s">{cdRow.s}</span>}
              <Icon n="chevron" s={14} />
            </button>
          )}
          {fuelRow && (
            <div className="td-fact td-fuel">
              <button className="td-fuel-main" onClick={() => dash('fuel')} aria-label={`Eat about ${fmtN(fuelRow.kcal)} kcal and ${fuelRow.g} g of protein today. Open the Dashboard`}>
                <Icon n="protein" s={16} />
                {foodLink && weighLink
                  ? <span className="grow t"><b>{fmtN(fuelRow.kcal)}</b> kcal · <b>{fuelRow.g}</b> g</span>
                  : <span className="grow t">Eat about <b>{fmtN(fuelRow.kcal)}</b> kcal · <b>{fuelRow.g}</b> g protein</span>}
                {!foodLink && !weighLink && <Icon n="chevron" s={14} />}
              </button>
              {weighLink && <button className="td-link" onClick={() => { haptic.tap(); setWeigh(true) }}>Weigh in</button>}
              {foodLink && <button className="td-link" onClick={() => { haptic.tap(); setFood(true) }}>+ Food</button>}
            </div>
          )}
        </div>

        {/* One prompt at a time, one line each: the full text opens in a sheet */}
        {prompt === 'units' && unitsLine && (
          <Banner icon="profile" t={unitsLine} sub="Change it in Profile > Units." onOpen={() => { closeUnits(); (onUnits ?? onProfile)() }}
            onClose={closeUnits} closeLabel="Got it" />
        )}
        {prompt === 'adjusted' && (
          <Banner icon="calendar" t="Your week, adjusted" sub={ov!.note} onOpen={() => { haptic.tap(); setNoteOpen('adjusted') }}
            onClose={() => { haptic.tap(); d({ t: 'seen', w }) }} closeLabel="Got it" />
        )}
        {prompt === 'physio' && (
          <Banner tone="warn" icon="warn" t="Book a physical therapist" sub={`Your ${zones} came up in 3 sessions or more.`} onOpen={() => { haptic.tap(); setNoteOpen('physio') }} />
        )}
        {prompt === 'review' && review && (
          <Banner icon="trophy" t={`Last week: ${review.done} of ${review.planned} sessions`} sub={review.headline} onOpen={() => { haptic.tap(); setNoteOpen('review') }}
            onClose={() => { haptic.tap(); d({ t: 'dismiss', key: recapKey }) }} closeLabel="Close the review" />
        )}
        {prompt === 'remind' && (
          <Banner icon="chat" t={s.reminders?.on ? 'Coach messages are paused' : 'A note before each session?'}
            sub={s.reminders?.on ? 'Your phone reset the permission.' : 'It lands 45 min before your usual start.'}
            onOpen={() => { haptic.tap(); setNoteOpen('remind') }}
            act={{ label: 'Turn on', go: turnOn }} onClose={closeRemind} closeLabel="Not now" />
        )}
        {prompt === 'backup' && (
          <Banner icon="download" t="Save a backup" sub={`${s.logs.length} sessions, on this phone only.`}
            act={{ label: 'Save', go: async () => { haptic.tap(); if (await saveBackup(s)) { track('backup_exported', { from: 'today' }); d({ t: 'set', patch: { lastBackup: todayIso } }) } } }}
            onClose={() => d({ t: 'dismiss', key: monthKey })} closeLabel="Later" />
        )}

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
                <span className="tile-sub">{asks} question{asks > 1 ? 's' : ''}. Each one has “I don’t know”.</span>
              </span>
            </div>
            <button className="btn lime" onClick={() => { haptic.hit(); onStart(first) }}>Set my numbers</button>
            {pendingFirst && first.week === w && first.day === tIdx && <button className="btn ghost" onClick={openLater}>Not today</button>}
          </div>
        ) : todo ? (
          <div className="td-hero press" onClick={() => open(todo)}>
            <div className="td-photo" aria-hidden><img src={poster(todo)} alt="" /></div>
            <div className="td-hero-top">
              <span className="td-tag on">{pendingFirst ? 'Your first session' : 'Today'}</span>
              {deload && <span className="td-tag blue">Deload</span>}
              <span className="grow" />
              <button className="td-round" onClick={(e) => { e.stopPropagation(); open(todo) }} aria-label="The whole session"><Icon n="list" s={18} /></button>
            </div>
            <h2 className="td-title">{todo.title}</h2>
            <SessionQty x={todo} />
            {/* A session left half done (founder R1): its sets wait as a draft (engine/draft.ts), Start becomes Resume */}
            <button className="btn lime" onClick={(e) => { e.stopPropagation(); haptic.hit(); onStart(todo) }}><Icon n="play" s={16} /> {s.drafts?.[todo.key] ? 'Resume' : 'Start'} {todo.kind === 'run' ? 'run' : 'session'}</button>
            {pendingFirst
              ? <button className="btn ghost" onClick={(e) => { e.stopPropagation(); openLater() }}>Not today</button>
              : <button className="btn ghost" onClick={(e) => { e.stopPropagation(); haptic.tap(); setCantTrain(true) }}>Can’t train today?</button>}
          </div>
        ) : doneToday.length ? (
          <div className="td-hero">
            <div className="td-photo" aria-hidden><img src={poster(doneToday[0])} alt="" /></div>
            <div className="td-hero-top">
              <span className="td-tag on"><Icon n="check" s={13} /> Done</span>
              <span className="grow" />
              {/* Founder R1: the done session opens to add sets or remove it */}
              <button className="td-round" onClick={() => open(doneToday[0])} aria-label="The whole session, add sets or remove it"><Icon n="list" s={18} /></button>
            </div>
            <h2 className="td-title">{doneToday.map((x) => x.title).join(' + ')}</h2>
            <LogQty logs={s.logs.filter((l) => doneToday.some((x) => x.key === l.key))} />
            <p className="td-line">Sleep and protein do the rest.</p>
            <button className="link td-edit" onClick={() => { haptic.tap(); open(doneToday[0]) }}>Add sets or remove</button>
            {nextS && <NextRow x={nextS} label={when(nextS)} onOpen={() => open(nextS)} />}
          </div>
        ) : (
          <div className="td-hero td-rest">
            <div className="td-photo" aria-hidden><img src="/media/gym.jpg" alt="" /></div>
            <div className="td-hero-top"><span className="td-tag blue"><Icon n="moon" s={13} /> Rest day</span></div>
            {offNow ? <>
              {/* "No training" dates (engine/away.ts): nothing is missed, the plan picks up after */}
              <h2 className="td-title">Time off</h2>
              <p className="td-line">Your plan picks up on {fmtDay(addDays(parseIso(offNow.to), 1))}. Nothing counts as missed.</p>
            </> : pendingFirst && nextS ? <>
              <h2 className="td-title">You start {when(nextS) === 'Tomorrow' ? 'tomorrow' : DAY_LONG[nextS.day!]}</h2>
              <p className="td-line">A 20 to 30 min walk today is a good warm-up for your first week.</p>
            </> : <>
              <h2 className="td-title">Recover</h2>
              <p className="td-line">Muscle and endurance grow on rest days. A 20 to 30 min walk helps.</p>
            </>}
            {nextS && <NextRow x={nextS} label={when(nextS)} onOpen={() => open(nextS)} />}
          </div>
        )}
      </div>

      <Sheet open={!!preview} onClose={() => setPreview(null)}>
        {preview && <SessionPreview s={preview} startLabel={preview.week === w && preview.day === tIdx ? 'Start session' : 'Train it today'}
          onReopen={(x) => { setPreview(null); onStart(x, true) }} onEdited={setPreview}
          onStart={preview.week === w ? () => { const x = preview; setPreview(null); onStart(x) } : undefined} />}
      </Sheet>

      <Sheet open={!!noteOpen} onClose={() => setNoteOpen(null)}>
        {noteOpen === 'adjusted' && ov && (
          <div className="stack gap-12">
            <span className="eyebrow">This week</span>
            <h3 className="display d-m">Your week, adjusted</h3>
            <p className="lead">{ov.note}</p>
            <button className="btn soft" onClick={() => { haptic.tap(); d({ t: 'seen', w }); setNoteOpen(null) }}>Got it</button>
          </div>
        )}
        {noteOpen === 'physio' && (
          <div className="stack gap-12">
            <span className="eyebrow">Your body</span>
            <h3 className="display d-m">Book a physical therapist</h3>
            <Why tone="warn" icon="warn">Your {zones} came up in 3 sessions or more over 3 weeks. Pain that keeps coming back needs a real check. The plan keeps protecting it meanwhile.</Why>
          </div>
        )}
        {noteOpen === 'remind' && (
          <div className="stack gap-12">
            <span className="eyebrow">Coach messages</span>
            <h3 className="display d-m">{s.reminders?.on ? <>Coach messages are <em>paused</em></> : <>A note before each <em>session</em></>}</h3>
            <p className="lead">{s.reminders?.on
              ? 'Your phone turned off notifications for Hybridman after a while without use. Turn them back on to get your notes again.'
              : 'It learns when you usually start and lands 45 min before. Rest days stay quiet. You can change the timing in Profile.'}</p>
            <button className="btn lime" onClick={turnOn}>Turn on</button>
            <button className="btn ghost" onClick={() => { haptic.tap(); closeRemind(); setNoteOpen(null) }}>Not now</button>
          </div>
        )}
        {noteOpen === 'review' && review && (
          <div className="stack gap-12">
            <WeekReviewCard r={review} />
            <button className="btn soft" onClick={() => { haptic.tap(); d({ t: 'dismiss', key: recapKey }); setNoteOpen(null) }}>Got it</button>
          </div>
        )}
      </Sheet>

      <Sheet open={!!progOpen} onClose={() => setProgOpen(null)}>
        {progOpen === 'rules' ? <HowItWorks /> : (
          <div className="stack gap-12">
            <span className="eyebrow">Your program · week {bw + 1} of {bl}</span>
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
      <Sheet open={!!later} onClose={() => setLater(null)}>
        {later && (
          <div className="stack gap-12">
            <span className="eyebrow">No stress</span>
            <h3 className="display d-m">When do you want to <em>start</em>?</h3>
            <div className="stack gap-8" role="radiogroup" aria-label="Your first session">
              {laterDays.map((x) => (
                <button key={x} className={`choice td-day ${x === later ? 'on' : ''}`} role="radio" aria-checked={x === later} onClick={() => { haptic.pick(); setLater(x) }}>
                  <span className="grow stack"><span className="t">{dayName(x)}</span><span className="s">{fmtShort(x)}</span></span>
                  <span className="tick"><Icon n="check" s={14} /></span>
                </button>
              ))}
            </div>
            {laterWeek.length > 0 && <p className="muted small">Your first week: {listDays(laterWeek.map((x) => DAY_SHORT[x.day!]))}.</p>}
            <button className="btn lime" onClick={moveFirst}>Start {dayName(later) === 'Tomorrow' ? 'tomorrow' : `on ${dayName(later)}`}</button>
          </div>
        )}
      </Sheet>
      {food && <Food onClose={() => setFood(false)} />}
      {weigh && <Weight focus onClose={() => setWeigh(false)} />}
    </div>
  )
}

/** A one-line prompt: an icon, a title and one clipped line, then a small action or a close. A tap on the words opens
 *  the full text when there is more to read. Never lime: the hero keeps the one next action. */
function Banner({ icon, t, sub, tone, onOpen, act, onClose, closeLabel }: {
  icon: IconName; t: string; sub?: string; tone?: 'warn'; onOpen?: () => void
  act?: { label: string; go: () => void }; onClose?: () => void; closeLabel?: string
}) {
  const body = (
    <>
      <span className={`ico-circle sm ${tone === 'warn' ? 'td-warn' : ''}`}><Icon n={icon} s={16} /></span>
      <span className="grow stack">
        <span className="tile-title">{t}</span>
        {sub && <span className="tile-sub">{sub}</span>}
      </span>
    </>
  )
  return (
    <div className={`tile td-banner ${tone === 'warn' ? 'warn' : ''}`}>
      {onOpen ? <button className="td-banner-main" onClick={onOpen}>{body}{!onClose && <Icon n="chevron" s={14} />}</button> : <div className="td-banner-main">{body}</div>}
      {act && <button className="btn soft sm" onClick={act.go}>{act.label}</button>}
      {onClose && <button className="td-x" onClick={onClose} aria-label={closeLabel ?? 'Close'}><Icon n="close" s={14} /></button>}
    </div>
  )
}

/** "Wed", "Wed and Fri", "Wed, Fri and Sun". */
const listDays = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

/** The session in numbers: its time, then exercises or distance (km or mi). */
function SessionQty({ x }: { x: PlannedSession }) {
  const du = distUnitOf(useStore().s.profile)
  return (
    <div className="td-qtys">
      {x.durationMin >= 60 ? <Qty v={fmtDur(x.durationMin, 5)} size="m" /> : <Qty v={x.durationMin} u="min" size="m" />}
      {x.run ? <Qty v={distNum(x.run.distanceKm, du)} u={du} size="m" /> : <Qty v={x.exercises.length} u={x.exercises.length === 1 ? 'exercise' : 'exercises'} size="m" />}
    </div>
  )
}

/** What she logged today: minutes, then sets or distance (km or mi). */
function LogQty({ logs }: { logs: Log[] }) {
  // 1 min at least, as the summary shows it: a session logged in seconds still took a minute
  const min = Math.max(logs.length ? 1 : 0, Math.round(logs.reduce((a, l) => a + l.durationSec, 0) / 60))
  const sets = logs.reduce((a, l) => a + (l.type === 'strength' ? l.exercises.reduce((b, e) => b + e.sets.filter((x) => x.done).length, 0) : 0), 0)
  const km = logs.reduce((a, l) => a + (l.type === 'run' ? l.distanceKm : 0), 0)
  const du = distUnitOf(useStore().s.profile)
  return (
    <div className="td-qtys">
      {min >= 60 ? <Qty v={fmtDur(min)} size="m" /> : <Qty v={min} u="min" size="m" />}
      {sets > 0 && <Qty v={sets} u={sets === 1 ? 'set' : 'sets'} size="m" />}
      {km > 0 && <Qty v={distNum(km, du)} u={du} size="m" />}
    </div>
  )
}

/** The next session, as a row inside the hero: its photo, when, its name and time. Opens its preview. */
function NextRow({ x, label, onOpen }: { x: PlannedSession; label: string; onOpen: () => void }) {
  const du = distUnitOf(useStore().s.profile)
  return (
    <button className="td-next" onClick={onOpen}>
      <img src={poster(x)} alt="" />
      <span className="grow stack">
        <span className="td-next-when">Next · {label}</span>
        <span className="tile-title">{x.title}</span>
        <span className="tile-sub">{fmtDur(x.durationMin, 5)} · {x.run ? `${distNum(x.run.distanceKm, du)} ${du}` : `${x.exercises.length} ${x.exercises.length === 1 ? 'exercise' : 'exercises'}`}</span>
      </span>
      <Icon n="chevron" s={16} />
    </button>
  )
}
