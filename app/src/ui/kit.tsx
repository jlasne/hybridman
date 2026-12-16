import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { GLOSSARY, type Term } from '../data/glossary'
import type { Icon as PhIcon, IconWeight } from '@phosphor-icons/react'
import {
  AppStoreLogoIcon, ArrowCounterClockwiseIcon, ArrowsLeftRightIcon, BarcodeIcon, ForkKnifeIcon, TrashIcon, BarbellIcon, BatteryChargingIcon, BooksIcon, BuildingsIcon, CakeIcon, CalendarBlankIcon, CameraIcon, CaretLeftIcon,
  CaretRightIcon, ChartBarIcon, ChatCircleIcon, CheckIcon, DotsThreeIcon, DownloadSimpleIcon, EggIcon, EnvelopeSimpleIcon, FireIcon,
  FlagCheckeredIcon, FlagPennantIcon, GenderFemaleIcon, GenderIntersexIcon, GenderMaleIcon, GlobeIcon, GooglePlayLogoIcon, HandGrabbingIcon,
  HeartbeatIcon, HouseIcon, InfoIcon, InstagramLogoIcon, LightningIcon, LinkSimpleIcon, ListBulletsIcon, LockSimpleIcon, MagnifyingGlassIcon,
  MedalIcon, MinusIcon, MoonIcon, PauseIcon, PersonSimpleRunIcon, PlayIcon, PlusIcon, RulerIcon, ScalesIcon, ShareNetworkIcon,
  SkipForwardIcon, SparkleIcon, SquaresFourIcon, StackIcon, StarIcon, TargetIcon, TiktokLogoIcon, TimerIcon, TrophyIcon, UploadSimpleIcon,
  UserCircleIcon, UserIcon, UsersThreeIcon, VideoCameraIcon, WarningIcon, XIcon, YoutubeLogoIcon,
} from '@phosphor-icons/react'
import { PencilSimpleIcon, PlantIcon, PushPinIcon } from '@phosphor-icons/react' // v1.8 Programs
import { CornersOutIcon } from '@phosphor-icons/react' // the session's focus view (Workout)
import { MicrophoneIcon } from '@phosphor-icons/react' // v1.9 Fuel: dictate a meal
import { FunnelSimpleIcon } from '@phosphor-icons/react' // v1.10 Library filter
import { ArrowSquareOutIcon, CopyIcon, SealPercentIcon } from '@phosphor-icons/react' // Exclusive offers tab
import { useBack } from '../back'
import { useScreen } from '../analytics'
import type { ScreenName } from '../engine/analytics'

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
  /** Rare: a week done, a 4-week block done, a new best. */
  big: () => Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {}),
  /** Something blocked: fewer than 2 days picked, a missing weight, pain reported. */
  warn: () => Haptics.notification({ type: NotificationType.Warning }).catch(() => {}),
}

export type IconName = 'today' | 'plan' | 'progress' | 'library' | 'profile' | 'dumbbell' | 'run' | 'check' | 'close' | 'back' | 'info' | 'swap' | 'play' | 'pause' | 'plus' | 'minus' | 'chevron' | 'bolt' | 'trophy' | 'clock' | 'flame' | 'search' | 'link' | 'moon' | 'warn' | 'video' | 'skip' | 'calendar' | 'heart' | 'spark' | 'home' | 'star' | 'share' | 'chat' | 'camera' | 'download' | 'upload'
  | 'list' | 'flag' | 'physique' | 'fist'
  // v1.7: the 3 tabs, the source answers (brand glyphs, one color), the body questions, targets and dashboard tiles
  | 'program' | 'dashboard' | 'filter' | 'offers' | 'copy' | 'external' | 'focus'
  | 'instagram' | 'tiktok' | 'youtube' | 'googleplay' | 'appstore' | 'newsletter' | 'site' | 'friend' | 'gym' | 'diogo' | 'other'
  | 'sex' | 'male' | 'female' | 'age' | 'height' | 'weight' | 'goalweight'
  | 'target' | 'protein' | 'scale' | 'lift' | 'deload' | 'lock'
  // v1.8: the food journal (a food row, the repeat of a meal, the scan, delete)
  | 'food' | 'repeat' | 'barcode' | 'trash'
  | 'sprout' | 'pin' | 'pencil' // v1.8 Programs: Beginner start, a pinned session, Build your own
  | 'mic' // v1.9 Fuel

// Phosphor (MIT), filled and rounded like STNDR's set (docs/design-language.md, v1.7 icons).
// Fill for places, kinds and objects (tabs, answers, session kinds, media, tiles); Bold for actions and controls (arrows,
// check, close, plus, minus). Tabs follow STNDR: the barbell for today's session, layers for the program, the 4 tiles for
// the dashboard. 'plan' (v1.6) draws the program's layers too.
const P: Record<IconName, [PhIcon, IconWeight]> = {
  today: [BarbellIcon, 'fill'], plan: [StackIcon, 'fill'], progress: [ChartBarIcon, 'fill'], library: [BooksIcon, 'fill'],
  profile: [UserIcon, 'bold'], dumbbell: [BarbellIcon, 'fill'], run: [PersonSimpleRunIcon, 'fill'], check: [CheckIcon, 'bold'],
  close: [XIcon, 'bold'], back: [CaretLeftIcon, 'bold'], info: [InfoIcon, 'bold'], swap: [ArrowsLeftRightIcon, 'bold'],
  play: [PlayIcon, 'fill'], pause: [PauseIcon, 'fill'], plus: [PlusIcon, 'bold'], minus: [MinusIcon, 'bold'],
  chevron: [CaretRightIcon, 'bold'], bolt: [LightningIcon, 'fill'], trophy: [TrophyIcon, 'fill'], clock: [TimerIcon, 'bold'],
  flame: [FireIcon, 'fill'], search: [MagnifyingGlassIcon, 'bold'], link: [LinkSimpleIcon, 'bold'], moon: [MoonIcon, 'fill'],
  warn: [WarningIcon, 'fill'], video: [VideoCameraIcon, 'fill'], skip: [SkipForwardIcon, 'fill'], calendar: [CalendarBlankIcon, 'bold'],
  heart: [HeartbeatIcon, 'fill'], spark: [SparkleIcon, 'fill'], home: [HouseIcon, 'fill'], star: [StarIcon, 'bold'],
  share: [ShareNetworkIcon, 'bold'], chat: [ChatCircleIcon, 'bold'], camera: [CameraIcon, 'bold'],
  download: [DownloadSimpleIcon, 'bold'], upload: [UploadSimpleIcon, 'bold'],
  focus: [CornersOutIcon, 'bold'], list: [ListBulletsIcon, 'bold'], flag: [FlagCheckeredIcon, 'fill'], physique: [MedalIcon, 'fill'], fist: [HandGrabbingIcon, 'fill'], // a medal for a show; a grip on the bar for streetlifting
  program: [StackIcon, 'fill'], dashboard: [SquaresFourIcon, 'fill'],
  // Source: official brand glyphs, drawn in one color (white or ink-2), never in the brand's own colors
  instagram: [InstagramLogoIcon, 'fill'], tiktok: [TiktokLogoIcon, 'fill'], youtube: [YoutubeLogoIcon, 'fill'], googleplay: [GooglePlayLogoIcon, 'fill'], appstore: [AppStoreLogoIcon, 'fill'],
  newsletter: [EnvelopeSimpleIcon, 'fill'], site: [GlobeIcon, 'fill'], friend: [UsersThreeIcon, 'fill'], gym: [BuildingsIcon, 'fill'],
  diogo: [UserCircleIcon, 'fill'], other: [DotsThreeIcon, 'bold'],
  // Body (the calorie target): one question per screen
  sex: [GenderIntersexIcon, 'fill'], male: [GenderMaleIcon, 'bold'], female: [GenderFemaleIcon, 'bold'], age: [CakeIcon, 'fill'],
  height: [RulerIcon, 'fill'], weight: [ScalesIcon, 'fill'], goalweight: [FlagPennantIcon, 'fill'],
  // Targets and dashboard tiles
  target: [TargetIcon, 'fill'], protein: [EggIcon, 'fill'], scale: [ScalesIcon, 'fill'], lift: [BarbellIcon, 'fill'],
  deload: [BatteryChargingIcon, 'fill'], lock: [LockSimpleIcon, 'fill'],
  food: [ForkKnifeIcon, 'fill'], repeat: [ArrowCounterClockwiseIcon, 'bold'], barcode: [BarcodeIcon, 'bold'], trash: [TrashIcon, 'bold'],
  sprout: [PlantIcon, 'fill'], pin: [PushPinIcon, 'fill'], pencil: [PencilSimpleIcon, 'bold'],
  mic: [MicrophoneIcon, 'fill'], filter: [FunnelSimpleIcon, 'bold'],
  offers: [SealPercentIcon, 'fill'], copy: [CopyIcon, 'bold'], external: [ArrowSquareOutIcon, 'bold'],
}

/** `w` (the old stroke width) is accepted and ignored, so every call site keeps compiling; `weight` overrides the default. */
export function Icon({ n, s = 22, weight }: { n: IconName; s?: number; w?: number; weight?: IconWeight }) {
  const [C, def] = P[n]
  return <C size={s} weight={weight ?? def} aria-hidden />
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

/** name: the sheet's screen name for analytics (analytics.ts useScreen), for the sheets worth a view. */
export function Sheet({ open, onClose, children, name }: { open: boolean; onClose: () => void; children: ReactNode; name?: ScreenName }) {
  useBack(open, onClose) // Android Back and Escape close the sheet on top
  if (!open) return null
  return <SheetBody onClose={onClose} name={name}>{children}</SheetBody>
}

let sheetSeq = 0
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'
/** A modal dialog: it takes focus when it opens (named by its first heading), Tab stays inside it, and focus goes back to
 *  what opened it when it closes. */
function SheetBody({ onClose, children, name }: { onClose: () => void; children: ReactNode; name?: ScreenName }) {
  const ref = useRef<HTMLDivElement>(null)
  useScreen(name ?? null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const h = el.querySelector<HTMLElement>('h1, h2, h3')
    if (h) { if (!h.id) h.id = `sheet-title-${++sheetSeq}`; el.setAttribute('aria-labelledby', h.id) }
    el.focus({ preventScroll: true })
    return () => { if (opener?.isConnected) opener.focus({ preventScroll: true }) }
  }, [])
  const trap = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = ref.current
    if (e.key !== 'Tab' || !el) return
    const all = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.getClientRects().length > 0)
    if (!all.length) { e.preventDefault(); return }
    const first = all[0], last = all[all.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }
  return (
    <>
      {/* The sheet renders inline: its clicks stop here, so they never reach a card that holds it (Today's hero) */}
      <div className="scrim" onClick={(e) => { e.stopPropagation(); onClose() }} />
      <div ref={ref} className="sheet" role="dialog" aria-modal="true" tabIndex={-1} onKeyDown={trap} onClick={(e) => e.stopPropagation()}>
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

/** A number with its small muted unit on the same baseline (styles.css .qty, design.md 5.3).
 *  <Qty v={42} u="km" /> · weight × reps: <Qty v={67.5} u="kg" x={7} xu="reps" size="xxl" />. */
export function Qty({ v, u, x, xu, size = 'm', className = '' }: { v: ReactNode; u?: ReactNode; x?: ReactNode; xu?: ReactNode; size?: 'xxl' | 'xl' | 'l' | 'm' | 's'; className?: string }) {
  return (
    <span className={`qty q-${size} ${className}`.trim()}>
      <span className="num">{v}</span>{u != null && <span className="u">{u}</span>}
      {x != null && <><span className="x">×</span><span className="num">{x}</span>{xu != null && <span className="u">{xu}</span>}</>}
    </span>
  )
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

/** label: the field's name for screen readers ("Weight": "Weight", "Less Weight", "More Weight"). */
/** next: an uneven scale instead of the fixed step (lb dumbbells, engine/units.ts bumpLoad): the value after one tap. */
export function Stepper({ value, onChange, step, placeholder, decimals = 0, label, next }: { value: number | null; onChange: (v: number | null) => void; step: number; placeholder?: string; decimals?: number; label?: string; next?: (v: number | null, dir: 1 | -1) => number }) {
  const [txt, setTxt] = useState(value == null ? '' : String(+value.toFixed(decimals)))
  useEffect(() => { setTxt(value == null ? '' : String(+value.toFixed(decimals))) }, [value, decimals])
  const bump = (d: number) => { haptic.pick(); onChange(next ? next(value, d > 0 ? 1 : -1) : Math.max(0, +(((value ?? 0) + d).toFixed(2)))) }
  return (
    <div className="stepper">
      <button onClick={() => bump(-step)} aria-label={label ? `Less ${label.toLowerCase()}` : 'decrease'}>−</button>
      <input inputMode="decimal" value={txt} placeholder={placeholder} aria-label={label}
        onChange={(e) => setTxt(e.target.value.replace(',', '.'))}
        onBlur={() => { const v = parseFloat(txt); onChange(isNaN(v) ? null : v) }} />
      <button onClick={() => bump(step)} aria-label={label ? `More ${label.toLowerCase()}` : 'increase'}>+</button>
    </div>
  )
}
