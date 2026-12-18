// "Edit" on a session to come (v1.8 beta 6, founder R2), inside the session sheet from Today and Program's week.
// Swap, add or remove a move; its sets, reps or load; another day. Every change asks "Just this session" (lime, the
// one next action of that step) or "All next ones" (the cyan link), with one blue line when it makes the week heavy.
// The rules: engine/edits.ts. The coach keeps loads, progression, deloads and the taper on what she chose.
import { useEffect, useMemo, useState } from 'react'
import { Icon, Stepper, Why, haptic } from './kit'
import { UnitChip } from './UnitChip'
import { byId, PATTERN_LABEL } from '../data/exercises'
import { DAY_LONG, DAY_SHORT, dateOf, fmtShort, iso, todayLocal, weekday } from '../engine/dates'
import { dropAllowed, weekPlan } from '../engine/plan'
import { suggest } from '../engine/progress'
import { rankAlternatives } from '../engine/swap'
import {
  SETS_MAX, addOptions, addedDose, changeLine, editOf, editPatch, editWarning, hasEdit, nominalSets, onceSlot, patched, type EditChange, type EditScope,
} from '../engine/edits'
import type { PlannedExercise, PlannedSession } from '../engine/types'
import { currentWeek, useStore } from '../store'
import './edit.css'
import { bumpLoad, fmtLoad, loadFrom, loadIn, loadOnStep, loadStep, loadUnitOf, type LoadUnit } from '../engine/units'

type View =
  | { k: 'list' }
  | { k: 'swap'; slot: string }
  | { k: 'dose'; slot: string }
  | { k: 'add' }
  | { k: 'day' }
  | { k: 'busy'; to: number }
  | { k: 'scope'; ch: EditChange; back: View }
  | { k: 'reset' }

const repsText = (e: Pick<PlannedExercise, 'repMin' | 'repMax'>, time: boolean) =>
  `${e.repMin === e.repMax ? e.repMin : `${e.repMin} to ${e.repMax}`}${time ? ' s' : ''}`

export function EditSession({ sess, onDone }: { sess: PlannedSession; onDone: (live: PlannedSession) => void }) {
  const { s, d } = useStore()
  const p = s.profile!
  const lu = loadUnitOf(p)
  const w = sess.week
  const plan = useMemo(() => weekPlan(p, w, s.weeks[w], s.logs), [p, w, s.weeks, s.logs])
  const live = plan.find((x) => x.key === sess.key) ?? sess
  const [view, setView] = useState<View>({ k: 'list' })
  const [saved, setSaved] = useState<string | null>(null)
  const today = iso(todayLocal())
  const cw = currentWeek(p)
  const tIdx = weekday(todayLocal())
  const done = new Set(s.logs.filter((l) => l.week === w).map((l) => l.key))
  const go = (v: View) => { haptic.tap(); setView(v) }
  // Each step opens at its top: the preview may have been scrolled (360x740) before Edit, and steps differ in height
  useEffect(() => { document.querySelector('.sheet')?.scrollTo({ top: 0 }) }, [view])

  const apply = (ch: EditChange, scope: EditScope) => {
    const x = editPatch(p, s.weeks, s.logs, live, ch, scope, today)
    if (x.week) d({ t: 'week', w, ov: x.week })
    if (x.profile) d({ t: 'patch', p: x.profile })
    haptic.hit()
    setSaved(ch.k === 'reset' ? 'Back to the coach’s plan.' : scope === 'once' ? 'Saved for this session.' : `Saved for every ${live.title.toLowerCase()} from here.`)
    setView({ k: 'list' })
  }
  const Head = ({ back, eyebrow }: { back?: View; eyebrow: string }) => (
    <div className="ed-head">
      {back && <button className="icon-btn" aria-label="Back" onClick={() => go(back)}><Icon n="back" s={18} /></button>}
      <span className="eyebrow">{eyebrow}</span>
    </div>
  )
  const exOf = (slot: string) => live.exercises.find((e) => e.slot === slot)

  // ---------- Just this session, or all next ones
  if (view.k === 'scope') {
    const { ch } = view
    const before = { p, weeks: s.weeks }
    const warn = editWarning(before, patched(p, s.weeks, w, editPatch(p, s.weeks, s.logs, live, ch, 'once', today)), w, s.logs)
      ?? editWarning(before, patched(p, s.weeks, w, editPatch(p, s.weeks, s.logs, live, ch, 'all', today)), w, s.logs)
    const allOk = ch.k === 'add' || ch.k === 'day' || ch.k === 'reset' || !onceSlot(ch.slot)
    return (
      <div className="ed stack gap-12">
        <Head back={view.back} eyebrow={`Edit · ${live.title}`} />
        <h3 className="display d-m">Just this session?</h3>
        <Why>{changeLine(live, ch, lu)}</Why>
        {warn && <p className="ed-warn"><Icon n="warn" s={16} /><span>{warn}</span></p>}
        <button className="btn lime" onClick={() => apply(ch, 'once')}>Just this session</button>
        {allOk && <button className="btn ghost" onClick={() => apply(ch, 'all')}>All next ones</button>}
        {allOk && <p className="tiny dim ed-foot">All next ones: every {live.title.toLowerCase()} from {fmtShort(dateOf(p.startDate, w, 0))} on. Deloads and the taper still apply.</p>}
      </div>
    )
  }

  // ---------- Back to the coach's plan
  if (view.k === 'reset') {
    return (
      <div className="ed stack gap-12">
        <Head back={{ k: 'list' }} eyebrow={`Edit · ${live.title}`} />
        <h3 className="display d-m">Back to the coach’s plan?</h3>
        <p className="small muted">Your changes to {live.title.toLowerCase()} go, this session and the next ones.</p>
        <button className="btn lime" onClick={() => apply({ k: 'reset' }, 'all')}>Back to the coach’s plan</button>
        <button className="btn ghost" onClick={() => go({ k: 'list' })}>Keep my changes</button>
      </div>
    )
  }

  // ---------- Swap a move: the in-workout alternatives ranking
  if (view.k === 'swap') {
    const e = exOf(view.slot)
    if (!e) return null
    const ex = byId(e.exId)
    const opts = rankAlternatives(ex, live.setup ?? p.setup, { avoid: (p.notInGym ?? []).map((n) => n.exId), exclude: live.exercises.map((x) => x.exId), max: 6 })
    return (
      <div className="ed stack gap-12">
        <Head back={{ k: 'list' }} eyebrow={`Swap · ${ex.name}`} />
        <h3 className="display d-m">Do this instead</h3>
        {opts.length ? (
          <div className="answer-list">
            {opts.map((o, k) => (
              <button key={o.id} className="answer-card ed-opt" onClick={() => go({ k: 'scope', ch: { k: 'swap', slot: e.slot, to: o.id }, back: view })}>
                <span className="ex-thumb ed-thumb">{o.poster ? <img src={o.poster} alt="" /> : <Icon n="dumbbell" s={16} />}</span>
                <span className="t">{o.name}<span className="s">{PATTERN_LABEL[o.pattern]}</span></span>
                {k === 0 && <span className="alt-best">Best match</span>}
              </button>
            ))}
          </div>
        ) : <p className="small muted">No other move of this pattern fits your equipment.</p>}
        <p className="small muted">Same pattern, same training effect. The coach sets its load.</p>
      </div>
    )
  }

  // ---------- Sets, reps, load
  if (view.k === 'dose') {
    const e = exOf(view.slot)
    if (!e) return null
    // Her usual numbers, not this week's: a deload, the taper, a comeback or a painful zone take their share on top
    const ed = editOf(p, w, s.weeks[w], live.id)
    const add = ed?.adds.find((a) => a.slot === e.slot)
    const usualSets = ed?.moves[e.slot]?.sets ?? add?.m.sets ?? nominalSets(p, w, e.main) + (e.focus === 'first' ? 1 : 0)
    const usualLoad = byId(e.exId).loadType !== 'weight' ? null
      : e.load ?? suggest(p, s.logs, { ...e, deload: undefined, ret: undefined, pain: undefined, back: undefined, hold: undefined }, w).weight
    return <Dose key={e.slot} lu={lu} e={e} sg={suggest(p, s.logs, e, w)} usualSets={usualSets} usualLoad={usualLoad} onBack={() => go({ k: 'list' })}
      onSave={(ch) => go({ k: 'scope', ch: { k: 'dose', slot: e.slot, ...ch }, back: view })} />
  }

  // ---------- Add a move
  if (view.k === 'add') {
    const groups = addOptions(p, live)
    return (
      <div className="ed stack gap-12">
        <Head back={{ k: 'list' }} eyebrow={`Edit · ${live.title}`} />
        <h3 className="display d-m">Add a move</h3>
        <p className="small muted">It goes at the end, 3 sets. The coach sets its load.</p>
        {groups.map((g) => (
          <div key={g.pattern} className="stack gap-8">
            <span className="tiny dim ed-group">{g.label}</span>
            <div className="tile ed-tile">
              {g.moves.slice(0, 4).map((m) => (
                <button key={m.id} className="li ed-add" onClick={() => go({ k: 'scope', ch: { k: 'add', move: addedDose(m) }, back: view })}>
                  <span className="ex-thumb ed-thumb">{m.poster ? <img src={m.poster} alt="" loading="lazy" /> : <Icon n="dumbbell" s={16} />}</span>
                  <span className="grow tile-title">{m.name}</span>
                  <Icon n="plus" s={16} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    )
  }

  // ---------- Another day
  if (view.k === 'day' || view.k === 'busy') {
    const on = (k: number) => plan.filter((x) => x.day === k && x.key !== live.key)
    if (view.k === 'busy') {
      const there = on(view.to)
      const canSwap = live.day != null && there.some((x) => !done.has(x.key))
      const names = there.map((x) => x.title.toLowerCase()).join(' and ')
      return (
        <div className="ed stack gap-12">
          <Head back={{ k: 'day' }} eyebrow={`Move · ${live.title}`} />
          <h3 className="display d-m">{DAY_LONG[view.to]} has {names}</h3>
          <p className="ed-warn"><Icon n="warn" s={16} /><span>2 sessions in a day take longer to recover from.</span></p>
          {canSwap && <button className="btn lime" onClick={() => go({ k: 'scope', ch: { k: 'day', to: view.to, stack: false }, back: view })}>Swap the 2 days</button>}
          <button className={`btn ${canSwap ? 'ghost' : 'lime'}`} onClick={() => go({ k: 'scope', ch: { k: 'day', to: view.to, stack: true }, back: view })}>Keep both on {DAY_SHORT[view.to]}</button>
          {canSwap && <p className="tiny dim ed-foot">Swap: {there.find((x) => !done.has(x.key))!.title} moves to {DAY_LONG[live.day!]}.</p>}
        </div>
      )
    }
    return (
      <div className="ed stack gap-12">
        <Head back={{ k: 'list' }} eyebrow={`Move · ${live.title}`} />
        <h3 className="display d-m">Pick a day</h3>
        <div className="tile ed-tile">
          {DAY_LONG.map((name, k) => {
            const there = on(k)
            const past = w === cw && k < tIdx
            const cur = live.day === k
            const sub = cur ? 'This session' : there.length ? there.map((x) => `${x.title}${done.has(x.key) ? ', done' : ''}`).join(' · ') : p.days.includes(k) ? 'Free' : 'Rest day'
            return (
              <button key={k} className={`li ed-day ${cur ? 'cur' : ''}`} disabled={past || cur}
                onClick={() => go(there.length ? { k: 'busy', to: k } : { k: 'scope', ch: { k: 'day', to: k, stack: false }, back: view })}>
                <span className="grow stack"><span className="tile-title">{name}, {fmtShort(dateOf(p.startDate, w, k))}</span><span className="tile-sub">{past ? 'Passed' : sub}</span></span>
                {cur ? <span className="chip cyan">Now</span> : !past && <Icon n="chevron" s={16} />}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  // ---------- The session, move by move
  const edited = hasEdit(p, s.weeks[w], w, live.id)
  return (
    <div className="ed stack gap-12">
      <span className="eyebrow">Edit · {live.day != null ? `${DAY_LONG[live.day]}, ${fmtShort(dateOf(p.startDate, w, live.day))}` : 'Not scheduled'}</span>
      <h3 className="display d-l">{live.title}</h3>
      {saved && <p className="small ed-saved"><Icon n="check" s={14} /> {saved}</p>}
      {live.kind === 'strength' ? (
        <div className="tile ed-tile">
          {live.exercises.map((e) => {
            const ex = byId(e.exId)
            const time = ex.loadType === 'time'
            const sg = suggest(p, s.logs, e, w)
            const load = sg.weight != null && ex.loadType === 'weight' ? ` · ${fmtLoad(sg.weight, lu)}` : ''
            return (
              <div key={e.slot} className="li ed-row">
                <button className="grow ed-main" onClick={() => go({ k: 'dose', slot: e.slot })} aria-label={`Change sets, reps or load of ${ex.name}`}>
                  <span className="ex-thumb ed-thumb">{ex.poster ? <img src={ex.poster} alt="" loading="lazy" /> : <Icon n="dumbbell" s={16} />}</span>
                  <span className="grow stack">
                    <span className="tile-title">{ex.name}{e.edited && <span className="chip cyan ed-chip">Yours</span>}</span>
                    <span className="tile-sub num">{e.sets} × {repsText(e, time)}{load}</span>
                  </span>
                </button>
                <button className="ed-mini" aria-label={`Swap ${ex.name}`} onClick={() => go({ k: 'swap', slot: e.slot })}><Icon n="swap" s={16} /></button>
                {dropAllowed(e)
                  ? <button className="ed-mini" aria-label={`Remove ${ex.name}`} onClick={() => go({ k: 'scope', ch: { k: 'off', slot: e.slot }, back: { k: 'list' } })}><Icon n="minus" s={16} /></button>
                  : <span className="ed-mini ed-ph" aria-hidden />}
              </div>
            )
          })}
          <button className="li ed-addrow" onClick={() => go({ k: 'add' })}>
            <span className="ico-circle sm"><Icon n="plus" s={16} /></span>
            <span className="grow tile-title">Add a move</span>
            <Icon n="chevron" s={16} />
          </button>
        </div>
      ) : (
        <div className="tile">
          <span className="tile-title">{live.run?.summary}</span>
          <p className="small muted mt-8">The coach sets the minutes and the paces from your runs, and keeps the weekly run cap.</p>
        </div>
      )}
      <div className="tile ed-tile">
        <button className="li ed-addrow" onClick={() => go({ k: 'day' })}>
          <span className="ico-circle sm"><Icon n="calendar" s={16} /></span>
          <span className="grow stack"><span className="tile-title">Move to another day</span><span className="tile-sub">{live.day != null ? DAY_LONG[live.day] : 'Not in your week'}</span></span>
          <Icon n="chevron" s={16} />
        </button>
      </div>
      {live.kind === 'strength' && <p className="tiny dim">Tap a move for its sets, reps and load. Main lifts can be swapped, not removed.</p>}
      {edited && <button className="btn ghost" onClick={() => go({ k: 'reset' })}>Back to the coach’s plan</button>}
      <button className="btn lime" onClick={() => { haptic.tap(); onDone(live) }}>Done</button>
    </div>
  )
}

/** Sets, reps and load of one move, as her usual numbers (a build week). Load: weighted moves only, in the move's own step.
 *  Only the fields she changes are saved: the others stay with the coach (a new block's rep range, the next loads). */
function Dose({ e, lu, sg, usualSets, usualLoad, onBack, onSave }: {
  lu: LoadUnit; e: PlannedExercise; sg: ReturnType<typeof suggest>; usualSets: number; usualLoad: number | null; onBack: () => void
  onSave: (ch: { sets?: number; reps?: [number, number]; load?: number | null }) => void
}) {
  const ex = byId(e.exId)
  const time = ex.loadType === 'time'
  const step = time ? (e.repMax >= 120 ? 30 : 5) : 1
  const [sets, setSets] = useState<number | null>(usualSets)
  const [lo, setLo] = useState<number | null>(e.repMin)
  const [hi, setHi] = useState<number | null>(e.repMax)
  const [load, setLoad] = useState<number | null>(usualLoad)
  const ch = {
    ...(sets != null && sets !== usualSets ? { sets } : {}),
    ...(lo != null && hi != null && (lo !== e.repMin || hi !== e.repMax) ? { reps: [lo, hi] as [number, number] } : {}),
    ...(load !== usualLoad && ex.loadType === 'weight' ? { load: load ?? (e.load != null ? null : undefined) } : {}),
  }
  if (ch.load === undefined) delete ch.load
  const valid = sets != null && sets >= 1 && sets <= SETS_MAX && lo != null && lo >= 1 && hi != null && hi >= lo && (load == null || load > 0)
  const ok = valid && Object.keys(ch).length > 0
  const lighter = e.deload ? null : e.sets !== usualSets || (sg.weight != null && usualLoad != null && sg.weight < usualLoad)
    ? `This week the coach takes some off: ${e.sets} sets${sg.weight != null && ex.loadType === 'weight' ? ` at ${fmtLoad(sg.weight, lu)}` : ''}.` : null
  return (
    <div className="ed stack gap-12">
      <div className="ed-head">
        <button className="icon-btn" aria-label="Back" onClick={onBack}><Icon n="back" s={18} /></button>
        <span className="eyebrow">Edit · {ex.name}</span>
      </div>
      <h3 className="display d-m">{ex.name}</h3>
      <p className="small muted">Your usual numbers. Change one, the coach keeps the rest.</p>
      <div className="tile ed-dose">
        <div className="ed-field"><span className="tile-sub">Sets</span><Stepper label="Sets" value={sets} step={1} onChange={(v) => setSets(v == null ? null : Math.min(SETS_MAX, Math.max(1, Math.round(v))))} /></div>
        <div className="ed-pair">
          <div className="ed-field"><span className="tile-sub">{time ? 'Seconds from' : 'Reps from'}</span><Stepper label={time ? 'Seconds from' : 'Reps from'} value={lo} step={step} onChange={(v) => setLo(v == null ? null : Math.max(1, Math.round(v)))} /></div>
          <div className="ed-field"><span className="tile-sub">To</span><Stepper label="To" value={hi} step={step} onChange={(v) => setHi(v == null ? null : Math.max(1, Math.round(v)))} /></div>
        </div>
        {ex.loadType === 'weight' && (
          <div className="ed-field"><span className="tile-sub u-lbl">Load <UnitChip dim="load" onSwitch={(nu) => { if (load != null) setLoad(loadOnStep(load, nu, loadStep(ex, nu))) }} /></span><Stepper label="Load" value={load == null ? null : loadIn(load, lu)} step={loadStep(ex, lu)} next={(v, dir) => bumpLoad(ex, lu, v, dir)} decimals={1} placeholder="Coach picks" onChange={(v) => setLoad(v == null || v <= 0 ? null : loadFrom(v, lu))} /></div>
        )}
      </div>
      {e.deload && <p className="small muted">Light week: you do half of these sets{e.deloadEarly ? ' at 80%' : ', same weights'}. Full sets come back next week.</p>}
      {lighter && <p className="small muted">{lighter}</p>}
      <p className="tiny dim">{ex.loadType === 'weight' ? 'Your load leads next session. Once you log it, the coach progresses from your sets.' : 'The coach progresses your reps from what you log.'}</p>
      <button className="btn lime" disabled={!ok} onClick={() => { if (ok) onSave(ch) }}>Save</button>
    </div>
  )
}
