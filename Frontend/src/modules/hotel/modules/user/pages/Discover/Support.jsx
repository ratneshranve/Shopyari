import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, Clock, History, LifeBuoy, Mail, Phone, Ticket } from 'lucide-react'
import { FaWhatsapp } from 'react-icons/fa6'
import ArattaiIcon from '@hotelapp/shared/components/ArattaiIcon.jsx'
import api from '@hotelapp/services/api/axios.js'
import { C } from '../../components/home/homeUi.jsx'
import { PageShell } from '../../components/common/PageParts.jsx'
import { Field, Notice, card, cardBorder, errorText, inputCls, primaryBtn } from '../../components/account/AccountUi.jsx'
import { shortDate } from '../../utils/format.js'

const STATUS_STYLE = {
  Open: 'bg-amber-50 text-amber-700',
  'In Progress': 'bg-sky-50 text-sky-700',
  Resolved: 'bg-emerald-50 text-emerald-700',
  Closed: 'bg-gray-100 text-gray-600',
}

export default function Support() {
  const [info, setInfo] = useState(null)
  const [tickets, setTickets] = useState([])
  const [form, setForm] = useState({ subject: '', description: '' })
  const [showTicketForm, setShowTicketForm] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const [contactMessage, setContactMessage] = useState(null)
  const historyRef = useRef(null)
  const openTicketForm = () => {
    setShowHistory(false)
    setShowTicketForm(true)
  }
  const openHistory = () => {
    setShowTicketForm(false)
    setShowHistory(true)
  }
  const backToOverview = () => {
    setShowTicketForm(false)
    setShowHistory(false)
  }

  useEffect(() => {
    api.get('/user/support').then((res) => setInfo(res.data.data)).catch(() => {})
    api.get('/user/support/tickets').then((res) => setTickets(res.data.data)).catch(() => {})
  }, [])

  useEffect(() => {
    if (!showHistory) return undefined
    const frame = requestAnimationFrame(() => historyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    return () => cancelAnimationFrame(frame)
  }, [showHistory])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      const res = await api.post('/user/support/tickets', form)
      setTickets((t) => [res.data.data, ...t])
      setForm({ subject: '', description: '' })
      setMessage({ ok: true, text: res.data.message })
    } catch (err) {
      setMessage({ ok: false, text: errorText(err) })
    } finally {
      setBusy(false)
    }
  }

  const hello = encodeURIComponent(`Hi ${info?.companyName || 'Zomzo Hotel'} support, I need help with my booking.`)
  const contacts = info && [
    { icon: FaWhatsapp, label: 'WhatsApp', href: info.dial ? `https://wa.me/${info.dial}?text=${hello}` : '', color: '#16A34A', external: true },
    { icon: Mail, label: 'Email', href: info.email ? `mailto:${info.email}` : '', color: '#06A77D' },
    { icon: Phone, label: 'Call', href: info.phone ? `tel:${info.phone.replace(/[^\d+]/g, '')}` : '', color: '#F4B942' },
    // shown only when the admin has added the Arattai link
    // (the chat itself is connected later, so for now tapping it shows the number)
    ...(info.arattai ? [{ icon: ArattaiIcon, label: 'Arattai', href: '', note: `Find us on Arattai: ${info.arattai}`, color: '#FFD400', brand: true }] : []),
  ]

  return (
    <PageShell narrow title="Help & support" subtitle="We are happy to help with your stay">
      {!showTicketForm && !showHistory && <>
      {contacts?.length > 0 && (
        <section className="border-t border-slate-200 pt-3">
          <div className={`grid gap-3 ${contacts.length > 3 ? 'grid-cols-4' : 'grid-cols-3'}`}>
          {contacts.map((c) => {
            const Icon = c.icon
            const body = (
              <span className="flex flex-col items-center gap-2">
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-slate-200 bg-white shadow-sm" style={{ color: c.color }}>{c.brand ? <Icon className="h-8 w-8" /> : <Icon className="h-6 w-6" />}</span>
                <span className="text-[11px] font-bold" style={{ color: C.muted }}>{c.label}</span>
              </span>
            )
            return c.href
              ? <a key={c.label} href={c.href} target={c.external ? '_blank' : undefined} rel={c.external ? 'noreferrer' : undefined} aria-label={c.label} className="flex justify-center rounded-xl p-1 transition-transform hover:-translate-y-0.5">{body}</a>
              : <button key={c.label} type="button" onClick={() => setContactMessage(c.note || `${c.label} contact is not configured yet.`)} aria-label={c.note ? c.label : `${c.label} unavailable`} className={`flex justify-center rounded-xl p-1 ${c.note ? '' : 'opacity-60'}`}>{body}</button>
          })}
          </div>
          {contactMessage && <p role="status" className="mt-3 text-center text-xs" style={{ color: C.muted }}>{contactMessage}</p>}
        </section>
      )}

      {info?.hours && (
        <div className={`${card} mt-5 flex items-center gap-3 p-4`} style={cardBorder}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: C.peach, color: C.primaryDark }}><Clock className="h-5 w-5" /></span>
          <span><span className="block text-xs" style={{ color: C.muted }}>Support hours</span><span className="block text-sm font-semibold">{info.hours}</span></span>
        </div>
      )}

      <section className="mt-5 grid grid-cols-2 gap-3">
        <button type="button" onClick={openTicketForm} className={`${card} flex flex-col items-center gap-2 p-4 transition-colors hover:bg-slate-50`} style={cardBorder}>
          <span className="flex h-11 w-11 items-center justify-center rounded-full" style={{ background: C.peach, color: C.primaryDark }}><LifeBuoy className="h-5 w-5" /></span>
          <span className="text-xs font-bold">Raise ticket</span>
        </button>
        <button type="button" onClick={openHistory} className={`${card} flex flex-col items-center gap-2 p-4 transition-colors hover:bg-slate-50`} style={cardBorder}>
          <span className="flex h-11 w-11 items-center justify-center rounded-full" style={{ background: C.peach, color: C.primaryDark }}><History className="h-5 w-5" /></span>
          <span className="text-xs font-bold">Ticket history</span>
        </button>
      </section>
      </>}

      {showTicketForm && (
        <section className="mt-8">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="app-heading--compact">Support ticket</h2>
            <button type="button" onClick={backToOverview} className="inline-flex items-center gap-1 text-sm font-semibold" style={{ color: C.primaryDark }}>
              <ChevronLeft className="h-4 w-4" /> Back
            </button>
          </div>
          <form onSubmit={submit} className={`${card} p-5 space-y-4`} style={cardBorder}>
            <Field label="Subject">
              <input className={inputCls} style={cardBorder} value={form.subject} onChange={set('subject')} maxLength={100} placeholder="What is this about?" required />
            </Field>
            <Field label="Describe the problem" hint={`${form.description.length}/1000`}>
              <textarea className={`${inputCls} min-h-[120px] resize-y`} style={cardBorder} value={form.description} onChange={set('description')} maxLength={1000} placeholder="Tell us what happened and we will get back to you" required />
            </Field>
            <Notice message={message} />
            <button type="submit" disabled={busy} className={primaryBtn} style={{ background: C.primary }}>{busy ? 'Sending...' : 'Send request'}</button>
          </form>
        </section>
      )}

      {showHistory && <section ref={historyRef} className="mt-8 scroll-mt-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="app-heading--compact flex items-center gap-2"><Ticket className="h-5 w-5" style={{ color: C.primaryDark }} /> Support ticket history</h2>
          <button type="button" onClick={backToOverview} className="inline-flex items-center gap-1 text-sm font-semibold" style={{ color: C.primaryDark }}>
            <ChevronLeft className="h-4 w-4" /> Back
          </button>
        </div>
          {tickets.length === 0 ? (
            <div className={card + ' p-4'} style={cardBorder}>
              <p className='text-sm' style={{ color: C.muted }}>No support tickets yet.</p>
            </div>
          ) : (
          <ul className='space-y-3'>
            {tickets.map((t) => (
              <li key={t.id} className={`${card} p-4`} style={cardBorder}>
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold">{t.subject}</p>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[t.status] || STATUS_STYLE.Closed}`}>{t.status}</span>
                </div>
                <p className="text-xs mt-1" style={{ color: C.muted }}>{t.code} · {shortDate(t.createdAt)}</p>
              </li>
            ))}
          </ul>
          )}
      </section>}

      {!info && <p className="mt-10 text-center text-sm" style={{ color: C.muted }}><LifeBuoy className="inline w-4 h-4 mr-1" />Loading help...</p>}
    </PageShell>
  )
}
