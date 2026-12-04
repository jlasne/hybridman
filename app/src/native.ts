// Phone features: training-day reminders and backup files.
// Everything is local: no account, no server. The member keeps a copy of their data as a file.
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { addDays, iso, parseIso, todayLocal, weekIndexOf, weekday } from './engine/dates'
import { weekPlan } from './engine/plan'
import type { AppState, Reminders } from './engine/types'
import { refreshSupportPush } from './support'

export const native = Capacitor.isNativePlatform()
export const DEFAULT_REMINDERS: Reminders = { on: false, hour: 8, minute: 0, weekly: true }
const AHEAD_DAYS = 14

/** Ask the phone for permission. Returns true when reminders can be shown. */
export async function askReminderPermission(): Promise<boolean> {
  if (!native) return false
  try {
    const cur = await LocalNotifications.checkPermissions()
    if (cur.display === 'granted') return true
    const req = await LocalNotifications.requestPermissions()
    refreshSupportPush() // support replies use the same permission
    return req.display === 'granted'
  } catch { return false }
}

/** Rebuild the next 14 days of reminders from the current plan. Safe to call often. */
export async function scheduleReminders(s: AppState): Promise<void> {
  if (!native) return
  try {
    const pending = await LocalNotifications.getPending()
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) })
    const r = s.reminders
    const p = s.profile
    if (!p || !r?.on) return
    const now = new Date()
    const today = todayLocal()
    const done = new Set(s.logs.map((l) => l.key))
    const out: { id: number; title: string; body: string; schedule: { at: Date; allowWhileIdle: boolean }; smallIcon: string; iconColor: string }[] = []
    const plans = new Map<number, ReturnType<typeof weekPlan>>()
    const planOf = (w: number) => { if (!plans.has(w)) plans.set(w, weekPlan(p, w, s.weeks[w], s.logs)); return plans.get(w)! }
    for (let k = 0; k <= AHEAD_DAYS; k++) {
      const day = addDays(today, k)
      const w = weekIndexOf(p.startDate, day)
      if (w < 0) continue
      const wd = weekday(day)
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), r.hour, r.minute)
      const id = Number(iso(day).replace(/-/g, '')) % 100000000
      const sess = planOf(w).filter((x) => x.day === wd && !done.has(x.key))
      if (sess.length && at > now) {
        const x = sess[0]
        out.push({ id: id * 10 + 1, title: `Today: ${x.title.toLowerCase()}`, body: `${x.kind === 'run' && x.run ? x.run.summary + ' · ' : ''}${x.durationMin} min. Open Hybridman to see your session.`, schedule: { at, allowWhileIdle: true }, smallIcon: 'ic_stat_hybridman', iconColor: '#E0FBAC' })
      }
      if (r.weekly && wd === 6) {
        const next = planOf(w + 1).filter((x) => x.day != null)
        const evening = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 19, 0)
        if (next.length && evening > now) out.push({ id: id * 10 + 2, title: 'Your week ahead', body: `${next.length} sessions: ${next.map((x) => x.title.toLowerCase()).join(', ')}.`, schedule: { at: evening, allowWhileIdle: true }, smallIcon: 'ic_stat_hybridman', iconColor: '#E0FBAC' })
      }
    }
    if (out.length) await LocalNotifications.schedule({ notifications: out })
  } catch { /* reminders are a convenience: never block the app */ }
}

// ---------- Backup ----------
const fileName = () => `hybridman-backup-${iso(todayLocal())}.json`

/** Save all data as a file and open the share sheet (Drive, email, messages...). Returns true when saved. */
export async function saveBackup(s: AppState): Promise<boolean> {
  const data = JSON.stringify({ app: 'hybridman', savedAt: new Date().toISOString(), state: s })
  try {
    if (native) {
      const f = await Filesystem.writeFile({ path: fileName(), data, directory: Directory.Cache, encoding: Encoding.UTF8 })
      await Share.share({ title: 'Hybridman backup', text: 'My Hybridman training data', url: f.uri, dialogTitle: 'Save your backup' })
      return true
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
    a.download = fileName()
    a.click()
    return true
  } catch { return false }
}

/** Read a backup file. Returns the saved data, or an error message in plain words. */
export async function readBackup(file: File): Promise<{ state?: AppState; error?: string }> {
  try {
    const j = JSON.parse(await file.text())
    const st = j?.state as AppState | undefined
    if (j?.app !== 'hybridman' || !st || !Array.isArray(st.logs)) return { error: 'This file is not a Hybridman backup.' }
    return { state: st }
  } catch { return { error: 'This file could not be read. Pick the .json file you saved.' } }
}

export const daysSince = (d?: string) => (d ? Math.round((todayLocal().getTime() - parseIso(d).getTime()) / 86400000) : null)

// ---------- Data export ----------
/** Save a table as a CSV file (opens in any spreadsheet) and open the share sheet. */
export async function exportCsv(name: string, header: string[], rows: (string | number)[][]): Promise<boolean> {
  const esc = (v: string | number) => (typeof v === 'number' ? String(v) : /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const data = [header, ...rows].map((r) => r.map(esc).join(',')).join('\n')
  const file = `hybridman-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${iso(todayLocal())}.csv`
  try {
    if (native) {
      const f = await Filesystem.writeFile({ path: file, data, directory: Directory.Cache, encoding: Encoding.UTF8 })
      await Share.share({ title: name, url: f.uri, dialogTitle: 'Export your data' })
      return true
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv' }))
    a.download = file
    a.click()
    return true
  } catch { return false }
}
