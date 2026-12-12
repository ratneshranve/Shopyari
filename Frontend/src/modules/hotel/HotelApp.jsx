import { lazy, Suspense, useEffect } from "react"
import { Provider } from "react-redux"
import { useLocation, useNavigationType } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { store } from "@hotelapp/app/store.js"
import { syncAuthArea } from "@hotelapp/core/auth/auth.store.js"
import RealtimeBridge from "@hotelapp/core/realtime/RealtimeBridge.jsx"
import ConfirmHost from "@hotelapp/shared/components/ConfirmHost.jsx"
import FloatingServiceSwitcher from "@/modules/common/components/FloatingServiceSwitcher"
import { watchKeyboard } from "@hotelapp/shared/utils/keyboardState.js"
import { markInApp } from "@hotelapp/shared/utils/inApp.js"
import "./hotel.css"

/**
 * Zomzo Hotel (ported from OviStays) inside Shopyari. Three areas, each mounted by app/routes.jsx:
 *   /hotel/*          guests (Shopyari customer sign-in)
 *   /hotel-partner/*  hotel owners (their own OTP sign-in, via the partner apps screen)
 * The admin pages are part of Shopyari's admin (HotelAdminSection.jsx, mounted by the admin router at /admin/hotel).
 * Everything renders inside .zomzo-hotel so the hotel look (hotel.css) never leaks into the rest of Shopyari.
 */
const AREAS = {
  user: lazy(() => import("@hotelapp/modules/user/routes.jsx")),
  hotel: lazy(() => import("@hotelapp/modules/hotel/routes.jsx")),
}

const FONTS_ID = "zomzo-hotel-fonts"
const loadFonts = () => {
  if (typeof document === "undefined" || document.getElementById(FONTS_ID)) return
  const link = document.createElement("link")
  link.id = FONTS_ID
  link.rel = "stylesheet"
  link.href = "https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&family=Playfair+Display:wght@600;700&display=swap"
  document.head.appendChild(link)
}

if (typeof window !== "undefined") markInApp()

const Loading = () => (
  <div className="flex min-h-[60vh] items-center justify-center">
    <Loader2 className="h-7 w-7 animate-spin text-[#003B97]" />
  </div>
)

export default function HotelApp({ area = "user" }) {
  const { pathname } = useLocation()
  const navType = useNavigationType()
  const Area = AREAS[area] || AREAS.user

  // Each area keeps its own sign-in
  useEffect(() => { syncAuthArea(pathname) }, [pathname])
  useEffect(() => watchKeyboard(), [])
  useEffect(() => { loadFonts() }, [])
  // Every page opens from the top (going Back keeps the place the browser remembers)
  useEffect(() => { if (navType !== "POP") window.scrollTo({ top: 0, left: 0, behavior: "instant" }) }, [pathname, navType])

  return (
    <Provider store={store}>
      <div className="zomzo-hotel">
        <div className="app-content-protected">
          <RealtimeBridge />
          <Suspense fallback={<Loading />}>
            <Area />
          </Suspense>
        </div>
        <ConfirmHost />
      </div>
      {/* Same module switcher as the other customer modules; it shows only on the /hotel home page.
          Kept outside .zomzo-hotel so the hotel styles do not change it. */}
      {area === "user" && <FloatingServiceSwitcher />}
    </Provider>
  )
}
