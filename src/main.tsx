import React, { useState } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import AppRoutes from '@/router'
import SystemProvider from '@/providers/SystemProvider'
import SplashScreen from '@/components/SplashScreen'
import '@/index.css'

// Pastikan pengguna selalu mendapat versi aplikasi terbaru tanpa perlu hard refresh / hapus cache
function setupServiceWorkerAutoUpdate() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return

  let isReloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (isReloading) return
    const activeTag = document.activeElement?.tagName
    const isTypingInForm =
      window.location.pathname.startsWith('/daftar') &&
      (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT')
    if (isTypingInForm) return
    isReloading = true
    window.location.reload()
  })

  const checkForUpdate = () => {
    navigator.serviceWorker.getRegistration().then((reg) => {
      reg?.update().catch(() => {})
    }).catch(() => {})
  }

  window.addEventListener('load', checkForUpdate)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkForUpdate()
    }
  })
}

setupServiceWorkerAutoUpdate()

// Route yang langsung tampil tanpa animasi splash
const SPLASH_BYPASS = ['/display']

function SplashController({ children }: { children: React.ReactNode }) {
  const initialPath = useState(() => window.location.pathname)[0]
  const shouldSkip = SPLASH_BYPASS.some((p) => initialPath.startsWith(p))
  const [splashDone, setSplashDone] = useState(shouldSkip)

  if (!splashDone) {
    return <SplashScreen onFinish={() => setSplashDone(true)} />
  }

  return <>{children}</>
}

function App() {
  return (
    <BrowserRouter>
      <SystemProvider>
        <SplashController>
          <AppRoutes />
        </SplashController>
      </SystemProvider>
    </BrowserRouter>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
