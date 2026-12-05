import { Icon } from './kit'
import { VERDICT_LABEL, type WeekReview } from '../engine/review'

const TONE = { on: 'lime-o', close: 'cyan', off: '' } as const

/** The weekly review: one verdict, 2 wins at most, what changes next. */
export function WeekReviewCard({ r, onClose, compact }: { r: WeekReview; onClose?: () => void; compact?: boolean }) {
  return (
    <div className="tile wr-card gap-12">
      <div className="row between gap-8">
        <div className="row gap-12">
          {!compact && <img className="avatar" src="/media/diogo-avatar.jpg" alt="Diogo" />}
          <div className="stack"><span className="tile-title">{compact ? `Week ${r.week + 1}` : 'Last week'}</span>{!compact && <span className="tile-sub" style={{ marginTop: 0 }}>Your review · week {r.week + 1}</span>}</div>
        </div>
        <div className="row gap-8">
          <span className={`chip ${TONE[r.verdict]}`}>{VERDICT_LABEL[r.verdict]}</span>
          {onClose && <button className="icon-btn" style={{ width: 30, height: 30 }} onClick={onClose} aria-label="Close"><Icon n="close" s={14} /></button>}
        </div>
      </div>
      <p className="small" style={{ lineHeight: 1.5 }}>{r.headline}</p>
      {r.wins.length > 0 && (
        <div className="stack gap-8">
          {r.wins.map((x) => (
            <div key={x.label} className="row between gap-8">
              <span className="row gap-8 small"><Icon n="trophy" s={14} /><span>{x.focus ? '★ ' : ''}{x.label}</span></span>
              <span className="num small">{x.text}</span>
            </div>
          ))}
        </div>
      )}
      {r.next && !compact && <div className="stack gap-4"><span className="eyebrow meta">This week</span><p className="small muted" style={{ lineHeight: 1.45 }}>{r.next}</p></div>}
    </div>
  )
}
