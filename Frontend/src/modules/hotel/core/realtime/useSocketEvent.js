import { useEffect, useRef } from 'react'
import { subscribe } from './socket.js'

/**
 * Runs `handler(payload)` whenever one of `events` arrives. The handler is always the latest one, and the
 * listener is removed when the screen goes away, so no listener is ever left behind or added twice.
 */
export function useSocketEvent(events, handler) {
  const latest = useRef(handler)
  latest.current = handler
  const key = [].concat(events).join('|')

  useEffect(() => {
    const offs = key.split('|').map((event) => subscribe(event, (payload) => latest.current?.(payload)))
    return () => offs.forEach((off) => off())
  }, [key])
}

// Everything that changes what a booking list or a booking page shows
// What calendar sync tells an owner: another platform's booking, a clash, a failing or out-of-date calendar
export const CALENDAR_EVENTS = ['new_external_booking', 'external_booking_cancelled', 'calendar_conflict', 'calendar_sync_failed', 'calendar_stale', 'availability_updated', 'socket_reconnected']

export const BOOKING_EVENTS = ['new_booking', 'booking_accepted', 'booking_rejected', 'booking_cancelled', 'booking_status_updated', 'payment_success', 'payment_failed', 'socket_reconnected']

/**
 * Admin screens: runs `reload` when the server says one of `scopes` changed (for example "bookings"), and again after a
 * reconnect. The message carries no data; the screen reads the fresh rows through its normal API call.
 */
export function useAdminRefresh(scopes, reload) {
  const wanted = [].concat(scopes)
  useSocketEvent(['admin_refresh', 'socket_reconnected'], (p) => {
    if (!p?.scopes || p.scopes.some((x) => wanted.includes(x))) reload()
  })
}
