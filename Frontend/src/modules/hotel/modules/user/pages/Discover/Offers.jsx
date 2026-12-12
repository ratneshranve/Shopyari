import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Check, Copy, Tag } from 'lucide-react'
import api from '@hotelapp/services/api/axios.js'
import { assetUrl } from '@hotelapp/services/api/config.js'
import { C } from '../../components/home/homeUi.jsx'
import { EmptyState, ErrorNote, PageShell, Skeletons } from '../../components/common/PageParts.jsx'
import { shortDate } from '../../utils/format.js'

function CouponCard({ coupon, onApply }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(coupon.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // clipboard blocked: the code is still on screen to copy by hand
    }
  }
  return (
    <div className="flex bg-white rounded-2xl border overflow-hidden shadow-[0_6px_20px_rgba(0, 59, 151,0.08)]" style={{ borderColor: '#DCE5F3' }}>
      <div className="flex w-24 shrink-0 flex-col items-center justify-center px-2 py-3 text-center text-white" style={{ background: C.primaryDark }}>
        <Tag className="w-4 h-4 mb-1" />
        <span className="font-serif-display text-base font-bold leading-tight">{coupon.text}</span>
      </div>
      <div className="flex-1 min-w-0 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-dashed px-2.5 py-1 font-mono text-sm font-bold tracking-wider" style={{ borderColor: C.primary, color: C.primaryDark }}>{coupon.code}</span>
          <button type="button" onClick={copy} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold cursor-pointer" style={{ background: C.peach, color: C.primaryDark }}>
            {copied ? <><Check className="w-3.5 h-3.5" /> Copied</> : <><Copy className="w-3.5 h-3.5" /> Copy</>}
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="text-[11px]" style={{ color: C.muted }}>Valid till {shortDate(coupon.validTill)}</p>
          {onApply && <button type="button" onClick={() => onApply(coupon.code)} className="shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold text-white cursor-pointer" style={{ background: C.primaryDark }}>Apply</button>}
        </div>
      </div>
    </div>
  )
}

export default function Offers() {
  const location = useLocation()
  const navigate = useNavigate()
  // Opened from a booking: each coupon can be applied to it, and the guest goes straight back
  const { applyTo, resume } = location.state || {}
  const apply = applyTo ? (code) => navigate(applyTo, { replace: true, state: { fromVilla: true, coupon: code, resume } }) : undefined
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let alive = true
    api.get('/user/offers')
      .then((res) => alive && setData(res.data.data))
      .catch(() => alive && setError(true))
    return () => { alive = false }
  }, [])

  const empty = data && !data.coupons.length && !data.banners.length

  return (
    <PageShell title="Offers & coupons" subtitle="Save more on your next stay" onBack={() => (window.history.length > 1 ? navigate(-1) : navigate('/hotel'))}>
      {error ? <ErrorNote /> : data === null ? (
        <Skeletons count={3} className="h-[120px]" />
      ) : empty ? (
        <EmptyState icon={Tag} title="No offers right now" text="Check back soon, new deals land here often." actionLabel="Explore villas" actionTo="/hotel/villas" />
      ) : (
        <>
          {data.banners.length > 0 && (
            <div className="grid gap-3 md:grid-cols-2 mb-4">
              {data.banners.map((b) => (
                <Link key={b.id} to="/hotel/villas" className="relative block h-[100px] lg:h-[160px] rounded-2xl overflow-hidden bg-[#E5EEFF]">
                  <img src={assetUrl(b.image)} alt={b.title} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-r from-black/55 to-transparent" />
                  <p className="absolute left-4 bottom-3 font-serif-display text-lg font-bold leading-tight text-white max-w-[70%]">{b.title}</p>
                </Link>
              ))}
            </div>
          )}
          {data.coupons.length > 0 && (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {data.coupons.map((c) => <CouponCard key={c.id} coupon={c} onApply={apply} />)}
            </div>
          )}
        </>
      )}
    </PageShell>
  )
}
