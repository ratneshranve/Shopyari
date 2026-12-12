import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, ChevronLeft, Copy, Gift, Link2, Share2, Sparkles, UserPlus, Users, Wallet as WalletIcon } from 'lucide-react'
import { HomeNavbar, BottomNav } from '../../components/home/HomeNav.jsx'
import { toast } from 'sonner'
import api from '@hotelapp/services/api/axios.js'
import { formatPaise } from '@hotelapp/shared/utils/booking.js'
import { C } from '../../components/home/homeUi.jsx'
import { AccountShell, card, cardBorder, errorText, primaryBtn } from '../../components/account/AccountUi.jsx'

// Refer & earn: the guest shares their link (or code). As soon as a friend signs up with it (phone verified),
// both get money in their Zomzo Hotel wallet. Uses the same frame, type and colours as the other account pages.
export const referralLink = (code) => `${window.location.origin}/signup?ref=${encodeURIComponent(code)}`

const GOLD = '#F4B942' // --color-gold
const SECONDARY = '#1E5BBF' // --color-secondary
const BORDER = '#DCE5F3' // --color-border-brand
// The page below the hero is plain white
const PAGE_BG = '#FFFFFF'

const STEPS = [
  { icon: Share2, title: 'Share your link', text: 'Send your invite link or code to friends' },
  { icon: UserPlus, title: 'Friend signs up', text: 'They join Zomzo Hotel with your link' },
  { icon: Gift, title: 'You both earn', text: 'Wallet money as soon as they sign up' },
]

// Confetti pieces with fixed positions, so the page looks the same on every render
const CONFETTI = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i * 0.53) % 6,
  duration: 5 + ((i * 7) % 5),
  size: 5 + (i % 3) * 2,
  color: ['#6FA8FF', '#9DC1FF', SECONDARY, GOLD, '#C9DBFF'][i % 5],
  round: i % 3 === 0,
}))

const STYLES = `
@keyframes re-fall { 0% { transform: translateY(-20px) rotate(0deg); opacity: 0 } 10% { opacity: 1 } 100% { transform: translateY(340px) rotate(540deg); opacity: 0 } }
@keyframes re-shine { 0% { transform: translateX(-120%) skewX(-20deg) } 60%,100% { transform: translateX(260%) skewX(-20deg) } }
@keyframes re-pop { 0% { transform: scale(.6); opacity: 0 } 60% { transform: scale(1.08); opacity: 1 } 100% { transform: scale(1) } }
@keyframes re-burst { 0% { transform: translate(0,0) scale(.5); opacity: 1 } 100% { transform: translate(var(--bx), var(--by)) scale(1.1) rotate(var(--br)); opacity: 0 } }
@keyframes re-squiggle { from { stroke-dashoffset: 200 } to { stroke-dashoffset: 0 } }
.re-fall { animation: re-fall linear infinite }
.re-shine::after { content: ''; position: absolute; inset: 0; width: 40%; background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent); animation: re-shine 3.2s ease-in-out infinite }
@keyframes re-gift { 0%,100% { transform: translateY(0) rotate(0) } 8% { transform: translateY(-5px) } 16% { transform: translateY(0) } 21% { transform: rotate(-7deg) } 26% { transform: rotate(6deg) } 31% { transform: rotate(-4deg) } 36% { transform: rotate(0) } }
.re-gift { animation: re-gift 3.2s ease-in-out infinite; transform-origin: 50% 90% }
@keyframes re-gift-lid { 0%,38% { transform: translate(0,0) rotate(0) } 46% { transform: translate(5px,-15px) rotate(16deg) } 84% { transform: translate(5px,-15px) rotate(16deg) } 94%,100% { transform: translate(0,0) rotate(0) } }
.re-gift-lid { animation: re-gift-lid 3.2s ease-in-out infinite; transform-box: fill-box; transform-origin: 100% 100% }
@keyframes re-gift-coin { 0%,42% { transform: translate(0,8px) scale(.4); opacity: 0 } 48% { opacity: 1 } 76% { transform: translate(var(--x),-44px) scale(1) rotateY(360deg); opacity: 1 } 86%,100% { transform: translate(var(--x),-52px) scale(1); opacity: 0 } }
.re-gift-coin { animation: re-gift-coin 3.2s ease-out infinite; opacity: 0 }
.re-pop { animation: re-pop .6s cubic-bezier(.2,.9,.3,1.3) both }
.re-burst { animation: re-burst .9s ease-out forwards }
.re-squiggle { stroke-dasharray: 200; animation: re-squiggle 1.2s .4s ease-out both }
.re-ticket { -webkit-mask: radial-gradient(circle 13px at left center, #0000 97%, #000) left / 51% 100% no-repeat, radial-gradient(circle 13px at right center, #0000 97%, #000) right / 51% 100% no-repeat; mask: radial-gradient(circle 13px at left center, #0000 97%, #000) left / 51% 100% no-repeat, radial-gradient(circle 13px at right center, #0000 97%, #000) right / 51% 100% no-repeat }
@media (prefers-reduced-motion: reduce) { .re-fall, .re-gift, .re-gift-lid, .re-gift-coin, .re-shine::after, .re-burst { animation: none !important } .re-fall, .re-gift-coin, .re-burst { display: none } }
`

const shortDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

// Counts up from 0 to the value once the page opens
function useCountUp(target, ms = 1200) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (!target) { setValue(0); return }
    let raf
    const start = performance.now()
    const step = (now) => {
      const t = Math.min(1, (now - start) / ms)
      setValue(Math.round(target * (1 - Math.pow(1 - t, 3))))
      if (t < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return value
}

function Coin({ size = 28, className = '', style }) {
  return (
    <span className={`inline-flex items-center justify-center rounded-full font-bold ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.5, color: '#8A5A00', background: `radial-gradient(circle at 35% 30%, #FFF1C9, ${GOLD} 55%, #D99A1E)`, boxShadow: 'inset 0 -2px 0 rgba(0,0,0,.12), 0 2px 6px rgba(217,154,30,.45)', ...style }}>
      ₹
    </span>
  )
}

// Coins that fly out of the mini gift when its lid opens (x = sideways drift, d = delay within the loop)
const GIFT_COINS = [{ x: -18, d: 0 }, { x: 2, d: 0.12 }, { x: 20, d: 0.24 }, { x: -6, d: 0.36 }]

// A small wrapped gift for the ticket: striped light-blue box, lid, red ribbon and bow. On a loop it hops and wiggles,
// then the lid pops open, coins fly out, and the lid closes again (all on one 3.2s timeline, see re-gift-* in STYLES).
function MiniGift({ className = '' }) {
  return (
    <div className={`re-gift w-[76px] h-[76px] ${className || "relative"}`} aria-hidden="true">
      <svg viewBox="0 0 64 64" width="76" height="76" className="overflow-visible">
        <defs>
          <linearGradient id="re-mini-body" x1="0" x2="1"><stop offset="0" stopColor="#E5EEFF" /><stop offset="1" stopColor="#B9D0F7" /></linearGradient>
          <linearGradient id="re-mini-lid" x1="0" x2="1"><stop offset="0" stopColor="#F2F6FF" /><stop offset="1" stopColor="#C9DBFF" /></linearGradient>
          <clipPath id="re-mini-clip"><rect x="12" y="30" width="40" height="28" rx="3" /></clipPath>
        </defs>
        <g transform="rotate(8 32 40)">
          {/* dark opening, seen when the lid lifts */}
          <rect x="13" y="28" width="38" height="5" rx="1.5" fill="#7FA3DC" />
          {/* body with light stripes */}
          <rect x="12" y="30" width="40" height="28" rx="3" fill="url(#re-mini-body)" />
          <g clipPath="url(#re-mini-clip)" stroke="#FFFFFF" strokeWidth="3" opacity="0.8">
            {[0, 10, 20, 30, 40, 50].map((x) => <path key={x} d={`M${x + 4} 58 L${x + 22} 30`} />)}
          </g>
          {/* ribbon down the body */}
          <rect x="28" y="30" width="8" height="28" fill="#E53935" />
          <rect x="33" y="30" width="3" height="28" fill="#B71C1C" opacity="0.5" />
          {/* lid with its ribbon and bow: this whole group pops open */}
          <g className="re-gift-lid">
            <rect x="9" y="23" width="46" height="9" rx="2" fill="url(#re-mini-lid)" />
            <rect x="9" y="30" width="46" height="2" fill="#9DC1FF" opacity="0.7" />
            <rect x="28" y="23" width="8" height="9" fill="#E53935" />
            <rect x="33" y="23" width="3" height="9" fill="#B71C1C" opacity="0.5" />
            <path d="M32 23 C 21 4, 7 16, 32 23 Z" fill="#E53935" stroke="#B71C1C" strokeWidth="1" strokeLinejoin="round" />
            <path d="M32 23 C 43 4, 57 16, 32 23 Z" fill="#E53935" stroke="#B71C1C" strokeWidth="1" strokeLinejoin="round" />
            <ellipse cx="32" cy="22.5" rx="3.5" ry="3" fill="#B71C1C" />
          </g>
        </g>
      </svg>
      {GIFT_COINS.map((c, i) => (
        <Coin key={i} size={16} className="re-gift-coin absolute left-1/2 top-[30px] -ml-[8px]" style={{ '--x': `${c.x}px`, animationDelay: `${c.d}s` }} />
      ))}
    </div>
  )
}

// A short burst of coins and confetti from the middle of the screen (after copying or sharing)
function Burst({ id }) {
  if (!id) return null
  return (
    <div key={id} className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center">
      {Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2
        const r = 110 + (i % 3) * 40
        const style = { '--bx': `${Math.cos(a) * r}px`, '--by': `${Math.sin(a) * r}px`, '--br': `${i * 45}deg` }
        return i % 2
          ? <Coin key={i} size={24} className="re-burst absolute" style={style} />
          : <span key={i} className="re-burst absolute w-2.5 h-2.5 rounded-sm" style={{ ...style, background: i % 4 ? C.primary : '#6FA8FF' }} />
      })}
    </div>
  )
}

const WhatsAppIcon = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.3Z" /></svg>
)

export default function ReferEarn() {
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [burst, setBurst] = useState(0)
  const burstTimer = useRef()

  useEffect(() => {
    api.get('/user/referral').then((r) => setData(r.data.data)).catch((err) => setError(errorText(err)))
    return () => clearTimeout(burstTimer.current)
  }, [])

  const earned = useCountUp(data?.earnedPaise || 0)

  const celebrate = () => {
    setBurst(Date.now())
    clearTimeout(burstTimer.current)
    burstTimer.current = setTimeout(() => setBurst(0), 1000)
  }

  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(what)
      celebrate()
      toast.success(what === 'code' ? 'Code copied' : 'Link copied')
      setTimeout(() => setCopied(''), 2000)
    } catch {
      toast.error('Could not copy. Please copy it by hand.')
    }
  }

  if (error) return <AccountShell title="Refer & earn"><p className="text-sm text-red-600">{error}</p></AccountShell>
  if (!data) {
    return (
      <AccountShell title="Refer & earn">
        <div className="space-y-4 animate-pulse">
          <div className="h-56 rounded-2xl" style={{ background: BORDER }} />
          <div className="h-24 rounded-2xl" style={{ background: BORDER }} />
        </div>
      </AccountShell>
    )
  }

  if (!data.enabled) {
    return (
      <AccountShell title="Refer & earn">
        <div className={`${card} p-6 text-center`} style={cardBorder}>
          <Gift className="w-10 h-10 mx-auto mb-3" style={{ color: C.muted }} />
          <p className="font-semibold">Refer & earn is paused right now</p>
          <p className="text-sm mt-1" style={{ color: C.muted }}>Please check back later.</p>
        </div>
      </AccountShell>
    )
  }

  const link = referralLink(data.code)
  const youGet = formatPaise(data.referrerRewardPaise)
  const theyGet = data.refereeRewardPaise > 0 ? formatPaise(data.refereeRewardPaise) : ''
  const message = `Book beautiful private villas on Zomzo Hotel! Sign up with my link${theyGet ? ` and get ${theyGet} in your wallet as soon as you sign up` : ''}: ${link} (or use code ${data.code})`
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(message)}`

  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: 'Join me on Zomzo Hotel', text: message, url: link }); celebrate() } catch { /* closed by the guest */ }
    } else {
      copy(link, 'link')
    }
  }

  return (
    <div className="min-h-screen pb-24 md:pb-0 antialiased" style={{ background: PAGE_BG, color: C.ink }}>
      <style>{STYLES}</style>
      <Burst id={burst} />
      <HomeNavbar />
      <div className="max-w-[640px] mx-auto md:px-6 md:pt-10">

      {/* Hero: the whole top is a soft sky blue (header included) with a curved bottom, confetti and the ticket */}
      {/* The bottom edge is one wide, gentle arc (part of a big ellipse): a little lower in the middle than at the sides */}
      <section className="relative overflow-hidden md:rounded-t-3xl px-4 md:px-6 pt-11 md:pt-6 pb-9"
        style={{ background: 'radial-gradient(90% 60% at 50% 55%, #FFFFFF 0%, rgba(255,255,255,0) 70%), linear-gradient(180deg, #D6E6FF 0%, #C2D9FF 55%, #B3CFFB 100%)', clipPath: 'ellipse(170% 100% at 50% 0%)' }}>
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {CONFETTI.map((p, i) => (
            <span key={i} className="re-fall absolute top-0" style={{ left: `${p.left}%`, width: p.size, height: p.round ? p.size : p.size * 1.6, background: p.color, borderRadius: p.round ? '50%' : 2, animationDelay: `${p.delay}s`, animationDuration: `${p.duration}s` }} />
          ))}
        </div>

        {/* Header on the light blue */}
        <div className="relative flex items-center gap-3">
          <button type="button" onClick={() => navigate('/hotel/profile')} aria-label="Back" className="w-10 h-10 rounded-full bg-white flex items-center justify-center cursor-pointer shadow-sm" style={{ color: C.ink }}>
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="app-heading">Refer & earn</h1>
        </div>

        {/* Ribbon */}
        <div className="relative mt-3 flex justify-center">
          <span className="re-pop inline-flex items-center gap-1.5 px-6 py-1.5 text-xs font-semibold text-white" style={{ background: '#0B2E6E', clipPath: 'polygon(0 0, 100% 0, 94% 50%, 100% 100%, 0 100%, 6% 50%)' }}>
            <Sparkles className="w-3.5 h-3.5" style={{ color: GOLD }} /> Invite friends & earn
          </span>
        </div>

        {/* The ticket: notches are cut out so the background shows through */}
        {/* The ticket stays still, centred and tilted */}
        <div className="relative mt-7 mb-2 mx-1 -rotate-6" style={{ filter: 'drop-shadow(0 16px 24px rgba(0,59,151,0.18))' }}>
          <div className="re-ticket relative min-h-[185px] flex flex-col rounded-2xl bg-white px-7 pt-5 pb-4" style={{ color: C.ink }}>
            <p className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: C.primary }}>
              <span className="w-5 h-5 rounded-md text-white text-[10px] font-bold flex items-center justify-center" style={{ background: C.primary }}>O</span>
              Zomzo Hotel
            </p>
            {/* A real heading, so it uses the app's heading font (Figtree) like every other title */}
            <h2 className="mt-3 pr-20">
              <span className="block text-lg font-normal leading-tight">Friends you refer</span>
              <span className="block text-2xl font-medium leading-tight mt-1" style={{ color: C.primary }}>Earn {youGet} each</span>
            </h2>
            <p className="mt-auto pt-2.5 border-t border-dashed text-xs" style={{ borderColor: BORDER, color: C.muted }}>
              {theyGet ? <>They get <b style={{ color: C.ink }}>{theyGet}</b> in their wallet as soon as they sign up</> : 'Rewards are added as soon as your friend signs up'}
            </p>
          </div>
          {/* Small gift in the ticket's top-right corner. It sits outside the masked ticket so the lid and coins are not cut off when it opens. */}
          <MiniGift className="absolute top-9 right-6" />
        </div>
      </section>

      <main className="px-4 md:px-0 pb-6">

      {/* Headline */}
      <h2 className="app-heading mt-7 text-center">
        <span className="relative inline-block" style={{ color: C.primary }}>
          Be a hero
          <svg className="absolute -bottom-1.5 left-0 w-full" height="8" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
            <path className="re-squiggle" d="M2 5 Q 12 1 22 5 T 42 5 T 62 5 T 82 5 T 98 5" fill="none" stroke={GOLD} strokeWidth="3" strokeLinecap="round" />
          </svg>
        </span>{' '}
        and invite your friends
      </h2>

      {/* They get + you get */}
      <section className={`${card} mt-5 p-4 flex items-stretch`} style={cardBorder}>
        <div className="flex-1 text-center">
          <p className="text-xs" style={{ color: C.muted }}>They get</p>
          <p className="re-pop text-2xl font-bold mt-0.5" style={{ color: C.primaryDark }}>{theyGet || '—'}</p>
          <p className="text-[11px]" style={{ color: C.muted }}>Wallet cash</p>
        </div>
        <div className="flex flex-col items-center px-2">
          <span className="flex-1 w-px" style={{ background: BORDER }} />
          <span className="my-1 w-8 h-8 rounded-full flex items-center justify-center text-lg font-bold" style={{ background: C.peach, color: C.primary }}>+</span>
          <span className="flex-1 w-px" style={{ background: BORDER }} />
        </div>
        <div className="flex-1 text-center">
          <p className="text-xs" style={{ color: C.muted }}>You get</p>
          <p className="re-pop text-2xl font-bold mt-0.5" style={{ color: C.primaryDark, animationDelay: '.15s' }}>{youGet}</p>
          <p className="text-[11px]" style={{ color: C.muted }}>Per friend</p>
        </div>
      </section>

      {/* Code, link and share buttons */}
      <section className={`${card} mt-4 p-5`} style={cardBorder}>
        <p className="text-xs font-semibold" style={{ color: C.muted }}>Your referral code</p>
        <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border-2 border-dashed px-4 py-3" style={{ borderColor: C.primary, background: C.peach }}>
          <span className="text-lg font-bold tracking-[0.18em]" style={{ color: C.primary }}>{data.code}</span>
          <button type="button" onClick={() => copy(data.code, 'code')} className="flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white cursor-pointer" style={{ background: C.primary }}>
            {copied === 'code' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied === 'code' ? 'Copied' : 'Copy'}
          </button>
        </div>
        <button type="button" onClick={() => copy(link, 'link')} className="mt-3 w-full flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left cursor-pointer" style={cardBorder}>
          <Link2 className="w-4 h-4 shrink-0" style={{ color: C.primary }} />
          <span className="flex-1 min-w-0 truncate text-xs normal-case" style={{ color: C.muted }}>{link}</span>
          <span className="shrink-0 text-xs font-semibold" style={{ color: C.primary }}>{copied === 'link' ? 'Copied' : 'Copy link'}</span>
        </button>
        <div className="mt-4 flex gap-2">
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" onClick={celebrate}
            className={`${primaryBtn} re-shine relative overflow-hidden flex-1 inline-flex items-center justify-center gap-2`} style={{ background: C.primaryDark }}>
            <WhatsAppIcon /> Invite now
          </a>
          <button type="button" onClick={share} className="rounded-full border px-5 py-2.5 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer" style={{ ...cardBorder, color: C.ink }}>
            <Share2 className="w-4 h-4" /> Share
          </button>
        </div>
      </section>

      {/* Earnings (same look as the wallet balance card) */}
      <section className={`${card} mt-4 p-5 relative overflow-hidden`} style={cardBorder}>
        <Coin size={64} className="absolute -right-3 -top-3 opacity-20" />
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full" style={{ background: C.peach, color: C.primaryDark }}><WalletIcon className="h-5 w-5" /></span>
          <div>
            <p className="text-xs" style={{ color: C.muted }}>You have earned</p>
            <p className="text-2xl font-bold" style={{ color: C.primaryDark }}>{formatPaise(earned)}</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {[
            { icon: Users, label: 'Friends joined', value: data.joined },
            { icon: Check, label: 'Rewards earned', value: data.completed },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="rounded-xl px-3 py-2.5" style={{ background: C.cream }}>
              <p className="flex items-center gap-1.5 text-lg font-bold"><Icon className="w-4 h-4" style={{ color: C.primary }} /> {value}</p>
              <p className="text-[11px]" style={{ color: C.muted }}>{label}</p>
            </div>
          ))}
        </div>
        <Link to="/hotel/wallet" className="mt-3 inline-block text-xs font-semibold" style={{ color: C.primary }}>Go to my wallet</Link>
      </section>

      {/* How it works */}
      <section className={`${card} mt-4 p-5`} style={cardBorder}>
        <h3 className="text-base font-bold mb-4">How it works</h3>
        <ol className="relative grid grid-cols-3 gap-2">
          <span className="absolute top-5 left-[16%] right-[16%] border-t-2 border-dashed" style={{ borderColor: '#C9DBFF' }} aria-hidden="true" />
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="relative text-center">
              <span className="re-pop mx-auto w-10 h-10 rounded-full flex items-center justify-center text-white" style={{ background: C.primary, animationDelay: `${0.2 + i * 0.2}s` }}><Icon className="w-5 h-5" /></span>
              <p className="mt-2 text-xs font-semibold">{title}</p>
              <p className="mt-0.5 text-[11px] leading-snug" style={{ color: C.muted }}>{text}</p>
            </li>
          ))}
        </ol>
        <p className="text-[11px] mt-5" style={{ color: C.muted }}>
          Rewards go to your wallet and can be used on a booking or withdrawn. Each friend counts once, and only new accounts count.
        </p>
      </section>

      {/* Friends */}
      <section className={`${card} mt-4 p-5`} style={cardBorder}>
        <h3 className="text-base font-bold mb-3">Your referrals</h3>
        {data.friends.length === 0 ? (
          <div className="text-center py-3">
            <span className="mx-auto w-12 h-12 rounded-full flex items-center justify-center" style={{ background: C.peach, color: C.primary }}><UserPlus className="w-5 h-5" /></span>
            <p className="mt-3 text-sm" style={{ color: C.muted }}>No one has joined yet. Your first {youGet} is one invite away!</p>
          </div>
        ) : (
          <ul className="divide-y divide-[#EEF2F9]">
            {data.friends.map((f, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-sm font-bold text-white" style={{ background: C.primary }}>{f.name.charAt(0).toUpperCase()}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{f.name}</p>
                    <p className="text-[11px]" style={{ color: C.muted }}>Joined {shortDate(f.joinedAt)}</p>
                  </div>
                </div>
                <span className={`text-[11px] font-semibold rounded-full px-2.5 py-1 ${f.status === 'Rewarded' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                  {f.status === 'Rewarded' ? 'Reward earned' : 'Reward pending'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      </main>
      </div>
      <BottomNav />
    </div>
  )
}
