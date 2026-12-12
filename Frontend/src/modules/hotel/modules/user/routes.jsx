import { Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom'
import { ShopyariLogin } from '@hotelapp/ShopyariLogin.jsx'
import { Home } from './pages/Home/index.js'
import VillaDetails from './pages/VillaDetails/VillaDetails.jsx'
import BookingFlow from './pages/Booking/BookingFlow.jsx'
import BookingDetail from './pages/Booking/BookingDetail.jsx'
import { useEffect } from 'react'

// The shared link is /share/villas/:id (the server answers it with a preview for WhatsApp). If it ever reaches the web app
// instead, send the visitor to the villa so a shared link never breaks.
function ShareRedirect() {
  const { id } = useParams()
  return <Navigate to={`/hotel/villas/${id}`} replace />
}
import { useAuthStore } from '@hotelapp/core/auth/auth.store.js'
import { useChatAlerts } from '@hotelapp/core/realtime/useChatAlerts.js'
import { hasSeenWelcome, setPostLoginPath } from '@hotelapp/core/auth/welcome.js'
import { useWishlist } from '@hotelapp/core/wishlist/wishlist.store.js'
import Wishlist from './pages/Wishlist/Wishlist.jsx'
import Profile from './pages/Profile/Profile.jsx'
import PersonalInfo from './pages/Profile/PersonalInfo.jsx'
import SavedGuests from './pages/Profile/SavedGuests.jsx'
import AccountSettings from './pages/Profile/AccountSettings.jsx'
import ContentPage from './pages/Content/ContentPage.jsx'
import VillaSearch from './pages/Search/VillaSearch.jsx'
import Nearby from './pages/Nearby/Nearby.jsx'
import Destinations from './pages/Discover/Destinations.jsx'
import Offers from './pages/Discover/Offers.jsx'
import Notifications from './pages/Discover/Notifications.jsx'
import Messages from './pages/Messages/Messages.jsx'
import Chat, { StartChat } from './pages/Messages/Chat.jsx'
import Support from './pages/Discover/Support.jsx'
import Bookings from './pages/Discover/Bookings.jsx'
import NotFound from './pages/Discover/NotFound.jsx'
import MyReviews from './pages/Profile/MyReviews.jsx'
import BillingId from './pages/Profile/BillingId.jsx'
import Wallet from './pages/Profile/Wallet.jsx'
import ReferEarn from './pages/Profile/ReferEarn.jsx'
import Preferences from './pages/Profile/Preferences.jsx'
import Security from './pages/Profile/Security.jsx'

// Login, signup and welcome are for guests who are not signed in. Someone who already is goes straight to the home page, so
// pressing Back after logging in never shows the login page again. (The OTP page decides its own way out, so it is not guarded.)
export function GuestOnly({ children }) {
  const signedIn = useAuthStore((s) => Boolean(s.token) && s.role === 'user')
  if (signedIn) return <Navigate to="/hotel" replace />
  return children
}

// Signing in happens in Shopyari (one account for every module)
function AuthRedirect({ to }) {
  return <ShopyariLogin to={to} />
}

// Keeps the saved-villa list in step with the sign-in state
function useWishlistSync() {
  const signedIn = useAuthStore((s) => Boolean(s.token) && s.role === 'user')
  useEffect(() => {
    if (signedIn) useWishlist.getState().load()
    else useWishlist.getState().clear()
  }, [signedIn])
  return signedIn
}

// The first time a signed-out guest opens the app on a phone, the welcome page comes first (once per browser)
// Shopyari has its own first-run screens, so Zomzo Hotel opens straight on its home page
export function FirstOpen({ children }) {
  return children
}

// Browsing (home, search, villa details...) is open to everyone
function Public({ children }) {
  useWishlistSync()
  return children
}

// Booking and account pages need a signed-in guest; everyone else goes to the auth screens and
// comes back here after logging in
function RequireUser({ children }) {
  const signedIn = useWishlistSync()
  const { pathname, search } = useLocation()
  if (signedIn) return children
  setPostLoginPath(pathname + search)
  return <AuthRedirect to={pathname + search} />
}

export default function UserRoutes() {
  useChatAlerts(useAuthStore((s) => Boolean(s.token) && s.role === 'user'))
  return (
    <Routes>
      <Route index element={<FirstOpen><Public><Home /></Public></FirstOpen>} />
      <Route path="villas" element={<Public><VillaSearch /></Public>} />
      <Route path="nearby" element={<Public><Nearby /></Public>} />
      <Route path="destinations" element={<Public><Destinations /></Public>} />
      <Route path="offers" element={<Public><Offers /></Public>} />
      <Route path="notifications" element={<RequireUser><Notifications /></RequireUser>} />
      <Route path="messages" element={<RequireUser><Messages /></RequireUser>} />
      <Route path="messages/:id" element={<RequireUser><Chat /></RequireUser>} />
      <Route path="villas/:id/chat" element={<RequireUser><StartChat /></RequireUser>} />
      <Route path="support" element={<RequireUser><Support /></RequireUser>} />
      <Route path="bookings" element={<RequireUser><Bookings /></RequireUser>} />
      <Route path="bookings/:id" element={<RequireUser><BookingDetail /></RequireUser>} />
      <Route path="villas/:id" element={<Public><VillaDetails /></Public>} />
      <Route path="share/villas/:id" element={<ShareRedirect />} />
      <Route path="wishlist" element={<RequireUser><Wishlist /></RequireUser>} />
      <Route path="profile" element={<RequireUser><Profile /></RequireUser>} />
      <Route path="profile/personal" element={<RequireUser><PersonalInfo /></RequireUser>} />
      <Route path="profile/guests" element={<RequireUser><SavedGuests /></RequireUser>} />
      <Route path="profile/settings" element={<RequireUser><AccountSettings /></RequireUser>} />
      <Route path="profile/reviews" element={<RequireUser><MyReviews /></RequireUser>} />
      <Route path="profile/billing" element={<RequireUser><BillingId /></RequireUser>} />
      <Route path="wallet" element={<RequireUser><Wallet /></RequireUser>} />
      <Route path="refer" element={<RequireUser><ReferEarn /></RequireUser>} />
      <Route path="profile/notifications" element={<RequireUser><Preferences /></RequireUser>} />
      <Route path="profile/security" element={<RequireUser><Security /></RequireUser>} />
      <Route path="pages/:key" element={<Public><ContentPage /></Public>} />
      <Route path="privacy" element={<Public><ContentPage pageKey="privacy" /></Public>} />
      <Route path="privacy-policy" element={<Public><ContentPage pageKey="privacy" /></Public>} />
      <Route path="terms" element={<Public><ContentPage pageKey="terms" /></Public>} />
      <Route path="villas/:id/book" element={<RequireUser><BookingFlow /></RequireUser>} />

      {/* User Auth Routes */}
      <Route path="auth" element={<ShopyariLogin />} />
      <Route path="auth/welcome" element={<ShopyariLogin />} />
      <Route path="auth/login" element={<ShopyariLogin />} />
      <Route path="auth/signup" element={<ShopyariLogin />} />
      <Route path="auth/verify-otp" element={<ShopyariLogin />} />

      {/* Shorthand direct routes */}
      <Route path="welcome" element={<ShopyariLogin />} />
      <Route path="login" element={<ShopyariLogin />} />
      <Route path="signup" element={<ShopyariLogin />} />
      <Route path="verify-otp" element={<ShopyariLogin />} />

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
