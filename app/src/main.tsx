import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/wdth.css' // one file: weight 100 to 900, width 62% to 125% (v1.7 condensed titles)
import '@fontsource/hanken-grotesk/400.css'
import '@fontsource/hanken-grotesk/700.css'
import '@fontsource/instrument-serif/400-italic.css'
import './styles.css'
import App from './App'
import { initBackButton } from './back'

// Android Back closes the top layer, then goes to Today, then leaves. Web: Escape closes the top layer.
initBackButton()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
