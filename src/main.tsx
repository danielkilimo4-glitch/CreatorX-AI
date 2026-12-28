import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

declare const __SINGLE__: boolean
createRoot(document.getElementById('root')!).render(<App />)
if (!__SINGLE__ && import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(e => console.warn('Offline mode unavailable', e))
}
