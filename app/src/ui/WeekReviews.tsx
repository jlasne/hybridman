import type { WeekReview } from '../engine/review'

/** Every past week on one screen (founder, Dec 12): Diogo's line on the run so far, then one compact row a week:
 *  sessions as dots, the wins of that week. The verdict sentence shows only on a week that went off track. */
export function WeekReviews({ reviews }: { reviews: WeekReview[] }) {
  const done = reviews.reduce((a, r) => a + r.done, 0), planned = reviews.reduce((a, r) => a + r.planned, 0)
  let streak = 0
  for (const r of reviews) { if (r.verdict !== 'on') break; streak++ }
  const weeks = reviews.length
  return (
    <div className="stack gap-16 wrs">
      <div className="row gap-12 wrs-head">
        <img className="avatar" src="/media/diogo-avatar.jpg" alt="Diogo" />
        <div className="stack gap-4">
          <h3 className="display d-m">{streak >= 2 ? `${streak} weeks on track` : `${weeks} week${weeks > 1 ? 's' : ''} in`}</h3>
          <span className="small">{done} of {planned} sessions done. {streak >= 2 ? 'Keep this rhythm, it builds results.' : 'One full week gets you back on track.'}</span>
        </div>
      </div>
      <div className="wrs-list">
        {reviews.map((r) => (
          <div key={r.week} className={`wrs-row v-${r.verdict}`}>
            <div className="row between gap-8">
              <b>Week {r.week + 1}</b>
              <span className="wrs-dots" aria-label={`${r.done} of ${r.planned} sessions`}>
                {Array.from({ length: r.planned }, (_, i) => <i key={i} className={i < r.done ? 'on' : ''} />)}
              </span>
            </div>
            {r.verdict !== 'on' && <p className="small muted">{r.headline}</p>}
            {r.wins.length > 0 && <div className="wrs-wins">{r.wins.map((x) => <span key={x.label}>{x.label} <b className="num">{x.text}</b></span>)}</div>}
          </div>
        ))}
      </div>
    </div>
  )
}
