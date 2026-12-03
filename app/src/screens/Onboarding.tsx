import { useEffect, useMemo, useState } from 'react'
import { Icon, Mark, haptic, Why } from '../ui/kit'
import { DAY_SHORT, DAY_LONG, fmtClock, fmtPace, weekday, todayLocal } from '../engine/dates'
import { META, weekPlan, sessionsFor } from '../engine/plan'
import { zoneText } from '../engine/hr'
import { SETUP_LABEL, type EquipmentSetup } from '../data/exercises'
import type { Experience, Mode, Priority, Profile } from '../engine/types'
import { newProfileStart, useStore } from '../store'

const ALL_STEPS = ['mode', 'focus', 'days', 'level', 'setup', 'numbers', 'name'] as const

export default function Onboarding({ onDone }: { onDone: (startNow: boolean, p: Profile) => void }) {
  const { d } = useStore()
  const [i, setI] = useState(-1) // -1 = welcome
  const [mode, setMode] = useState<Mode | null>(null)
  const [days, setDays] = useState<number[]>([0, 1, 3, 5])
  const [exp, setExp] = useState<Experience | null>(null)
  const [setup, setSetup] = useState<EquipmentSetup | null>(null)
  const [fiveK, setFiveK] = useState<number | null>(1650)
  const [knowLifts, setKnowLifts] = useState(false)
  const [lifts, setLifts] = useState({ squat: 100, bench: 80, deadlift: 120 })
  const [name, setName] = useState('')
  const [age, setAge] = useState<number | null>(null)
  const [focus, setFocus] = useState<Priority | null>(null)
  const [canRun, setCanRun] = useState(true)
  const STEPS = ALL_STEPS.filter((x) => x !== 'focus' || mode === 'hybrid')
  const [phase, setPhase] = useState<'steps' | 'build' | 'reveal'>('steps')

  const profile: Profile | null = mode && exp && setup ? {
    name: name.trim(), mode, days: [...days].sort(), experience: exp, setup,
    fiveK: mode === 'hybrid' && canRun ? fiveK : null,
    ...(mode === 'hybrid' ? { priority: focus ?? 'balanced', runBase: canRun } : {}),
    baselines: knowLifts ? lifts : {}, startDate: newProfileStart(), firstDay: weekday(todayLocal()), swaps: {},
    ...(mode === 'hybrid' && age ? { hr: { age } } : {}),
  } : null

  const next = () => { haptic.tap(); if (i < STEPS.length - 1) setI(i + 1); else { setPhase('build') } }
  const back = () => { haptic.tap(); setI(Math.max(-1, i - 1)) }
  const pick = <T,>(set: (v: T) => void, v: T) => { set(v); haptic.tap(); setTimeout(() => setI((x) => x + 1), 220) }

  if (phase === 'build' && profile) return <Build p={profile} onDone={() => setPhase('reveal')} />
  if (phase === 'reveal' && profile) return <Reveal p={profile} onGo={(now) => { d({ t: 'profile', p: profile }); onDone(now, profile) }} />

  if (i === -1) return (
    <div className="ob" style={{ padding: 0 }}>
      <div className="welcome-bg">
        <video src="/media/diogo.mp4" poster="/media/diogo.jpg" autoPlay muted loop playsInline />
      </div>
      <div className="stack" style={{ position: 'relative', flex: 1, padding: 'calc(var(--top) + 18px) 22px calc(var(--bottom) + 20px)' }}>
        <div className="row gap-8"><Mark s={34} /><span className="display d-s" style={{ fontWeight: 900 }}>Hybridman</span></div>
        <div className="grow" />
        <div className="stagger stack gap-16">
          <span className="eyebrow">Muscles &amp; Miles</span>
          <h1 className="display" style={{ fontSize: 52 }}><span className="sheen">Get stronger.</span><br />Run further.<br /><span className="lime">Know why.</span></h1>
          <p className="muted" style={{ fontSize: 16, maxWidth: 320 }}>One plan for lifting and running. Every load explained with your own numbers.</p>
          <div className="stack gap-8 mt-8">
            <button className="btn primary" onClick={() => { haptic.hit(); setI(0) }}>Build my plan <Icon n="chevron" s={18} /></button>
            <p className="center small dim">60 seconds · no account needed</p>
          </div>
        </div>
      </div>
    </div>
  )

  const step = STEPS[i]
  const canNext = step === 'days' ? days.length >= 2 : step === 'mode' ? !!mode : step === 'focus' ? !!focus : step === 'level' ? !!exp : step === 'setup' ? !!setup : true

  return (
    <div className="ob">
      <div className="row gap-12">
        <button className="icon-btn" onClick={back} aria-label="Back"><Icon n="back" s={18} /></button>
        <div className="ob-progress grow">{STEPS.map((_, k) => <i key={k} className={k <= i ? 'on' : ''} />)}</div>
        <span className="small dim num" style={{ width: 28, textAlign: 'right' }}>{i + 1}/{STEPS.length}</span>
      </div>

      <div className="ob-body" key={step}>
        {step === 'mode' && (
          <div className="stack gap-12 stagger">
            <Title k="What do you train?" s="We build the week around it. You can switch any time." />
            <Choice on={mode === 'strength'} icon="dumbbell" t="Strength only" s="Lift 2 to 6 times a week, no running." onClick={() => pick(setMode, 'strength')} />
            <Choice on={mode === 'hybrid'} icon="run" t="Strength + running" s="Lift and run in one plan that manages fatigue across both." onClick={() => pick(setMode, 'hybrid')} />
          </div>
        )}

        {step === 'focus' && (
          <div className="stack gap-12 stagger">
            <Title k="What matters most right now?" s="Nobody maxes strength and endurance at the same time. One leads, the other holds. You can change it any time." />
            <Choice on={focus === 'strength'} icon="dumbbell" t="Strength first" s="More lifting, short easy runs that never cost you a lift." onClick={() => pick(setFocus, 'strength')} />
            <Choice on={focus === 'balanced'} icon="bolt" t="Balanced" s="Both grow together, at a steady pace." onClick={() => pick(setFocus, 'balanced')} />
            <Choice on={focus === 'run'} icon="run" t="Running first" s="More running, lifting at maintenance so you keep your strength." onClick={() => pick(setFocus, 'run')} />
          </div>
        )}

        {step === 'days' && (
          <div className="stack gap-16 stagger">
            <Title k="Which days can you train?" s="Pick your real days. The plan places each session so hard efforts never collide." />
            <div className="days">
              {DAY_SHORT.map((dname, k) => (
                <button key={k} className={`day-btn ${days.includes(k) ? 'on' : ''}`} onClick={() => { haptic.tap(); setDays(days.includes(k) ? days.filter((x) => x !== k) : days.length >= 6 ? days : [...days, k]) }}>
                  <span style={{ fontSize: 11, opacity: .7 }}>{dname[0]}</span>{dname.slice(0, 3)}
                </button>
              ))}
            </div>
            <div className="card tight row between">
              <span className="muted small">Sessions per week</span>
              <span className="num lime" style={{ fontSize: 22 }}>{days.length}</span>
            </div>
            {days.length >= 6 && <p className="small dim">6 days max: one full rest day keeps you progressing.</p>}
            {days.length < 2 && <p className="small" style={{ color: 'var(--red)' }}>Pick at least 2 days.</p>}
          </div>
        )}

        {step === 'level' && (
          <div className="stack gap-12 stagger">
            <Title k="How long have you been lifting?" s="This sets your number of sets and how fast loads go up." />
            <Choice on={exp === 'beginner'} icon="spark" t="Under 1 year" s="3 sets on main lifts, shorter runs." onClick={() => pick(setExp, 'beginner')} />
            <Choice on={exp === 'intermediate'} icon="bolt" t="1 to 3 years" s="4 sets on main lifts, steady progression." onClick={() => pick(setExp, 'intermediate')} />
            <Choice on={exp === 'advanced'} icon="flame" t="3 years and more" s="4 sets, full volume from week 1." onClick={() => pick(setExp, 'advanced')} />
          </div>
        )}

        {step === 'setup' && (
          <div className="stack gap-12 stagger">
            <Title k="Where do you train?" s="Every exercise fits your equipment. No machine you don’t have." />
            {(['gym', 'home', 'dumbbells'] as EquipmentSetup[]).map((k) => (
              <Choice key={k} on={setup === k} icon={k === 'gym' ? 'dumbbell' : k === 'home' ? 'today' : 'dumbbell'} t={SETUP_LABEL[k]}
                s={k === 'gym' ? 'Barbells, machines, cables, rower.' : k === 'home' ? 'Barbell, rack, bench, dumbbells, pull-up bar.' : 'A pair of dumbbells and a bench.'}
                onClick={() => pick(setSetup, k)} />
            ))}
          </div>
        )}

        {step === 'numbers' && (
          <div className="stack gap-16 stagger">
            <Title k="Your numbers" s="Optional. With them, paces and loads are exact from day 1. Without them, session 1 calibrates." />
            {mode === 'hybrid' && (
              <div className="card stack gap-12">
                <span className="display d-xs">Can you run 30 minutes without stopping?</span>
                <div className="row gap-8">
                  <button className={`chip ${canRun ? 'on' : ''}`} onClick={() => { haptic.tap(); setCanRun(true) }}>Yes</button>
                  <button className={`chip ${!canRun ? 'on' : ''}`} onClick={() => { haptic.tap(); setCanRun(false) }}>Not yet</button>
                </div>
                {!canRun && <Why>No problem: you start with run-walk, 1 minute running and 1:30 walking. About 8 weeks later you run 30 minutes non-stop.</Why>}
              </div>
            )}
            {mode === 'hybrid' && canRun && (
              <div className="card stack gap-12">
                <div className="row between">
                  <span className="display d-xs">Recent 5 km time</span>
                  <button className={`chip ${fiveK == null ? 'on' : ''}`} onClick={() => setFiveK(fiveK == null ? 1650 : null)}>I don’t know</button>
                </div>
                {fiveK != null ? (
                  <>
                    <div className="row between" style={{ alignItems: 'baseline' }}>
                      <span className="num" style={{ fontSize: 40 }}>{fmtClock(fiveK)}</span>
                      <span className="muted small">{fmtPace(fiveK / 5)} /km</span>
                    </div>
                    <input className="slider" type="range" min={900} max={2700} step={15} value={fiveK} onChange={(e) => setFiveK(+e.target.value)} />
                    <Why>Easy runs land at <b>{fmtPace((fiveK / 5) * 1.27)} /km</b>, intervals at <b>{fmtPace(fiveK / 5)} /km</b>.</Why>
                  </>
                ) : <p className="small muted">No problem: you run by feel until you log a run.</p>}
              </div>
            )}
            {mode === 'hybrid' && (
              <div className="card stack gap-12">
                <div className="row between">
                  <div className="stack"><span className="display d-xs">Your age</span><span className="tiny dim">Sets your heart-rate zones for easy runs</span></div>
                  <div className="row gap-8">
                    <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={() => setAge(Math.max(14, (age ?? 31) - 1))}><Icon n="minus" s={16} /></button>
                    <span className="num" style={{ width: 44, textAlign: 'center', fontSize: 20 }}>{age ?? '–'}</span>
                    <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={() => setAge(Math.min(80, (age ?? 29) + 1))}><Icon n="plus" s={16} /></button>
                  </div>
                </div>
                {age ? <Why>Zone 2 for easy runs: <b>{zoneText({ age }, 2)}</b>. An estimate: add your resting heart rate later in Profile to make it yours.</Why> : null}
              </div>
            )}
            <div className="card stack gap-12">
              <div className="row between">
                <span className="display d-xs">Best lifts (1 rep max)</span>
                <button className={`toggle ${knowLifts ? 'on' : ''}`} onClick={() => { haptic.tap(); setKnowLifts(!knowLifts) }} aria-label="I know my lifts" />
              </div>
              {knowLifts ? (['squat', 'bench', 'deadlift'] as const).map((k) => (
                <div key={k} className="row between">
                  <span className="muted" style={{ textTransform: 'capitalize' }}>{k === 'bench' ? 'Bench press' : k}</span>
                  <div className="row gap-8">
                    <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={() => setLifts({ ...lifts, [k]: Math.max(20, lifts[k] - 5) })}><Icon n="minus" s={16} /></button>
                    <span className="num" style={{ width: 70, textAlign: 'center', fontSize: 20 }}>{lifts[k]} kg</span>
                    <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={() => setLifts({ ...lifts, [k]: lifts[k] + 5 })}><Icon n="plus" s={16} /></button>
                  </div>
                </div>
              )) : <p className="small muted">Skip it: in session 1 you pick a weight that leaves 2 to 3 reps in the tank. The app takes it from there.</p>}
            </div>
          </div>
        )}

        {step === 'name' && (
          <div className="stack gap-16 stagger">
            <Title k="Last thing. Your first name?" s="So your coach notes sound like a coach." />
            <input className="text-input" autoFocus placeholder="First name" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} />
          </div>
        )}
      </div>

      <div className="ob-foot">
        {(step === 'days' || step === 'numbers' || step === 'name' || (step === 'mode' && mode) || (step === 'focus' && focus) || (step === 'level' && exp) || (step === 'setup' && setup)) && (
          <button className="btn primary" disabled={!canNext} onClick={next}>{step === 'name' ? 'Build my plan' : 'Continue'}</button>
        )}
        {step === 'name' && <button className="btn ghost" onClick={next}>Skip</button>}
      </div>
    </div>
  )
}

function Title({ k, s }: { k: string; s: string }) {
  return (
    <div className="stack gap-8" style={{ marginBottom: 8 }}>
      <h2 className="display d-l">{k}</h2>
      <p className="muted">{s}</p>
    </div>
  )
}

function Choice({ on, icon, t, s, onClick }: { on: boolean; icon: 'dumbbell' | 'run' | 'spark' | 'bolt' | 'flame' | 'today'; t: string; s: string; onClick: () => void }) {
  return (
    <button className={`choice ${on ? 'on' : ''}`} onClick={onClick}>
      <span className="ico"><Icon n={icon} /></span>
      <span className="stack gap-4 grow"><span className="display d-s">{t}</span><span className="small muted">{s}</span></span>
      <span className="tick">{on && <Icon n="check" s={14} w={3} />}</span>
    </button>
  )
}

function Build({ p, onDone }: { p: Profile; onDone: () => void }) {
  const plan = useMemo(() => weekPlan(p, 0, undefined, []), [p])
  const lines = useMemo(() => {
    const used = plan.filter((s) => s.day != null)
    const l = [`${used.length} sessions on ${used.map((s) => DAY_SHORT[s.day!]).join(', ')}`]
    const easyAfterLegs = used.find((s) => s.id === 'easy' && s.why.startsWith('Easy run the day after'))
    if (p.mode === 'hybrid') l.push(easyAfterLegs ? `Easy run placed the day after legs, on ${DAY_LONG[easyAfterLegs.day!]}` : 'Hard runs kept away from leg days')
    if (p.mode === 'hybrid') l.push(p.fiveK ? `Paces from your 5 km: easy ${fmtPace((p.fiveK / 5) * 1.27)} /km` : 'Runs by feel until your first logged run')
    l.push('Deload planned every 5th week')
    l.push(Object.keys(p.baselines).length ? 'Starting loads set from your best lifts' : 'Loads calibrate in your first session')
    return l
  }, [plan, p])
  useEffect(() => { const t = setTimeout(onDone, 600 + lines.length * 420); return () => clearTimeout(t) }, [lines, onDone])
  return (
    <div className="ob" style={{ justifyContent: 'center' }}>
      <div className="stack gap-24">
        <div className="lanes"><i /><i /><i /></div>
        <h2 className="display d-l">Building your plan</h2>
        <ul className="build-list">
          {lines.map((t, k) => (
            <li key={k} style={{ animationDelay: `${k * 0.4}s` }}><span className="build-dot"><Icon n="check" s={13} w={3} /></span><span>{t}</span></li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function Reveal({ p, onGo }: { p: Profile; onGo: (now: boolean) => void }) {
  const plan = weekPlan(p, 0, undefined, []).filter((s) => s.day != null)
  const t = weekday(todayLocal())
  const todays = plan.find((s) => s.day === t)
  const nextS = plan.find((s) => s.day! > t)
  return (
    <div className="ob">
      <div className="ob-body" style={{ paddingTop: 8 }}>
        <div className="stack gap-16 stagger">
          <span className="eyebrow">Week 1 of 5</span>
          <h2 className="display d-xl">{p.name ? <>{p.name}, here’s<br />your week</> : <>Here’s<br />your week</>}</h2>
          <div className="list">
            {plan.map((s) => (
              <div key={s.key} className="li" style={{ alignItems: 'flex-start' }}>
                <div className={`sess-badge ${s.kind === 'run' ? 'run' : 'str'}`}><Icon n={s.kind === 'run' ? 'run' : 'dumbbell'} /></div>
                <div className="stack gap-4 grow">
                  <div className="row between"><span className="display d-s">{s.title}</span><span className={`chip ${s.day === t ? 'on' : ''}`}>{s.day === t ? 'Today' : DAY_SHORT[s.day!]}</span></div>
                  <span className="small muted">{s.why}</span>
                </div>
              </div>
            ))}
          </div>
          <p className="small dim">{plan.length < sessionsFor(p).length ? `${plan.length} sessions left this week, your full ${sessionsFor(p).length} start Monday. ` : `${plan.length} sessions a week. `}{p.mode === 'hybrid' ? 'Lifting and running share one fatigue budget.' : 'Each muscle trained twice a week.'}</p>
        </div>
      </div>
      <div className="ob-foot">
        {todays ? <button className="btn lime" onClick={() => { haptic.win(); onGo(true) }}>Start today’s {META[todays.id].title.toLowerCase()} <Icon n="play" s={16} /></button>
          : <button className="btn primary" onClick={() => { haptic.win(); onGo(false) }}>Let’s go</button>}
        {todays ? <button className="btn ghost" onClick={() => onGo(false)}>Later</button>
          : nextS && <p className="center small dim">First session: {DAY_LONG[nextS.day!]}, {nextS.title.toLowerCase()}. Or train today from the Today tab.</p>}
      </div>
    </div>
  )
}
