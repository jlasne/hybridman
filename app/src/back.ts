// Android Back button and gesture. Every open layer (a sheet, a full-screen view, an onboarding step)
// adds its close action when it opens and removes it when it closes. Back runs the newest one.
// With nothing open, Back runs the root action set by the app shell: Today first, then out of the app.
// Rule: a parent layer and its child must not open in the same click. React runs child effects first,
// so the child would sit under its parent on the stack.
import { useEffect, useEffectEvent } from 'react'
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'

type Fn = () => void
const layers: { run: Fn }[] = []

/** Same as Android's own Back on the home screen: the app stays in memory, no cold start. */
export const leaveApp: Fn = () => {
  if (Capacitor.isNativePlatform()) App.minimizeApp().catch(() => {})
}
let root: Fn = leaveApp

/** What one press of Back does now: close the top layer, or run the root action. */
export function goBack(): void {
  const top = layers[layers.length - 1]
  if (top) top.run()
  else root()
}

/** While `active` is true, Back calls `onBack` before any layer opened earlier. */
export function useBack(active: boolean, onBack: Fn): void {
  const run = useEffectEvent(onBack)
  useEffect(() => {
    if (!active) return
    const layer = { run: () => run() }
    layers.push(layer)
    return () => {
      const i = layers.indexOf(layer)
      if (i >= 0) layers.splice(i, 1)
    }
  }, [active])
}

/** What Back does when no layer is open. Set once, by the app shell. */
export function useBackRoot(onRoot: Fn): void {
  const run = useEffectEvent(onRoot)
  useEffect(() => {
    const fn = () => run()
    root = fn
    return () => { if (root === fn) root = leaveApp }
  }, [])
}

let started = false
/** Call once at startup. Android: the system Back button and gesture. Web: Escape closes the top layer only. */
export function initBackButton(): void {
  if (started) return
  started = true
  if (Capacitor.getPlatform() === 'android') {
    App.addListener('backButton', () => goBack()).catch(() => {})
  } else {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && layers.length) { e.preventDefault(); goBack() }
    })
  }
}
