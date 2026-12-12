// The exercise library (v1.7: inside Program, spec 7). Her program's moves come first ("In your program", on by default);
// the filter sheet mixes that with any movement patterns. Rows show the name only. A row opens the exercise on top (App.tsx keeps the stack: an alternative opens over it, Back returns to the one before).
import { useMemo, useState, type CSSProperties } from 'react'
import { Icon, Qty, Sheet, haptic } from '../ui/kit'
import { alternatives, byId, EXERCISES, PATTERN_LABEL, SETUP_EQUIPMENT, type Pattern } from '../data/exercises'
import { currentWeek, useStore } from '../store'
import { reducedMotion } from '../ui/fx'
import { weekPlan } from '../engine/plan'
import type { PlannedExercise, PlannedSession } from '../engine/types'

/** One place a move sits in her week: the session and its sets and reps there. */
interface Use { session: PlannedSession; pe: PlannedExercise }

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

/** The library list, shown in Program's Exercises view. A filter button in the search bar opens the filters: her
 *  program's moves, and any mix of movement patterns (none picked means every pattern). */
export function ExerciseList({ onOpen }: { onOpen: (id: string) => void }) {
  const mine = useWeekMoves()
  const [q, setQ] = useState('')
  const [mineOnly, setMineOnly] = useState(mine.size > 0)
  const [pats, setPats] = useState<Pattern[]>([])
  const [open, setOpen] = useState(false)
  const term = q.trim().toLowerCase()
  const inMine = mineOnly && mine.size > 0
  const list = (inMine ? [...mine.keys()].map(byId) : EXERCISES)
    .filter((e) => !pats.length || pats.includes(e.pattern))
    .filter((e) => !term || e.name.toLowerCase().includes(term) || e.muscles.some((m) => m.toLowerCase().includes(term)))
  const active = (inMine ? 1 : 0) + pats.length
  const togglePat = (k: Pattern) => { haptic.pick(); setPats((xs) => xs.includes(k) ? xs.filter((x) => x !== k) : [...xs, k]) }
  const clear = () => { haptic.tap(); setMineOnly(false); setPats([]) }

  return (
    <div className="stack gap-12 ex-lib">
      <div className="search">
        <Icon n="search" s={18} />
        <input placeholder="Search exercises or muscles" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search exercises" />
        <button className={`ex-filter ${active ? 'on' : ''}`} aria-label={active ? `Filters, ${active} on` : 'Filters'} onClick={() => { haptic.tap(); setOpen(true) }}>
          <Icon n="filter" s={18} />{active > 0 && <b>{active}</b>}
        </button>
      </div>
      {list.length ? (
        <div className="tile ex-list">
          <div className="ex-count"><Qty v={list.length} u={list.length === 1 ? 'move' : 'moves'} size="s" /></div>
          {list.map((e) => (
            <button key={e.id} className="li" onClick={() => { haptic.tap(); onOpen(e.id) }}>
              <div className="ex-thumb">{e.poster ? <img src={e.poster} alt="" loading="lazy" /> : <Icon n="dumbbell" s={20} />}</div>
              <span className="grow tile-title">{e.name}</span>
              {e.video && <span className="ex-play" aria-label="Video"><Icon n="play" s={11} /></span>}
              <Icon n="chevron" s={16} />
            </button>
          ))}
        </div>
      ) : (
        <div className="tile ex-empty">
          <span className="ico-circle"><Icon n="search" s={22} /></span>
          <span className="tile-title">{term ? <>No move matches “{q.trim()}”</> : 'No move matches these filters'}</span>
          {active > 0
            ? <button className="btn soft" onClick={clear}>Clear the filters</button>
            : <button className="btn soft" onClick={() => { haptic.tap(); setQ('') }}>Clear the search</button>}
        </div>
      )}

      <Sheet open={open} onClose={() => setOpen(false)}>
        <div className="stack gap-16 ex-fsheet">
          <h3 className="display d-m">Filters</h3>
          {mine.size > 0 && (
            <div className="chip-row" role="group" aria-label="Program">
              <button className={`chip ${mineOnly ? 'on' : ''}`} aria-pressed={mineOnly} onClick={() => { haptic.pick(); setMineOnly((x) => !x) }}>In your program</button>
            </div>
          )}
          <div className="stack gap-8">
            <span className="tile-label">Movement</span>
            <div className="chip-row" role="group" aria-label="Movement">
              {(Object.keys(PATTERN_LABEL) as Pattern[]).map((k) => (
                <button key={k} className={`chip ${pats.includes(k) ? 'on' : ''}`} aria-pressed={pats.includes(k)} onClick={() => togglePat(k)}>{PATTERN_LABEL[k]}</button>
              ))}
            </div>
          </div>
          <div className="ex-fbtns">
            {active > 0 && <button className="btn soft" onClick={clear}>Clear</button>}
            <button className="btn lime" onClick={() => { haptic.tap(); setOpen(false) }}>Show {list.length} {list.length === 1 ? 'move' : 'moves'}</button>
          </div>
        </div>
      </Sheet>
    </div>
  )
}

/** One exercise: Diogo's video when it exists, the name, the 3 cues, the alternatives (names only). Without a video, the name sits on a gym photo (never a placeholder box, never a wrong demo).
 *  compact (the player's "How to" sheet): the video, the name and the cues. */
export function ExerciseDetail({ id, compact, onOpen }: { id: string; compact?: boolean; onOpen?: (id: string) => void }) {
  const { s } = useStore()
  const p = s.profile!
  const ex = byId(id)
  const eq = SETUP_EQUIPMENT[p.setup]
  const rm = reducedMotion()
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
              <span className="grow tile-title">{a.name}</span>
              {onOpen && <Icon n="chevron" s={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
