// The exercise library (v1.7: inside Program, spec 7). Her program's moves come first ("In your program", the default
// chip), each with its session and its sets and reps; "All" and the pattern chips list every move. A row opens the
// exercise on top (App.tsx keeps the stack: an alternative opens over it, Back returns to the one before).
import { useMemo, useState, type CSSProperties } from 'react'
import { Icon, Qty, haptic } from '../ui/kit'
import { alternatives, byId, EXERCISES, PATTERN_LABEL, SETUP_EQUIPMENT, type Exercise, type Pattern } from '../data/exercises'
import { currentWeek, useStore } from '../store'
import { reducedMotion } from '../ui/fx'
import { DAY_LONG } from '../engine/dates'
import { weekPlan } from '../engine/plan'
import { suggest } from '../engine/progress'
import type { PlannedExercise, PlannedSession } from '../engine/types'
import { loadNum, loadUnitOf } from '../engine/units'

type Filter = 'mine' | 'all' | Pattern

/** One place a move sits in her week: the session and its sets and reps there. */
interface Use { session: PlannedSession; pe: PlannedExercise }

/** "6 to 8", "8", "45 s" */
const repText = (pe: PlannedExercise, ex: Exercise) => `${pe.repMin === pe.repMax ? pe.repMin : `${pe.repMin} to ${pe.repMax}`}${ex.loadType === 'time' ? ' s' : ''}`

/** Her week's strength moves, in session order, each with every session it sits in. */
function useWeekMoves(): Map<string, Use[]> {
  const { s } = useStore()
  const p = s.profile!
  const w = currentWeek(p)
  return useMemo(() => {
    const m = new Map<string, Use[]>()
    for (const session of weekPlan(p, w, s.weeks[w], s.logs)) {
      if (session.kind !== 'strength') continue
      for (const pe of session.exercises) m.set(pe.exId, [...(m.get(pe.exId) ?? []), { session, pe }])
    }
    return m
  }, [p, w, s.weeks, s.logs])
}

/** The library list, shown in Program's Exercises view. */
export function ExerciseList({ onOpen }: { onOpen: (id: string) => void }) {
  const mine = useWeekMoves()
  const [q, setQ] = useState('')
  const [f, setF] = useState<Filter>(mine.size ? 'mine' : 'all')
  const term = q.trim().toLowerCase()
  const base = f === 'mine' ? [...mine.keys()].map(byId) : EXERCISES.filter((e) => f === 'all' || e.pattern === f)
  const list = base.filter((e) => !term || e.name.toLowerCase().includes(term) || e.muscles.some((m) => m.toLowerCase().includes(term)))
  const videos = list.filter((e) => e.video).length
  const pick = (k: Filter) => { if (k !== f) haptic.pick(); setF(k) }
  const sub = (e: Exercise) => {
    const u = f === 'mine' ? mine.get(e.id) : undefined
    if (!u?.length) return `${PATTERN_LABEL[e.pattern]} · ${e.muscles.join(', ')}`
    const titles = [...new Set(u.map((x) => x.session.title))].join(' and ')
    return `${titles} · ${u[0].pe.sets} × ${repText(u[0].pe, e)}`
  }

  return (
    <div className="stack gap-12 ex-lib">
      <div className="search"><Icon n="search" s={18} /><input placeholder="Search exercises or muscles" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search exercises" /></div>
      <div className="chip-row scroll" role="group" aria-label="Filter">
        {mine.size > 0 && <button className={`chip ${f === 'mine' ? 'on' : ''}`} aria-pressed={f === 'mine'} onClick={() => pick('mine')}>In your program</button>}
        <button className={`chip ${f === 'all' ? 'on' : ''}`} aria-pressed={f === 'all'} onClick={() => pick('all')}>All</button>
        {(Object.keys(PATTERN_LABEL) as Pattern[]).map((k) => <button key={k} className={`chip ${f === k ? 'on' : ''}`} aria-pressed={f === k} onClick={() => pick(k)}>{PATTERN_LABEL[k]}</button>)}
      </div>
      {list.length ? (
        <div className="tile ex-list">
          <div className="ex-count">
            <Qty v={list.length} u={list.length === 1 ? 'move' : 'moves'} size="s" />
            {videos > 0 && <span className="tile-sub">{videos === list.length ? 'all' : videos} with Diogo’s videos</span>}
          </div>
          {list.map((e) => (
            <button key={e.id} className="li" onClick={() => { haptic.tap(); onOpen(e.id) }}>
              <div className="ex-thumb">{e.poster ? <img src={e.poster} alt="" loading="lazy" /> : <Icon n="dumbbell" s={20} />}</div>
              <span className="grow stack"><span className="tile-title">{e.name}</span><span className="tile-sub">{sub(e)}</span></span>
              {e.video && <span className="ex-play" aria-label="Video"><Icon n="play" s={11} /></span>}
              <Icon n="chevron" s={16} />
            </button>
          ))}
        </div>
      ) : (
        <div className="tile ex-empty">
          <span className="ico-circle"><Icon n="search" s={22} /></span>
          <span className="tile-title">No move matches “{q.trim()}”</span>
          {f !== 'all'
            ? <button className="btn soft" onClick={() => pick('all')}>Search all {EXERCISES.length} moves</button>
            : <button className="btn soft" onClick={() => { haptic.tap(); setQ('') }}>Clear the search</button>}
        </div>
      )}
    </div>
  )
}

/** One exercise: Diogo's video when it exists, the name, where it sits in her week with today's load and why, the 3
 *  cues, the alternatives. Without a video, the name sits on a gym photo (never a placeholder box, never a wrong demo).
 *  compact (the player's "How to" sheet): the video, the name and the cues. */
export function ExerciseDetail({ id, compact, onOpen }: { id: string; compact?: boolean; onOpen?: (id: string) => void }) {
  const { s } = useStore()
  const p = s.profile!
  const ex = byId(id)
  const eq = SETUP_EQUIPMENT[p.setup]
  const rm = reducedMotion()
  const uses = useWeekMoves().get(id) ?? []
  const alts = compact ? [] : alternatives(ex, eq)
  const head = (
    <div className="stack gap-4">
      <span className="eyebrow">{PATTERN_LABEL[ex.pattern]}</span>
      <h3 className="display d-l ex-name">{ex.name}</h3>
      <span className="small muted">{ex.muscles.join(' · ')}</span>
    </div>
  )
  return (
    <div className="stack gap-16 ex-detail">
      {ex.video ? (
        <>
          <div className="media-box" style={compact ? { aspectRatio: '16/11' } : undefined}>
            <video src={ex.video} poster={ex.poster} autoPlay={!rm} muted loop playsInline controls={rm} />
          </div>
          {head}
        </>
      ) : compact ? head : (
        <div className="tile tile-photo ex-hero" style={{ '--img': 'url(/media/gym.jpg)' } as CSSProperties}>{head}</div>
      )}

      {!compact && uses.length > 0 && (
        <div className="tile">
          <span className="tile-label">In your week</span>
          {uses.map(({ session, pe }) => {
            const sg = suggest(p, s.logs, pe, session.week)
            return (
              <div key={session.key} className="li ex-use">
                <span className="grow stack">
                  <span className="tile-title">{session.day != null ? DAY_LONG[session.day] : 'Not scheduled'} · {session.title}</span>
                  <span className="tile-sub">{sg.why}</span>
                </span>
                {sg.weight != null
                  ? <Qty v={`${ex.loadType !== 'weight' ? '+' : ''}${loadNum(sg.weight, loadUnitOf(p))}`} u={loadUnitOf(p)} x={sg.reps} size="s" />
                  : <Qty v={sg.sets} x={ex.loadType === 'time' ? `${sg.reps} s` : sg.reps} size="s" />}
              </div>
            )
          })}
        </div>
      )}

      <div className="tile">
        <span className="tile-label">Diogo’s cues</span>
        {ex.cues.map((c, i) => (
          <div key={i} className="li ex-cue"><span className="cue-n">{i + 1}</span><span className="grow">{c}</span></div>
        ))}
      </div>

      {alts.length > 0 && (
        <div className="tile">
          <span className="tile-label">Alternatives</span>
          {alts.map(({ ex: a, ok }) => (
            <button key={a.id} className={`li ex-alt ${ok ? '' : 'other'}`} disabled={!onOpen} onClick={() => { if (onOpen) { haptic.tap(); onOpen(a.id) } }}>
              <div className="ex-thumb">{a.poster ? <img src={a.poster} alt="" loading="lazy" /> : <Icon n="dumbbell" s={16} />}</div>
              <span className="grow stack"><span className="tile-title">{a.name}</span><span className="tile-sub">{ok ? 'Fits your kit' : 'Other kit'}</span></span>
              {onOpen && <Icon n="chevron" s={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
