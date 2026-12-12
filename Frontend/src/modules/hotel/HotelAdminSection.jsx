import { useEffect } from "react"
import { Provider } from "react-redux"
import { useLocation, useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { store } from "@hotelapp/app/store.js"
import { syncAuthArea } from "@hotelapp/core/auth/auth.store.js"
import { useAdminAccess } from "@hotelapp/core/auth/adminAccess.store.js"
import { adminAPI } from "@hotelapp/modules/admin/services/adminAPI.js"
import RealtimeBridge from "@hotelapp/core/realtime/RealtimeBridge.jsx"
import { useSocketEvent } from "@hotelapp/core/realtime/useSocketEvent.js"
import { playChime } from "@hotelapp/modules/hotel/components/useOwnerAlerts.js"
import ConfirmHost from "@hotelapp/shared/components/ConfirmHost.jsx"
import HotelAdminPages from "@hotelapp/modules/admin/embeddedRoutes.jsx"
import "./hotel.css"

// A new booking, villa to approve, KYC, ticket or withdrawal: a chime and a pop-up while the admin is in the hotel section
function HotelAdminAlerts() {
  const navigate = useNavigate()
  useSocketEvent("admin_alert", (p) => {
    playChime()
    toast(p?.title || "New update", {
      description: p?.message,
      duration: 10000,
      action: p?.link ? { label: "Open", onClick: () => navigate(p.link) } : undefined,
    })
  })
  return null
}

/**
 * Zomzo Hotel inside Shopyari's admin: rendered in the shared AdminLayout like every other module, so switching
 * Food -> Hotel -> Quick only swaps the sidebar menu and the page. `.zomzo-hotel-admin` keeps the hotel page styles
 * scoped and uses the admin font.
 */
export default function HotelAdminSection() {
  const { pathname } = useLocation()
  useEffect(() => { syncAuthArea(pathname) }, [pathname])

  // What this admin may do in the hotel section (from their Shopyari role); refreshed when the tab regains focus
  useEffect(() => {
    const load = () => adminAPI.me().then((me) => useAdminAccess.getState().setMe(me || null)).catch(() => {})
    load()
    window.addEventListener("focus", load)
    return () => window.removeEventListener("focus", load)
  }, [])

  return (
    <Provider store={store}>
      <div className="zomzo-hotel zomzo-hotel-admin">
        <RealtimeBridge />
        <HotelAdminAlerts />
        <HotelAdminPages />
        <ConfirmHost />
      </div>
    </Provider>
  )
}
