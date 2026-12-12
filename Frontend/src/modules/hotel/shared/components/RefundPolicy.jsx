import { useEffect, useState } from 'react'
import { Check, Minus, X } from 'lucide-react'
import api from '@hotelapp/services/api/axios.js'

// The refund policy the admin set, as cards: green for a full refund, orange for a part, red for none.
// policy = { cards: [{ percent, text }], blackouts: [string], notes: [string] }  (built by the server)
const toneOf = (percent) => (percent >= 100
  ? { box: 'bg-emerald-50', ring: 'border-emerald-500 text-emerald-600', Icon: Check, title: 'Full refund' }
  : percent > 0
    ? { box: 'bg-amber-50', ring: 'border-amber-500 text-amber-600', Icon: Minus, title: 'Refund' }
    : { box: 'bg-red-50', ring: 'border-red-500 text-red-600', Icon: X, title: '' })

export const refundSummary = ({ cards }) => {
  const best = cards[0]
  return best?.percent ? `${best.percent}% refund: ${best.text.toLowerCase()}.` : 'This booking is non-refundable.'
}

// compact: two small cards a row, for narrow places (a sheet or the checkout side panel)
export default function RefundPolicy({ policy, compact = false }) {
  if (!policy?.cards?.length) return null
  return (
    <div className="space-y-3">
      <div className={`grid grid-cols-2 gap-2 ${compact ? '' : 'md:grid-cols-4 md:gap-3'}`}>
        {policy.cards.map((c) => {
          const t = toneOf(c.percent)
          return (
            <div key={c.text} className={`rounded-xl p-3 ${t.box}`}>
              <span className={`flex h-7 w-7 items-center justify-center rounded-full border ${t.ring}`}><t.Icon className="h-4 w-4" /></span>
              <p className="mt-2 text-sm font-semibold text-slate-900">{c.percent ? `${c.percent}% refund` : 'No refund'}</p>
              {t.title && <p className="text-xs font-medium text-slate-800">{t.title}</p>}
              <p className="mt-1 text-xs text-slate-500">{c.text}</p>
            </div>
          )
        })}
      </div>
      {(policy.blackouts.length > 0 || policy.notes.length > 0) && (
        <ul className="space-y-1 text-xs text-slate-500">
          {[...policy.blackouts, ...policy.notes].map((line) => <li key={line}>** {line}</li>)}
        </ul>
      )}
    </div>
  )
}

// Loads the current policy itself (for the Refund Policy page)
export function LiveRefundPolicy() {
  const [policy, setPolicy] = useState(null)
  useEffect(() => {
    let alive = true
    api.get('/refund-policy').then((res) => alive && setPolicy(res.data.data)).catch(() => {})
    return () => { alive = false }
  }, [])
  return policy ? <div className="mb-5"><RefundPolicy policy={policy} /></div> : null
}
