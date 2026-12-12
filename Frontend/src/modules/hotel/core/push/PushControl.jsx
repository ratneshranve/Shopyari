import { useEffect, useState } from 'react'
import { BellOff, BellRing } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@hotelapp/services/api/axios.js'
import { PUSH_CHANGED } from './events.js'

// Turn push notifications on or off for this device. There is no test notification: people only get real news.
// Firebase is loaded only when this is used (area: 'user' for guests, 'hotel' for hosts).
const loadPush = () => import('./push.js')

const btn = 'inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'

export default function PushControl({ area, className = '' }) {
  const [state, setState] = useState('checking') // checking | unsupported | not-configured | blocked | off | on
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    loadPush().then(async (p) => {
      const support = await p.pushSupport()
      if (!alive) return
      if (support !== 'ok') return setState(support)
      const permission = await p.pushPermission()
      if (!alive) return
      setState(permission === 'denied' ? 'blocked' : permission === 'granted' && (await p.hasDevice()) ? 'on' : 'off')
    }).catch(() => alive && setState('unsupported'))
    return () => { alive = false }
  }, [])

  const turnOn = async () => {
    setBusy(true)
    try {
      await (await loadPush()).enablePush(area)
      setState('on')
      window.dispatchEvent(new Event(PUSH_CHANGED))
      toast.success('Notifications are on for this device')
    } catch (err) {
      toast.error(errorMessage(err))
      if (/blocked/i.test(err?.message || '')) setState('blocked')
    } finally { setBusy(false) }
  }

  const turnOff = async () => {
    setBusy(true)
    try {
      await (await loadPush()).disablePush(area)
      setState('off')
      window.dispatchEvent(new Event(PUSH_CHANGED))
      toast.success('Notifications are off for this device')
    } catch (err) { toast.error(errorMessage(err)) } finally { setBusy(false) }
  }

  const text = {
    checking: 'Checking…',
    unsupported: 'This browser cannot receive push notifications. On iPhone, add this site to the Home Screen first.',
    'not-configured': 'Push notifications are not set up yet (Firebase keys are missing).',
    blocked: 'Notifications are blocked for this site. Allow them in your browser\'s site settings, then reload this page.',
    off: 'Get booking updates on this device even when the app is closed.',
    on: 'Notifications are on for this device.',
  }[state]

  return (
    <section className={`rounded-2xl border border-slate-200 bg-white p-4 ${className}`}>
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${state === 'on' ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-500'}`}>
          {state === 'on' ? <BellRing className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">Push notifications</p>
          <p className="mt-0.5 text-sm text-slate-600">{text}</p>
          {state === 'off' && <div className="mt-3"><button type="button" onClick={turnOn} disabled={busy} className={`${btn} bg-sky-600 text-white hover:bg-sky-700`}>{busy ? 'Please wait…' : 'Turn on notifications'}</button></div>}
          {state === 'on' && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={turnOff} disabled={busy} className={`${btn} border border-slate-300 text-slate-700 hover:bg-slate-50`}>Turn off</button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
