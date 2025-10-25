import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { registerSW } from './utils/serviceWorker'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)

// Register service worker for PWA functionality
registerSW({
  onSuccess: registration => {
    console.log('SW registered successfully:', registration)
  },
  onUpdate: registration => {
    console.log('SW updated:', registration)
  },
  onOfflineReady: () => {
    console.log('App is ready to work offline')
  },
})
