import { Why } from './kit'
import type { CoachNote, NoteKind } from '../engine/types'

const LOOK: Record<NoteKind, { icon: 'moon' | 'spark' | 'warn' | 'heart' | 'calendar' | 'run' | 'bolt' | 'trophy' | 'info'; tone?: 'lime' | 'warn' }> = {
  deload: { icon: 'moon', tone: 'lime' }, return: { icon: 'spark', tone: 'lime' }, pain: { icon: 'warn', tone: 'warn' },
  taper: { icon: 'trophy', tone: 'lime' }, race: { icon: 'trophy' }, cap: { icon: 'warn' }, hold: { icon: 'heart' },
  walk: { icon: 'run', tone: 'lime' }, travel: { icon: 'calendar' }, block: { icon: 'bolt' }, tune: { icon: 'bolt' }, focus: { icon: 'info' },
  mix: { icon: 'run' },
}

/** The engine's adjustments for a session, each with its reason. */
export function CoachNotes({ notes }: { notes?: CoachNote[] }) {
  if (!notes?.length) return null
  return <>{notes.map((n, i) => <Why key={i} tone={LOOK[n.k].tone} icon={LOOK[n.k].icon}>{n.text}</Why>)}</>
}
