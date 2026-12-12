export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const DAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const MS_DAY = 86400000

export function todayLocal(): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

export function iso(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const weekday = (d: Date) => (d.getDay() + 6) % 7 // Monday = 0

/** "Full body A" -> "full body A": mid-sentence, the variant letter stays. */
export const lc = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)

export function mondayOf(d: Date): Date {
  const m = new Date(d)
  m.setHours(0, 0, 0, 0)
  m.setDate(m.getDate() - weekday(m))
  return m
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export function weekIndexOf(startIso: string, d: Date): number {
  const start = parseIso(startIso)
  return Math.floor((mondayOf(d).getTime() - start.getTime() + MS_DAY / 2) / (7 * MS_DAY))
}

export function dateOf(startIso: string, week: number, day: number): Date {
  return addDays(parseIso(startIso), week * 7 + day)
}

export function fmtPace(secPerKm: number): string {
  const s = Math.round(secPerKm)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`
}

// Dates read in US format (v1.7): "Monday, December 7", "Sat, Jan 30", "Jan 30". Date inputs show 01/30/2027 (the WebView locale).
export function fmtDate(d: Date): string {
  return d.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })
}

/** "Sat, Jan 30": race, target and session labels. Takes an ISO date or a Date. */
export function fmtDay(d: Date | string): string {
  return (typeof d === 'string' ? parseIso(d) : d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

/** "Jan 30": axis ticks and short mentions. Takes an ISO date or a Date. */
export function fmtShort(d: Date | string): string {
  return (typeof d === 'string' ? parseIso(d) : d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** Durations (v1.8): under 1 hour "45 min", from 1 hour "1h", "1h15", "2h30", "3h". Never decimal hours.
 *  step rounds first (weekly totals use 15), so 157 min with step 15 reads "2h30". */
export function fmtDur(min: number, step = 1): string {
  const m = Math.max(0, Math.round(min / step) * step)
  if (m < 60) return `${Math.round(m)} min`
  const h = Math.floor(m / 60), r = Math.round(m % 60)
  return r ? `${h}h${String(r).padStart(2, '0')}` : `${h}h`
}

/** Whole years from a birth date (YYYY-MM-DD) to a day: the age the body numbers and heart-rate zones use. */
export function ageAt(birth: string, on: string): number {
  const [by, bm, bd] = birth.split('-').map(Number), [y, m, d] = on.split('-').map(Number)
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0)
}
/** The birth date for an age today (16 to 80 years ago), for the date field's bounds. */
export const yearsAgo = (n: number, on: string) => `${Number(on.slice(0, 4)) - n}${on.slice(4)}`
