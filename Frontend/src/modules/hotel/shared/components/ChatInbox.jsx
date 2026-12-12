import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MessageCircle, Search } from 'lucide-react'
import api, { errorMessage } from '@hotelapp/services/api/axios.js'
import { useSocketEvent } from '@hotelapp/core/realtime/useSocketEvent.js'
import { assetUrl } from '@hotelapp/services/api/config.js'

const when = (d) => {
  const x = new Date(d); const now = new Date()
  if (x.toDateString() === now.toDateString()) return x.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
  return x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

/** The list of chats (All / Unread, search by villa, code or guest). `base` is '/user' or '/hotel'. */
export default function ChatInbox({ base, pathBase, emptyText }) {
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(() => api.get(`${base}/chats`, { params: { filter: filter === 'unread' ? 'unread' : undefined, q: q.trim() || undefined } })
    .then(({ data }) => { setRows(data.data); setError('') }).catch((e) => setError(errorMessage(e))), [base, filter, q])
  useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t) }, [load, q])
  useSocketEvent(['chat_message', 'chat_read', 'socket_reconnected'], load)

  return (
    <div>
      <div className="mb-3 flex gap-2">
        {[['all', 'All'], ['unread', 'Unread']].map(([k, label]) => (
          <button key={k} type="button" onClick={() => setFilter(k)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold cursor-pointer ${filter === k ? 'border-[#003B97] bg-[#003B97] text-white' : 'border-slate-300 bg-white text-slate-600'}`}>{label}</button>
        ))}
      </div>
      <label className="relative mb-4 block">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats" className="w-full rounded-full border border-slate-300 bg-white py-2.5 pl-9 pr-4 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-200" />
      </label>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!rows && !error && <p className="py-10 text-center text-sm text-slate-500">Loading…</p>}
      {rows?.length === 0 && (
        <div className="py-14 text-center text-slate-500">
          <MessageCircle className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm">{filter === 'unread' || q ? 'No chats found' : emptyText}</p>
        </div>
      )}
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {(rows || []).map((c) => (
          <li key={c.id}>
            <Link to={`${pathBase}/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
              {c.villa?.image
                ? <img src={assetUrl(c.villa.image)} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
                : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sky-100 font-bold text-sky-700">{(c.villa?.name || '?')[0]}</span>}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-slate-900">{c.villa?.name || 'Villa'}{c.villa?.code && <span className="ml-1.5 text-xs font-medium text-slate-400">{c.villa.code}</span>}</p>
                  <span className={`shrink-0 text-xs ${c.unread ? 'font-semibold text-[#003B97]' : 'text-slate-400'}`}>{when(c.lastAt)}</span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <p className={`truncate text-sm ${c.unread ? 'font-semibold text-slate-800' : 'text-slate-500'}`}>
                    <span className="text-slate-400">{c.with}{c.lastText ? ': ' : ''}</span>{c.lastText || 'No messages yet'}
                  </p>
                  {c.unread > 0 && <span className="shrink-0 rounded-full bg-[#003B97] px-1.5 py-0.5 text-[10px] font-bold text-white">{c.unread}</span>}
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
