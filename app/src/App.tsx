import { useEffect, useState } from 'react'
import { StatusBar, Style } from '@capacitor/status-bar'
import { Icon, haptic } from './ui/kit'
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
import Workout from './screens/Workout'
import RunSession from './screens/RunSession'

type Tab = 'today' | 'plan' | 'progress' | 'library' | 'profile'
const TABS: [Tab, string][] = [['today', 'Today'], ['plan', 'Plan'], ['progress', 'Progress'], ['library', 'Library'], ['profile', 'Profile']]

function Shell() {
  const { s } = useStore()
  const [tab, setTab] = useState<Tab>('today')
  const [active, setActive] = useState<PlannedSession | null>(null)
  const [exOpen, setExOpen] = useState<string | null>(null)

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
        {tab === 'today' && <Today onStart={setActive} />}
        {tab === 'plan' && <Plan onStart={setActive} />}
        {tab === 'progress' && <Progress />}
        {tab === 'library' && <Library onOpen={setExOpen} />}
        {tab === 'profile' && <Profile />}
      </div>
      <nav className="tabs">
        {TABS.map(([k, label]) => (
          <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => { haptic.tap(); setTab(k) }}>
            <Icon n={k} s={22} />{label}
          </button>
        ))}
      </nav>
      {active && (active.kind === 'run'
        ? <RunSession session={active} onClose={() => setActive(null)} />
        : <Workout session={active} onClose={() => setActive(null)} />)}
      {exOpen && (
        <div className="player">
          <div className="player-top"><button className="icon-btn" onClick={() => setExOpen(null)}><Icon n="back" s={18} /></button><span className="display d-s">Exercise</span></div>
          <div className="player-body"><ExerciseDetail id={exOpen} /></div>
        </div>
      )}
    </div>
  )
}

export default function App() {
  return <StoreProvider><Shell /></StoreProvider>
}
