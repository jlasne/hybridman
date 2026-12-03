import { useState } from 'react'
import { Icon } from '../ui/kit'
import { alternatives, byId, EXERCISES, PATTERN_LABEL, SETUP_EQUIPMENT, available, type Pattern } from '../data/exercises'
import { bestE1rm, history } from '../engine/progress'
import { useStore } from '../store'

export default function Library({ onOpen }: { onOpen: (id: string) => void }) {
  const { s } = useStore()
  const eq = SETUP_EQUIPMENT[s.profile!.setup]
  const [q, setQ] = useState('')
  const [pat, setPat] = useState<Pattern | null>(null)
  const list = EXERCISES.filter((e) => (!pat || e.pattern === pat) && e.name.toLowerCase().includes(q.toLowerCase()))
  const withVideo = EXERCISES.filter((e) => e.video).length
  return (
    <div className="screen">
      <div className="top"><span className="display d-l">Library</span><span className="small muted">{EXERCISES.length} moves</span></div>
      <div className="stack gap-12">
        <div className="search"><Icon n="search" s={18} /><input placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="hscroll">
          <button className={`chip ${!pat ? 'on' : ''}`} onClick={() => setPat(null)}>All</button>
          {(Object.keys(PATTERN_LABEL) as Pattern[]).map((k) => <button key={k} className={`chip ${pat === k ? 'on' : ''}`} onClick={() => setPat(k)}>{PATTERN_LABEL[k]}</button>)}
        </div>
        <div className="card tight row gap-12" style={{ background: 'linear-gradient(120deg, #142008, #0b0b0b)' }}>
          <Icon n="video" s={20} />
          <span className="small grow"><b className="lime">Coached by Diogo.</b> <span className="muted">{withVideo} videos live, the rest arrive with the beta. Every move has 3 coaching cues today.</span></span>
        </div>
        <div className="list">
          {list.map((e) => (
            <button key={e.id} className="li" onClick={() => onOpen(e.id)}>
              <div className="ex-thumb" style={{ width: 48, height: 48 }}>{e.poster ? <img src={e.poster} alt="" /> : <Icon n="dumbbell" s={20} />}</div>
              <div className="grow stack gap-4">
                <span style={{ fontWeight: 700 }}>{e.name}</span>
                <span className="small muted">{PATTERN_LABEL[e.pattern]} · {e.muscles.join(', ')}</span>
              </div>
              {e.video && <span className="chip lime-o"><Icon n="play" s={10} /> Video</span>}
              {!available(e, eq) && <span className="chip">No kit</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export function ExerciseDetail({ id, compact }: { id: string; compact?: boolean }) {
  const { s } = useStore()
  const ex = byId(id)
  const eq = SETUP_EQUIPMENT[s.profile!.setup]
  const h = history(s.logs, id)
  const best = bestE1rm(h)
  const last = h[h.length - 1]
  return (
    <div className="stack gap-16">
      <div className="media-box" style={compact ? { aspectRatio: '16/11' } : undefined}>
        {ex.video ? <video src={ex.video} poster={ex.poster} autoPlay muted loop playsInline controls={false} />
          : (
            <div className="media-ph">
              <div className="stack gap-8" style={{ alignItems: 'center' }}>
                <div className="lanes"><i /><i /><i /></div>
                <span className="display d-m">Video by Diogo</span>
                <span className="small muted">Filming in progress. Follow the 3 cues below meanwhile.</span>
              </div>
            </div>
          )}
      </div>
      <div className="stack gap-4">
        <span className="eyebrow">{PATTERN_LABEL[ex.pattern]}</span>
        <h3 className="display d-l">{ex.name}</h3>
        <span className="small muted">{ex.muscles.join(' · ')} · {ex.equipment.join(', ')}</span>
      </div>
      <div className="stack gap-8">
        <span className="display d-xs">Coaching cues</span>
        {ex.cues.map((c, i) => (
          <div key={i} className="row gap-12" style={{ alignItems: 'flex-start' }}>
            <span className="num lime" style={{ width: 18 }}>{i + 1}</span><span style={{ lineHeight: 1.45 }}>{c}</span>
          </div>
        ))}
      </div>
      {h.length > 0 && (
        <div className="stat-grid">
          <div className="stat"><div className="num">{h.length}</div><div className="tiny dim mt-8">Sessions</div></div>
          <div className="stat"><div className="num">{Math.max(...last.log.sets.map((x) => x.w))}</div><div className="tiny dim mt-8">Last kg</div></div>
          <div className="stat"><div className="num lime">{Math.round(best)}</div><div className="tiny dim mt-8">Est. max</div></div>
        </div>
      )}
      {!compact && (
        <div className="stack gap-8">
          <span className="display d-xs">Alternatives</span>
          <div className="list">
            {alternatives(ex, eq).map(({ ex: a, ok }) => (
              <div key={a.id} className="li" style={{ opacity: ok ? 1 : .45 }}><span className="grow" style={{ fontWeight: 600 }}>{a.name}</span><span className="small muted">{ok ? 'Fits your kit' : 'Needs other kit'}</span></div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
