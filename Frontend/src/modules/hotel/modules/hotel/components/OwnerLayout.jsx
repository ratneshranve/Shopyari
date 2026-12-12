import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, BellOff, Building2, RefreshCcw, Volume2, VolumeX, CalendarDays, CalendarCheck, ClipboardList, KeyRound, Landmark, LayoutDashboard, LogOut, Menu, MessageCircle, Star, UserCircle, X, Sparkles } from 'lucide-react'
import { useAuthStore } from '@hotelapp/core/auth/auth.store.js'
import { useBranding } from '@hotelapp/core/settings/branding.store.js'
import { assetUrl } from '@hotelapp/services/api/config.js'
import { logoutUser } from '@hotelapp/core/auth/logout.js'
import { confirmDialog } from '@hotelapp/shared/utils/confirm.js'
import { cn } from '@hotelapp/shared/utils/cn.js'
import { ownerAPI } from '../services/ownerAPI.js'
import { Pill } from './ui.jsx'
import { CALENDAR_EVENTS, useSocketEvent } from '@hotelapp/core/realtime/useSocketEvent.js'
import { useOwnerAlerts } from './useOwnerAlerts.js'
import { useChatAlerts } from '@hotelapp/core/realtime/useChatAlerts.js'

const NAV = [
  { to: '/hotel-partner', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/hotel-partner/villas', label: 'My Villas', icon: Building2 },
  { to: '/hotel-partner/calendar', label: 'Calendar & Pricing', icon: CalendarDays },
  { to: '/hotel-partner/calendar-sync', label: 'Calendar Sync', icon: RefreshCcw, badge: 'conflicts' },
  { to: '/hotel-partner/bookings', label: 'Bookings', icon: ClipboardList, badge: 'pending' },
  { to: '/hotel-partner/checkin', label: 'Check-in / Check-out', icon: KeyRound },
  { to: '/hotel-partner/add-ons', label: 'Add-on Orders', icon: Sparkles },
  { to: '/hotel-partner/wallet', label: 'Wallet & Earnings', icon: Landmark },
  { to: '/hotel-partner/reviews', label: 'Reviews', icon: Star },
  { to: '/hotel-partner/messages', label: 'Messages', icon: MessageCircle, badge: 'chats' },
  { to: '/hotel-partner/notifications', label: 'Notifications', icon: Bell, badge: 'unread' },
  { to: '/hotel-partner/profile', label: 'Profile', icon: UserCircle },
]

const OPEN_WHEN_UNVERIFIED = ['/hotel/profile', '/hotel/kyc', '/hotel/address', '/hotel/support', '/hotel/about', '/hotel/notifications']

// The phone's bottom bar: the four screens used all day, plus "More" for the rest
const BOTTOM = [
  { to: '/hotel-partner', label: 'Home', icon: LayoutDashboard, end: true },
  { to: '/hotel-partner/bookings', label: 'Bookings', icon: ClipboardList, badge: 'pending' },
  { to: '/hotel-partner/messages', label: 'Messages', icon: MessageCircle, badge: 'chats' },
  { to: '/hotel-partner/villas', label: 'Villas', icon: Building2 },
  { to: '/hotel-partner/profile', label: 'Profile', icon: UserCircle },
]
const BOTTOM_UNVERIFIED = [
  { to: '/hotel-partner/profile', label: 'Profile', icon: UserCircle },
  { to: '/hotel-partner/notifications', label: 'Alerts', icon: Bell, badge: 'unread' },
]

// The shell of the owner panel. Signed-out visitors are sent to the host sign-in page.
export default function OwnerLayout() {
  const { token, role, user, setUser } = useAuthStore()
  const location = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [counts, setCounts] = useState({ pending: 0, unread: 0, conflicts: 0, chats: 0 })
  const [kyc, setKyc] = useState(null) // null until the server has told us
  const signedIn = Boolean(token) && role === 'hotel'
  const businessName = user?.businessName?.trim() || 'Zomzo Hotel Host'
  // the logo the admin uploaded in Business Setup (Villa Panel Logo, or the main logo when that one is empty)
  const branding = useBranding((st) => st.settings)
  const logoUrl = assetUrl(branding?.hotelLogo?.url || branding?.logo?.url)

  useEffect(() => setOpen(false), [location.pathname])

  // New booking requests, payments and cancellations ring and pop up while the panel is open
  const onCounts = useCallback(({ unread, pending }) => setCounts((c) => ({ ...c, unread, pending })), [])
  const { sound, setSound } = useOwnerAlerts({ enabled: signedIn && kyc !== null, verified: kyc === 'Verified', navigate, onCounts })

  // The badges follow live events, so moving between pages only refreshes them when the last refresh is over a minute old
  // (before, every page change sent about eight requests and each one waited behind the others)
  const navStamp = useRef({ path: null, at: 0, key: 0 })
  if (navStamp.current.path !== location.pathname) {
    navStamp.current.path = location.pathname
    if (Date.now() - navStamp.current.at > 60000) { navStamp.current.at = Date.now(); navStamp.current.key += 1 }
  }
  const refreshKey = navStamp.current.key

  // Double bookings that still need a decision: the menu badge follows them live
  const loadConflicts = useCallback(() => { ownerAPI.calendarConflictCount().then((r) => setCounts((c) => ({ ...c, conflicts: r.count }))).catch(() => {}) }, [])
  useEffect(() => { if (signedIn && kyc === 'Verified') loadConflicts() }, [signedIn, kyc, refreshKey, loadConflicts])
  useSocketEvent(CALENDAR_EVENTS, () => { if (signedIn && kyc === 'Verified') loadConflicts() })

  useChatAlerts(signedIn && kyc === 'Verified') // a new guest message rings and pops up

  // Unread guest messages: the badge follows them live
  const loadChats = useCallback(() => { ownerAPI.chatUnread().then((r) => setCounts((c) => ({ ...c, chats: r.count }))).catch(() => {}) }, [])
  useEffect(() => { if (signedIn && kyc === 'Verified') loadChats() }, [signedIn, kyc, refreshKey, loadChats])
  useSocketEvent(['chat_message', 'chat_read', 'socket_reconnected'], () => { if (signedIn && kyc === 'Verified') loadChats() })

  // Badges refresh as the owner moves around
  useEffect(() => {
    if (!signedIn) return
    ownerAPI.me().then((me) => {
      setUser({ ...useAuthStore.getState().user, businessName: me.businessName || '' })
      setKyc(me.kycStatus)
      if (me.kycStatus !== 'Verified') return ownerAPI.unreadCount().then((n) => setCounts((c) => ({ ...c, pending: 0, unread: n.count })))
      return Promise.all([ownerAPI.bookings({ tab: 'pending', limit: 1 }), ownerAPI.unreadCount()]).then(([b, n]) => setCounts((c) => ({ ...c, pending: b.pendingRequests, unread: n.count })))
    }).catch(() => {})
  }, [signedIn, refreshKey])

  // While the admin has not approved the partner yet, keep asking for the status. The moment it changes, the panel follows:
  // approved opens the dashboard with every page, and a rejection sends the partner to fix the details.
  useEffect(() => {
    if (!signedIn || kyc === null || kyc === 'Verified') return undefined
    let alive = true
    const check = () => ownerAPI.me().then((me) => {
      if (!alive || me.kycStatus === kyc) return
      setKyc(me.kycStatus)
      if (me.kycStatus === 'Verified') navigate('/hotel-partner', { replace: true })
      else if (me.kycStatus === 'Rejected') navigate('/hotel-partner/kyc', { replace: true })
    }).catch(() => {})
    const timer = setInterval(check, 8000)
    const onShow = () => document.visibilityState === 'visible' && check()
    document.addEventListener('visibilitychange', onShow)
    return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', onShow) }
  }, [signedIn, kyc, navigate])

  if (!signedIn) return <Navigate to="/hotel-partner/login" replace state={{ from: location.pathname }} />
  if (kyc === null) return <div className="flex min-h-dvh items-center justify-center text-sm text-slate-500">Loading your account…</div>

  // Until an admin approves the documents, the owner only sees the profile (and notifications) with the review status
  const verified = kyc === 'Verified'
  if (!verified && !OPEN_WHEN_UNVERIFIED.includes(location.pathname.replace(/\/$/, ''))) return <Navigate to={kyc === 'Not Submitted' || kyc === 'Rejected' ? '/hotel-partner/kyc' : '/hotel-partner/profile'} replace />
  const nav = verified ? NAV : NAV.filter((n) => ['/hotel/profile', '/hotel/notifications'].includes(n.to))

  const signOut = async () => {
    if (!(await confirmDialog('Do you really want to log out?', { title: 'Log out', confirmText: 'Log out', tone: 'danger' }))) return
    await logoutUser()
    navigate('/hotel-partner/login', { replace: true })
  }

  const bottom = verified ? BOTTOM : BOTTOM_UNVERIFIED

  const sidebar = (
    <nav className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between px-5 py-5">
        <Link to="/hotel-partner" className="flex min-w-0 max-w-full items-center gap-2.5 text-lg font-bold text-sky-700">
          {logoUrl && <img src={logoUrl} alt="" className="h-9 w-auto max-w-[9rem] shrink-0 object-contain" />}
          <span className="truncate capitalize">{businessName}</span>
        </Link>
        <button type="button" className="lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X className="w-5 h-5" /></button>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {nav.map(({ to, label, icon: Icon, end, badge }) => (
          <li key={to}>
            <NavLink to={to} end={end} className={({ isActive }) => cn('flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium', isActive ? 'bg-sky-50 text-sky-700' : 'text-slate-600 hover:bg-slate-50')}>
              <Icon className="w-4 h-4" /> <span className="flex-1">{label}</span>
              {badge && counts[badge] > 0 && <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{counts[badge]}</span>}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="border-t border-slate-100 p-4">
        <p className="truncate text-sm font-semibold text-slate-800">{user?.name}</p>
        <p className="truncate text-xs text-slate-500">{user?.phone}</p>
        <button type="button" onClick={() => setSound(!sound)} className="mt-3 flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-sky-700 cursor-pointer">{sound ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />} Alert sound: {sound ? 'On' : 'Off'}</button>
        <button type="button" onClick={signOut} className="mt-3 flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-red-600 cursor-pointer"><LogOut className="w-4 h-4" /> Sign out</button>
      </div>
    </nav>
  )

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-slate-200 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 shadow-xl">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" className="cursor-pointer"><Menu className="w-6 h-6" /></button>
          {logoUrl && <img src={logoUrl} alt="" className="h-7 w-auto max-w-[7rem] shrink-0 object-contain" />}
          <span className="min-w-0 truncate font-bold text-sky-700 capitalize">{businessName}</span>
          <button type="button" onClick={() => setSound(!sound)} aria-label={sound ? 'Turn alert sound off' : 'Turn alert sound on'} className="ml-auto cursor-pointer text-slate-600">{sound ? <Volume2 className="w-5 h-5 text-sky-700" /> : <VolumeX className="w-5 h-5 text-slate-400" />}</button>
          <Link to="/hotel-partner/notifications" className="relative" aria-label="Notifications"><Bell className="w-5 h-5" />{counts.unread > 0 && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-500" />}</Link>
        </header>
        <main className="mx-auto w-full max-w-6xl p-4 pb-24 lg:p-8"><Outlet /></main>
        <nav aria-label="Main" className="keyboard-hide safe-bottom safe-bottom-host fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden">
          <ul className="mx-auto flex max-w-xl items-stretch">
            {bottom.map(({ to, label, icon: Icon, end, badge }) => (
              <li key={to} className="flex-1">
                <NavLink to={to} end={end} className={({ isActive }) => cn('relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium', isActive ? 'text-sky-700' : 'text-slate-500')}>
                  {({ isActive }) => (
                    <>
                      <span className={cn('relative rounded-full px-4 py-1', isActive && 'bg-sky-50')}>
                        <Icon className="h-5 w-5" />
                        {badge && counts[badge] > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-amber-500 px-1 text-center text-[10px] font-bold leading-4 text-white">{counts[badge]}</span>}
                      </span>
                      {label}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  )
}
