import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, HelpCircle } from 'lucide-react'
import { registerConfirm } from '@hotelapp/shared/utils/confirm.js'

// The dialog behind confirmDialog(). Mounted once at the top of the app.
const DANGER = /\b(delete|remove|cancel|suspend|discard|unsaved)\b/i

export default function ConfirmHost() {
  const [ask, setAsk] = useState(null)
  const confirmRef = useRef(null)

  useEffect(() => registerConfirm((request) => setAsk(request)), [])

  const close = useCallback((answer) => {
    setAsk((current) => { current?.resolve(answer); return null })
  }, [])

  useEffect(() => {
    if (!ask) return undefined
    const onKey = (e) => { if (e.key === 'Escape') close(false) }
    window.addEventListener('keydown', onKey)
    confirmRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [ask, close])

  if (!ask) return null
  const danger = (ask.tone || (DANGER.test(ask.message) ? 'danger' : 'default')) === 'danger'
  const Icon = danger ? AlertTriangle : HelpCircle
  return (
    <div className="fixed inset-0 z-[10000] flex items-end justify-center p-4 sm:items-center" role="presentation">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]" onClick={() => close(false)} />
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" className="relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
        <div className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${danger ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-700'}`}>
          <Icon className="h-6 w-6" />
        </div>
        <h2 id="confirm-title" className="mt-4 text-center text-base font-bold text-slate-900">{ask.title || (danger ? 'Are you sure?' : 'Please confirm')}</h2>
        <p className="mt-1.5 text-center text-sm leading-relaxed text-slate-600">{ask.message}</p>
        <div className="mt-6 flex gap-3">
          <button type="button" onClick={() => close(false)} className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">{ask.cancelText || 'Cancel'}</button>
          <button type="button" ref={confirmRef} onClick={() => close(true)} className={`flex-1 rounded-full px-4 py-2.5 text-sm font-semibold text-white cursor-pointer ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-[#003b97] hover:bg-[#002f78]'}`}>{ask.confirmText || (danger ? 'Yes, continue' : 'Confirm')}</button>
        </div>
      </div>
    </div>
  )
}
