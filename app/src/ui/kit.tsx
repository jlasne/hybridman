import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { GLOSSARY, type Term } from '../data/glossary'
import { useBack } from '../back'

// Haptics by how often the action happens: the rarer the moment, the stronger the buzz.
// Each one is a safe no-op where the device or the web has no vibration.
export const haptic = {
  /** Lightest. Answers, chips, toggles, tabs, RPE, stepper + and -: many times a session. */
  pick: () => Haptics.selectionStart().then(() => Haptics.selectionChanged()).then(() => Haptics.selectionEnd()).catch(() => {}),
  /** Rows, back, links, a sheet opening, a set logged. */
  tap: () => Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}),
  /** The lime button (start, continue), rest over. */
  hit: () => Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {}),
  /** Session saved, plan built, check-in done, backup saved. */
  win: () => Haptics.notification({ type: NotificationType.Success }).catch(() => {}),
  /** Rare: a week done, a 5-week block done, a new best. */
  big: () => Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {}),
  /** Something blocked: fewer than 2 days picked, a missing weight, pain reported. */
  warn: () => Haptics.notification({ type: NotificationType.Warning }).catch(() => {}),
}

export type IconName = 'today' | 'plan' | 'progress' | 'library' | 'profile' | 'dumbbell' | 'run' | 'check' | 'close' | 'back' | 'info' | 'swap' | 'play' | 'pause' | 'plus' | 'minus' | 'chevron' | 'bolt' | 'trophy' | 'clock' | 'flame' | 'search' | 'link' | 'moon' | 'warn' | 'video' | 'skip' | 'calendar' | 'heart' | 'spark' | 'home' | 'star' | 'share' | 'chat' | 'camera' | 'download' | 'upload'

const P: Record<IconName, ReactNode> = {
  camera: <><path d="M4 8.5A1.5 1.5 0 015.5 7h2.3l1.5-2h5.4l1.5 2h2.3A1.5 1.5 0 0120 8.5v9a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 17.5z" /><circle cx="12" cy="12.8" r="3.3" /></>,
  download: <><path d="M12 4v11" /><path d="M7.5 10.5L12 15l4.5-4.5" /><path d="M5 19.5h14" /></>,
  upload: <><path d="M12 15V4" /><path d="M7.5 8.5L12 4l4.5 4.5" /><path d="M5 19.5h14" /></>,
  chat: <path d="M5 5.5h14a1.5 1.5 0 011.5 1.5v9a1.5 1.5 0 01-1.5 1.5H10l-4.5 3.5V17.5H5A1.5 1.5 0 013.5 16V7A1.5 1.5 0 015 5.5z" />,
  share: <><path d="M12 15V4" /><path d="M7.5 8.5L12 4l4.5 4.5" /><path d="M5 13v5a2 2 0 002 2h10a2 2 0 002-2v-5" /></>,
  star: <path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7L12 16.8l-5.1 2.7 1-5.7-4.1-4 5.7-.8z" />,
  home: <path d="M4 11.5L12 5l8 6.5V20h-5.5v-5h-5v5H4z" />,
  today: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  plan: <><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  progress: <path d="M4 19V11M10 19V5M16 19v-6M21 19H3" />,
  library: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.8" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" /></>,
  profile: <><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20c1.4-3.6 4.2-5.2 7.5-5.2s6.1 1.6 7.5 5.2" /></>,
  dumbbell: <path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11" />,
  run: <><circle cx="14.5" cy="4.8" r="1.8" /><path d="M8 21l3.2-5.6 3 2.4V21M6 11.5l3-3.2 4.2.3 2.3 3.2 3 1M11.2 15.4l1.4-4.4" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  back: <path d="M15 5l-7 7 7 7" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.6v.4" /></>,
  swap: <path d="M7 4l-3 3 3 3M4 7h12M17 20l3-3-3-3M20 17H8" />,
  play: <path d="M7 4.5v15l12.5-7.5z" fill="currentColor" stroke="none" />,
  pause: <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  chevron: <path d="M9 5l7 7-7 7" />,
  bolt: <path d="M13 3L5 13.5h6L10 21l8-10.5h-6z" />,
  trophy: <path d="M7 4h10v5a5 5 0 01-10 0zM12 14v4M8.5 20.5h7M7 6H4v1.5A3.5 3.5 0 007.3 11M17 6h3v1.5a3.5 3.5 0 01-3.3 3.5" />,
  clock: <><circle cx="12" cy="13" r="7.5" /><path d="M12 9.5V13l2.2 1.8M10 2.8h4" /></>,
  flame: <path d="M12 21c-3.9 0-6.5-2.6-6.5-6.1 0-3.4 2.6-5.3 3.6-8.4 2.4 1.5 3 3.6 3 5 1.2-.8 1.8-2 1.9-3.3 1.9 1.6 4.5 4 4.5 6.9 0 3.4-2.6 5.9-6.5 5.9z" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>,
  link: <path d="M10 14a4 4 0 005.6 0l3-3a4 4 0 00-5.6-5.6l-1 1M14 10a4 4 0 00-5.6 0l-3 3a4 4 0 005.6 5.6l1-1" />,
  moon: <path d="M19.5 14.5A7.5 7.5 0 019.5 4.5a7.5 7.5 0 1010 10z" />,
  warn: <><path d="M12 3.5L2.5 20h19z" /><path d="M12 10v4.5M12 17.3v.2" /></>,
  video: <><rect x="3" y="6" width="13" height="12" rx="2.5" /><path d="M16 10.5l5-3v9l-5-3" /></>,
  skip: <path d="M5 5l9 7-9 7zM18 5v14" />,
  calendar: <><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4M8 14h3" /></>,
  heart: <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.3a4.3 4.3 0 017.5 2.5C19.5 15.4 12 20 12 20z" />,
  spark: <path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3" />,
}

export function Icon({ n, s = 22, w = 1.8 }: { n: IconName; s?: number; w?: number }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {P[n]}
    </svg>
  )
}

/** The split H: one solid leg for strength, three lanes for endurance. */
export function Mark({ s = 36 }: { s?: number }) {
  return (
    <svg width={s} height={s} viewBox="-18 -18 136 136" aria-label="Hybridman">
      {/* Official geometry, same as the site's LogoMark (viewBox 100) */}
      <rect x="0" y="0" width="31" height="100" rx="4" fill="#fff" />
      <rect x="29" y="38" width="36" height="24.5" fill="#fff" />
      <rect x="62" y="0" width="8.5" height="100" rx="4.25" fill="#E0FBAC" />
      <rect x="76.75" y="0" width="8.5" height="100" rx="4.25" fill="#24C7D6" />
      <rect x="91.5" y="0" width="8.5" height="100" rx="4.25" fill="#0099FF" />
    </svg>
  )
}

export function Wordmark() {
  return (
    <div className="row gap-8">
      <Mark s={30} />
      <div className="stack">
        <span className="display d-s" style={{ fontWeight: 900, letterSpacing: '.02em' }}>Hybridman</span>
        <span className="tiny dim" style={{ fontSize: 8.5, marginTop: 2 }}>Muscles &amp; Miles</span>
      </div>
    </div>
  )
}

export function Why({ children, tone, icon = 'info' }: { children: ReactNode; tone?: 'lime' | 'warn'; icon?: IconName }) {
  return (
    <div className={`why ${tone ?? ''}`}>
      <Icon n={icon} s={16} w={2} />
      <div>{typeof children === 'string' ? <Gloss text={children} /> : children}</div>
    </div>
  )
}

/** Text with training words underlined: a tap opens a one-line definition. At most 2 words per text. */
export function Gloss({ text }: { text: string }) {
  const parts: ReactNode[] = []
  const used = new Set<string>()
  let rest = text, n = 0
  while (n < 2) {
    let best: { i: number; len: number; t: Term } | null = null
    for (const t of GLOSSARY) {
      if (used.has(t.k)) continue
      const m = t.match.exec(rest)
      if (m && (!best || m.index < best.i)) best = { i: m.index, len: m[0].length, t }
    }
    if (!best) break
    used.add(best.t.k)
    parts.push(rest.slice(0, best.i), <TermLink key={best.t.k} t={best.t} label={rest.slice(best.i, best.i + best.len)} />)
    rest = rest.slice(best.i + best.len)
    n++
  }
  parts.push(rest)
  return <>{parts}</>
}

function TermLink({ t, label }: { t: Term; label: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <span className="term" role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); haptic.tap(); setOpen(true) }}>{label}</span>
      <Sheet open={open} onClose={() => setOpen(false)}>
        <div className="stack gap-8" onClick={(e) => e.stopPropagation()}>
          <span className="eyebrow">Glossary</span>
          <h3 className="display d-m">{t.word}</h3>
          <p className="muted">{t.def}</p>
        </div>
      </Sheet>
    </>
  )
}

export function Sheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  useBack(open, onClose) // Android Back and Escape close the sheet on top
  if (!open) return null
  return (
    <>
      {/* The sheet renders inline: its clicks stop here, so they never reach a card that holds it (Today's hero) */}
      <div className="scrim" onClick={(e) => { e.stopPropagation(); onClose() }} />
      <div className="sheet" role="dialog" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        {children}
      </div>
    </>
  )
}

/** A 2.6 s message. The icon says what kind: `trophy` for a new best, `warn` for a blocked action. */
export function Toast({ msg, onDone, icon = 'check' }: { msg: ReactNode; onDone: () => void; icon?: IconName }) {
  // The timer restarts only for a new message: a parent that re-renders every second keeps its 2.6 s
  const done = useEffectEvent(onDone)
  useEffect(() => {
    const t = setTimeout(() => done(), 2600)
    return () => clearTimeout(t)
  }, [msg])
  return <div className="toast" role={icon === 'warn' ? 'alert' : 'status'}><Icon n={icon} s={18} w={2.2} />{msg}</div>
}

export function Ring({ pct, size = 56, stroke = 5, color = 'var(--lime)', children }: { pct: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <svg className="ring" width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#262626" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, pct)))} style={{ transition: 'stroke-dashoffset .6s cubic-bezier(.22,1,.36,1)' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>{children}</div>
    </div>
  )
}

export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

export function Stepper({ value, onChange, step, placeholder, decimals = 0 }: { value: number | null; onChange: (v: number | null) => void; step: number; placeholder?: string; decimals?: number }) {
  const [txt, setTxt] = useState(value == null ? '' : String(+value.toFixed(decimals)))
  useEffect(() => { setTxt(value == null ? '' : String(+value.toFixed(decimals))) }, [value, decimals])
  const bump = (d: number) => { haptic.pick(); onChange(Math.max(0, +(((value ?? 0) + d).toFixed(2)))) }
  return (
    <div className="stepper">
      <button onClick={() => bump(-step)} aria-label="decrease">−</button>
      <input inputMode="decimal" value={txt} placeholder={placeholder}
        onChange={(e) => setTxt(e.target.value.replace(',', '.'))}
        onBlur={() => { const v = parseFloat(txt); onChange(isNaN(v) ? null : v) }} />
      <button onClick={() => bump(step)} aria-label="increase">+</button>
    </div>
  )
}
