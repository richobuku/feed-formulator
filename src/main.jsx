import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.jsx'

// Auto-reload when a new version of the app is deployed
registerSW({
  onNeedRefresh() {
    if (confirm('A new version of Harvest Nutritious Feeds is available. Reload now?')) {
      window.location.reload()
    }
  },
  onOfflineReady() {
    console.log('HNF: app ready to work offline')
  },
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
