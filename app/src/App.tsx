import { useEffect, useMemo, useRef, useState } from 'react'
import { StatusBar, Style } from '@capacitor/status-bar'
import { Icon, Sheet, haptic, type IconName } from './ui/kit'
import { READINESS, SICK_ASK, adapt } from './engine/adapt'
import { StoreProvider, useStore } from './store'
import { iso, todayLocal } from './engine/dates'
import { freezePatch, planKey } from './engine/fuel'
import { needsSetup } from './engine/guide'
import type { PlannedSession } from './engine/types'
import Onboarding from './screens/Onboarding'
import Today from './screens/Today'
import Plan from './screens/Plan'
import Progress from './screens/Progress'
import { Offers } from './screens/Offers'
import Fuel from './screens/Fuel'
import { ExerciseDetail } from './screens/Library'
import Profile from './screens/Profile'
import Guide from './screens/Guide'
import { aboutToday, clearShownNudges, listenNudgeTaps, native, shownNudgeIds, syncNudges } from './native'
import { App as CapApp } from '@capacitor/app'
import { localStamp, tapRoute } from './engine/nudge'
import { usTimes } from './ui/coachText'
import { leaveApp, useBack, useBackRoot } from './back'
import { openSupport, supportAvailable, syncSupport, useSupportUnread } from './support'
import Workout from './screens/Workout'
import RunSession from './screens/RunSession'
import { maxesToAsk } from './engine/progress'
import { MaxAsk } from './ui/MaxAsk'
import Paywall from './screens/Paywall'
import StoreWall from './screens/StoreWall'
import { superwall } from './superwall'
import { track, useScreen } from './analytics'
import { PAYWALL_SKIPPABLE, hasAccess, paywallHidden, paywallPreview, refreshAccess } from './billing'
import { afterReveal, freshSignup, launchWall, openDue, sessionLocked, signupOwed } from './engine/paywallCopy'

// Dec 16, 2026 (founder): 5 tabs in the floating pill, Today in the middle. Program and Fuel on the left, Progress and
// the exclusive offers (Diogo's partner brands) on the right. Profile stays behind the avatar on Today.
type Tab = 'today' | 'program' | 'fuel' | 'dashboard' | 'offers'
const TABS: { k: Tab; label: string; icon: IconName }[] = [
  { k: 'program', label: 'Program', icon: 'program' },
  { k: 'fuel', label: 'Fuel', icon: 'food' }, // v1.9: weight and food on one tab (screens/Fuel.tsx)
  { k: 'today', label: 'Today', icon: 'today' },
  { k: 'dashboard', label: 'Progress', icon: 'dashboard' },
  { k: 'offers', label: 'Partners', icon: 'offers' },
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
  // "Sick" at the check-in asks one question first (founder, Dec 18, 2026). The answer stays on the phone: never tracked
  const [sickFor, setSickFor] = useState<string | null>(null) // the session key whose check-in asks the sick question
  const sickAsk = !!pending && sickFor === pending.key
  const closeCheck = () => { setPending(null); setSickFor(null) }
  const [me, setMe] = useState(false) // profile, opened from the avatar on Today
  const [guide, setGuide] = useState(false) // the numbers guide, over everything
  // The paywall (docs/paywall.md): for a new member, the last screen of the first run, after the numbers guide and its
  // first-session screen, right before Today. At app open while not subscribed. Skippable for now ("Continue free for
  // now"); the founder flag hides it entirely (billing.ts paywallHidden).
  const [wall, setWall] = useState<{ why: 'signup' | 'open' | 'gate'; then?: () => void } | null>(null)
  // The lock after the free session (docs/paywall.md "Free session, then locked"): the session she tried to start,
  // kept so a purchase from the lock sheet opens it at once
  const [locked, setLocked] = useState<PlannedSession | null>(null)
  // Which paywall draws this showing, decided once when it opens: billing going live mid-showing (main.tsx waits 1.5 s
  // at most for it) never swaps our paywall for Superwall's on screen
  const wallSw = useMemo(() => (wall ? superwall() : null), [wall])
  const wallDue = () => !paywallHidden() && !hasAccess(iso(todayLocal()))
  // The sign-up paywall is owed until it has shown once on this profile (AppState.paywall.first; a reset clears it)
  // Only a new sign-up (engine/paywallCopy.ts freshSignup): an older member keeps the app-open paywall. The preview flag
  // shows it at the end of the first run too.
  const signupDue = () => signupOwed({ fresh: freshSignup(stateRef.current.profile, stateRef.current.logs.length),
    preview: paywallPreview(), wallDue: wallDue(), log: stateRef.current.paywall })
  useEffect(() => {
    // At app open: once a day with real billing. While it can be skipped: once after the update, then at most once every
    // 7 days (review U3). A sign-up who left mid-guide gets hers after the guide instead (once it cannot be skipped, the
    // launch reopens the guide). A coach message tap closes it (listenNudgeTaps below).
    const why = launchWall({
      profile: !!s.profile, preview: paywallPreview(), wallDue: wallDue(), openDue: openDue(s.paywall?.shown, iso(todayLocal()), PAYWALL_SKIPPABLE),
      log: s.paywall, needsSetup: !!s.profile && needsSetup(s.profile, s.logs),
      fresh: freshSignup(s.profile, s.logs.length), skippable: PAYWALL_SKIPPABLE,
    })
    if (why === 'guide') setGuide(true)
    else if (why) setWall({ why })
    // At app start only, never during a workout: a real provider may confirm access after the first paint
    refreshAccess().then(() => { if (hasAccess(iso(todayLocal()))) setWall((w) => (w?.why === 'open' ? null : w)) })
  }, []) // eslint-disable-line
  const unread = useSupportUnread() // support replies: badge on the Today tab, where the Support button is
  // Screen views (analytics.ts): the tab, then each layer over it while it is open. Onboarding, the guide, the paywall,
  // a session and the inner screens count their own.
  useScreen(s.profile ? tab : null)
  useScreen(s.profile && me && 'profile')
  useScreen(s.profile && exOpen != null && 'exercise')
  // The hard gate: until the numbers guide is done, starting a session opens the guide (screens/Guide.tsx).
  // A v1.6 member with numbers, maxSkip answers or logs never needs it (engine/guide.ts needsSetup).
  // After the guide, every session starts with a 3-second check-in: the plan adapts to how the member feels.
  const start = (x: PlannedSession, resume?: boolean) => {
    if (s.profile && needsSetup(s.profile, s.logs)) { haptic.tap(); setGuide(true); return }
    // One free session, then the paywall (Superwall's session_gate placement). A draft or a done session reopened
    // stays open. Closing the paywall leaves the lock sheet; a purchase opens this session's check-in at once.
    if (sessionLocked({ live: !!superwall(), hidden: paywallHidden(), access: hasAccess(iso(todayLocal())), logged: s.logs.length,
      resume: !!resume || !!s.drafts?.[x.key] })) {
      haptic.tap(); setLocked(x); setWall({ why: 'gate', then: () => setPending(x) }); return
    }
    // A session left half done, or a done one reopened (engine/draft.ts): straight back in, the check-in was answered
    if (resume || s.drafts?.[x.key]) { track('session_started', { session_type: x.kind }); setActive(x); return } // resume: the draft was stored in this same tap
    setPending(x)
  }

  // Support metadata follows the profile and the logs (support.ts)
  useEffect(() => {
    const t = setTimeout(() => { syncSupport(s) }, 800)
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
  // ---------- Coach messages (docs/notifications.md) ----------
  // The rebuild reads the latest state when it starts (native.ts syncNudges runs one at a time)
  const stateRef = useRef(s)
  stateRef.current = s
  const activeRef = useRef(active)
  activeRef.current = active
  // The tap handler is registered once: it reads the guide and the paywall through these
  const guideRef = useRef(guide)
  guideRef.current = guide
  const wallRef = useRef(wall)
  wallRef.current = wall
  // An open on launch and on each return to the front: when this member uses the app is what the timing learns from
  useEffect(() => {
    const opened = async () => { const shown = await shownNudgeIds(); d({ t: 'opened', at: localStamp(new Date()), nowMs: Date.now(), shown }); clearShownNudges((day) => day < iso(todayLocal())) }
    opened()
    if (native) {
      const sub = CapApp.addListener('appStateChange', ({ isActive }) => { if (isActive) opened() })
      return () => { sub.then((x) => x.remove()).catch(() => {}) }
    }
    const vis = () => { if (document.visibilityState === 'visible') opened() }
    document.addEventListener('visibilitychange', vis)
    return () => document.removeEventListener('visibilitychange', vis)
  }, []) // eslint-disable-line
  // Rebuilt 800 ms after the plan, the logs, the settings, the check-ins, an open or the day change. nudge.sched is left
  // out on purpose: writing it never starts another rebuild.
  useEffect(() => {
    if (!native) return
    const t = setTimeout(() => {
      syncNudges(() => stateRef.current, {
        delivered: (nowMs, shown) => d({ t: 'delivered', nowMs, shown }),
        scheduled: (list, nowMs) => d({ t: 'nudgeSched', list, nowMs }),
      })
    }, 800)
    return () => clearTimeout(t)
  }, [s.profile, s.weeks, s.logs, s.skipped, s.reminders, s.nutrition?.goalSet, s.nutrition?.checkIns, s.profile?.body, s.nudge?.lastOpen, day]) // eslint-disable-line
  // After a session log, today's note about today leaves the shade (a note about tomorrow stays)
  const logCount = useRef(s.logs.length)
  useEffect(() => {
    const more = s.logs.length > logCount.current
    logCount.current = s.logs.length
    if (!more) return
    const t = iso(todayLocal())
    const sits = new Map([...(s.nudge?.sent ?? []), ...(s.nudge?.sched ?? [])].map((e) => [e.id, e.sit]))
    clearShownNudges((dd, id) => dd === t && !!sits.get(id) && aboutToday(sits.get(id)!))
  }, [s.logs.length]) // eslint-disable-line
  // A tap: count it, count the open, open the right screen, and say why the message came then (4 s, on Today)
  const [why, setWhy] = useState<string | null>(null)
  useEffect(() => {
    if (!why) return
    const t = setTimeout(() => setWhy(null), 4000)
    return () => clearTimeout(t)
  }, [why])
  useEffect(() => listenNudgeTaps((x) => {
    const st = stateRef.current
    if (PAYWALL_SKIPPABLE) setWall((w) => (w?.why === 'open' ? null : w)) // a coach message tap opens its screen, not the paywall
    d({ t: 'tap', id: x.id, nowMs: Date.now() })
    d({ t: 'opened', at: localStamp(new Date()), nowMs: Date.now(), shown: [] })
    // no profile yet, or a session in progress (the tap may land mid-workout): counted, nothing moves
    if (!st.profile || activeRef.current) return
    // The sign-up paywall is the last screen of the first run: a tap while it is open is counted, nothing moves under it
    if (wallRef.current?.why === 'signup') return
    // A new sign-up who owes the paywall leaves the guide only by its end (founder test, Dec 16, 2026: one flow)
    if (guideRef.current && signupDue()) return
    const route = tapRoute(x.sit, st.profile)
    setPending(null); setExStack([])
    if (route === 'guide' && needsSetup(st.profile, st.logs)) { setMe(false); setGuide(true); return }
    if (route === 'profile-days') { setTab('today'); openProfileAt('Your goal'); return }
    // Leaving the guide this way keeps a new sign-up's paywall owed: it follows the guide whenever she finishes it
    setMe(false); setGuide(false)
    if (route === 'dashboard') { openDash('countdown'); return }
    if (route === 'checkin') { openDash('fuel'); return }
    setTab('today')
    if (x.why) setWhy(usTimes(x.why))
  }), []) // eslint-disable-line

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
  const openBody = () => openProfileAt('Your body')
  function openProfileAt(title: string) {
    setMe(true)
    setTimeout(() => {
      const h = [...document.querySelectorAll('.player .pf-title')].find((el) => el.textContent?.trim() === title)
      const box = h?.closest('.player-body')
      if (h && box) box.scrollBy({ top: h.getBoundingClientRect().top - box.getBoundingClientRect().top - 8, behavior: 'smooth' })
    }, 120)
  }

  // Today's countdown and fuel rows open the Dashboard on their card (Progress.tsx: .countdown tiles, the .fuel card)
  function openDash(card: 'countdown' | 'fuel') {
    if (card === 'fuel') { setTab('fuel'); return } // v1.9: the fuel card lives on the Fuel tab
    setTab('dashboard')
    setTimeout(() => {
      const el = document.querySelector('.screen.dash .countdown, .screen.dash .dash-pending')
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
    setTab('today'); setActive(null); setPending(null); setMe(false); setExStack([]); setGuide(false); setWall(null)
  }, [s.profile])

  // Where a new member lands at the end of the first run: Today, with nothing open over it. The paywall is the last
  // screen; today's check-in opens when she taps Start, as for every session.
  const landToday = () => setTab('today')
  // The end of the first run: the sign-up paywall when it is owed, then Today; else Today
  const endFirstRun = () => { if (signupDue()) setWall({ why: 'signup', then: landToday }); else landToday() }

  if (!s.profile) {
    return <Onboarding onDone={(_now, p) => {
      track('onboarding_completed', { plan_mode: p.mode })
      // The reveal's button: the guide opens over Today. The sign-up paywall follows its first-session screen (Guide
      // onDone below). Nothing to ask: the paywall opens now, then Today.
      const next = afterReveal(needsSetup(p, []), wallDue() || paywallPreview())
      if (next === 'guide') setGuide(true)
      else if (next === 'wall') setWall({ why: 'signup', then: landToday })
      else landToday()
    }} />
  }

  return (
    <div className="app pill-nav">
      <div className="screen-wrap" style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }} key={tab}>
        {tab === 'today' && <Today onStart={start} onProfile={() => { haptic.tap(); setMe(true) }} onUnits={() => openProfileAt('Units')} onDashboard={openDash} />}
        {tab === 'program' && <Plan onStart={start} onOpen={openEx} />}
        {tab === 'fuel' && <Fuel onProfile={openBody} />}
        {tab === 'dashboard' && <Progress />}
        {tab === 'offers' && <Offers />}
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
      {/* Why this message (spec 8.4): after a tap, 4 s, on Today. White glass like every toast; it wraps on small phones */}
      {why && tab === 'today' && !me && (
        <div className="toast" role="status" style={{ whiteSpace: 'normal', width: 'calc(100% - 32px)', maxWidth: 420, borderRadius: 18, alignItems: 'flex-start' }}>
          <Icon n="info" s={18} /><span className="stack"><span>Why this message</span><span style={{ fontWeight: 500 }}>{why}</span></span>
        </div>
      )}
      {active && (active.kind === 'run'
        ? <RunSession session={active} onClose={() => setActive(null)} />
        : <Workout session={active} onClose={() => setActive(null)} />)}
      <Sheet open={!!pending} onClose={closeCheck} name={pending && maxesToAsk(s.profile, s.logs, pending).length > 0 ? 'sheet_max_ask' : 'sheet_checkin'}>
        {/* v1.6 members: a main lift with no number gets 1 question first (2 at most), then the readiness check-in.
            v1.7 sign-ups answered it once, in the guide (maxesToAsk returns nothing for them). */}
        {pending && maxesToAsk(s.profile, s.logs, pending).length > 0 ? (
          <MaxAsk session={pending} ids={maxesToAsk(s.profile, s.logs, pending)} />
        ) : pending && sickAsk ? (
          <div className="stack gap-16">
            <div className="stack gap-8">
              <span className="eyebrow">{pending.title} · before you start</span>
              <h3 className="display d-m">{SICK_ASK.q}</h3>
            </div>
            <div className="answer-list">
              {/* Yes: today is rest and the plan pauses until a day with no symptoms (Today, "Feeling better") */}
              <button className="answer-card" onClick={() => { haptic.tap(); d({ t: 'patch', p: { sick: { from: iso(todayLocal()) } } }); closeCheck() }}>
                <span className="ico"><Icon n="warn" s={22} /></span>
                <span className="t">{SICK_ASK.yes}<span className="s">{SICK_ASK.yesSub}</span></span>
                <Icon n="chevron" s={16} />
              </button>
              <button className="answer-card" onClick={() => { haptic.win(); const a = adapt(s.profile!, pending, 'sick', s.logs); closeCheck(); track('session_started', { session_type: a.kind }); setActive(a) }}>
                <span className="ico"><Icon n="heart" s={22} /></span>
                <span className="t">{SICK_ASK.no}<span className="s">{SICK_ASK.noSub}</span></span>
                <Icon n="chevron" s={16} />
              </button>
            </div>
          </div>
        ) : pending && (
          <div className="stack gap-16">
            <div className="stack gap-8">
              <span className="eyebrow">{pending.title} · before you start</span>
              <h3 className="display d-m">How do you feel today?</h3>
            </div>
            <div className="answer-list">
              {READINESS.map((r) => (
                <button key={r.k} className="answer-card" onClick={() => { if (r.k === 'sick') { haptic.tap(); setSickFor(pending.key); return } haptic.win(); const a = adapt(s.profile!, pending, r.k, s.logs); setPending(null); track('session_started', { session_type: a.kind }); setActive(a) }}>
                  <span className="ico"><Icon n={r.k === 'ready' ? 'bolt' : r.k === 'tired' ? 'moon' : r.k === 'sick' ? 'heart' : 'warn'} s={22} /></span>
                  <span className="t">{r.label}<span className="s">{r.sub}</span></span>
                  <Icon n="chevron" s={16} />
                </button>
              ))}
            </div>
          </div>
        )}
      </Sheet>
      {/* The guide ends on her first-session screen; its button opens the sign-up paywall when it is owed ("Continue"),
          else Today. The first run is one flow (founder test, Dec 16, 2026): a new sign-up who owes the paywall has no way
          out of the guide but its end (no Back on its first screen, and a coach message tap does not close it). A member
          who opens it later from Today can still back out. */}
      {guide && <Guide onDone={() => { setGuide(false); endFirstRun() }} next={signupDue() ? 'wall' : 'today'}
        onExit={!signupDue() ? () => setGuide(false) : undefined} />}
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
      {/* With Superwall live (src/superwall.ts, a key in this build) its own paywall shows at the same moments, so the
          price test runs there; without a key, our screen as before */}
      {wall && (wallSw
        ? <StoreWall why={wall.why} sw={wallSw} onDone={(how) => {
            const w = wall; setWall(null)
            // The gate: only a purchase or a restore opens the session; a close leaves the lock sheet up
            if (w.why === 'gate') { if (how === 'purchased' || how === 'restored') { setLocked(null); w.then?.() } return }
            w.then?.()
          }} />
        : wall.why !== 'gate' && <Paywall why={wall.why} onDone={() => { const then = wall.then; setWall(null); then?.() }} />)}
      {/* The lock: her free session is done and she closed the paywall. Plans again, or a word with the team (Reception). */}
      <Sheet open={!!locked && !wall} onClose={() => setLocked(null)} name="sheet_locked">
        <div className="stack gap-16">
          <div className="stack gap-8">
            <span className="eyebrow">Your free session is done</span>
            <h3 className="display d-m">Keep your plan going</h3>
            <p className="t-body muted">Your loads, paces and deloads keep adjusting after every session you log.</p>
          </div>
          <button className="btn btn-primary" onClick={() => { haptic.tap(); const x = locked; setWall({ why: 'gate', then: () => x && setPending(x) }) }}>See plans</button>
          {supportAvailable && (
            <button className="btn btn-ghost" onClick={() => { haptic.tap(); track('support_opened', { from: 'locked' }); openSupport() }}>Questions? Chat with us</button>
          )}
        </div>
      </Sheet>
    </div>
  )
}

export default function App() {
  return <StoreProvider><Shell /></StoreProvider>
}
