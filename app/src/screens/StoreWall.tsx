// The paywall when Superwall is live (src/superwall.ts, docs/paywall.md "Superwall setup"): the same moments as
// screens/Paywall.tsx (sign-up at the end of the first run, app open), but the screen is Superwall's, shown natively
// over the app, so its campaign can run the price test. This component draws nothing: it logs the view like Paywall.tsx
// (AppState.paywall, once it has really shown), opens the placement, and hands back how it ended. The member is never blocked: nothing shown, an
// error or a close all continue to the next screen.
import { useEffect, useRef } from 'react'
import { haptic } from '../ui/kit'
import { useStore } from '../store'
import { iso, todayLocal } from '../engine/dates'
import { outcome } from '../engine/outcome'
import { PLACEMENT, paywallParams, userAttributes, wallLog } from '../engine/superwall'
import type { SuperwallProvider } from '../superwall'
import type { PaywallExit } from './Paywall'
import { track, useScreen } from '../analytics'

export default function StoreWall({ why, sw, onDone }: { why: 'signup' | 'open' | 'gate'; sw: SuperwallProvider; onDone: (how: PaywallExit) => void }) {
  useScreen('paywall')
  const { s, d } = useStore()
  const ran = useRef(false) // StrictMode mounts twice in dev: one placement per showing
  useEffect(() => {
    if (ran.current) return
    ran.current = true
    const today = iso(todayLocal())
    const o = s.profile ? outcome(s, today) : null
    if (!s.profile || !o) { onDone('skip'); return }
    void (async () => {
      await sw.setAttributes(userAttributes(s.profile))
      // The gate (her free session is used): the paywall's skip link reads "Not now" instead of "Try 1 session free"
      const r = await sw.present(PLACEMENT[why], { ...paywallParams(s.profile!, o, why !== 'gate') })
      // Superwall's paywall is native: it is counted once it has shown (anything but "nothing to show" or an error).
      // The arm is Superwall's (its experiment), not known here: docs/analytics.md "Open points".
      const placement = why
      // Logged only once it really showed: nothing to show or an error keeps the sign-up paywall owed (engine/superwall.ts wallLog)
      const log = wallLog(r, s.paywall, today)
      if (log) d({ t: 'set', patch: { paywall: log } })
      if (r !== 'skipped' && r !== 'error') track('paywall_viewed', { placement, via: 'superwall' })
      if (r === 'purchased') track('purchase_completed', { via: 'superwall' })
      if (r === 'restored') track('purchase_restored', { via: 'superwall' })
      if (r === 'declined') track('paywall_skipped', { placement, via: 'superwall' })
      if (r === 'purchased' || r === 'restored') { haptic.win(); onDone(r); return }
      onDone('skip')
    })()
  }, []) // eslint-disable-line
  return null
}
