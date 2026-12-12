import crypto from 'crypto'
import ical from 'node-ical'
import { FeedFetchError } from './safeFetch.js'
import { DAY, DEFAULT_TZ, addDays, zonedToUtc } from '../../utils/time.js'

// Turns the text of an .ics feed into plain events in Zomzo Hotel' own terms (UTC instants on the villa's calendar).
// A feed is only accepted when it is COMPLETE: a truncated or non-calendar body throws, so the caller keeps what it had.

export const MAX_EVENTS = 5000
const PAST_GRACE = DAY
const FUTURE_LIMIT_DAYS = 3 * 365

const pad = (n) => String(n).padStart(2, '0')
// node-ical builds date-only values as local midnight of this process, so they are read back with local getters
const localYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const text = (v) => String(v && typeof v === 'object' && 'val' in v ? v.val : v || '')
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex')
const valid = (d) => d instanceof Date && !Number.isNaN(d.getTime())

export const fingerprint = (startAt, endAt) => `${new Date(startAt).toISOString()}|${new Date(endAt).toISOString()}`

/**
 * Start and end instants for an all-day span, in the villa's timezone. What "all-day" means depends on the source:
 *  - 'stay'  (Airbnb, Booking.com, other booking platforms): the nights of a stay. It starts at the villa's check-in time on the
 *            first date and ends at its check-out time on the end date (DTEND is the check-out day), so a new guest can arrive that afternoon.
 *  - 'days'  (Google Calendar): whole busy days. It runs from midnight of the first date to midnight of the end date, so the
 *            day, night and full day & night bookings are all blocked on those dates and the end date itself stays free.
 */
export function allDayToInstants(villa, startDate, endDate, span = 'stay') {
  const tz = villa.timezone || DEFAULT_TZ
  if (span === 'days') return { startAt: zonedToUtc(startDate, '00:00', tz), endAt: zonedToUtc(endDate, '00:00', tz) }
  return {
    startAt: zonedToUtc(startDate, villa.checkInTime || '12:00', tz),
    endAt: zonedToUtc(endDate, villa.checkOutTime || '11:00', tz),
  }
}

/**
 * @returns {{ events: object[], invalid: number, ignored: number }}
 * Throws FeedFetchError('NOT_ICAL' | 'TRUNCATED' | 'TOO_MANY_EVENTS') when the body is not a complete calendar.
 */
export function parseFeed(body, { villa, now = new Date(), maxEvents = MAX_EVENTS, span = 'stay' } = {}) {
  const src = String(body || '').replace(/^﻿/, '').trim()
  if (!/^BEGIN:VCALENDAR/i.test(src)) throw new FeedFetchError('NOT_ICAL')
  if (!/END:VCALENDAR$/i.test(src)) throw new FeedFetchError('TRUNCATED')

  let parsed
  try { parsed = ical.sync.parseICS(src) } catch { throw new FeedFetchError('NOT_ICAL') }

  const from = new Date(now.getTime() - PAST_GRACE)
  const to = new Date(now.getTime() + FUTURE_LIMIT_DAYS * DAY)
  const byKey = new Map()
  let invalid = 0
  let ignored = 0

  const add = (ev, start, end, fullDay, recurrenceId) => {
    if (!valid(start)) { invalid++; return }
    let rawStart
    let rawEnd
    let startAt
    let endAt
    if (fullDay) {
      rawStart = localYmd(start)
      rawEnd = valid(end) ? localYmd(end) : addDays(rawStart, 1)
      if (rawEnd <= rawStart) rawEnd = addDays(rawStart, 1)
      ;({ startAt, endAt } = allDayToInstants(villa, rawStart, rawEnd, span))
    } else {
      if (!valid(end) || end <= start) { invalid++; return } // a timed event with no usable end blocks nothing we can name
      startAt = start
      endAt = end
      rawStart = start.toISOString()
      rawEnd = end.toISOString()
    }
    if (endAt < from || startAt > to) return // already over, or absurdly far away
    const uid = text(ev.uid) || `noid-${sha(`${rawStart}|${rawEnd}|${text(ev.summary)}`)}`
    const cancelled = String(ev.status || '').toUpperCase() === 'CANCELLED'
    byKey.set(`${uid}|${recurrenceId}`, {
      uid, recurrenceId, allDay: fullDay, span: fullDay ? span : 'stay', rawStart, rawEnd, startAt, endAt, cancelled,
      summary: text(ev.summary).replace(/[\r\n]+/g, ' ').trim().slice(0, 80),
      hash: sha(`${rawStart}|${rawEnd}|${cancelled}|${fullDay ? span : 'stay'}`),
    })
    if (byKey.size > maxEvents) throw new FeedFetchError('TOO_MANY_EVENTS')
  }

  for (const ev of Object.values(parsed)) {
    if (ev?.type !== 'VEVENT') continue
    // An event marked "Free" (TRANSPARENT) does not take the dates: the owner has to mark it Busy
    if (String(ev.transparency || '').toUpperCase() === 'TRANSPARENT') { ignored++; continue }
    const fullDay = ev.datetype === 'date' || Boolean(ev.start?.dateOnly)
    try {
      if (ev.rrule) {
        const instances = ical.expandRecurringEvent(ev, { from, to, expandOngoing: true, includeOverrides: true, excludeExdates: true, maxIterations: 5000 })
        for (const i of instances) add(i.event || ev, i.start, i.end, Boolean(i.isFullDay ?? fullDay), valid(i.start) ? i.start.toISOString() : '')
      } else {
        add(ev, ev.start, ev.end, fullDay, '')
      }
    } catch (err) {
      if (err instanceof FeedFetchError) throw err
      invalid++
    }
  }
  return { events: [...byKey.values()], invalid, ignored }
}
