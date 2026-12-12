import { useState, useEffect, useCallback, useRef } from "react"
import { Outlet, useLocation, useNavigate } from "react-router-dom"
import { toast } from "sonner"
import AdminSidebar from "./AdminSidebar"
import AdminNavbar from "./AdminNavbar"
import { adminAPI } from "../services/adminAPI"
import { useAuthStore } from "@hotelapp/core/auth/auth.store.js"
import { useSocketEvent } from "@hotelapp/core/realtime/useSocketEvent.js"
import { playChime } from "@hotelapp/modules/hotel/components/useOwnerAlerts.js"

// These numbers count what is still waiting, so opening the page does not clear them
const STAYS = ["/admin/hotels/approvals"]

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const navigate = useNavigate()
  // The numbers on the sidebar (requests, villas and KYC to check, tickets, withdrawals). They follow every change, and a reconnect.
  const [badges, setBadges] = useState({})
  // The page the admin is on, so its number is cleared as soon as it is opened (and stays clear while they are looking at it)
  const location = useLocation()
  const here = useRef("")
  here.current = location.pathname.replace(/[/]+$/, "")
  const clearIfOpen = useCallback((counts) => {
    const open = Object.keys(counts).find((p) => counts[p] > 0 && here.current === p && !STAYS.includes(p))
    if (!open) return counts
    adminAPI.badgeSeen(open).catch(() => {})
    return { ...counts, [open]: 0 }
  }, [])
  const loadBadges = useCallback(() => { adminAPI.badges().then((c) => setBadges(clearIfOpen(c))).catch(() => {}) }, [clearIfOpen])
  // opening a page with a number on it clears that number
  useEffect(() => { setBadges((cur) => clearIfOpen(cur)) }, [location.pathname, clearIfOpen])
  useEffect(() => { loadBadges() }, [loadBadges])
  useSocketEvent(["admin_refresh", "socket_reconnected"], loadBadges)
  // something new for the admin (a booking, a villa to approve, KYC, a ticket, a withdrawal): a chime and a pop-up, wherever the admin is
  useSocketEvent("admin_alert", (p) => {
    playChime()
    toast(p?.title || "New update", { description: p?.message, duration: 10000, action: p?.link ? { label: "Open", onClick: () => navigate(p.link) } : undefined })
    loadBadges()
  })

  // Keep the signed-in admin's role/permissions in sync with the server (on load and when the tab regains focus)
  useEffect(() => {
    const sync = () =>
      adminAPI.me().then((me) => {
        const cur = useAuthStore.getState().user
        if (me && JSON.stringify(me.permissions) !== JSON.stringify(cur?.permissions)) {
          useAuthStore.getState().setUser({ ...cur, ...me })
        }
      }).catch(() => {})
    sync()
    window.addEventListener("focus", sync)
    return () => window.removeEventListener("focus", sync)
  }, [])

  // Smaller admin type: turns on the "admin-compact" text scale (see shared/styles/global.css)
  useEffect(() => {
    document.documentElement.classList.add("admin-compact")
    return () => document.documentElement.classList.remove("admin-compact")
  }, [])

  return (
    <div className="h-[100dvh] bg-neutral-200 flex overflow-hidden">
      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-gray-900/50 z-[60] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <AdminSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onCollapseChange={setIsSidebarCollapsed}
        badges={badges}
      />

      <div
        className={`flex-1 flex min-h-0 flex-col transition-all duration-300 ease-in-out min-w-0 ${
          isSidebarCollapsed ? "lg:ml-20" : "lg:ml-80"
        }`}
      >
        <AdminNavbar onMenuClick={() => setSidebarOpen(!sidebarOpen)} />

        <main className="flex-1 min-h-0 w-full max-w-full overflow-x-hidden overflow-y-auto bg-neutral-100">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
