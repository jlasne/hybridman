import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/wdth.css' // one file: weight 100 to 900, width 62% to 125% (v1.7 condensed titles)
import '@fontsource/hanken-grotesk/400.css'
import '@fontsource/hanken-grotesk/700.css'
import '@fontsource/instrument-serif/400-italic.css'
import './styles.css'
import App from './App'
import { initBackButton } from './back'
import { hasSuperwallKey, initBilling } from './superwall'
import { initAnalytics, trackAppOpens } from './analytics'

// Android Back closes the top layer, then goes to Today, then leaves. Web: Escape closes the top layer.
initBackButton()
// Analytics (docs/analytics.md): with VITE_POSTHOG_KEY in the build and sharing on, PostHog loads in the background;
// screen views sent before it is ready wait in a short queue. No key: nothing loads.
void initAnalytics()
trackAppOpens()
const render = () => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
// Billing (docs/paywall.md "Superwall setup"): with this platform's Superwall key in the build, configure it before the
// first render, so the launch's access check asks the store; the first screen never waits more than 1.5 s for it.
// No key (and the web): the first render happens at once, as before.
if (hasSuperwallKey()) Promise.race([initBilling(), new Promise((r) => setTimeout(r, 1500))]).finally(render)
else render()
