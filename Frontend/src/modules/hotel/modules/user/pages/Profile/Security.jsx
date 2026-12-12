import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Laptop } from 'lucide-react'
import api from '@hotelapp/services/api/axios.js'
import { logoutUser } from '@hotelapp/core/auth/logout.js'
import { C } from '../../components/home/homeUi.jsx'
import { AccountShell, Notice, card, cardBorder, errorText } from '../../components/account/AccountUi.jsx'
import { timeAgo } from '../../utils/format.js'

function Devices() {
  const navigate = useNavigate()
  const [sessions, setSessions] = useState(null)
  const [message, setMessage] = useState(null)

  const load = () => api.get('/user/auth/sessions').then((res) => setSessions(res.data.data)).catch(() => setSessions([]))
  useEffect(() => { load() }, [])

  const revoke = async (id) => {
    try {
      await api.delete(`/user/auth/sessions/${id}`)
      setSessions((list) => list.filter((s) => s.id !== id))
    } catch (err) {
      setMessage({ ok: false, text: errorText(err) })
    }
  }

  const logoutOthers = async () => {
    try {
      await api.post('/user/auth/logout-all', { others: true })
      load()
      setMessage({ ok: true, text: 'Logged out of all other devices' })
    } catch (err) {
      setMessage({ ok: false, text: errorText(err) })
    }
  }

  const logoutEverywhere = async () => {
    try {
      await api.post('/user/auth/logout-all')
    } catch {
      // the session is cleared on this device either way
    }
    await logoutUser()
    navigate('/hotel/auth/login', { replace: true })
  }

  return (
    <section className={`${card} p-5`} style={cardBorder}>
      <h2 className="flex items-center gap-2 text-base font-bold"><Laptop className="w-5 h-5" style={{ color: C.primaryDark }} /> Where you are signed in</h2>
      <p className="text-xs mt-0.5" style={{ color: C.muted }}>If you do not recognise a device, log it out.</p>

      <ul className="mt-3">
        {(sessions || []).map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 py-3 border-t first:border-t-0" style={cardBorder}>
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{s.device} {s.current && <span className="ml-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">This device</span>}</p>
              <p className="text-xs mt-0.5" style={{ color: C.muted }}>Last active {timeAgo(s.lastUsedAt)}{s.ip ? ` · ${s.ip}` : ''}</p>
            </div>
            {!s.current && <button type="button" onClick={() => revoke(s.id)} className="shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold text-red-600 cursor-pointer" style={cardBorder}>Log out</button>}
          </li>
        ))}
        {sessions === null && <li className="py-3 text-sm" style={{ color: C.muted }}>Loading...</li>}
      </ul>

      <div className="mt-3"><Notice message={message} /></div>
      <div className="mt-4 flex flex-wrap gap-3">
        {sessions?.length > 1 && <button type="button" onClick={logoutOthers} className="rounded-full border bg-white px-5 py-2.5 text-sm font-semibold cursor-pointer" style={cardBorder}>Log out other devices</button>}
        <button type="button" onClick={logoutEverywhere} className="rounded-full border border-red-300 bg-white px-5 py-2.5 text-sm font-semibold text-red-700 cursor-pointer">Log out everywhere</button>
      </div>
    </section>
  )
}

export default function Security() {
  return (
    <AccountShell title="Login & security">
      <div className="space-y-5">
        <Devices />
      </div>
    </AccountShell>
  )
}
