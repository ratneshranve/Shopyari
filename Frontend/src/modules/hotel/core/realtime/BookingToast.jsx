import { AlertTriangle, Bell, CheckCircle2, Info, X, XCircle } from 'lucide-react'

// The look of a live notification. The whole card is one button: a tap anywhere on it opens the booking, and the
// small cross only closes it.
const TONES = {
  info: { icon: Info, box: 'border-sky-200 bg-sky-50 text-sky-900', accent: 'text-sky-600' },
  success: { icon: CheckCircle2, box: 'border-emerald-200 bg-emerald-50 text-emerald-900', accent: 'text-emerald-600' },
  error: { icon: XCircle, box: 'border-red-200 bg-red-50 text-red-900', accent: 'text-red-600' },
  warning: { icon: AlertTriangle, box: 'border-amber-200 bg-amber-50 text-amber-900', accent: 'text-amber-600' },
  message: { icon: Bell, box: 'border-slate-200 bg-white text-slate-900', accent: 'text-slate-500' },
}

export default function BookingToast({ tone = 'message', title, message, clickable, onOpen, onClose }) {
  const { icon: Icon, box, accent } = TONES[tone] || TONES.message
  const open = () => clickable && onOpen()
  return (
    <div
      role={clickable ? 'button' : 'status'}
      tabIndex={clickable ? 0 : undefined}
      onClick={open}
      onKeyDown={(e) => { if (clickable && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open() } }}
      className={`relative flex w-[356px] max-w-[calc(100vw-32px)] items-start gap-3 rounded-xl border p-3.5 pr-9 text-left shadow-lg ${box} ${clickable ? 'cursor-pointer transition-transform active:scale-[0.99]' : ''}`}
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${accent}`} />
      <div className="min-w-0">
        <p className="text-sm font-semibold leading-snug">{title}</p>
        {message && <p className="mt-0.5 text-[13px] leading-snug opacity-80">{message}</p>}
      </div>
      <button type="button" aria-label="Close" onClick={(e) => { e.stopPropagation(); onClose() }} className="absolute right-2 top-2 rounded-full p-1 opacity-60 hover:opacity-100 cursor-pointer">
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
