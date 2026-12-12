import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Heart, ShieldCheck, Star } from 'lucide-react'
import { useWishlist } from '@hotelapp/core/wishlist/wishlist.store.js'
import { useAuthStore } from '@hotelapp/core/auth/auth.store.js'
import { setPostLoginPath } from '@hotelapp/core/auth/welcome.js'

// Home page palette: same blue theme as the auth pages (shared/styles/auth.css)
export const C = {
  primary: '#003B97',
  primaryDark: '#003B97',
  cream: '#F5F8FF',
  peach: '#E5EEFF',
  ink: '#14213D',
  muted: '#64748B',
}

// The title and "See all" sit on one line; the small subtitle (if any) goes underneath
export function SectionHeader({ title, subtitle, to = '/hotel/villas', action = 'See all' }) {
  return (
    <div className="mb-4 lg:mb-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="app-heading">
          {title}
        </h2>
        {action && (
          <Link to={to} className="shrink-0 flex items-center gap-1 text-sm lg:text-[15px] font-semibold hover:opacity-80" style={{ color: C.primaryDark }}>
            {action} <ArrowRight className="w-4 h-4" />
          </Link>
        )}
      </div>
      {subtitle && <p className="text-xs lg:text-sm mt-0.5" style={{ color: C.muted }}>{subtitle}</p>}
    </div>
  )
}

// Horizontal swipe row on mobile, a grid from lg up
export function Rail({ children, cols = 'lg:grid-cols-4' }) {
  return (
    <div className={`-mx-4 px-4 lg:mx-0 lg:px-0 flex gap-2.5 lg:gap-4 overflow-x-auto snap-x snap-mandatory scroll-px-4 lg:scroll-px-0 pb-2 lg:pb-0 lg:grid ${cols} lg:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}>
      {children}
    </div>
  )
}

export function HeartButton({ id, className = '' }) {
  const on = useWishlist((s) => s.ids.includes(id))
  const toggleWish = useWishlist((s) => s.toggle)
  const navigate = useNavigate()
  const signedIn = useAuthStore((s) => Boolean(s.token))
  const toggle = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (!signedIn) {
      setPostLoginPath(window.location.pathname + window.location.search)
      navigate('/hotel/auth/login')
      return
    }
    toggleWish(id)
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={on ? 'Remove from favourites' : 'Add to favourites'}
      className={`w-8 h-8 rounded-full bg-white/25 backdrop-blur-sm flex items-center justify-center text-white hover:bg-white/40 transition-colors cursor-pointer ${className}`}
    >
      <Heart className="w-4 h-4" fill={on ? '#fff' : 'none'} />
    </button>
  )
}

export function Stars({ value = 5, size = 'w-3 h-3' }) {
  return (
    <span className="flex gap-0.5" aria-label={`${value} stars`}>
      {Array.from({ length: Math.round(value) }).map((_, i) => (
        <Star key={i} className={size} fill={C.primaryDark} stroke={C.primaryDark} />
      ))}
    </span>
  )
}

// "Verified": Zomzo Hotel checked the host's video, electricity bill and property paper
export function VerifiedBadge({ className = '', compact = false }) {
  return (
    <span title="Zomzo Hotel checked the host's video, electricity bill and property paper" className={`inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 font-semibold text-emerald-700 ${compact ? 'px-1.5 py-0.5 text-[9px] lg:text-[11px]' : 'px-2.5 py-1 text-[11px]'} ${className}`}>
      <ShieldCheck className={compact ? 'w-2.5 h-2.5 lg:w-3 lg:h-3' : 'w-3.5 h-3.5'} /> Verified
    </span>
  )
}
