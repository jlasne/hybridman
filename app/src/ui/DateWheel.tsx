import { useEffect, useRef } from 'react'
import { haptic } from './kit'
import './datewheel.css'

// Date wheel (founder test, Dec 16, 2026): under a date field, 3 wheels to roll the month, the day and the year, the year
// the widest (a birthday is mostly the year). The field above stays as it is; both write the same ISO date. Before any
// date is set, the wheels rest on `anchor` and the first roll sets the date. Every date stays within min and max.

const ROW = 40 // px a row; `rows` rows show (5, or 3 where the screen is full), the middle one is the pick
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate()
const pad = (n: number) => String(n).padStart(2, '0')
const toIso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`
const parts = (s: string) => { const [y, m, d] = s.split('-').map(Number); return { y, m: m - 1, d } }

function Wheel({ items, index, label, wide, onPick }: { items: string[]; index: number; label: string; wide?: boolean; onPick: (i: number) => void }) {
  const el = useRef<HTMLDivElement>(null)
  const live = useRef(index)
  const timer = useRef(0)
  // Follow the date set elsewhere (the field, another wheel, a clamp): jump there without a haptic
  useEffect(() => {
    const c = el.current
    if (!c || Math.round(c.scrollTop / ROW) === index) return
    live.current = index
    c.scrollTop = index * ROW
  }, [index, items.length])
  useEffect(() => () => clearTimeout(timer.current), [])
  const onScroll = () => {
    const c = el.current!
    const i = Math.max(0, Math.min(items.length - 1, Math.round(c.scrollTop / ROW)))
    if (i !== live.current) { live.current = i; void haptic.pick() }
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => { if (i !== index) onPick(i) }, 110) // the pick once the wheel settles
  }
  return (
    <div className={`dw-col ${wide ? 'wide' : ''}`}>
      <div ref={el} className="dw-scroll" role="listbox" aria-label={label} onScroll={onScroll}>
        {items.map((t, i) => (
          <button key={t + i} type="button" role="option" aria-selected={i === index} className={`dw-row ${i === index ? 'on' : ''}`}
            onClick={() => { el.current?.scrollTo({ top: i * ROW, behavior: 'smooth' }) }}>{t}</button>
        ))}
      </div>
    </div>
  )
}

export function DateWheel({ value, min, max, anchor, rows = 5, onChange }: { value: string; min: string; max: string; anchor: string; rows?: 3 | 5; onChange: (iso: string) => void }) {
  const cur = parts(value && value >= min && value <= max ? value : anchor)
  const lo = parts(min), hi = parts(max)
  const years = Array.from({ length: hi.y - lo.y + 1 }, (_, i) => lo.y + i)
  const dn = daysIn(cur.y, cur.m)
  const set = (y: number, m: number, d: number) => {
    let s = toIso(y, m, Math.min(d, daysIn(y, m)))
    if (s < min) s = min
    if (s > max) s = max
    if (s !== value) onChange(s)
  }
  return (
    <div className="dw" aria-label="Roll to pick the date" style={{ ['--dw-rows' as string]: rows }}>
      <span className="dw-band" aria-hidden="true" />
      <Wheel label="Month" items={MONTHS} index={cur.m} onPick={(i) => set(cur.y, i, cur.d)} />
      <Wheel label="Day" items={Array.from({ length: dn }, (_, i) => String(i + 1))} index={Math.min(cur.d, dn) - 1} onPick={(i) => set(cur.y, cur.m, i + 1)} />
      <Wheel label="Year" wide items={years.map(String)} index={Math.max(0, years.indexOf(cur.y))} onPick={(i) => set(years[i], cur.m, cur.d)} />
    </div>
  )
}
