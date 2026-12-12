import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuthStore } from '@hotelapp/core/auth/auth.store.js'
import { useUnread } from '@hotelapp/core/notifications/unread.store.js'
import { markShown, subscribe, syncSocket, wasShown } from './socket.js'
import BookingToast from './BookingToast.jsx'
import { playChime } from '@hotelapp/modules/hotel/components/useOwnerAlerts.js'

// Mounted once for the whole app. It keeps the single socket in step with the sign-in (connect after login,
// close on logout) and turns each pushed event into one admin toast (guests and hosts get a push notification instead). Screens refresh themselves with useSocketEvent.

const TONE = {
  new_booking: 'info',
  booking_accepted: 'success',
  booking_rejected: 'error',
  booking_cancelled: 'warning',
  payment_success: 'success',
  payment_failed: 'error',
  booking_status_updated: 'message',
}
const DURATION = 4500

export default function RealtimeBridge() {
  const navigate = useNavigate()

  // One connection that follows the login
  useEffect(() => {
    syncSocket()
    return useAuthStore.subscribe(syncSocket)
  }, [])

  useEffect(() => {
    const offs = Object.keys(TONE).map((event) => subscribe(event, (p) => {
      if (!p?.title || p.silent || !p.id || wasShown(p.id)) return // a refresh-only event, or this news is already on screen
      markShown(p.id)
      const { role } = useAuthStore.getState()
      // Guests and hosts are told by a push notification (see core/push), never by a toast inside the app.
      // Only the admin panel, which has no push for booking news, still shows one.
      if (role === 'admin') {
        playChime() // the admin hears new booking news too
        toast.custom((id) => (
          <BookingToast tone={TONE[p.event]} title={p.title} message={p.message} clickable
            onOpen={() => { toast.dismiss(id); navigate('/admin/hotel/bookings') }} onClose={() => toast.dismiss(id)} />
        ), { id: p.id, duration: DURATION }) // the same id replaces the toast instead of stacking a copy
      }
      if (role === 'user') useUnread.getState().load({ force: true }) // the bell count follows
    }))
    return () => offs.forEach((off) => off())
  }, [navigate])

  return null
}
