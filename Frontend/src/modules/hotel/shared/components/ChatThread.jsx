import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, Send, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import api, { errorMessage } from '@hotelapp/services/api/axios.js'
import { useSocketEvent } from '@hotelapp/core/realtime/useSocketEvent.js'
import { assetUrl } from '@hotelapp/services/api/config.js'

const time = (d) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
const dayLabel = (d) => {
  const x = new Date(d); const today = new Date(); const y = new Date(); y.setDate(today.getDate() - 1)
  if (x.toDateString() === today.toDateString()) return 'Today'
  if (x.toDateString() === y.toDateString()) return 'Yesterday'
  return x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/**
 * One chat between a guest and a host. `base` is '/user' (guest app) or '/hotel' (host panel).
 * New messages arrive live; the chat is marked read while it is open.
 */
export default function ChatThread({ base, side, id, onBack, className = '', safeAreas = false }) {
  const [convo, setConvo] = useState(null)
  const [messages, setMessages] = useState([])
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const endRef = useRef(null)

  const load = useCallback(() => api.get(`${base}/chats/${id}`).then(({ data }) => {
    setConvo(data.data); setMessages(data.data.messages); setError('')
  }).catch((e) => setError(errorMessage(e))), [base, id])
  useEffect(() => { load() }, [load])

  useSocketEvent(['chat_message', 'socket_reconnected'], (p) => {
    if (p?.conversationId !== id && p?.event !== 'socket_reconnected') return
    if (p?.event === 'socket_reconnected') return load()
    setMessages((m) => (m.some((x) => x.id === p.message.id) ? m : [...m, p.message]))
    api.post(`${base}/chats/${id}/read`).catch(() => {}) // it is open, so it is read
  })

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [messages.length, convo])

  const send = async (e) => {
    e.preventDefault()
    const body = text.trim()
    if (!body || sending) return
    setSending(true)
    try {
      const { data } = await api.post(`${base}/chats/${id}/messages`, { text: body })
      setMessages((m) => [...m, data.data.message])
      setText('')
      if (data.data.message.hidden) toast.info('Phone numbers and links were removed. Please keep the chat on Zomzo Hotel.')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSending(false)
    }
  }

  const title = convo?.villa?.name || 'Chat'
  const sub = side === 'USER' ? 'Host' : convo?.with || 'Guest'
  let lastDay = ''

  return (
    <div className={`flex min-h-0 flex-col bg-[#F5F8FF] ${className}`}>
      <header className={`border-b border-slate-200 bg-white ${safeAreas ? 'safe-top' : ''}`}>
        <div className="flex items-center gap-3 px-3 py-3">
        {onBack && <button type="button" onClick={onBack} aria-label="Back" className="rounded-full p-1.5 hover:bg-slate-100 cursor-pointer"><ChevronLeft className="h-5 w-5" /></button>}
        {convo?.villa?.image
          ? <img src={assetUrl(convo.villa.image)} alt="" className="h-10 w-10 rounded-full object-cover" />
          : <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-100 font-bold text-sky-700">{title[0]}</span>}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
          <p className="truncate text-xs text-slate-500">{sub}{convo?.villa?.code ? ` · ${convo.villa.code}` : ''}</p>
        </div>
        </div>
      </header>

      <div className="flex items-start gap-2 bg-amber-50 px-4 py-2 text-[11px] leading-snug text-amber-800">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Chat stays on Zomzo Hotel. Phone numbers, links and payment requests are removed, and bookings made outside the app are not protected.
      </div>

      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
        {error && <p className="rounded-lg bg-red-50 p-3 text-center text-sm text-red-700">{error}</p>}
        {!error && convo && messages.length === 0 && <p className="py-10 text-center text-sm text-slate-500">{side === 'USER' ? 'Ask the host anything about this villa.' : 'No messages yet.'}</p>}
        {messages.map((m) => {
          const mine = m.from === side
          const day = dayLabel(m.at)
          const showDay = day !== lastDay
          lastDay = day
          return (
            <div key={m.id}>
              {showDay && <p className="my-3 text-center text-[11px] font-semibold text-slate-400">{day}</p>}
              <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm shadow-sm ${mine ? 'rounded-br-md bg-[#003B97] text-white' : 'rounded-bl-md bg-white text-slate-800'}`}>
                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                  <p className={`mt-0.5 text-right text-[10px] ${mine ? 'text-sky-100' : 'text-slate-400'}`}>{time(m.at)}</p>
                </div>
              </div>
            </div>
          )
        })}
        <div ref={endRef} />
      </div>

      <div className={`border-t border-slate-200 bg-white ${safeAreas ? 'safe-bottom pb-2' : ''}`}>
      <form onSubmit={send} className="flex items-end gap-2 p-3">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={1000} placeholder="Type a message"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia?.('(pointer: fine)').matches) send(e) }}
          className="max-h-28 min-h-[44px] flex-1 resize-none rounded-2xl border border-slate-300 px-4 py-2.5 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-200" />
        <button type="submit" disabled={sending || !text.trim()} aria-label="Send" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#003B97] text-white disabled:opacity-40 cursor-pointer">
          <Send className="h-5 w-5" />
        </button>
      </form>
      </div>
    </div>
  )
}
