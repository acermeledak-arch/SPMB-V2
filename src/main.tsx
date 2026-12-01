import React, { useState } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import AppRoutes from '@/router'
import SystemProvider from '@/providers/SystemProvider'
import SplashScreen from '@/components/SplashScreen'
import '@/index.css'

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
