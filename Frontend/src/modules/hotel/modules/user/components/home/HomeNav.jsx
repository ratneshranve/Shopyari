import { Link, NavLink, useNavigate } from 'react-router-dom'
import { Bell, Compass, Briefcase, Heart, MapPinned, User, LogOut } from 'lucide-react'
import { useAuthStore } from '@hotelapp/core/auth/auth.store.js'
import { logoutUser } from '@hotelapp/core/auth/logout.js'
import { useBranding } from '@hotelapp/core/settings/branding.store.js'
import { assetUrl } from '@hotelapp/services/api/config.js'
import { useUnreadCount } from '../../hooks/useUnreadCount.js'
import { C } from './homeUi.jsx'

const DESKTOP_LINKS = [
  { label: 'Home', to: '/hotel' },
  { label: 'Villas', to: '/hotel/villas' },
  { label: 'Destinations', to: '/hotel/destinations' },
  { label: 'Offers', to: '/hotel/offers' },
  { label: 'Support', to: '/hotel/support' },
]

const TABS = [
  { label: 'Explore', to: '/hotel', icon: Compass },
  { label: 'Nearby', to: '/hotel/nearby', icon: MapPinned },
  { label: 'Bookings', to: '/hotel/bookings', icon: Briefcase },
  { label: 'Favourites', to: '/hotel/wishlist', icon: Heart },
  { label: 'Profile', to: '/hotel/profile', icon: User },
]

export function Logo({ light = false }) {
  // the logo the admin uploaded in Business Setup (User App Logo, or the main logo); it already carries the name, so it stands alone
  const branding = useBranding((st) => st.settings)
  const logoUrl = assetUrl(branding?.userLogo?.url || branding?.logo?.url)
  if (logoUrl) {
    return (
      <Link to="/hotel" className="flex items-center" aria-label={branding?.companyName || 'Zomzo Hotel'}>
        <img src={logoUrl} alt={branding?.companyName || 'Zomzo Hotel'} className="h-10 w-auto max-w-[11rem] object-contain rounded-lg" />
      </Link>
    )
  }
  return (
    <Link to="/hotel" className="flex items-center gap-2">
      <span className="w-9 h-9 rounded-xl text-white font-bold flex items-center justify-center text-lg" style={{ background: C.primary }}>O</span>
      <span className="font-serif-display text-xl font-bold" style={{ color: light ? '#fff' : C.ink }}>
        Ovi<span style={{ color: C.primaryDark }}>Stays</span>
      </span>
    </Link>
  )
}

// Top bar for tablet / desktop
export function HomeNavbar() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const unread = useUnreadCount()
  const initial = (user?.name || 'G').trim().charAt(0).toUpperCase()

  const logout = () => {
    logoutUser()
    navigate('/hotel/auth/login', { replace: true })
  }

  return (
    <header className="hidden md:block sticky top-0 z-40 backdrop-blur-md border-b" style={{ background: 'rgba(245,250,254,0.92)', borderColor: C.peach }}>
      <div className="max-w-[1360px] mx-auto px-6 lg:px-10 h-[72px] flex items-center justify-between gap-6">
        <Logo />
        <nav className="flex items-center gap-1 lg:gap-2">
          {DESKTOP_LINKS.map((l) => (
            <NavLink
              key={l.label}
              to={l.to}
              end={l.to === '/hotel'}
              className="px-3.5 py-2 rounded-full text-sm font-semibold transition-colors"
              style={({ isActive }) => ({ color: isActive ? C.primaryDark : C.muted, background: isActive ? C.peach : 'transparent' })}
            >
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <Link to="/hotel/notifications" aria-label="Notifications" className="relative w-10 h-10 rounded-full bg-white flex items-center justify-center shadow-sm hover:shadow" style={{ color: C.ink }}>
            <Bell className="w-5 h-5" />
            {unread > 0 && <span className="absolute top-2 right-2.5 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-white" />}
          </Link>
          <Link to="/hotel/profile" className="flex items-center gap-2 rounded-full bg-white pl-1.5 pr-4 py-1.5 shadow-sm hover:shadow">
            <span className="w-8 h-8 rounded-full text-white text-sm font-bold flex items-center justify-center" style={{ background: C.primary }}>{initial}</span>
            <span className="text-sm font-semibold max-w-[110px] truncate" style={{ color: C.ink }}>{user?.name || 'Guest'}</span>
          </Link>
          <button type="button" onClick={logout} aria-label="Log out" className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-white cursor-pointer" style={{ color: C.muted }}>
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>
    </header>
  )
}

// Fixed tab bar for phones
export function BottomNav() {
  return (
    <nav className="keyboard-hide safe-bottom md:hidden fixed bottom-0 inset-x-0 z-40 border-t bg-[#F5F8FF]/95 backdrop-blur-md" style={{ borderColor: C.peach }}>
      <ul className="grid grid-cols-5 max-w-md mx-auto">
        {TABS.map(({ label, to, icon: Icon }) => (
          <li key={label}>
            <NavLink to={to} end={to === '/hotel'} className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold" style={({ isActive }) => ({ color: isActive ? C.primaryDark : C.muted })}>
              <Icon className="w-5 h-5" />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
