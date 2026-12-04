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
import { syncSupport, useSupportUnread } from './support'
import Workout from './screens/Workout'
import RunSession from './screens/RunSession'

type Tab = 'today' | 'plan' | 'progress' | 'library'
const TABS: [Tab, string][] = [['today', 'Today'], ['plan', 'Plan'], ['progress', 'Progress'], ['library', 'Library']]

function Shell() {
  const { s } = useStore()
  const [tab, setTab] = useState<Tab>('today')
  const [active, setActive] = useState<PlannedSession | null>(null)
  const [exOpen, setExOpen] = useState<string | null>(null)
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

  if (!s.profile) {
    return <Onboarding onDone={(now, p) => {
      if (!now) return
      const t = weekday(todayLocal())
      const sess = weekPlan(p, currentWeek(p), undefined, []).find((x) => x.day === t)
      if (sess) setTimeout(() => setActive(sess), 50)
    }} />
  }

  return (
    <div className="app">
      <div className="screen-wrap" style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }} key={tab}>
        {tab === 'today' && <Today onStart={start} onProfile={() => { haptic.tap(); setMe(true) }} />}
        {tab === 'plan' && <Plan onStart={start} />}
        {tab === 'progress' && <Progress />}
        {tab === 'library' && <Library onOpen={setExOpen} />}
      </div>
      <nav className="tabs">
        {TABS.map(([k, label]) => (
          <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => { haptic.tap(); setTab(k) }}>
            <span className="tab-ico"><Icon n={k} s={22} />{k === 'today' && unread > 0 && <span className="badge">{unread}</span>}</span>{label}
          </button>
        ))}
      </nav>
      {active && (active.kind === 'run'
        ? <RunSession session={active} onClose={() => setActive(null)} />
        : <Workout session={active} onClose={() => setActive(null)} />)}
      <Sheet open={!!pending} onClose={() => setPending(null)}>
        {pending && (
          <div className="stack gap-12">
            <span className="eyebrow">{pending.title} · before you start</span>
            <h3 className="display d-m">How do you feel today?</h3>
            <p className="small muted">Your answer adapts today’s session. Honest beats heroic.</p>
            {READINESS.map((r) => (
              <button key={r.k} className="feel-opt" onClick={() => { haptic.tap(); const a = adapt(s.profile!, pending, r.k, s.logs); setPending(null); setActive(a) }}>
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
          <div className="player-top"><button className="icon-btn" onClick={() => setMe(false)} aria-label="Back"><Icon n="back" s={18} /></button><span className="display d-s">Profile</span></div>
          <div className="player-body" style={{ padding: 0 }}><Profile /></div>
        </div>
      )}
      {exOpen && (
        <div className="player">
          <div className="player-top"><button className="icon-btn" onClick={() => setExOpen(null)}><Icon n="back" s={18} /></button><span className="display d-s">Exercise</span></div>
          <div className="player-body" key={exOpen}><ExerciseDetail id={exOpen} onOpen={setExOpen} /></div>
        </div>
      )}
    </div>
  )
}

export default function App() {
  return <StoreProvider><Shell /></StoreProvider>
}
