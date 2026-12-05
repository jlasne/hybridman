import { useEffect, useRef, useState } from 'react'
import { StatusBar, Style } from '@capacitor/status-bar'
import { Icon, Sheet, haptic, type IconName } from './ui/kit'
import { READINESS, adapt } from './engine/adapt'
import { StoreProvider, currentWeek, useStore } from './store'
import { iso, todayLocal, weekday } from './engine/dates'
import { freezePatch, planKey } from './engine/fuel'
import { weekPlan } from './engine/plan'
import { needsSetup } from './engine/guide'
import type { PlannedSession } from './engine/types'
import Onboarding from './screens/Onboarding'
import Today from './screens/Today'
import Plan from './screens/Plan'
import Progress from './screens/Progress'
import { ExerciseDetail } from './screens/Library'
import Profile from './screens/Profile'
import Guide from './screens/Guide'
import { scheduleReminders } from './native'
import { leaveApp, useBack, useBackRoot } from './back'
import { syncSupport, useSupportUnread } from './support'
import Workout from './screens/Workout'
import RunSession from './screens/RunSession'
import { maxesToAsk } from './engine/progress'
import { MaxAsk } from './ui/MaxAsk'

// v1.7: 3 tabs in a floating pill. Today is today's session, Program holds the week, the plan and the exercises,
// Dashboard holds progress and the countdown. Profile stays behind the avatar on Today.
type Tab = 'today' | 'program' | 'dashboard'
const TABS: { k: Tab; label: string; icon: IconName }[] = [
  { k: 'today', label: 'Today', icon: 'today' },
  { k: 'program', label: 'Program', icon: 'program' },
  { k: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
]
/** The ground (styles.css --bg): the status bar matches it. */
const GROUND = '#0C0D0E'

function Shell() {
  const { s, d } = useStore()
  const [tab, setTab] = useState<Tab>('today')
  const [active, setActive] = useState<PlannedSession | null>(null)
  // Exercise detail is a stack: an alternative opens on top, and Back returns to the exercise before it
  const [exStack, setExStack] = useState<string[]>([])
  const exOpen = exStack[exStack.length - 1] ?? null
  const openEx = (id: string) => setExStack((xs) => [...xs, id])
  const closeEx = () => setExStack((xs) => xs.slice(0, -1))
  const [pending, setPending] = useState<PlannedSession | null>(null)
  const [me, setMe] = useState(false) // profile, opened from the avatar on Today
  const [guide, setGuide] = useState(false) // the numbers guide, over everything
  const unread = useSupportUnread() // support replies: badge on the Today tab, where the Support button is
  // The hard gate: until the numbers guide is done, starting a session opens the guide (screens/Guide.tsx).
  // A v1.6 member with numbers, maxSkip answers or logs never needs it (engine/guide.ts needsSetup).
  // After the guide, every session starts with a 3-second check-in: the plan adapts to how the member feels.
  const start = (x: PlannedSession) => {
    if (s.profile && needsSetup(s.profile, s.logs)) { haptic.tap(); setGuide(true); return }
    setPending(x)
  }

  // Reminders follow the plan: rebuilt whenever the week, the logs or the settings change
  useEffect(() => {
    const t = setTimeout(() => { scheduleReminders(s); syncSupport(s) }, 800)
    return () => clearTimeout(t)
  }, [s.profile, s.weeks, s.logs, s.reminders]) // eslint-disable-line

  useEffect(() => {
    StatusBar.setStyle({ style: Style.Dark }).catch(() => {})
    StatusBar.setBackgroundColor({ color: GROUND }).catch(() => {})
  }, [])

  // The Monday freeze (docs/nutrition.md R4): the first time the app sees a plan week, the calorie target stores that
  // week's planned sessions, so a dropped or moved session never lowers the number. The day is re-read when the app
  // comes back to the front and once a minute, so a new week left open over Sunday night freezes too.
  const [day, setDay] = useState(() => iso(todayLocal()))
  useEffect(() => {
    const tick = () => setDay(iso(todayLocal()))
    const t = setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick) }
  }, [])
  // A plan change from any screen (Profile, the numbers guide, the Dashboard's race date) re-reads the week at once: the
  // plan key (engine/fuel.ts planKey) moved since the last run, so the freeze is forced. Other profile changes keep it.
  const plan = planKey(s.profile)
  const seenPlan = useRef(plan)
  useEffect(() => {
    const force = seenPlan.current !== plan
    seenPlan.current = plan
    const f = freezePatch(s, day, force)
    if (f) d({ t: 'fuel', patch: f })
  }, [s.profile, s.nutrition?.frozen?.week, s.nutrition?.off, day]) // eslint-disable-line

  // The calorie card's body numbers and goal live in Profile: open it at "Your body" (Profile.tsx has no anchor, so its
  // section title is found once the page is in)
  const openBody = () => {
    setMe(true)
    setTimeout(() => {
      const h = [...document.querySelectorAll('.player .pf-title')].find((el) => el.textContent?.trim() === 'Your body')
      const box = h?.closest('.player-body')
      if (h && box) box.scrollBy({ top: h.getBoundingClientRect().top - box.getBoundingClientRect().top - 8, behavior: 'smooth' })
    }, 120)
  }

  // Today's countdown and fuel rows open the Dashboard on their card (Progress.tsx: .countdown tiles, the .fuel card)
  const openDash = (card: 'countdown' | 'fuel') => {
    setTab('dashboard')
    setTimeout(() => {
      const el = document.querySelector(card === 'fuel' ? '.screen.dash .fuel' : '.screen.dash .countdown, .screen.dash .dash-pending')
      const box = el?.closest('.screen')
      if (el && box) box.scrollBy({ top: el.getBoundingClientRect().top - box.getBoundingClientRect().top - 16, behavior: 'smooth' })
    }, 240)
  }

  // Android Back: the top layer first (back.ts: a sheet, the guide, an exercise, the profile), then Today, then out
  useBackRoot(() => (tab !== 'today' ? setTab('today') : leaveApp()))
  useBack(me, () => setMe(false))
  useBack(exStack.length > 0, closeEx)

  // Start over clears the profile: close every layer, so onboarding and the new Today start clean
  useEffect(() => {
    if (s.profile) return
    setTab('today'); setActive(null); setPending(null); setMe(false); setExStack([]); setGuide(false)
  }, [s.profile])

  if (!s.profile) {
    return <Onboarding onDone={(now, p) => {
      // The reveal's "Set my starting numbers": the guide opens over Today, then Today shows her first session
      if (needsSetup(p, [])) { setGuide(true); return }
      if (!now) return
      const t = weekday(todayLocal())
      const sess = weekPlan(p, currentWeek(p), undefined, []).find((x) => x.day === t)
      if (sess) setTimeout(() => setPending(sess), 50)
    }} />
  }

  return (
    <div className="app pill-nav">
      <div className="screen-wrap" style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }} key={tab}>
        {tab === 'today' && <Today onStart={start} onProfile={() => { haptic.tap(); setMe(true) }} onDashboard={openDash} />}
        {tab === 'program' && <Plan onStart={start} onOpen={openEx} />}
        {tab === 'dashboard' && <Progress onProfile={openBody} />}
      </div>
      <nav className="pill-tabbar" aria-label="Main">
        {TABS.map(({ k, label, icon }) => (
          <button key={k} className={`pill-tab ${tab === k ? 'on' : ''}`} aria-current={tab === k ? 'page' : undefined}
            onClick={() => { if (tab !== k) { haptic.pick(); setTab(k) } }}
            aria-label={k === 'today' && unread > 0 ? `${label}, ${unread} unread support ${unread > 1 ? 'replies' : 'reply'}` : undefined}>
            <Icon n={icon} s={22} />
            <span>{label}</span>
            {k === 'today' && unread > 0 && <span className="badge">{unread}</span>}
          </button>
        ))}
      </nav>
      {active && (active.kind === 'run'
        ? <RunSession session={active} onClose={() => setActive(null)} />
        : <Workout session={active} onClose={() => setActive(null)} />)}
      <Sheet open={!!pending} onClose={() => setPending(null)}>
        {/* v1.6 members: a main lift with no number gets 1 question first (2 at most), then the readiness check-in.
            v1.7 sign-ups answered it once, in the guide (maxesToAsk returns nothing for them). */}
        {pending && maxesToAsk(s.profile, s.logs, pending).length > 0 ? (
          <MaxAsk session={pending} ids={maxesToAsk(s.profile, s.logs, pending)} />
        ) : pending && (
          <div className="stack gap-16">
            <div className="stack gap-8">
              <span className="eyebrow">{pending.title} · before you start</span>
              <h3 className="display d-m">How do you feel today?</h3>
            </div>
            <div className="answer-list">
              {READINESS.map((r) => (
                <button key={r.k} className="answer-card" onClick={() => { haptic.win(); const a = adapt(s.profile!, pending, r.k, s.logs); setPending(null); setActive(a) }}>
                  <span className="ico"><Icon n={r.k === 'ready' ? 'bolt' : r.k === 'tired' ? 'moon' : 'warn'} s={22} /></span>
                  <span className="t">{r.label}<span className="s">{r.sub}</span></span>
                  <Icon n="chevron" s={16} />
                </button>
              ))}
            </div>
          </div>
        )}
      </Sheet>
      {guide && <Guide onDone={() => { setGuide(false); setTab('today') }} onExit={() => setGuide(false)} />}
      {me && (
        <div className="player">
          <div className="player-top"><button className="icon-btn" onClick={() => { haptic.tap(); setMe(false) }} aria-label="Back"><Icon n="back" s={18} /></button><span className="display d-s">Profile</span></div>
          <div className="player-body" style={{ padding: 0 }}><Profile /></div>
        </div>
      )}
      {exOpen && (
        <div className="player">
          <div className="player-top"><button className="icon-btn" onClick={() => { haptic.tap(); closeEx() }} aria-label="Back"><Icon n="back" s={18} /></button><span className="display d-s">Exercise</span></div>
          <div className="player-body" key={exOpen}><ExerciseDetail id={exOpen} onOpen={openEx} /></div>
        </div>
      )}
    </div>
  )
}

export default function App() {
  return <StoreProvider><Shell /></StoreProvider>
}
