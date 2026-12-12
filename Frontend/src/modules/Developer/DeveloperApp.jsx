import { lazy, Suspense, useEffect } from "react"
import { Navigate, Outlet, Route, Routes } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { useSignedIn } from "./api"
import DeveloperLayout from "./components/DeveloperLayout"
import Accounts from "./pages/Accounts"
import Dashboard from "./pages/Dashboard"
import Keys from "./pages/Keys"
import Login from "./pages/Login"
import "./developer.css"

// The settings pages that moved out of the admin panel's Global Settings.
const GlobalApplicationSettings = lazy(() => import("@/modules/common/admin/pages/GlobalApplicationSettings"))
const AppThemeSettings = lazy(() => import("@/modules/common/admin/pages/AppThemeSettings"))
const VehicleConfiguration = lazy(() => import("@/modules/common/admin/pages/VehicleConfiguration"))
const ModuleVehicleMapping = lazy(() => import("@/modules/common/admin/pages/ModuleVehicleMapping"))
const DeveloperToggles = lazy(() => import("@/modules/common/admin/pages/DeveloperToggles"))
const ModuleManagement = lazy(() => import("@/modules/common/admin/pages/ModuleManagement"))

const Loading = () => (
  <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-neutral-500">
    <Loader2 className="h-4 w-4 animate-spin" /> Loading
  </div>
)

const page = (element) => <Suspense fallback={<Loading />}>{element}</Suspense>

/**
 * The developer panel at /developer. Its own sign-in, layout and session; nothing in the admin panel links to it.
 * The server is the gate (core/developer): these route guards only decide which screen to draw.
 */
export default function DeveloperApp() {
  const signedIn = useSignedIn()

  useEffect(() => {
    const before = document.title
    document.title = "Developer Panel"
    document.documentElement.classList.add("developer-compact")
    return () => {
      document.title = before
      document.documentElement.classList.remove("developer-compact")
    }
  }, [])

  return (
    <Routes>
      <Route path="login" element={signedIn ? <Navigate to="/developer" replace /> : <Login />} />
      <Route element={signedIn ? <Outlet /> : <Navigate to="/developer/login" replace />}>
        <Route element={<DeveloperLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="logo" element={page(<GlobalApplicationSettings logoOnly />)} />
          <Route path="app-settings" element={page(<GlobalApplicationSettings />)} />
          <Route path="app-theme" element={page(<AppThemeSettings />)} />
          <Route path="vehicle-configuration" element={page(<VehicleConfiguration />)} />
          <Route path="module-vehicle-mapping" element={page(<ModuleVehicleMapping />)} />
          <Route path="toggles" element={page(<DeveloperToggles />)} />
          <Route path="modules" element={page(<ModuleManagement developer />)} />
          <Route path="keys" element={<Keys />} />
          <Route path="accounts" element={<Accounts />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/developer" replace />} />
    </Routes>
  )
}
