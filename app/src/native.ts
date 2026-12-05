// Phone features: coach messages (smart local notifications) and backup files.
// Everything is local: no account, no server. The member keeps a copy of their data as a file.
// Coach messages: the engine (engine/nudge.ts) is pure; this file is the Android side (docs/notifications.md).
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { iso, parseIso, todayLocal } from './engine/dates'
import { channelOf, isLegacyReminderId, isNudgeId, nudgeIdRange, planNudges, type Channel, type Nudge, type Situation } from './engine/nudge'
import type { AppState, Reminders } from './engine/types'
import { refreshSupportPush } from './support'

export const native = Capacitor.isNativePlatform()
const android = Capacitor.getPlatform() === 'android'
/** A new opt-in (onboarding, the Today prompt): Smart timing, the Sunday recap on. hour and minute are the Fixed time. */
export const DEFAULT_REMINDERS: Reminders = { on: false, hour: 8, minute: 0, weekly: true, timing: 'smart' }

/** Ask the phone for permission. Returns true when messages can be shown. Only the onboarding switch, the Today prompt
 *  and the Profile switch call it: a rebuild never asks (spec 10.2). */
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

/** The permission state, without asking: 'granted', 'denied', 'prompt' (Android can reset it after months unused).
 *  null on the web build. */
export async function notifPermission(): Promise<string | null> {
  if (!native) return null
  try { return (await LocalNotifications.checkPermissions()).display } catch { return null }
}

// ---------- Channels (spec 8.5): fixed before release, the member owns them afterwards ----------
let channels: Promise<void> | null = null
/** Creates the 2 channels once per launch; returns the ones the member muted in phone settings (importance 0). */
async function ensureChannels(): Promise<Set<Channel>> {
  const muted = new Set<Channel>()
  if (!android) return muted
  if (!channels) {
    channels = Promise.all([
      LocalNotifications.createChannel({ id: 'training', name: 'Training', description: 'Sessions, your week ahead and race countdown', importance: 3, visibility: 0 }),
      LocalNotifications.createChannel({ id: 'checkins', name: 'Check-ins', description: 'Private check-ins. Details stay hidden on the lock screen', importance: 2, visibility: 0 }),
    ]).then(() => {}, () => { channels = null })
  }
  await channels
  try {
    const { channels: list } = await LocalNotifications.listChannels()
    for (const c of list) if ((c.id === 'training' || c.id === 'checkins') && c.importance === 0) muted.add(c.id)
  } catch { /* unknown: plan as if none is muted */ }
  return muted
}

/** Coach-message channels the member muted in phone settings (Profile says so). Empty on the web build. */
export async function mutedChannels(): Promise<Set<Channel>> {
  if (!native) return new Set()
  try { return await ensureChannels() } catch { return new Set() }
}

// ---------- The shade ----------
/** Our ids still in the shade: they count as seen (recordDeliveries). Support replies share the shade, so only ours. */
export async function shownNudgeIds(): Promise<number[]> {
  if (!native) return []
  try { return (await LocalNotifications.getDeliveredNotifications()).notifications.map((n) => n.id).filter(isNudgeId) } catch { return [] }
}

/** The local ISO date a coach-message id belongs to (nudgeId = yyyymmdd * 100 + 10). */
const idDay = (id: number) => { const x = String(Math.floor(id / 100)); return `${x.slice(0, 4)}-${x.slice(4, 6)}-${x.slice(6, 8)}` }

/** Removes our shown messages that pass `drop` (by their date). Never removeAll: support replies live there too. */
export async function clearShownNudges(drop: (day: string, id: number) => boolean): Promise<void> {
  if (!native) return
  try {
    const { notifications } = await LocalNotifications.getDeliveredNotifications()
    const gone = notifications.filter((n) => isNudgeId(n.id) && drop(idDay(n.id), n.id))
    if (gone.length) await LocalNotifications.removeDeliveredNotifications({ notifications: gone })
  } catch { /* the shade is a convenience */ }
}

// ---------- Rebuild (spec 10.2) ----------
export type NudgeSink = {
  delivered: (nowMs: number, shown: number[]) => void
  scheduled: (list: Nudge[], nowMs: number) => void
}

let chain: Promise<void> = Promise.resolve()
let gen = 0

/** Rebuilds the next 14 days of coach messages from the latest state. Safe to call often; never asks for a permission.
 *  Runs one at a time: each call joins one chain, reads the state when it starts, and gives up before scheduling when a
 *  newer call is waiting, so an open at 17:00 and a log at 17:01 cannot bring back a cancelled message. Web: nothing. */
export function syncNudges(getState: () => AppState, sink: NudgeSink): Promise<void> {
  if (!native) return Promise.resolve()
  const mine = ++gen
  chain = chain.then(() => rebuild(getState, sink, () => mine !== gen)).catch(() => { /* messages are a convenience: never block the app */ })
  return chain
}

async function cancelOurs(): Promise<void> {
  const ids = new Set(nudgeIdRange(new Date()))
  // safety net: anything of ours still pending outside the range (a changed clock), and v1.4 reminders
  try { for (const n of (await LocalNotifications.getPending()).notifications) if (isNudgeId(n.id) || isLegacyReminderId(n.id)) ids.add(n.id) } catch { /* the range alone */ }
  await LocalNotifications.cancel({ notifications: [...ids].map((id) => ({ id })) })
}

async function rebuild(getState: () => AppState, sink: NudgeSink, stale: () => boolean): Promise<void> {
  // 1. Deliveries first, whatever triggered the rebuild: the daily cap and the stats never lose one
  sink.delivered(Date.now(), await shownNudgeIds())
  if (stale()) return
  // 2. First run after the update (nudge.v unset): the v1.4 reminders go, pending and shown, once. Before the permission
  //    check, which needs no permission: a rebuild without it sets nudge.v too, and this would never run (review L7)
  if (!getState().nudge?.v) {
    try {
      const { notifications } = await LocalNotifications.getDeliveredNotifications()
      const old = notifications.filter((n) => isLegacyReminderId(n.id))
      if (old.length) await LocalNotifications.removeDeliveredNotifications({ notifications: old })
    } catch { /* nothing shown */ }
  }
  if (stale()) return
  // 3. Permission: check only. Not granted: nothing stays scheduled
  const perm = await LocalNotifications.checkPermissions().catch(() => ({ display: 'denied' }))
  if (perm.display !== 'granted') { await cancelOurs().catch(() => {}); sink.scheduled([], Date.now()); return }
  const muted = await ensureChannels()
  if (stale()) return
  // 4. Plan from the latest state, cancel the fixed id range, schedule in one call
  const list = planNudges(getState(), new Date(), { permission: true, muted })
  if (stale()) return
  await cancelOurs()
  try {
    if (list.length) await LocalNotifications.schedule({ notifications: list.map(toNotification) })
    sink.scheduled(list, Date.now())
  } catch { sink.scheduled([], Date.now()) }
}

/** Every message: inexact (no "Alarms & reminders" page on Android 12+), allowWhileIdle inside schedule, a private
 *  channel, and the why line in extra for the tap toast. */
const toNotification = (x: Nudge) => ({
  id: x.id, title: x.title, body: x.body, channelId: x.channel,
  schedule: { at: new Date(x.at), allowWhileIdle: true },
  isExactNotification: false,
  smallIcon: 'ic_stat_hybridman', iconColor: '#E0FBAC',
  extra: { nudge: 1, sit: x.situation, tpl: x.tpl, day: x.day, why: x.why },
})

// ---------- Taps (spec 10.2): registered at module level, so a cold-start tap is not lost ----------
export interface NudgeTap { id: number; sit: Situation; day: string; why: string }
const tapQueue: NudgeTap[] = []
let tapCb: ((t: NudgeTap) => void) | null = null
if (native) {
  LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
    const n = a.notification
    const ex = (n.extra ?? {}) as { nudge?: number; sit?: Situation; day?: string; why?: string }
    if (!isNudgeId(n.id) || !ex.sit) return // a support reply or anything else: not ours
    const t: NudgeTap = { id: n.id, sit: ex.sit, day: ex.day ?? idDay(n.id), why: ex.why ?? '' }
    if (tapCb) tapCb(t)
    else tapQueue.push(t)
  }).catch(() => {})
}
/** The shell subscribes once; taps that came before (a cold start) are handed over at once. */
export function listenNudgeTaps(cb: (t: NudgeTap) => void): () => void {
  tapCb = cb
  while (tapQueue.length) cb(tapQueue.shift()!)
  return () => { if (tapCb === cb) tapCb = null }
}

/** Training messages about today itself (not a note about tomorrow or the week): cleared from the shade after a log. */
export const aboutToday = (sit: Situation) => channelOf(sit) === 'training' &&
  !['session_eve', 'race_eve', 'week_done', 'week_ahead', 'countdown_week', 'target_countdown', 'week_close_some', 'week_close_none'].includes(sit)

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
