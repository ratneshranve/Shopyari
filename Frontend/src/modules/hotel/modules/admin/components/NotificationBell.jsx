import { useCallback, useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Bell, BellOff, CheckCheck, Trash2 } from "lucide-react"
import PushControl from "@hotelapp/core/push/PushControl.jsx"
import { PUSH_CHANGED } from "@hotelapp/core/push/events.js"
import { dateTime } from "@hotelapp/shared/utils/booking.js"
import { adminAPI } from "../services/adminAPI.js"

const REFRESH_MS = 60 * 1000

// The admin's notification bell: unread badge, the latest messages, mark as read, delete, and the switch for
// push notifications on this device.
export default function NotificationBell() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const [items, setItems] = useState(null)
  const ref = useRef(null)

  const loadUnread = useCallback(() => adminAPI.notificationsUnread().then((d) => setUnread(d.unread)).catch(() => {}), [])
  const loadList = useCallback(() => adminAPI.notifications({ limit: 20 }).then((d) => { setItems(d.items); setUnread(d.unread) }).catch(() => setItems([])), [])

  useEffect(() => {
    loadUnread()
    const timer = setInterval(loadUnread, REFRESH_MS)
    window.addEventListener(PUSH_CHANGED, loadUnread)
    return () => { clearInterval(timer); window.removeEventListener(PUSH_CHANGED, loadUnread) }
  }, [loadUnread])

  useEffect(() => {
    if (!open) return undefined
    loadList()
    const outside = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener("mousedown", outside)
    return () => document.removeEventListener("mousedown", outside)
  }, [open, loadList])

  const openOne = (n) => {
    if (!n.read) {
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read: true } : x)))
      setUnread((u) => Math.max(u - 1, 0))
      adminAPI.readNotification(n.id).catch(() => {})
    }
    if (n.link?.startsWith("/admin/hotel")) { setOpen(false); navigate(n.link) }
  }
  const readAll = () => { setItems((list) => list.map((x) => ({ ...x, read: true }))); setUnread(0); adminAPI.readAllNotifications().catch(() => {}) }
  const remove = (n) => {
    setItems((list) => list.filter((x) => x.id !== n.id))
    if (!n.read) setUnread((u) => Math.max(u - 1, 0))
    adminAPI.deleteNotification(n.id).catch(() => loadList())
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative h-10 w-10 rounded-full border border-neutral-200 bg-neutral-50 text-neutral-700 flex items-center justify-center hover:bg-neutral-100 transition-colors sm:h-11 sm:w-11"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      >
        <Bell className="w-5 h-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-[18px] text-white">{unread > 99 ? "99+" : unread}</span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-96 border border-neutral-200 shadow-2xl rounded-2xl overflow-hidden bg-white z-50">
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-neutral-200">
            <div>
              <p className="text-sm font-semibold text-neutral-900">Notifications</p>
              <p className="text-xs text-neutral-500">{unread > 0 ? `${unread} unread` : "Villa approvals and alerts"}</p>
            </div>
            {unread > 0 && (
              <button type="button" onClick={readAll} className="inline-flex items-center gap-1 rounded-full border border-neutral-200 px-3 py-1 text-xs font-semibold text-neutral-700 hover:bg-neutral-100">
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>
          <div className="border-b border-neutral-200 p-3"><PushControl area="admin" /></div>
          <div className="max-h-80 overflow-y-auto">
            {items === null ? (
              <p className="px-6 py-8 text-center text-sm text-neutral-500">Loading...</p>
            ) : items.length === 0 ? (
              <div className="px-6 py-10 text-center flex flex-col items-center gap-2">
                <BellOff className="w-9 h-9 text-neutral-300" />
                <p className="text-sm text-neutral-500">No notifications yet</p>
              </div>
            ) : (
              <ul>
                {items.map((n) => (
                  <li key={n.id} className={`relative border-b border-neutral-100 last:border-0 ${n.read ? "bg-white" : "bg-sky-50"}`}>
                    <button type="button" onClick={() => remove(n)} aria-label="Delete notification" className="absolute right-2 bottom-2 z-10 rounded-full p-1.5 text-neutral-400 hover:bg-neutral-200 hover:text-neutral-700"><Trash2 className="h-3.5 w-3.5" /></button>
                    <button type="button" onClick={() => openOne(n)} className="w-full px-4 py-3 pr-10 text-left hover:bg-neutral-50">
                      <p className={`text-sm text-neutral-900 ${n.read ? "font-medium" : "font-bold"}`}>{n.title}</p>
                      <p className="mt-0.5 text-xs text-neutral-600">{n.message}</p>
                      <p className="mt-1 text-[11px] text-neutral-400">{dateTime(n.createdAt)}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
