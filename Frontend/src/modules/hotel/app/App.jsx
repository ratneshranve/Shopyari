import { Suspense, useEffect } from 'react'
import { Routes, Route, useLocation, useNavigationType } from 'react-router-dom'
import { syncAuthArea } from '@hotelapp/core/auth/auth.store.js'
import { moduleRoutes } from './routes.jsx'
import { useBranding } from '@hotelapp/core/settings/branding.store.js'
import { applyBranding } from '@hotelapp/shared/utils/branding.js'
import RealtimeBridge from '@hotelapp/core/realtime/RealtimeBridge.jsx'
import PushBridge from '@hotelapp/core/push/PushBridge.jsx'
import { watchKeyboard } from '@hotelapp/shared/utils/keyboardState.js'

export default function App() {
  const { pathname } = useLocation()
  // Each area (admin, host, guest) keeps its own sign-in
  useEffect(() => { syncAuthArea(pathname) }, [pathname])

  // Bottom bars hide while the keyboard is open and come back when it closes
  useEffect(() => watchKeyboard(), [])

  // Every page opens from the top (going Back keeps the place the browser remembers)
  const navType = useNavigationType()
  useEffect(() => { if (navType !== 'POP') window.scrollTo({ top: 0, left: 0, behavior: 'instant' }) }, [pathname, navType])

  // Show the cached title/favicon straight away, then refresh from the server
  useEffect(() => {
    applyBranding(useBranding.getState().settings)
    useBranding.getState().load()
  }, [])

  return (
    <div className="app-content-protected">
      <RealtimeBridge />
      <PushBridge />
      <Suspense fallback={null}>
      <Routes>
        {moduleRoutes.map((r) => (
          <Route key={r.path} path={r.path} element={r.element} />
        ))}
      </Routes>
      </Suspense>
    </div>
  )
}
