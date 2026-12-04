import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/archivo/600.css'
import '@fontsource/archivo/900.css'
import '@fontsource/hanken-grotesk/400.css'
import '@fontsource/hanken-grotesk/700.css'
import '@fontsource/instrument-serif/400-italic.css'
import './styles.css'
import App from './App'
import { initBackButton } from './back'

// Android Back closes the top layer, then goes to Today, then leaves. Web: Escape closes the top layer.
initBackButton()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
