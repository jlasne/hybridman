// Reception support chat: the native SDK lives in the phone apps (Android: HybridmanApp, ReceptionPlugin.java;
// iOS: AppDelegate, ReceptionPlugin.swift). Both plugins expose the same methods and `unread` event.
// Docs for changes: https://reception.sh/llms.txt
import { useEffect, useState } from 'react'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { SETUP_LABEL } from './data/exercises'
import { RACE_LABEL, TARGET_LABEL } from './engine/coach'
import { weeklyTime } from './engine/onboarding'
import type { AppState, CoachHistory, Profile, RaceKind, Source } from './engine/types'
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
export const supportAvailable = Capacitor.getPlatform() === 'android' || Capacitor.getPlatform() === 'ios'
/** The web preview (VITE_DEMO=1) shows the chat button too, so the founder sees the Today header as members do.
 *  There it opens a note: the Reception SDK is native only (reception.sh/llms.txt). */
export const supportDemo = !supportAvailable && import.meta.env?.VITE_DEMO === '1'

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

// Values stay stable: support automations match on them (up to 4 rules each).
const TRAINING: Record<string, string> = { strength: 'Hybrid, strength first', balanced: 'Hybrid, balanced', run: 'Hybrid, running first' }
const EXPERIENCE: Record<string, string> = { beginner: 'New', intermediate: 'Regular', advanced: 'Advanced' }
const FROM: Record<string, string> = { lifts: ' (from lifts)', coach: ' (from coach answer)', default: ' (default)', profile: ' (set in Profile)' }
const COACHED: Record<CoachHistory, string> = { coach: 'Personal coach', program: 'App or program', self: 'Self-coached', new: 'New to training' }
// v1.7: 'store' reads "Google Play" (was "Play Store search"), as the Source screen shows it. An automation that
// matched the old value needs the new one. newsletter and site are new.
const HEARD: Record<Source, string> = {
  instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', diogo: 'Trains with Diogo',
  friend: 'Friend or training partner', gym: 'Gym, box or race', store: 'Google Play', other: 'Other',
  newsletter: 'Newsletter', site: 'hybridman.app',
}

// v1.7 shows "HYROX" in the app; support keeps the value it always sent, the other kinds use the app label.
const RACE: Partial<Record<RaceKind, string>> = { hyrox: 'Hyrox' }
const raceName = (k: RaceKind) => RACE[k] ?? RACE_LABEL[k]

// weeklyTime() builds 3 plan weeks: computed once per profile object.
let timeFor: Profile | null = null
let timeLabel = ''
function weeklyLabel(p: Profile): string {
  if (p !== timeFor) { timeFor = p; timeLabel = `About ${weeklyTime(p).label}` }
  return timeLabel
}

/** User details the support team sees next to each chat. Names go through identify only.
 *  No lift numbers, run times or body numbers (Profile.body: sex, age, height, weight): they stay on the phone.
 *  An allowlist: nothing from Profile.body or AppState.nutrition (goal, health answers, check-ins, targets) is read here.
 *  Reception keeps 20 entries at most (more empties the whole dictionary), keys 1 to 64 chars, values 512, and each
 *  call replaces the whole dictionary (reception.sh/docs/accounts.md#metadata). 15 keys at most below.
 *  Exported for tests/coach.test.ts only. */
export function metadataOf(s: AppState): Record<string, string> {
  const p = s.profile!
  const su = p.signup
  const last = s.logs.reduce((a, l) => (l.date > a ? l.date : a), '')
  const m: Record<string, string> = {
    Training: p.mode === 'hybrid' ? TRAINING[p.priority ?? 'balanced'] : 'Strength only',
    'Days per week': String(p.days.length),
    'Weekly time': weeklyLabel(p),
    Equipment: SETUP_LABEL[p.setup],
    Experience: (EXPERIENCE[p.experience] ?? p.experience) + (su ? FROM[su.experienceFrom] ?? '' : ''),
  }
  if (su) {
    m['Coached before'] = COACHED[su.coach]
    m['Heard from'] = su.source == null ? 'Skipped' : su.source === 'other' && su.sourceText ? `Other: ${su.sourceText}` : HEARD[su.source]
  }
  if (p.race?.date) m['Target race'] = `${raceName(p.race.kind)} on ${p.race.date}`
  else if (p.plannedRace) m['Target race'] = `${raceName(p.plannedRace)}, no date yet`
  if (p.target) m.Target = `${TARGET_LABEL[p.target.kind]} · ${p.target.weeks} wks` // "Lift heavier · 15 wks"
  m['Program week'] = String(currentWeek(p) + 1)
  m['Signed up'] = su?.at ?? p.startDate // v1.4 profiles keep the Monday of their first week, the only date they have
  m['Sessions logged'] = String(s.logs.length)
  if (last) m['Last session'] = last
  if (p.focus?.length) m.Focus = p.focus.map((f) => f.label).join(', ')
  if (su) m.Onboarding = `v${su.v}`
  return Object.fromEntries(Object.entries(m)
    .filter(([k, v]) => k.length >= 1 && k.length <= 64 && v !== '')
    .map(([k, v]) => [k, v.slice(0, 512)])
    .slice(0, 20))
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
