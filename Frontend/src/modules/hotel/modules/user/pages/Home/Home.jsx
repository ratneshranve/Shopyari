import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Headphones, Shield, Star, Tag, Zap } from 'lucide-react'
import { HomeNavbar, BottomNav, Logo } from '../../components/home/HomeNav.jsx'
import HomeHero from '../../components/home/HomeHero.jsx'
import Reels from '../../components/home/Reels.jsx'
import { C, Rail, SectionHeader } from '../../components/home/homeUi.jsx'
import {
  GatewayCard, OverlayCard, PackageCard, RankedCard, RowCard,
} from '../../components/home/VillaCards.jsx'
import { TRUST_POINTS, formatPrice } from '../../data/homeData.js'
import { useHomeData } from '../../hooks/useHomeData.js'
import { useSocialLinks } from '../../hooks/useSocialLinks.js'
import { FaFacebook, FaInstagram, FaXTwitter, FaYoutube, FaLinkedin, FaWhatsapp, FaTelegram } from 'react-icons/fa6'

const TRUST_ICONS = { Tag, Support: Headphones, Zap, Shield }

const Section = ({ children }) => <section className="mt-9 lg:mt-14">{children}</section>

// Round photo categories: swipe on phones, spread out on desktop
function Categories({ items }) {
  const maxVisible = 6
  const visibleItems = (items || []).slice(0, maxVisible)
  const hasMore = (items || []).length > maxVisible

  return (
    <div className="-mx-4 px-4 md:mx-0 md:px-0 flex gap-4 md:gap-6 overflow-x-auto md:justify-between lg:px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {visibleItems.map(({ label, image, to }) => (
        <Link key={label} to={to} className="flex flex-col items-center gap-2 shrink-0 group">
          <span className="block w-[68px] h-[68px] lg:w-24 lg:h-24 rounded-full overflow-hidden ring-2 ring-white shadow-[0_2px_6px_rgba(17,17,17,0.15)]">
            <img src={image} alt={label} loading="lazy" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
          </span>
          <span className="text-xs lg:text-sm font-semibold leading-tight" style={{ color: C.ink }}>{label}</span>
        </Link>
      ))}
      {hasMore && (
        <Link to="/hotel/destinations" aria-label="See all destinations" className="flex flex-col items-center gap-2 shrink-0 group">
          <span className="flex items-center justify-center w-[68px] h-[68px] lg:w-24 lg:h-24 rounded-full bg-white ring-2 ring-white shadow-[0_2px_6px_rgba(17,17,17,0.15)] group-hover:bg-[#E5EEFF] transition-colors">
            <ArrowRight className="w-6 h-6 lg:w-8 lg:h-8" style={{ color: C.primaryDark }} />
          </span>
          <span className="text-xs lg:text-sm font-semibold leading-tight" style={{ color: C.ink }}>See all</span>
        </Link>
      )}
    </div>
  )
}

function PromoBanner({ promo, className = '' }) {
  const PROMO = { ...promo, line1: promo.line, line2: 'Use code:', cta: 'Book now' }
  return (
    <Link to="/hotel/offers" className={`relative flex items-center rounded-3xl overflow-hidden min-h-[168px] lg:min-h-[230px] shadow-[0_8px_24px_rgba(0, 59, 151,0.12)] ${className}`}>
      <img src={PROMO.image} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/30 to-black/5" />
      <div className="relative p-4 lg:p-10 max-w-[320px] lg:max-w-lg">
        <h3 className="font-serif-display text-xl lg:text-5xl font-bold text-white">{PROMO.title}</h3>
        <p className="text-xs lg:text-lg mt-1 text-white/90">{PROMO.line1}</p>
        <p className="text-xs lg:text-lg text-white/90">
          {PROMO.line2} <span className="font-bold text-[#8FD3FF]">{PROMO.code}</span>
        </p>
        <span className="inline-flex items-center gap-2 mt-3 lg:mt-5 px-4 py-2 lg:px-6 lg:py-2.5 rounded-full text-white font-semibold text-xs lg:text-base" style={{ background: C.primary }}>
          {PROMO.cta} <ArrowRight className="w-4 h-4" />
        </span>
      </div>
    </Link>
  )
}

function OfferOfTheDay({ o }) {
  return (
    <Link to={`/hotel/villas/${o.id}`} className="relative block rounded-3xl overflow-hidden h-[190px] lg:h-[380px] group shadow-[0_8px_24px_rgba(0, 59, 151,0.15)]">
      <img src={o.image} alt={o.name} loading="lazy" className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/25 to-transparent" />
      <div className="absolute left-5 top-5 lg:left-10 lg:top-10 text-white">
        <h3 className="font-serif-display text-2xl lg:text-5xl font-bold">{o.name}</h3>
        <p className="text-xs lg:text-base text-white/80 mt-1 max-w-[190px] lg:max-w-sm">{o.location}</p>
        <span className="inline-flex items-center gap-1.5 mt-3 bg-white/90 rounded-full px-3 py-1 text-xs lg:text-sm font-semibold" style={{ color: C.ink }}>
          <span className="flex">{Array.from({ length: 5 }).map((_, i) => <Star key={i} className="w-3 h-3" fill="#F4B942" stroke="#F4B942" />)}</span>
          {o.rating} <span className="font-normal text-[#64748B]">({o.reviews} reviews)</span>
        </span>
      </div>
      <div className="absolute right-0 bottom-0 px-5 py-3 lg:px-10 lg:py-6 rounded-tl-3xl text-white text-right" style={{ background: C.primary }}>
        <p className="text-2xl lg:text-4xl font-bold leading-none">{formatPrice(o.price)}</p>
        <p className="text-[11px] lg:text-sm mt-1 text-white/85">per night</p>
      </div>
    </Link>
  )
}

function TrustStrip() {
  return (
    <div className="grid grid-cols-4 gap-2 lg:gap-8 pt-6 border-t lg:max-w-4xl lg:mx-auto" style={{ borderColor: C.peach }}>
      {TRUST_POINTS.map(({ icon, title, subtitle }) => {
        const Icon = TRUST_ICONS[icon]
        return (
          <div key={title} className="flex flex-col lg:flex-row items-center lg:gap-3 text-center lg:text-left" style={{ color: C.primaryDark }}>
            <Icon className="w-5 h-5 lg:w-8 lg:h-8 shrink-0" />
            <p className="text-[11px] lg:text-sm font-medium leading-tight mt-1.5 lg:mt-0" style={{ color: C.ink }}>{title}<br />{subtitle}</p>
          </div>
        )
      })}
    </div>
  )
}

const SOCIAL_ICONS = { facebook: FaFacebook, instagram: FaInstagram, x: FaXTwitter, youtube: FaYoutube, linkedin: FaLinkedin, whatsapp: FaWhatsapp, telegram: FaTelegram }
const SOCIAL_NAMES = { facebook: 'Facebook', instagram: 'Instagram', x: 'X (Twitter)', youtube: 'YouTube', linkedin: 'LinkedIn', whatsapp: 'WhatsApp', telegram: 'Telegram' }

// Only the platforms the admin filled in; each opens in a new tab
function SocialLinks() {
  const links = useSocialLinks()
  if (!links.length) return null
  return (
    <div className="flex items-center gap-3 mt-4">
      {links.map(({ platform, url }) => {
        const Icon = SOCIAL_ICONS[platform]
        return (
          <a key={platform} href={url} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_NAMES[platform]} title={SOCIAL_NAMES[platform]}
            className="w-9 h-9 rounded-full bg-white flex items-center justify-center shadow-sm hover:scale-105 transition" style={{ color: C.blue || '#003B97' }}>
            <Icon size={16} />
          </a>
        )
      })}
    </div>
  )
}

function Footer() {
  return (
    <footer className="hidden md:block mt-16 border-t" style={{ borderColor: C.peach, background: '#F0F5FF' }}>
      <div className="max-w-[1360px] mx-auto px-6 lg:px-10 py-10 flex items-center justify-between gap-6">
        <div>
          <Logo />
          <p className="text-sm mt-3 max-w-xs" style={{ color: C.muted }}>Handpicked private villas for family trips, weddings and weekend getaways.</p>
          <SocialLinks />
        </div>
        <nav className="flex gap-6 text-sm font-medium" style={{ color: C.muted }}>
          <Link to="/hotel/about" className="hover:underline">About</Link>
          <Link to="/hotel/support" className="hover:underline">Support</Link>
          <Link to="/hotel/terms" className="hover:underline">Terms</Link>
          <Link to="/hotel/privacy" className="hover:underline">Privacy</Link>
        </nav>
      </div>
      <p className="text-center text-xs pb-6" style={{ color: C.muted }}>© {new Date().getFullYear()} Zomzo Hotel. All rights reserved.</p>
    </footer>
  )
}

// Section titles used when the admin leaves a title empty
const DEFAULT_TITLES = {
  popular: 'Popular destinations', bestDeals: 'Best deals', reels: 'Villa vibes', poolVillas: 'Private pool villas',
  weekend: 'Weekend getaways!', hills: 'Hill retreats', offerOfDay: 'Offer of the Day!', beachside: 'Beachside villas',
}

// One renderer per section type; the order and content come from the API.
const SECTION_VIEWS = {
  categories: (s) => <Categories items={s.categories} />,
  popular: (s, h) => (
    <Section>{h}<Rail cols="lg:grid-cols-5">{s.items.map((v) => <OverlayCard key={v.id} villa={v} />)}</Rail></Section>
  ),
  promo: (s) => (
    <Section>
      {s.promos.length === 1 ? <PromoBanner promo={s.promos[0]} /> : (
        <Rail cols="lg:grid-cols-2">{s.promos.map((p) => <PromoBanner key={p.id} promo={p} className="shrink-0 snap-start w-[88%] lg:w-auto" />)}</Rail>
      )}
    </Section>
  ),
  bestDeals: (s, h) => (
    <Section>{h}<div className="grid gap-4 lg:grid-cols-3">{s.items.map((v) => <RowCard key={v.id} villa={v} />)}</div></Section>
  ),
  reels: (s, h) => <Section>{h}<Reels reels={s.reels} /></Section>,
  poolVillas: (s, h) => (
    <Section>{h}<Rail cols="lg:grid-cols-5">{s.items.map((v) => <PackageCard key={v.id} villa={{ ...v, tag: v.rooms ? `${v.rooms} Rooms` : 'Private pool' }} />)}</Rail></Section>
  ),
  weekend: (s, h) => (
    <Section>{h}<Rail cols="lg:grid-cols-5">{s.tiles.map((p) => <GatewayCard key={p.id} place={p} />)}</Rail></Section>
  ),
  hills: (s, h) => (
    <Section>{h}<Rail cols="lg:grid-cols-5">{s.items.map((v) => <RankedCard key={v.id} villa={v} />)}</Rail></Section>
  ),
  offerOfDay: (s, h) => <Section>{h}<OfferOfTheDay o={s.offer} /></Section>,
  beachside: (s, h) => (
    <Section>{h}<Rail cols="lg:grid-cols-3">{s.items.map((v) => <RowCard key={v.id} villa={v} rail />)}</Rail></Section>
  ),
}

// Heading props per section: which ones show "View all" and where it goes
const HEADER_PROPS = {
  popular: {},
  bestDeals: { action: 'View all' },
  reels: { action: null },
  poolVillas: { action: 'View all', to: '/hotel/villas?type=pool' },
  weekend: {},
  hills: { action: 'View all', to: '/hotel/villas?type=hill' },
  offerOfDay: { action: null },
  beachside: { action: 'View all', to: '/hotel/villas?type=beach' },
}

export default function Home() {
  const { data, loading } = useHomeData()

  return (
    <div className="min-h-screen pb-24 md:pb-0 antialiased" style={{ background: C.cream, color: C.ink }}>
      <HomeNavbar />
      <HomeHero hero={data?.hero} loading={loading && !data} />

      <main className="max-w-[1360px] mx-auto px-4 md:px-6 lg:px-10 mt-6 md:mt-12">
        {(data?.sections || []).map((s) => {
          const view = SECTION_VIEWS[s.key]
          if (!view) return null
          const title = s.title || DEFAULT_TITLES[s.key]
          const heading = title ? <SectionHeader title={title} subtitle={s.subtitle} {...HEADER_PROPS[s.key]} {...(HEADER_PROPS[s.key]?.to && s.items?.length ? { to: `/villas?ids=${s.items.map((i) => i.id).join(',')}` } : {})} /> : null
          return <Fragment key={s.key}>{view(s, heading)}</Fragment>
        })}

        <section className="mt-10 lg:mt-16"><TrustStrip /></section>
      </main>

      <Footer />
      <BottomNav />
    </div>
  )
}
