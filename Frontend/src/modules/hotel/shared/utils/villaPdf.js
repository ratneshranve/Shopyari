import { assetUrl } from '@hotelapp/services/api/config.js'

// A shareable PDF of a villa, made on the guest's own phone from the PUBLIC villa data only.
// PRIVACY: this takes the object /user/villas/:id returns, and villaPdfFacts() picks the fields it needs by name.
// Nothing else is ever read, so even if a villa object carried an address, a pin or a phone number, it cannot reach the PDF.
// The street address and exact pin are shared only on a confirmed booking.

const BRAND = [0, 59, 151]
const INK = [20, 33, 61]
const MUTED = [100, 116, 139]
const LINE = [220, 229, 243]
const SOFT = [240, 245, 255]
const MAX_GALLERY = 30 // keeps the file small enough to send on WhatsApp
const MAX_REVIEWS = 12

// The standard PDF fonts cannot draw every character (for example the rupee sign or Hindi), so text is made safe first
export const safe = (v) => String(v ?? '').replace(/₹/g, 'Rs ').replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^ -ÿ\n]/g, '').replace(/[ \t]+/g, ' ').trim()
const inr = (n) => `Rs ${Number(n || 0).toLocaleString('en-IN')}`
const inrPaise = (p) => inr((Number(p) || 0) / 100)
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}...` : s)
const PER = { booking: 'per booking', night: 'per day' }
const dateText = (d) => { try { return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) } catch { return '' } }

// The prices of every booking type the villa offers, as label / value rows
function rateRows(b = {}) {
  const rows = []
  const row = (label, value, note = '') => rows.push({ label: safe(label), value: safe(value), note: safe(note) })
  const nights = (c) => (c.minNights > 1 ? `Minimum ${c.minNights} nights` : '')
  if (b.night?.enabled && b.night.basePricePaise > 0) {
    row('Night stay', `${inrPaise(b.night.basePricePaise)} / night`, [b.night.weekendPricePaise > 0 && `Sat & Sun ${inrPaise(b.night.weekendPricePaise)}`, nights(b.night), b.checkInTime && `Check-in ${b.checkInTime}, check-out ${b.checkOutTime}`].filter(Boolean).join('  |  '))
  }
  if (b.weekly?.enabled && b.weekly.pricePerNightPaise > 0) row('Weekly stay', `${inrPaise(b.weekly.pricePerNightPaise)} / night`, nights(b.weekly))
  if (b.monthly?.enabled && b.monthly.pricePerNightPaise > 0) row('Monthly stay', `${inrPaise(b.monthly.pricePerNightPaise)} / night`, nights(b.monthly))
  if (b.cleaningFeePaise > 0) row('Cleaning fee', inrPaise(b.cleaningFeePaise), 'Charged once per booking')
  if (b.securityDepositPaise > 0) row('Security deposit', inrPaise(b.securityDepositPaise), 'Refundable, handed to the host at check-in. Not paid on Zomzo Hotel.')
  return rows
}

/** The only villa fields that go into the PDF, as plain text. Exported so a test can prove nothing private is included. */
export function villaPdfFacts(villa, url) {
  const v = villa || {}
  const facts = [
    v.bedrooms > 0 && `${v.bedrooms} bedroom${v.bedrooms > 1 ? 's' : ''}`,
    v.bathrooms > 0 && `${v.bathrooms} bathroom${v.bathrooms > 1 ? 's' : ''}`,
    v.maxGuests > 0 && `Up to ${v.maxGuests} guests`,
  ].filter(Boolean)
  const p = v.policies || {}
  const b = v.booking || {}
  const photos = (v.photos || []).filter((x) => x?.url)
  const groups = new Map()
  for (const a of v.amenities || []) {
    const name = safe(a?.name)
    if (!name) continue
    const cat = safe(a?.category) || 'Amenities'
    groups.set(cat, [...(groups.get(cat) || []), name])
  }
  const rv = v.reviews || {}
  return {
    title: safe(v.name),
    type: safe(v.propertyType),
    place: safe(v.location), // area, city and state only
    rating: v.rating > 0 ? `${Number(v.rating).toFixed(1)} (${v.reviewCount || 0} review${v.reviewCount === 1 ? '' : 's'})` : '',
    price: v.price > 0 ? `From ${inr(v.price)} / night` : '',
    facts,
    groups: (v.groupTypes || []).map(safe).filter(Boolean),
    description: clip(safe(v.description), 3000),
    highlights: (v.highlights || []).map((h) => safe([h.title, h.subtitle].filter(Boolean).join(' - '))).filter(Boolean),
    rates: rateRows(b),
    addOns: (b.extras || []).map((x) => ({ name: safe(x.name), price: inrPaise(x.pricePaise), per: PER[x.per] || 'per booking', optional: x.optional !== false, description: safe(x.description) })).filter((x) => x.name),
    spaces: (v.spaces || []).map((s) => ({ name: safe(s.name), details: clip(safe(s.details), 240), image: s.image || '' })).filter((s) => s.name || s.details),
    amenityGroups: [...groups].map(([category, names]) => ({ category, names })),
    amenities: (v.amenities || []).map((a) => safe(a.name)).filter(Boolean),
    rules: (v.houseRules || []).map(safe).filter(Boolean).slice(0, 25),
    policies: [
      p.checkIn && `Check-in: ${safe(p.checkIn)}`,
      p.checkOut && `Check-out: ${safe(p.checkOut)}`,
      p.cancellation && `Cancellation: ${clip(safe(p.cancellation), 400)}`,
      p.payment && `Payment: ${clip(safe(p.payment), 300)}`,
      p.securityDeposit && `Security deposit: ${clip(safe(p.securityDeposit), 400)}`,
    ].filter(Boolean),
    // the first photo is the cover; every photo (up to a limit) goes into the gallery, grouped by its category
    photos: photos.slice(0, 1).map((x) => x.url),
    gallery: photos.slice(0, MAX_GALLERY).map((x) => ({ url: x.url, category: safe(x.category) || 'Photos' })),
    photoCount: photos.length,
    reviews: {
      average: Number(rv.average) || 0,
      count: Number(rv.count) || 0,
      distribution: rv.distribution || {},
      items: (rv.items || []).slice(0, MAX_REVIEWS).map((r) => ({ name: safe(r.name) || 'Guest', rating: Math.max(0, Math.min(5, Number(r.rating) || 0)), date: dateText(r.date), comment: clip(safe(r.comment), 450) })).filter((r) => r.rating > 0),
    },
    url,
  }
}

// Loads a picture, crops it to the box's shape and shrinks it, so the PDF stays small. A picture that cannot be read is skipped.
export function loadPhoto(path, ratio, maxWidth = 900) {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        let sw = img.naturalWidth
        let sh = sw / ratio
        if (sh > img.naturalHeight) { sh = img.naturalHeight; sw = sh * ratio }
        const sx = (img.naturalWidth - sw) / 2
        const sy = (img.naturalHeight - sh) / 2
        const w = Math.min(maxWidth, Math.round(sw))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = Math.round(w / ratio)
        canvas.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.72))
      } catch { resolve(null) }
    }
    img.onerror = () => resolve(null)
    img.src = assetUrl(path)
  })
}

/** Builds the PDF and returns it as a Blob. `url` is the public link to the villa page. */
export async function buildVillaPdf(villa, url) {
  const [{ jsPDF }, QRCode] = await Promise.all([import('jspdf'), import('qrcode').then((m) => m.default || m)])
  const f = villaPdfFacts(villa, url)
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const H = 297
  const M = 14
  const CW = W - M * 2
  let y = 0

  // the pictures: the cover, the rooms, and the whole gallery (loaded together, a few at a time is not needed on a phone)
  const GAL_COLS = 3
  const GAL_GAP = 3
  const galSide = (CW - GAL_GAP * (GAL_COLS - 1)) / GAL_COLS
  const [coverData, galleryData, spaceData] = await Promise.all([
    Promise.all(f.photos.map((p) => loadPhoto(p, CW / 82, 1100))),
    Promise.all(f.gallery.map((g) => loadPhoto(g.url, 4 / 3, 520))),
    Promise.all(f.spaces.map((s) => (s.image ? loadPhoto(s.image, 4 / 3, 420) : Promise.resolve(null)))),
  ])
  const qr = await QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: '#14213D', light: '#ffffff' } }).catch(() => null)

  const color = (c) => doc.setTextColor(c[0], c[1], c[2])
  const room = (h) => { if (y + h > H - 18) { doc.addPage(); y = 16 } }
  const heading = (text) => {
    room(16)
    y += 5
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); color(BRAND)
    doc.text(text, M, y)
    doc.setDrawColor(BRAND[0], BRAND[1], BRAND[2]); doc.setLineWidth(0.5); doc.line(M, y + 1.8, M + 14, y + 1.8)
    y += 7.5
  }
  const subheading = (text) => { room(10); doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); color(INK); doc.text(text, M, y); y += 5.5 }
  const paragraph = (text, size = 10, c = INK) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(size); color(c)
    for (const line of doc.splitTextToSize(text, CW)) { room(5.4); doc.text(line, M, y); y += 5 }
    y += 1
  }
  const bullets = (items) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); color(INK)
    for (const item of items) {
      const lines = doc.splitTextToSize(item, CW - 5)
      lines.forEach((line, i) => { room(5.4); if (i === 0) doc.text('-', M + 1, y); doc.text(line, M + 5, y); y += 5 })
    }
    y += 1
  }

  // brand band
  doc.setFillColor(BRAND[0], BRAND[1], BRAND[2]); doc.rect(0, 0, W, 16, 'F')
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(255, 255, 255); doc.text('Zomzo Hotel', M, 10.5)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text('Villa details', W - M, 10.5, { align: 'right' })
  y = 22

  // cover photo
  if (coverData[0]) { doc.addImage(coverData[0], 'JPEG', M, y, CW, 82); y += 82 + 7 }

  // title block
  doc.setFont('helvetica', 'bold'); doc.setFontSize(20); color(INK)
  for (const line of doc.splitTextToSize(f.title || 'Villa', CW)) { doc.text(line, M, y); y += 8.5 }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); color(MUTED)
  const sub = [f.type, f.place].filter(Boolean).join('  |  ')
  if (sub) { doc.text(sub, M, y); y += 5.5 }
  if (f.rating) { doc.text(`Rating ${f.rating}`, M, y); y += 5.5 }
  if (f.price) { doc.setFont('helvetica', 'bold'); doc.setFontSize(14); color(BRAND); y += 1.5; doc.text(f.price, M, y); y += 7 }
  if (f.facts.length) { doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); color(INK); doc.text(f.facts.join('   |   '), M, y); y += 6 }
  if (f.groups.length) { doc.setFontSize(10); color(MUTED); doc.text(`Welcomes: ${f.groups.join(', ')}`, M, y); y += 6 }

  if (f.highlights.length) { heading('Highlights'); bullets(f.highlights) }
  if (f.description) { heading('About this villa'); paragraph(f.description) }

  // rates and add-ons
  if (f.rates.length) {
    heading('Rates')
    for (const r of f.rates) {
      room(f.rates.length ? 13 : 8)
      doc.setFillColor(SOFT[0], SOFT[1], SOFT[2]); doc.roundedRect(M, y - 4.2, CW, r.note ? 11.5 : 7.5, 1.5, 1.5, 'F')
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); color(INK); doc.text(r.label, M + 3, y)
      doc.setTextColor(BRAND[0], BRAND[1], BRAND[2]); doc.text(r.value, W - M - 3, y, { align: 'right' })
      if (r.note) { doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); color(MUTED); doc.text(clip(r.note, 120), M + 3, y + 4.6) }
      y += r.note ? 14 : 10
    }
    paragraph('Prices are before taxes. The final amount is shown when you choose your dates on Zomzo Hotel.', 8.5, MUTED)
  }
  if (f.addOns.length) {
    heading('Add-ons (optional extras)')
    for (const a of f.addOns) {
      room(a.description ? 13 : 8)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); color(INK); doc.text(a.name, M + 1, y)
      doc.setTextColor(BRAND[0], BRAND[1], BRAND[2]); doc.text(`${a.price}  ${a.per}`, W - M, y, { align: 'right' })
      y += 4.6
      if (a.description) { doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); color(MUTED); doc.text(clip(a.description, 130), M + 1, y); y += 4.4 }
      doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.2); doc.line(M, y, W - M, y)
      y += 4
    }
  }

  // rooms and spaces, with their pictures
  if (f.spaces.length) {
    heading('Rooms and spaces')
    f.spaces.forEach((s, i) => {
      const img = spaceData[i]
      const h = img ? 30 : 12
      room(h + 4)
      if (img) doc.addImage(img, 'JPEG', M, y, 40, 30)
      const tx = img ? M + 45 : M
      doc.setFont('helvetica', 'bold'); doc.setFontSize(11); color(INK); doc.text(s.name || 'Space', tx, y + 5)
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); color(MUTED)
      const lines = doc.splitTextToSize(s.details, W - M - tx)
      lines.slice(0, 5).forEach((line, j) => doc.text(line, tx, y + 11 + j * 4.6))
      y += h + 4
    })
  }

  // amenities, grouped
  if (f.amenityGroups.length) {
    heading('Amenities')
    for (const g of f.amenityGroups) { subheading(g.category); paragraph(g.names.join('  -  '), 9.5) }
  }

  // the whole gallery, grouped by category
  if (f.gallery.length) {
    heading(`Photo gallery (${f.photoCount} photo${f.photoCount === 1 ? '' : 's'})`)
    const cats = [...new Set(f.gallery.map((g) => g.category))]
    for (const cat of cats) {
      const idx = f.gallery.map((g, i) => (g.category === cat && galleryData[i] ? i : -1)).filter((i) => i >= 0)
      if (!idx.length) continue
      subheading(cat)
      for (let i = 0; i < idx.length; i += GAL_COLS) {
        room(galSide * 0.75 + 4)
        idx.slice(i, i + GAL_COLS).forEach((n, c) => doc.addImage(galleryData[n], 'JPEG', M + c * (galSide + GAL_GAP), y, galSide, galSide * 0.75))
        y += galSide * 0.75 + GAL_GAP
      }
      y += 2
    }
    if (f.photoCount > f.gallery.length) paragraph(`${f.photoCount - f.gallery.length} more photo${f.photoCount - f.gallery.length === 1 ? '' : 's'} on the villa page.`, 9, MUTED)
  }

  // reviews
  if (f.reviews.count > 0 || f.reviews.items.length) {
    heading('Guest reviews')
    room(30)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(26); color(INK); doc.text(f.reviews.average ? f.reviews.average.toFixed(1) : '-', M, y + 8)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); color(MUTED); doc.text(`${f.reviews.count} review${f.reviews.count === 1 ? '' : 's'}`, M, y + 13.5)
    const total = Math.max(1, f.reviews.count)
    ;[5, 4, 3, 2, 1].forEach((star, i) => {
      const n = Number(f.reviews.distribution?.[star]) || 0
      const by = y + i * 5
      doc.setFontSize(8.5); color(MUTED); doc.text(`${star}`, M + 38, by + 3)
      doc.setFillColor(LINE[0], LINE[1], LINE[2]); doc.roundedRect(M + 43, by, 90, 3, 1, 1, 'F')
      if (n) { doc.setFillColor(BRAND[0], BRAND[1], BRAND[2]); doc.roundedRect(M + 43, by, Math.max(2, (90 * n) / total), 3, 1, 1, 'F') }
      doc.text(`${n}`, M + 136, by + 3)
    })
    y += 29
    for (const r of f.reviews.items) {
      const lines = r.comment ? doc.splitTextToSize(r.comment, CW - 4) : []
      room(10 + lines.length * 4.6)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); color(INK); doc.text(r.name, M, y)
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); color(MUTED); doc.text(`${r.rating}/5${r.date ? `  |  ${r.date}` : ''}`, W - M, y, { align: 'right' })
      y += 5
      doc.setFontSize(9.5); color(INK)
      for (const line of lines) { doc.text(line, M + 2, y); y += 4.6 }
      doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.2); doc.line(M, y, W - M, y)
      y += 4.5
    }
    if (f.reviews.count > f.reviews.items.length) paragraph(`Read all ${f.reviews.count} reviews on the villa page.`, 9, MUTED)
  }

  if (f.rules.length) { heading('House rules'); bullets(f.rules) }
  if (f.policies.length) { heading('Policies'); bullets(f.policies) }

  // booking link and QR code, together at the end of the last page
  room(46)
  y += 6
  doc.setFillColor(SOFT[0], SOFT[1], SOFT[2]); doc.setDrawColor(201, 219, 255); doc.roundedRect(M, y, CW, 38, 3, 3, 'FD')
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13); color(INK); doc.text('Book this villa on Zomzo Hotel', M + 6, y + 10)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); color(MUTED)
  doc.text('Scan the code, or tap the link to see dates and prices.', M + 6, y + 16.5)
  doc.setFontSize(9); color(BRAND)
  const shown = doc.splitTextToSize(url, CW - 52)
  doc.textWithLink(shown[0] + (shown.length > 1 ? '...' : ''), M + 6, y + 26, { url })
  doc.setFontSize(8); color(MUTED); doc.text('The exact location is shared after your booking is confirmed.', M + 6, y + 32.5)
  if (qr) doc.addImage(qr, 'PNG', M + CW - 33, y + 3, 32, 32)

  // page numbers
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); color(MUTED)
    doc.text(`${clip(f.title, 60)}  |  Zomzo Hotel`, M, H - 8)
    doc.text(`Page ${i} of ${pages}`, W - M, H - 8, { align: 'right' })
  }

  return doc.output('blob')
}
