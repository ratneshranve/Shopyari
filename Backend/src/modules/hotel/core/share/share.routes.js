import { Router } from 'express5'
import mongoose from 'mongoose'
import Hotel from '../../models/Hotel.model.js'
import { inActiveState } from '../../utils/activeStates.js'
import { publicPlace } from '../../utils/approxLocation.js'
import { env } from '../../config/env.js'
import { rateLimit } from '../security/rateLimit.js'

// A page for WhatsApp, Facebook, X and the like. Their link previews do not run JavaScript, so the React app cannot give
// them a title and picture; this page does, and sends real visitors straight on to the villa page.
// PRIVACY: it uses the same public fields as the villa page (area names only). No address, pin, pincode or phone number.

const router = Router()
router.use(rateLimit({ windowMs: 60 * 1000, max: 120 }))

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)
const base = (u) => String(u || '').replace(/\/+$/, '')

// An uploaded picture is stored as /uploads/x.webp; a preview needs a full web address a crawler can open
const absolute = (path) => {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
  return `${base(env.publicApiUrl)}${path.startsWith('/') ? '' : '/'}${path}`
}

const page = (status, head, body) => ({ status, html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}</head><body style="font-family:system-ui,sans-serif;text-align:center;padding:48px 16px">${body}</body></html>` })

// GET /share/villas/:id
router.get('/villas/:id', async (req, res, next) => {
  try {
    const { id } = req.params
    const home = base(env.corsOrigin)
    const villa = mongoose.isValidObjectId(id) ? await Hotel.findOne({ _id: id, status: 'Active', ...(await inActiveState()) }).lean() : null
    res.set('Cache-Control', 'public, max-age=300')
    if (!villa) {
      const out = page(404, `<title>Villa not found | Zomzo Hotel</title><meta name="robots" content="noindex"><meta http-equiv="refresh" content="3;url=${esc(home)}/villas">`, `<h1>This villa is not available</h1><p><a href="${esc(home)}/villas">Browse villas on Zomzo Hotel</a></p>`)
      return res.status(out.status).type('html').send(out.html)
    }

    const target = `${home}/hotel/villas/${villa._id}` // Zomzo Hotel guest pages live under /hotel
    const self = `${base(env.publicApiUrl)}/share/villas/${villa._id}` // served by the Shopyari backend
    const place = publicPlace(villa)
    const title = clip(`${villa.name}${place ? ` | ${place}` : ''}`, 90)
    const facts = [
      villa.bedrooms > 0 && `${villa.bedrooms} bedroom${villa.bedrooms > 1 ? 's' : ''}`,
      villa.maxGuests > 0 && `up to ${villa.maxGuests} guests`,
      villa.startingPrice > 0 && `from ₹${Number(villa.startingPrice).toLocaleString('en-IN')} / night`,
    ].filter(Boolean).join(' · ')
    const description = clip([facts, (villa.description || '').replace(/\s+/g, ' ').trim()].filter(Boolean).join('. '), 200) || 'A villa on Zomzo Hotel'
    const image = absolute(villa.coverImage || villa.gallery?.[0]?.url)

    const head = [
      `<title>${esc(title)}</title>`,
      `<meta name="description" content="${esc(description)}">`,
      '<meta property="og:type" content="website">',
      '<meta property="og:site_name" content="Zomzo Hotel">',
      `<meta property="og:title" content="${esc(title)}">`,
      `<meta property="og:description" content="${esc(description)}">`,
      `<meta property="og:url" content="${esc(self)}">`,
      image && `<meta property="og:image" content="${esc(image)}">`,
      image && `<meta property="og:image:alt" content="${esc(villa.name)}">`,
      `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
      `<meta name="twitter:title" content="${esc(title)}">`,
      `<meta name="twitter:description" content="${esc(description)}">`,
      image && `<meta name="twitter:image" content="${esc(image)}">`,
      `<link rel="canonical" href="${esc(target)}">`,
      // people are sent to the real villa page at once; a meta refresh needs no script
      `<meta http-equiv="refresh" content="0;url=${esc(target)}">`,
    ].filter(Boolean).join('')
    const out = page(200, head, `<p>Opening <a href="${esc(target)}">${esc(villa.name)}</a> on Zomzo Hotel…</p>`)
    res.status(out.status).type('html').send(out.html)
  } catch (err) { next(err) }
})

export default router
