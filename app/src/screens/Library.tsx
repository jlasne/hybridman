import { useState } from 'react'
import { Icon, haptic } from '../ui/kit'
import { alternatives, byId, EXERCISES, PATTERN_LABEL, SETUP_EQUIPMENT, type Pattern } from '../data/exercises'
import { useStore } from '../store'
import { reducedMotion } from '../ui/fx'

export default function Library({ onOpen }: { onOpen: (id: string) => void }) {
  const [q, setQ] = useState('')
  const [pat, setPat] = useState<Pattern | null>(null)
  const list = EXERCISES.filter((e) => (!pat || e.pattern === pat) && e.name.toLowerCase().includes(q.toLowerCase()))
  const pick = (k: Pattern | null) => { haptic.pick(); setPat(k) }
  return (
    <div className="screen">
      <div className="top"><span className="display d-l">Library</span></div>
      <div className="stack gap-12">
        <div className="search"><Icon n="search" s={18} /><input placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="hscroll">
          <button className={`chip ${!pat ? 'on' : ''}`} onClick={() => pick(null)}>All</button>
          {(Object.keys(PATTERN_LABEL) as Pattern[]).map((k) => <button key={k} className={`chip ${pat === k ? 'on' : ''}`} onClick={() => pick(k)}>{PATTERN_LABEL[k]}</button>)}
        </div>
        <div className="list">
          {list.map((e) => (
            <button key={e.id} className="li" onClick={() => { haptic.tap(); onOpen(e.id) }}>
              <div className="ex-thumb" style={{ width: 48, height: 48 }}>{e.poster ? <img src={e.poster} alt="" /> : <Icon n="dumbbell" s={20} />}</div>
              <div className="grow stack gap-4">
                <span style={{ fontWeight: 700 }}>{e.name}</span>
                <span className="small muted">{PATTERN_LABEL[e.pattern]} · {e.muscles.join(', ')}</span>
              </div>
              {e.video && <span className="chip cyan"><Icon n="play" s={10} /> Video</span>}
            </button>
          ))}
        </div>
        {list.length === 0 && <p className="small muted">No exercise matches. Try another word, or tap All.</p>}
      </div>
    </div>
  )
}

/** One exercise: Diogo's video when it exists, then the name and the 3 cues.
 *  Without a video the cues lead: no placeholder box. */
export function ExerciseDetail({ id, compact, onOpen }: { id: string; compact?: boolean; onOpen?: (id: string) => void }) {
  const { s } = useStore()
  const ex = byId(id)
  const eq = SETUP_EQUIPMENT[s.profile!.setup]
  const rm = reducedMotion()
  return (
    <div className="stack gap-16">
      {ex.video && (
        <div className="media-box" style={compact ? { aspectRatio: '16/11' } : undefined}>
          <video src={ex.video} poster={ex.poster} autoPlay={!rm} muted loop playsInline controls={rm} />
        </div>
      )}
      <div className="stack gap-4">
        <span className="eyebrow">{PATTERN_LABEL[ex.pattern]}</span>
        <h3 className="display d-l">{ex.name}</h3>
        <span className="small muted">{ex.muscles.join(' · ')}</span>
      </div>
      <div className="stack gap-8">
        <span className="display d-xs">Coaching cues</span>
        {ex.cues.map((c, i) => (
          <div key={i} className="row gap-12" style={{ alignItems: 'flex-start' }}>
            <span className="num lime" style={{ width: 18 }}>{i + 1}</span><span style={{ lineHeight: 1.45 }}>{c}</span>
          </div>
        ))}
      </div>
      {!compact && alternatives(ex, eq).length > 0 && (
        <div className="stack gap-8">
          <span className="display d-xs">Alternatives</span>
          <div className="list">
            {alternatives(ex, eq).map(({ ex: a, ok }) => (
              <button key={a.id} className="li" style={{ opacity: ok ? 1 : .5 }} onClick={() => { if (onOpen) { haptic.tap(); onOpen(a.id) } }}>
                <div className="ex-thumb" style={{ width: 40, height: 40 }}>{a.poster ? <img src={a.poster} alt="" /> : <Icon n="dumbbell" s={16} />}</div>
                <span className="grow" style={{ fontWeight: 600 }}>{a.name}</span><span className="small muted">{ok ? 'Fits your kit' : 'Other kit'}</span>
                {onOpen && <Icon n="chevron" s={14} />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
