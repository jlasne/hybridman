// Reception support chat: the native SDK lives in the Android app (HybridmanApp, ReceptionPlugin).
// Docs for changes: https://reception.sh/llms.txt
import { useEffect, useState } from 'react'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { SETUP_LABEL } from './data/exercises'
import { RACE_LABEL } from './engine/coach'
import type { AppState } from './engine/types'
import { currentWeek } from './store'

interface ReceptionPlugin {
  openChat(): Promise<void>
  getUnreadCount(): Promise<{ count: number }>
  identify(o: { name: string | null }): Promise<void>
  setMetadata(o: { metadata: Record<string, string> }): Promise<void>
  registerForPushIfAuthorized(): Promise<void>
  addListener(e: 'unread', cb: (d: { count: number }) => void): Promise<{ remove: () => Promise<void> }>
}

const Reception = registerPlugin<ReceptionPlugin>('Reception')

/** The chat exists in the phone app only. */
export const supportAvailable = Capacitor.getPlatform() === 'android'

export function openSupport() {
  if (supportAvailable) Reception.openChat().catch(() => {})
}

export function refreshSupportPush() {
  if (supportAvailable) Reception.registerForPushIfAuthorized().catch(() => {})
}

/** Live count of unread support replies; 0 outside the phone app. */
export function useSupportUnread(): number {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!supportAvailable) return
    let sub: { remove: () => Promise<void> } | null = null
    Reception.getUnreadCount().then((r) => setN(r.count)).catch(() => {})
    Reception.addListener('unread', (d) => setN(d.count)).then((s) => { sub = s }).catch(() => {})
    return () => { sub?.remove() }
  }, [])
  return n
}

const PRIORITY: Record<string, string> = { strength: 'Strength first', balanced: 'Balanced', run: 'Running first' }
const EXPERIENCE: Record<string, string> = { beginner: 'Under 1 year', intermediate: '1 to 3 years', advanced: '3 years and more' }

/** User details the support team sees next to each chat. Names go through identify only. */
function metadataOf(s: AppState): Record<string, string> {
  const p = s.profile!
  const last = s.logs.reduce((a, l) => (l.date > a ? l.date : a), '')
  const m: Record<string, string> = {
    Training: p.mode === 'hybrid' ? 'Strength + running' : 'Strength only',
    'Days per week': String(p.days.length),
    Experience: EXPERIENCE[p.experience] ?? p.experience,
    Equipment: SETUP_LABEL[p.setup],
    'Program week': String(currentWeek(p) + 1),
    'Signed up': p.startDate,
    'Sessions logged': String(s.logs.length),
  }
  if (p.mode === 'hybrid') m.Priority = PRIORITY[p.priority ?? 'balanced']
  if (last) m['Last session'] = last
  if (p.race) m['Target race'] = `${RACE_LABEL[p.race.kind]} on ${p.race.date}`
  if (p.focus?.length) m.Focus = p.focus.map((f) => f.label).join(', ')
  return m
}

let lastName: string | null | undefined
let lastMeta = ''

/** Send the entered name and the user details when they change. Safe to call often. */
export function syncSupport(s: AppState) {
  if (!supportAvailable || !s.profile) return
  const name = s.profile.name?.trim() || null
  if (name !== lastName) { lastName = name; Reception.identify({ name }).catch(() => {}) }
  const meta = metadataOf(s)
  const key = JSON.stringify(meta)
  if (key !== lastMeta) { lastMeta = key; Reception.setMetadata({ metadata: meta }).catch(() => {}) }
}
