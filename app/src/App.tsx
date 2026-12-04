import { useEffect, useState } from 'react'
import { StatusBar, Style } from '@capacitor/status-bar'
import { Icon, Sheet, haptic } from './ui/kit'
import { READINESS, adapt } from './engine/adapt'
import { StoreProvider, currentWeek, useStore } from './store'
import { todayLocal, weekday } from './engine/dates'
import { weekPlan } from './engine/plan'
import type { PlannedSession } from './engine/types'
import Onboarding from './screens/Onboarding'
import Today from './screens/Today'
import Plan from './screens/Plan'
import Progress from './screens/Progress'
import Library, { ExerciseDetail } from './screens/Library'
import Profile from './screens/Profile'
import { scheduleReminders } from './native'
import { leaveApp, useBack, useBackRoot } from './back'
import { syncSupport, useSupportUnread } from './support'
import Workout from './screens/Workout'
import RunSession from './screens/RunSession'
import { maxesToAsk } from './engine/progress'
import { MaxAsk } from './ui/MaxAsk'

type Tab = 'today' | 'plan' | 'progress' | 'library'
const TABS: [Tab, string][] = [['today', 'Today'], ['plan', 'Plan'], ['progress', 'Progress'], ['library', 'Library']]

function Shell() {
  const { s } = useStore()
  const [tab, setTab] = useState<Tab>('today')
  const [active, setActive] = useState<PlannedSession | null>(null)
  // Exercise detail is a stack: an alternative opens on top, and Back returns to the exercise before it
  const [exStack, setExStack] = useState<string[]>([])
  const exOpen = exStack[exStack.length - 1] ?? null
  const openEx = (id: string) => setExStack((xs) => [...xs, id])
  const closeEx = () => setExStack((xs) => xs.slice(0, -1))
  const [pending, setPending] = useState<PlannedSession | null>(null)
  const [me, setMe] = useState(false) // profile, opened from the avatar on Today
  const unread = useSupportUnread() // support replies: badge on the Today tab, where the Support button is
  // Every session starts with a 3-second check-in: the plan adapts to how the member feels
  const start = (x: PlannedSession) => setPending(x)

  // Reminders follow the plan: rebuilt whenever the week, the logs or the settings change
  useEffect(() => {
    const t = setTimeout(() => { scheduleReminders(s); syncSupport(s) }, 800)
    return () => clearTimeout(t)
  }, [s.profile, s.weeks, s.logs, s.reminders]) // eslint-disable-line

  useEffect(() => {
    StatusBar.setStyle({ style: Style.Dark }).catch(() => {})
    StatusBar.setBackgroundColor({ color: '#000000' }).catch(() => {})
  }, [])

  // Android Back: the top layer first (back.ts), then Today, then out of the app
  useBackRoot(() => (tab !== 'today' ? setTab('today') : leaveApp()))
  useBack(me, () => setMe(false))
  useBack(exStack.length > 0, closeEx)

  // Start over clears the profile: close every layer, so onboarding and the new Today start clean
  useEffect(() => {
    if (s.profile) return
    setTab('today'); setActive(null); setPending(null); setMe(false); setExStack([])
  }, [s.profile])

  if (!s.profile) {
    return <Onboarding onDone={(now, p) => {
      if (!now) return
      const t = weekday(todayLocal())
      const sess = weekPlan(p, currentWeek(p), undefined, []).find((x) => x.day === t)
      // The first session goes through the same check-in: start weights first, then how the member feels
      if (sess) setTimeout(() => setPending(sess), 50)
    }} />
  }

  return (
    <div className="app">
      <div className="screen-wrap" style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }} key={tab}>
        {tab === 'today' && <Today onStart={start} onProfile={() => { haptic.tap(); setMe(true) }} />}
        {tab === 'plan' && <Plan onStart={start} />}
        {tab === 'progress' && <Progress />}
        {tab === 'library' && <Library onOpen={openEx} />}
      </div>
      <nav className="tabs">
        {TABS.map(([k, label]) => (
          <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => { haptic.pick(); setTab(k) }}>
            <span className="tab-ico"><Icon n={k} s={22} />{k === 'today' && unread > 0 && <span className="badge">{unread}</span>}</span>{label}
          </button>
        ))}
      </nav>
      {active && (active.kind === 'run'
        ? <RunSession session={active} onClose={() => setActive(null)} />
        : <Workout session={active} onClose={() => setActive(null)} />)}
      <Sheet open={!!pending} onClose={() => setPending(null)}>
        {/* Main lifts with no number get 1 question first (2 at most), then the readiness check-in */}
        {pending && maxesToAsk(s.profile, s.logs, pending).length > 0 ? (
          <MaxAsk session={pending} ids={maxesToAsk(s.profile, s.logs, pending)} />
        ) : pending && (
          <div className="stack gap-12">
            <span className="eyebrow">{pending.title} · before you start</span>
            <h3 className="display d-m">How do you feel today?</h3>
            <p className="small muted">Your answer adapts today’s session. Honest beats heroic.</p>
            {READINESS.map((r) => (
              <button key={r.k} className="feel-opt" onClick={() => { haptic.win(); const a = adapt(s.profile!, pending, r.k, s.logs); setPending(null); setActive(a) }}>
                <span className="ico"><Icon n={r.k === 'ready' ? 'bolt' : r.k === 'tired' ? 'moon' : 'warn'} s={20} /></span>
                <span className="grow stack"><span style={{ fontWeight: 700 }}>{r.label}</span><span className="small muted">{r.sub}</span></span>
                <Icon n="chevron" s={16} />
              </button>
            ))}
          </div>
        )}
      </Sheet>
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
