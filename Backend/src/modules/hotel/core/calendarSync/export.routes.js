import { Router } from 'express5'
import { rateLimit } from '../security/rateLimit.js'
import { buildIcs, isTokenShape, touchFetched, villaForToken } from './export.service.js'

// The only calendar-sync route that needs no sign-in: Airbnb, Booking.com and friends fetch it with the secret token in the URL.
// An unknown, malformed or revoked token all get the same plain 404, so the response cannot be used to guess tokens.
const router = Router()

const perIp = rateLimit({ windowMs: 60 * 1000, max: 120, key: (req) => `ics-ip:${req.ip}`, message: 'Too many requests.' })
const perToken = rateLimit({ windowMs: 60 * 1000, max: 30, key: (req) => `ics-token:${String(req.params.file).slice(0, 64)}`, message: 'Too many requests.' })

router.get('/export/:file', perIp, perToken, async (req, res, next) => {
  try {
    const token = String(req.params.file).replace(/\.ics$/i, '')
    const found = isTokenShape(token) ? await villaForToken(token) : null
    res.set({ 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' })
    if (!found) return res.status(404).type('text/plain').send('Not found')

    const { body, etag } = await buildIcs(found.villa)
    touchFetched(found.doc).catch(() => {})
    // Other platforms read it as text/calendar. Adding ?view=1 shows the same text in the browser (for checking it by eye).
    const view = req.query.view === '1'
    res.set({ 'Content-Type': view ? 'text/plain; charset=utf-8' : 'text/calendar; charset=utf-8', 'Content-Disposition': view ? 'inline' : 'inline; filename="ovistays.ics"', 'Cache-Control': 'private, max-age=60', ETag: view ? `W/${etag}` : etag })
    if (req.get('if-none-match') === etag) return res.status(304).end()
    res.send(body)
  } catch (err) {
    next(err)
  }
})

export default router
