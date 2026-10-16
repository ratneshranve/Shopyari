import { useState, useEffect, useCallback } from "react"
import { Outlet, useNavigate } from "react-router-dom"
import {
  LayoutDashboard, ShoppingBag, ClipboardList, CalendarCheck,
  UtensilsCrossed, Package, Tag, Store, Clock, MapPin,
  Wallet, BarChart2, ArrowDownToLine, FileDown,
  Star, ChefHat, MessageSquare, User, Landmark, LifeBuoy,
} from "lucide-react"
import { restaurantAPI } from "@food/api"
import { loadBusinessSettings, getAppLogo, getAppFavicon, getCompanyName } from "@common/utils/businessSettings"
import { clearModuleAuth } from "@food/utils/auth"
import useNotificationInbox from "@food/hooks/useNotificationInbox"
import PartnerShell from "@/shared/layout/PartnerShell"
import { RestaurantLayoutContext } from "./RestaurantLayoutContext"
import { RestaurantRealtimeProvider } from "@food/context/RestaurantRealtimeContext"

const BASE = "/food/restaurant"

/* ─── Navigation structure ─────────────────────────────────────── */
const NAV_GROUPS = [
  {
    label: "Operations",
    items: [
      { label: "Dashboard",      icon: LayoutDashboard, path: BASE, end: true },
      { label: "Live Orders",    icon: ShoppingBag,     path: `${BASE}/live-orders`,  badge: true },
      { label: "All Orders",     icon: ClipboardList,   path: `${BASE}/orders/all` },
      { label: "Reservations",   icon: CalendarCheck,   path: `${BASE}/reservations` },
    ],
  },
  {
    label: "Menu & Catalog",
    items: [
      { label: "Menu Categories", icon: UtensilsCrossed, path: `${BASE}/menu-categories` },
      { label: "Inventory",        icon: Package,         path: `${BASE}/inventory` },
      { label: "Coupons",          icon: Tag,             path: `${BASE}/create-coupons` },
    ],
  },
  {
    label: "Outlet",
    items: [
      { label: "Outlet Info",        icon: Store,    path: `${BASE}/outlet-info` },
      { label: "Outlet Operations",  icon: Clock,    path: `${BASE}/outlet-operations` },
      { label: "Zone Setup",         icon: MapPin,   path: `${BASE}/zone-setup` },
    ],
  },
  {
    label: "Finance",
    items: [
      { label: "Hub Finance",          icon: Wallet,          path: `${BASE}/hub-finance` },
      { label: "Finance Details",      icon: BarChart2,       path: `${BASE}/finance-details` },
      { label: "Withdrawal History",   icon: ArrowDownToLine, path: `${BASE}/withdrawal-history` },
      { label: "Download Report",      icon: FileDown,        path: `${BASE}/download-report` },
      { label: "Bank Details",         icon: Landmark,        path: `${BASE}/update-bank-details` },
    ],
  },
  {
    label: "Feedback",
    items: [
      { label: "Ratings & Reviews", icon: Star,          path: `${BASE}/ratings-reviews` },
      { label: "Dish Ratings",       icon: ChefHat,       path: `${BASE}/dish-ratings` },
      { label: "Customer Feedback",  icon: MessageSquare, path: `${BASE}/feedback` },
    ],
  },
  {
    label: "Account",
    items: [
      { label: "Account",  icon: User,     path: `${BASE}/account` },
      { label: "Support",  icon: LifeBuoy, path: `${BASE}/help-centre/support` },
    ],
  },
]

/* Bottom nav tabs (mobile); the shell adds "More", which opens the full sidebar. */
const BOTTOM_TABS = [
  { label: "Home",    icon: LayoutDashboard, path: BASE, end: true },
  { label: "Orders",  icon: ShoppingBag,     path: `${BASE}/live-orders`, badge: true },
  { label: "Menu",    icon: UtensilsCrossed, path: `${BASE}/menu-categories` },
  { label: "Finance", icon: Wallet,          path: `${BASE}/hub-finance` },
]

/* ─── Main layout ──────────────────────────────────────────────── */
export default function RestaurantLayout() {
  const navigate = useNavigate()

  const [restaurantData, setRestaurantData] = useState(null)
  const [logoUrl, setLogoUrl]             = useState(() => getAppLogo("restaurant"))
  const [faviconUrl, setFaviconUrl]       = useState(() => getAppFavicon("restaurant"))
  const [companyName, setCompanyName]     = useState(() => getCompanyName())
  const [pendingOrders, setPendingOrders] = useState(0)
  const [status, setStatus]               = useState("Offline")

  const { unreadCount } = useNotificationInbox("restaurant", { limit: 20, pollMs: 5 * 60 * 1000 })

  /* Pending onboarding sessions must stay on the waiting page until approved. */
  useEffect(() => {
    try {
      const raw = localStorage.getItem("restaurant_user")
      const user = raw ? JSON.parse(raw) : null
      if (String(user?.status || "").toLowerCase() === "pending") {
        navigate("/food/restaurant/pending-verification", { replace: true })
      }
    } catch {
      // ignore
    }
  }, [navigate])

  /* Business settings */
  useEffect(() => {
    const load = async () => {
      try {
        await loadBusinessSettings()
        const logo = getAppLogo("restaurant")
        if (logo) setLogoUrl(logo)
        const favicon = getAppFavicon("restaurant")
        if (favicon) setFaviconUrl(favicon)
        const name = getCompanyName()
        if (name) setCompanyName(name)
      } catch {}
    }
    load()
    const handler = () => load()
    window.addEventListener("businessSettingsUpdated", handler)
    return () => window.removeEventListener("businessSettingsUpdated", handler)
  }, [])

  /* Restaurant data */
  useEffect(() => {
    const fetch = async () => {
      try {
        const res = await restaurantAPI.getCurrentRestaurant()
        const data =
          res?.data?.data?.restaurant ||
          res?.data?.restaurant ||
          res?.data?.data?.user ||
          res?.data?.user ||
          res?.data?.data
        if (data) {
          setRestaurantData(data)
          if (data.isAcceptingOrders !== undefined) {
            const isOnline = Boolean(data.isAcceptingOrders)
            setStatus(isOnline ? "Online" : "Offline")
            try {
              localStorage.setItem("restaurant_online_status", JSON.stringify(isOnline))
              window.dispatchEvent(new CustomEvent("restaurantStatusChanged", { detail: { isOnline } }))
            } catch {}
          }
        }
      } catch {}
    }
    fetch()
  }, [])

  /* Online/offline status */
  useEffect(() => {
    const update = () => {
      try {
        const saved = localStorage.getItem("restaurant_online_status")
        setStatus(saved !== null ? (JSON.parse(saved) ? "Online" : "Offline") : "Offline")
      } catch {
        setStatus("Offline")
      }
    }
    update()
    const handler = (e) => setStatus(e.detail?.isOnline ? "Online" : "Offline")
    window.addEventListener("restaurantStatusChanged", handler)
    return () => window.removeEventListener("restaurantStatusChanged", handler)
  }, [])

  /* Pending orders count (for badge) */
  useEffect(() => {
    const load = async () => {
      try {
        const res = await restaurantAPI.getOrders({ status: "pending,confirmed,preparing", limit: 1 })
        const meta = res?.data?.data?.meta || res?.data?.meta
        if (meta?.total !== undefined) setPendingOrders(meta.total)
      } catch {}
    }
    load()
    const id = setInterval(load, 60_000)
    const onRefresh = () => load()
    window.addEventListener("restaurantOrdersRefresh", onRefresh)
    return () => {
      clearInterval(id)
      window.removeEventListener("restaurantOrdersRefresh", onRefresh)
    }
  }, [])

  const handleLogout = useCallback(() => {
    clearModuleAuth("restaurant")
    window.dispatchEvent(new Event("restaurantAuthChanged"))
    navigate("/food/restaurant/login", { replace: true })
  }, [navigate])

  const restaurantName = restaurantData?.name || "My Restaurant"

  const statusPill = (
    <button
      onClick={() => navigate(`${BASE}/status`)}
      className={`flex items-center gap-1.5 h-11 px-3 rounded-full border text-xs font-semibold transition-colors flex-shrink-0 ${
        status === "Online"
          ? "bg-green-50 text-green-700 border-green-200 hover:bg-green-100"
          : "bg-white text-[#5C5247] border-[#EDE8E0] hover:bg-[#FFF3EB]"
      }`}
    >
      <span className={`w-2 h-2 rounded-full ${status === "Online" ? "bg-green-500" : "bg-gray-400"}`} />
      <span className="hidden sm:inline">{status === "Online" ? "Accepting orders" : "Offline"}</span>
    </button>
  )

  return (
    <RestaurantLayoutContext.Provider value={true}>
      <RestaurantRealtimeProvider restaurantName={restaurantName}>
        <PartnerShell
          panelLabel="Restaurant Panel"
          logoUrl={logoUrl}
          faviconUrl={faviconUrl}
          brandName={companyName || restaurantName}
          navGroups={NAV_GROUPS}
          badgeCount={pendingOrders}
          bottomTabs={BOTTOM_TABS}
          userName={restaurantName}
          userSubtitle={restaurantData?.location?.city}
          userImage={restaurantData?.profileImage?.url}
          profilePath={`${BASE}/profile`}
          notificationsPath={`${BASE}/notifications`}
          unreadCount={unreadCount}
          headerExtra={statusPill}
          onLogout={handleLogout}
          storageKey="restaurant_sidebar_state"
        >
          <Outlet />
        </PartnerShell>
      </RestaurantRealtimeProvider>
    </RestaurantLayoutContext.Provider>
  )
}
