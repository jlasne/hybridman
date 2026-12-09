// Programs by goal (v1.8, samples 05, 06, 06b): the library, a program's detail with "Build your own", and a session's
// moves in a sheet. Opened from Program > Plan. Every tile is a preset of real profile fields (engine/programs.ts); the
// member picks the shape (days, session types, a pin, swaps, locks, removing a non-main move) and the coach keeps loads,
// sets, deloads, run paces and the taper. "Use this program" opens the goal-change summary (engine/retarget.ts) and the
// change ramps in like any goal change. Lose fat is hidden by the nutrition safety gate; Goal on top hides with a race.
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon, Sheet, haptic, type IconName } from '../ui/kit'
import { useStore, currentWeek } from '../store'
import { useBack } from '../back'
import { DAY_LONG, DAY_SHORT, fmtDay, fmtDur, iso, lc, todayLocal } from '../engine/dates'
import { META, deloadWeek, dropAllowed, pinsOf, plannedExercises, recoveryBudget, sessionsFor, weekClashes, weekCost, weekPlan, type Clash } from '../engine/plan'
import { weeksToRace, TARGET_LABEL } from '../engine/coach'
import { retarget, retargetPreview } from '../engine/retarget'
import { freezePatch } from '../engine/fuel'
import { alternatives, byId, SETUP_EQUIPMENT } from '../data/exercises'
import {
  PROGRAM_TAGS, currentProgram, draftFor, goalsFor, hasHybridRaceDate, pickableTypes, presetLine, presetOf, programChange, trimToBudget, visiblePresets,
  type ProgramDraft, type ProgramTag,
} from '../engine/programs'
import type { PlannedSession, Profile, ProgramId, SessionId } from '../engine/types'
import './programs.css'
import { useScreen } from '../analytics'

type Detail = { draft: ProgramDraft; build: boolean; start: ProgramDraft }

/** build (founder R2): opened from Program > Plan's "Build your own" link, straight on her program's build view. */
export default function Programs({ onClose, build = false }: { onClose: () => void; build?: boolean }) {
  const { s } = useStore()
  const p = s.profile!
  const [detail, setDetail] = useState<Detail | null>(() => { if (!build) return null; const d = draftFor(p, currentProgram(p)); return { draft: d, build: true, start: d } })
  useScreen(detail ? 'program_detail' : 'program_library')
  // Android Back: the detail goes back to the library, the library back to Program
  useBack(true, () => (detail ? setDetail(null) : onClose()))
  const open = (id: ProgramId, build: boolean) => {
    haptic.tap()
    const d = draftFor(p, id)
    setDetail({ draft: d, build, start: d })
  }
  // A full-screen layer like Profile: it sits in .app, so the tab under it pushes back and the pill bar stays under it
  return createPortal(
    <div className="player prg">
      {detail
        ? <ProgramDetail key={detail.draft.id + String(detail.build)} detail={detail} onBack={() => { haptic.tap(); setDetail(null) }} onDone={onClose} />
        : <Library onBack={() => { haptic.tap(); onClose() }} onOpen={open} />}
    </div>,
    document.querySelector('.app') ?? document.body,
  )
}

// ---------------------------------------------------------------- 05: the library
const TILE_ICON: Record<string, IconName> = { flag: 'flag', bolt: 'bolt', lift: 'lift', run: 'run', plan: 'plan', physique: 'physique', scale: 'scale', sprout: 'sprout' }

function Library({ onBack, onOpen }: { onBack: () => void; onOpen: (id: ProgramId, build: boolean) => void }) {
  const { s } = useStore()
  const p = s.profile!
  const [tag, setTag] = useState<ProgramTag | 'all'>('all')
  const list = visiblePresets(s)
  const cur = currentProgram(p)
  const shown = list.filter((x) => tag === 'all' || x.tags.includes(tag))
  return (
    <>
      <div className="player-top prg-top">
        <button className="icon-btn" onClick={onBack} aria-label="Back"><Icon n="back" s={18} /></button>
        <span className="prg-bar-t">{list.length} programs</span>
        <span className="prg-bar-r" />
      </div>
      <div className="player-body prg-body">
        <h1 className="display d-l prg-h">Programs by <span className="serif">goal</span></h1>
        <div className="prg-chips" role="tablist" aria-label="Filter">
          {PROGRAM_TAGS.map(([k, t]) => (
            <button key={k} role="tab" aria-selected={tag === k} className={`chip ${tag === k ? 'on' : ''}`} onClick={() => { if (tag !== k) { haptic.pick(); setTag(k) } }}>{t}</button>
          ))}
        </div>
        <div className="prg-grid">
          {shown.map((x) => {
            const on = x.id === cur
            return (
              <button key={x.id} className={`prg-tile ${on ? 'cur' : ''}`} onClick={() => onOpen(x.id, false)} aria-label={`${x.name}${on ? ', current program' : ''}`}>
                <span className="prg-tile-top">
                  <span className="ico-circle sm"><Icon n={TILE_ICON[x.icon]} s={18} /></span>
                  {on && <span className="chip on prg-cur">{p.custom ? 'Custom' : 'Current'}</span>}
                </span>
                <span className="prg-tile-nm">{x.name}</span>
                <span className="prg-tile-ds"><b>{x.lead}</b> · {x.line}</span>
              </button>
            )
          })}
        </div>
        <button className="prg-build" onClick={() => onOpen(cur, true)}>
          <span className="ico-circle sm"><Icon n="pencil" s={18} /></span>
          <span className="grow stack"><span className="tile-title">Build your own</span><span className="tile-sub">Start from your program. Pick days, sessions and moves.</span></span>
          <Icon n="chevron" s={16} />
        </button>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- 06: a program's detail, the adjust layer
/** A typical week of the draft: the first week from next Monday that is not a deload, taper, race or after-race week. */
function typicalWeek(q: Profile, from: number): number {
  for (let w = from; w < from + 8; w++) if (!deloadWeek(q, w) && ![0, 1, -1].includes(weeksToRace(q, w) ?? 9)) return w
  return from
}
/** JSON with sorted keys, so { a, b } and { b, a } compare the same. */
const canon = (x: unknown): unknown => (Array.isArray(x) ? x.map(canon) : x && typeof x === 'object'
  ? Object.fromEntries(Object.keys(x).sort().filter((k) => (x as Record<string, unknown>)[k] !== undefined).map((k) => [k, canon((x as Record<string, unknown>)[k])])) : x ?? null)
const same = (a: unknown, b: unknown) => JSON.stringify(canon(a)) === JSON.stringify(canon(b))

/** "4 moves · about 55 min", "30 min", "5 × 800 m". */
function rowSub(x: PlannedSession): string {
  if (x.run) return x.run.type === 'intervals' && x.run.walk == null ? x.run.summary.replace('×', 'x') : fmtDur(x.run.totalMin)
  return `${x.exercises.length} moves · about ${fmtDur(x.durationMin, 5)}`
}

/** One blue line when a pin breaks a recovery rule. The coach would place it elsewhere; it never blocks. */
function clashLine(c: Clash): string {
  const t = META[c.id].title, d = DAY_SHORT[c.day]
  if (c.rule === 'legs') return `${t} on ${d} is the day after ${META[c.prev].title}: legs 2 days in a row.`
  if (c.rule === 'intervals') return `Intervals on ${d} come the day after legs: they become an easy run. A hard run needs 48 h from heavy legs.`
  if (c.rule === 'hardLegs') return `${t} on ${d} is the day after intervals: they become an easy run. A hard run needs 48 h from heavy legs.`
  return `${t} on ${d} is the day after your long run. Keep the first sets light.`
}

function ProgramDetail({ detail, onBack, onDone }: { detail: Detail; onBack: () => void; onDone: () => void }) {
  const { s, d: dispatch } = useStore()
  const p = s.profile!
  const today = todayLocal()
  const todayIso = iso(today)
  const cw = currentWeek(p)
  const preset = presetOf(detail.draft.id)
  const [draft, setDraft] = useState<ProgramDraft>(detail.draft)
  const [sheet, setSheet] = useState<SessionId | 'add' | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [reset, setReset] = useState(false)
  const [dayWarn, setDayWarn] = useState(false)
  const [when, setWhen] = useState<'auto' | 'next'>('next')

  const change = useMemo(() => programChange(s, draft, today), [s, draft]) // eslint-disable-line react-hooks/exhaustive-deps
  // the draft's profile, uncapped and without this week's start, as the summary reads it
  const q: Profile = useMemo(() => ({ ...p, ...(change ?? {}), firstDay: null, retarget: undefined }), [p, change])
  const w = useMemo(() => typicalWeek(q, cw + 1), [q, cw])
  const week = useMemo(() => weekPlan(q, w, undefined, []).filter((x) => x.day != null), [q, w])
  const ids = useMemo(() => sessionsFor(q), [q])
  const pins = pinsOf(q, ids)
  const budget = recoveryBudget(q)
  const total = week.reduce((a, x) => a + x.durationMin, 0)
  const free = draft.days.length - ids.length
  const arr: (SessionId | null)[] = Array(7).fill(null)
  for (const x of week) arr[x.day!] = x.id
  const clash = weekClashes(arr).find((c) => pins[c.id] != null || pins[c.prev] != null)
  const goals = goalsFor(p, draft, today)
  // HYROX prep without a dated hybrid race: she can add the date here (or keep "No date yet")
  const hyroxDate = draft.id === 'hyrox' && !hasHybridRaceDate(p, today)

  // what changes against her profile now: the shape, her swaps, experience
  const dirty = !!change && (['mode', 'priority', 'days', 'race', 'plannedRace', 'target', 'experience', 'custom', 'swaps'] as const)
    .some((k) => k in change && !same(k === 'days' ? [...(change.days ?? [])].sort() : change[k], k === 'days' ? [...p.days].sort() : p[k]))
  const fresh = draftFor(p, draft.id)
  const custom = !!change?.custom
  const resettable = !same({ s: draft.sessions, p: draft.pins, d: draft.drops, w: draft.swaps }, { s: null, p: {}, d: [], w: fresh.swaps }) || draft.days.join() !== fresh.days.join()
  const pv = useMemo(() => (change && dirty ? retargetPreview({ profile: p, logs: s.logs }, change, today, when) : null), [change, dirty, when, s.logs]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- edits ----------
  const set = (x: Partial<ProgramDraft>) => setDraft((d0) => ({ ...d0, ...x }))
  const toggleDay = (k: number) => {
    const on = draft.days.includes(k)
    const next = on ? draft.days.filter((x) => x !== k) : [...draft.days, k].sort((a, b) => a - b)
    if (next.length < 2 || next.length > 6) { haptic.warn(); setDayWarn(true); return }
    haptic.pick(); setDayWarn(false)
    const pinsNext = Object.fromEntries(Object.entries(draft.pins).filter(([, d]) => next.includes(d as number)))
    // fewer days: trim by count, then by cost, so the week stays within the budget of the new day count (review L6)
    set({ days: next, pins: pinsNext, sessions: draft.sessions ? trimToBudget(draft.sessions, next.length, recoveryBudget(q, next.length)) : null })
  }

  const doConfirm = () => {
    if (!change) return
    const r = retarget({ profile: p, logs: s.logs }, change, today, when)
    haptic.win()
    dispatch({ t: 'patch', p: r.patch })
    if (r.resetWeek) dispatch({ t: 'week', w: cw, ov: { assign: {}, note: '', seen: true } })
    const f = freezePatch({ ...s, profile: { ...p, ...r.patch } }, todayIso, true)
    if (f) dispatch({ t: 'fuel', patch: f })
    setConfirm(false)
    onDone()
  }

  const startLine = pv ? `Starts ${pv.startsToday ? 'today' : fmtDay(pv.startDate)}. Your logs and past weeks stay as they are.`
    : dirty ? '' : 'This is your program now. Change days, sessions or moves to update it.'
  const label = detail.build || custom ? 'Build your own' : 'Program'
  const [t0, t1, t2] = preset.title

  return (
    <>
      <div className="player-top prg-top">
        <button className="icon-btn" onClick={onBack} aria-label="Back to programs"><Icon n="back" s={18} /></button>
        <span className="prg-bar-t">{label}</span>
        {resettable ? <button className="prg-bar-r prg-link" onClick={() => { haptic.tap(); setReset(true) }}>Reset</button> : <span className="prg-bar-r" />}
      </div>
      <div className="player-body prg-body prg-detail">
        <h1 className="display d-l prg-h">{t0} <span className="serif">{t1}</span>{custom || detail.build ? ', your way' : t2}</h1>
        <p className="prg-sub">{presetLine(p, draft, today)}</p>

        {hyroxDate && (
          <div className="tile prg-race">
            <span className="prg-label">Race date</span>
            <input type="date" aria-label="Race date" value={draft.raceDate ?? ''} min={todayIso} onChange={(e) => { haptic.pick(); set({ raceDate: e.target.value && e.target.value >= todayIso ? e.target.value : null }) }} />
            <button className={`chip ${draft.raceDate ? '' : 'on'}`} aria-pressed={!draft.raceDate} onClick={() => { haptic.pick(); set({ raceDate: null }) }}>No date yet</button>
          </div>
        )}

        <div className="tile prg-days">
          <div className="row between gap-8">
            <span className="prg-label">Days</span>
            <span className="prg-meta"><b>{week.length} {week.length === 1 ? 'session' : 'sessions'}</b> · about <b>{fmtDur(total, 5)}</b> a week</span>
          </div>
          <div className="prg-dpick">
            {DAY_SHORT.map((dn, k) => {
              const on = draft.days.includes(k)
              return <button key={k} className={on ? 'on' : ''} aria-pressed={on} aria-label={DAY_LONG[k]} onClick={() => toggleDay(k)}>{dn[0]}</button>
            })}
          </div>
          {dayWarn && <p className="prg-note" role="status">Pick 2 to 6 days.</p>}
        </div>

        <div className="tile prg-week">
          <div className="row between prg-week-h"><span className="prg-label">Your week</span><span className="prg-meta">Tap a session to change it</span></div>
          {week.map((x) => (
            <button key={x.id} className="prg-sr" onClick={() => { haptic.tap(); setSheet(x.id) }}>
              <span className="prg-dy">{DAY_SHORT[x.day!]}</span>
              <span className="prg-st">{x.title}{pins[x.id] != null && <span className="prg-pin" aria-label="pinned"><Icon n="pin" s={13} /></span>}</span>
              <span className="prg-ss">{rowSub(x)}</span>
              <Icon n="chevron" s={15} />
            </button>
          ))}
          {free > 0 && (
            <button className="prg-sr prg-add" onClick={() => { haptic.tap(); setSheet('add') }}>
              <span className="prg-dy"><Icon n="plus" s={14} /></span>
              <span className="prg-st">Add a session</span>
              <span className="prg-ss">{free} free {free === 1 ? 'day' : 'days'}</span>
            </button>
          )}
          {clash && <p className="prg-clash" role="status">{clashLine(clash)}</p>}
        </div>

        {goals.length > 0 && (
          <div className="prg-goal">
            <span className="prg-label">Goal on top</span>
            <div className="prg-chips">
              <button className={`chip ${draft.goal ? '' : 'on'}`} aria-pressed={!draft.goal} onClick={() => { haptic.pick(); set({ goal: null }) }}>None</button>
              {goals.map((g) => <button key={g} className={`chip ${draft.goal === g ? 'on' : ''}`} aria-pressed={draft.goal === g} onClick={() => { haptic.pick(); set({ goal: g }) }}>{TARGET_LABEL[g!]}</button>)}
            </div>
          </div>
        )}

        <p className="why prg-why"><span>You choose the shape. The coach keeps <b>loads, sets, deloads, run paces and the taper</b>.</span></p>
      </div>
      <div className="player-foot prg-foot">
        {/* No dead button on the program she is on (review U23): it shows once something changes */}
        {dirty && change
          ? <button className="btn lime" onClick={() => { haptic.hit(); setConfirm(true) }}>Use this program</button>
          : <p className="prg-fine">{change ? 'Your current program. Change a day or a session to update it.' : ''}</p>}
        {startLine && <p className="prg-fine">{startLine}</p>}
      </div>

      <Sheet open={sheet != null} onClose={() => setSheet(null)} name="sheet_session_type">
        {sheet === 'add'
          ? <TypePicker title="Add a session" ids={ids} mode={q.mode} budget={budget} days={draft.days.length} onPick={(id) => { haptic.pick(); set({ sessions: [...ids, id] }); setSheet(null) }} />
          : sheet && week.find((x) => x.id === sheet) && (
            <SessionSheet key={sheet} x={week.find((x) => x.id === sheet)!} q={q} w={w} draft={draft} ids={ids} budget={budget} pinned={pins[sheet] != null}
              onDraft={set} onType={(to) => setSheet(to)} onClose={() => setSheet(null)} />
          )}
      </Sheet>

      <Sheet open={confirm} onClose={() => setConfirm(false)}>
        {pv && (
          <div className="stack gap-16 gl">
            <div className="stack gap-8">
              <span className="eyebrow">What changes</span>
              <h3 className="display d-m">{custom ? `${preset.name}, your way` : preset.name}</h3>
            </div>
            <div className="gl-change" aria-live="polite">
              {pv.canStartToday && !pv.same && (
                <div className="seg gl-when">
                  <button className={when === 'auto' ? 'on' : ''} aria-pressed={when === 'auto'} onClick={() => { haptic.pick(); setWhen('auto') }}>Start today</button>
                  <button className={when === 'next' ? 'on' : ''} aria-pressed={when === 'next'} onClick={() => { haptic.pick(); setWhen('next') }}>Next Monday</button>
                </div>
              )}
              <ul>{summaryLines(pv, p, change!).map((l) => <li key={l}>{l}</li>)}</ul>
            </div>
            <button className="btn lime" onClick={doConfirm}>Confirm change</button>
          </div>
        )}
      </Sheet>

      <Sheet open={reset} onClose={() => setReset(false)}>
        <div className="stack gap-16">
          <div className="stack gap-8">
            <span className="eyebrow">Reset</span>
            <h3 className="display d-m">Back to {preset.name}?</h3>
            <p className="muted">Your days, session types, pins and moves go back to what {preset.name} builds. Nothing is saved until you use the program.</p>
          </div>
          <button className="btn lime" onClick={() => { haptic.pick(); const f = draftFor({ ...p, custom: undefined }, draft.id); setDraft({ ...f, goal: draft.goal, raceDate: draft.raceDate }); setDayWarn(false); setReset(false) }}>Reset</button>
          <button className="btn ghost" onClick={() => { haptic.tap(); setReset(false) }}>Keep my changes</button>
        </div>
      </Sheet>
    </>
  )
}

/** The goal-change summary for a program switch: the retarget lines, plus what the moves do when only they change. */
function summaryLines(pv: NonNullable<ReturnType<typeof retargetPreview>>, p: Profile, change: Partial<Profile>): string[] {
  const lines = [...new Set(pv.lines)].filter((l) => !(pv.canStartToday && !pv.same && l.startsWith('Starts ')))
  const swapped = Object.keys(change.swaps ?? {}).filter((k) => change.swaps![k] !== p.swaps[k]).length + Object.keys(p.swaps).filter((k) => !(k in (change.swaps ?? {}))).length
  if (swapped) lines.push(`${swapped} ${swapped === 1 ? 'move swaps' : 'moves swap'} from your next session.`)
  return lines
}

// ---------------------------------------------------------------- 06b: a session's moves in a sheet
type View = { k: 'moves' } | { k: 'swap'; slot: string } | { k: 'type' }

function SessionSheet({ x, q, w, draft, ids, budget, pinned, onDraft, onType, onClose }: {
  x: PlannedSession; q: Profile; w: number; draft: ProgramDraft; ids: SessionId[]; budget: number; pinned: boolean
  onDraft: (d: Partial<ProgramDraft>) => void; onType: (id: SessionId) => void; onClose: () => void
}) {
  const [view, setView] = useState<View>({ k: 'moves' })
  const day = x.day!
  const plain = useMemo(() => (x.kind === 'strength' ? plannedExercises({ ...q, swaps: {}, custom: q.custom ? { ...q.custom, drops: [] } : undefined }, x.id, w) : []), [q, x, w])
  const full = useMemo(() => (x.kind === 'strength' ? plannedExercises({ ...q, custom: q.custom ? { ...q.custom, drops: [] } : undefined }, x.id, w) : []), [q, x, w])
  const removed = full.filter((e) => draft.drops.includes(e.slot))
  const eq = SETUP_EQUIPMENT[q.setup]

  const togglePin = () => {
    haptic.pick()
    const next = { ...draft.pins }
    if (pinned) delete next[x.id]
    else { for (const k of Object.keys(next) as SessionId[]) if (next[k] === day) delete next[k]; next[x.id] = day }
    onDraft({ pins: next })
  }
  const removeSession = () => {
    haptic.tap()
    const next = { ...draft.pins }; delete next[x.id]
    onDraft({ sessions: ids.filter((id) => id !== x.id), pins: next, drops: draft.drops.filter((k) => !k.startsWith(`${x.id}.`)) })
    onClose()
  }
  const changeType = (to: SessionId) => {
    haptic.pick()
    const next = { ...draft.pins }
    if (next[x.id] != null) { next[to] = next[x.id]; delete next[x.id] }
    onDraft({ sessions: ids.map((id) => (id === x.id ? to : id)), pins: next, drops: draft.drops.filter((k) => !k.startsWith(`${x.id}.`)) })
    onType(to)
  }
  const toggleDrop = (slot: string) => {
    haptic.pick()
    onDraft({ drops: draft.drops.includes(slot) ? draft.drops.filter((k) => k !== slot) : [...draft.drops, slot] })
  }

  if (view.k === 'type') {
    return <TypePicker title="Change type" ids={ids.filter((id) => id !== x.id)} mode={q.mode} budget={budget} days={draft.days.length} replacing={x.id} onPick={changeType} onBack={() => setView({ k: 'moves' })} />
  }
  if (view.k === 'swap') {
    const e = full.find((y) => y.slot === view.slot)!
    const ex = byId(e.exId)
    const locked = draft.swaps[e.slot] != null
    const pick = (id: string | null) => {
      haptic.pick()
      const next = { ...draft.swaps }
      if (id == null) delete next[e.slot]; else next[e.slot] = id
      onDraft({ swaps: next })
      setView({ k: 'moves' })
    }
    return (
      <div className="stack gap-12 prg-sheet">
        <div className="row gap-12">
          <button className="icon-btn" aria-label="Back to moves" onClick={() => { haptic.tap(); setView({ k: 'moves' }) }}><Icon n="back" s={18} /></button>
          <div className="stack"><span className="eyebrow">Swap a move</span><h3 className="display d-m">{ex.name}</h3></div>
        </div>
        <p className="small muted">Same pattern, same training effect. A move you pick stays every block. The coach sets its load.</p>
        <div className="prg-list">
          {!e.main && (locked
            ? <button className="prg-mv" onClick={() => pick(null)}><span className="grow stack"><span className="t">Let the coach rotate it</span><span className="s">Accessory moves switch each block when your kit has 2 options</span></span><Icon n="chevron" s={15} /></button>
            : <button className="prg-mv" onClick={() => pick(e.exId)}><span className="grow stack"><span className="t">Keep {ex.name} every block</span><span className="s">Locks this move</span></span><Icon n="lock" s={16} /></button>)}
          {alternatives(ex, eq).filter((a) => a.ok).map(({ ex: a }) => (
            <button key={a.id} className="prg-mv" onClick={() => pick(a.id)}>
              <span className="grow stack"><span className="t">{a.name}</span><span className="s">{a.equipment.join(', ')}</span></span>
              <Icon n="chevron" s={15} />
            </button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="stack gap-12 prg-sheet">
      <div className="row between gap-12 prg-sh-h">
        <h3 className="display d-m">{DAY_LONG[day]}, <span className="serif">{lc(META[x.id].short)}</span></h3>
        <button className="prg-link" onClick={() => { haptic.tap(); setView({ k: 'type' }) }}>Change type</button>
      </div>
      <p className="prg-meta-l">{rowSub(x)}</p>
      {x.kind === 'strength' ? (
        <div className="prg-list">
          {x.exercises.map((e) => {
            const ex = byId(e.exId)
            const locked = draft.swaps[e.slot] != null
            const was = plain.find((y) => y.slot === e.slot)
            const sub = e.main ? `Main lift · ${e.sets} sets · coach sets the load`
              : locked && was && was.exId !== e.exId ? `Was ${lc(byId(was.exId).name)} · kept every block`
              : locked ? `${e.sets} sets · kept every block` : `${e.sets} sets`
            return (
              <div key={e.slot} className="prg-mv">
                <span className="grow stack">
                  <span className="t">{ex.name}{locked && <span className="chip cyan prg-lock"><Icon n="lock" s={11} />Locked</span>}</span>
                  <span className="s">{sub}</span>
                </span>
                {dropAllowed(e) && <button className="prg-mini" aria-label={`Remove ${ex.name}`} onClick={() => toggleDrop(e.slot)}><Icon n="minus" s={15} /></button>}
                <button className="prg-mini" aria-label={`Swap ${ex.name}`} onClick={() => { haptic.tap(); setView({ k: 'swap', slot: e.slot }) }}><Icon n="swap" s={15} /></button>
              </div>
            )
          })}
          {removed.map((e) => (
            <div key={e.slot} className="prg-mv off">
              <span className="grow stack"><span className="t">{byId(e.exId).name}</span><span className="s">Removed</span></span>
              <button className="prg-mini" aria-label={`Add back ${byId(e.exId).name}`} onClick={() => toggleDrop(e.slot)}><Icon n="plus" s={15} /></button>
            </div>
          ))}
        </div>
      ) : (
        <p className="small muted">The coach sets the minutes and the paces from your runs, and keeps the weekly run cap.</p>
      )}
      <button className="prg-mv prg-pinrow" role="switch" aria-checked={pinned} onClick={togglePin}>
        <span className="grow stack"><span className="t">Keep it on {DAY_LONG[day]}</span><span className="s">The coach places the other sessions around it</span></span>
        <span className={`toggle ${pinned ? 'on' : ''}`} />
      </button>
      {x.kind === 'strength' && <p className="prg-note">Main lifts can be swapped, not removed. Pain swaps still come first.</p>}
      {ids.length > 1 && <button className="prg-link prg-remove" onClick={removeSession}>Remove this session</button>}
      <button className="btn lime" onClick={() => { haptic.tap(); onClose() }}>Done</button>
    </div>
  )
}

/** Pick a session type: the ones not in the week, within the recovery budget (the heaviest week the coach builds on
 *  this many days). replacing: the type it takes the place of. */
function TypePicker({ title, ids, mode, budget, days, replacing, onPick, onBack }: {
  title: string; ids: SessionId[]; mode: Profile['mode']; budget: number; days: number; replacing?: SessionId; onPick: (id: SessionId) => void; onBack?: () => void
}) {
  const opts = pickableTypes(mode).filter((id) => !ids.includes(id) && id !== replacing)
  return (
    <div className="stack gap-12 prg-sheet">
      <div className="row gap-12">
        {onBack && <button className="icon-btn" aria-label="Back to moves" onClick={() => { haptic.tap(); onBack() }}><Icon n="back" s={18} /></button>}
        <div className="stack"><span className="eyebrow">{replacing ? META[replacing].title : `${days} training days`}</span><h3 className="display d-m">{title}</h3></div>
      </div>
      <div className="prg-list">
        {opts.map((id) => {
          // a replacement frees the cost of the session it replaces (review L6)
          const ok = weekCost([...ids.filter((x) => x !== replacing), id]) <= budget
          return (
            <button key={id} className="prg-mv" disabled={!ok} onClick={() => onPick(id)}>
              <span className="ico-circle sm"><Icon n={META[id].kind === 'run' ? 'run' : 'dumbbell'} s={16} /></span>
              <span className="grow stack"><span className="t">{META[id].title}</span><span className="s">{ok ? (META[id].kind === 'run' ? 'Run' : 'Lifting') : `Over your recovery budget for ${days} days`}</span></span>
              {ok && <Icon n="chevron" s={15} />}
            </button>
          )
        })}
      </div>
      <p className="prg-note">Each type once a week. The budget is the heaviest week the coach builds on {days} days.</p>
    </div>
  )
}
