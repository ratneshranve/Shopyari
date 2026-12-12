import { dateOnly, timeOnly, MODE_LABEL } from '@hotelapp/shared/utils/booking.js'
import { safe } from '@hotelapp/shared/utils/villaPdf.js'

// The invoice of one booking as a PDF, made from what the server returns. The server works the invoice out from the
// booking and its payments each time, so downloading it again after the balance is paid gives the updated, fully paid bill.

const BRAND = [70, 120, 210]
const BRAND_SOFT = [243, 247, 254]
const INK = [20, 33, 61]
const MUTED = [100, 116, 139]
const LINE = [226, 232, 240]
const GREEN = [4, 120, 87]
const GREEN_SOFT = [220, 252, 231]
const AMBER = [180, 83, 9]
const AMBER_SOFT = [254, 243, 199]

const rs = (paise) => `Rs ${(Number(paise || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: Number(paise || 0) % 100 ? 2 : 0, maximumFractionDigits: 2 })}`
const when = (iso) => (iso ? `${dateOnly(iso)}, ${timeOnly(iso)}` : '')

export async function buildInvoicePdf(inv) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const H = 297
  const M = 14
  const R = W - M
  const CW = R - M
  let y = 0

  const fill = (c) => doc.setFillColor(c[0], c[1], c[2])
  const color = (c) => doc.setTextColor(c[0], c[1], c[2])
  const text = (s, x, size, bold, c, opts) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); color(c); doc.text(String(s), x, y, opts) }
  const hline = (yy, c = LINE, w = 0.2, x1 = M, x2 = R) => { doc.setDrawColor(c[0], c[1], c[2]); doc.setLineWidth(w); doc.line(x1, yy, x2, yy) }
  const paid = inv.status === 'Paid'
  const refunded = /refund/i.test(inv.status)
  const tone = paid ? [GREEN, GREEN_SOFT] : refunded ? [MUTED, LINE] : [AMBER, AMBER_SOFT]

  // ---- Header band ----
  fill(BRAND); doc.rect(0, 0, W, 46, 'F')
  y = 20; text(safe(inv.seller.name) || 'Zomzo Hotel', M, 20, true, [255, 255, 255])
  y = 28; text('Villa stays, booked with care', M, 9, false, [222, 234, 252])
  y = 21; text('INVOICE', R, 26, true, [255, 255, 255], { align: 'right' })
  y = 30; text(inv.number, R, 11, true, [222, 234, 252], { align: 'right' })
  y = 37; text(inv.title === 'Tax invoice' ? 'Tax invoice' : inv.title, R, 9, false, [222, 234, 252], { align: 'right' })

  // ---- Key facts ----
  y = 58
  const facts = [['Invoice date', dateOnly(inv.issuedAt)], ['Booking', inv.bookingCode], ['Last updated', dateOnly(inv.updatedAt || inv.issuedAt)]]
  facts.forEach(([k, v], i) => {
    const x = M + i * 48
    y = 56; text(k.toUpperCase(), x, 7.5, true, MUTED)
    y = 62; text(safe(v), x, 11, true, INK)
  })
  fill(tone[1]); doc.roundedRect(R - 38, 53, 38, 12, 6, 6, 'F')
  y = 60.5; text(inv.status.toUpperCase(), R - 19, 10, true, tone[0], { align: 'center' })

  // ---- Billed by / to ----
  y = 74
  const boxH = 36
  const colW = (CW - 6) / 2
  const party = (x, label, lines) => {
    fill(BRAND_SOFT); doc.roundedRect(x, y, colW, boxH, 2, 2, 'F')
    let ly = y + 8
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); color(BRAND); doc.text(label, x + 5, ly); ly += 6
    lines.filter(Boolean).forEach((l, i) => {
      for (const part of doc.splitTextToSize(l, colW - 10)) {
        if (ly > y + boxH - 3) return
        doc.setFont('helvetica', i ? 'normal' : 'bold'); doc.setFontSize(i ? 9 : 11); color(i ? MUTED : INK); doc.text(part, x + 5, ly); ly += i ? 4.6 : 5.6
      }
    })
  }
  party(M, 'BILLED BY', [safe(inv.seller.name), safe(inv.seller.address), inv.seller.gstin ? `GSTIN: ${inv.seller.gstin}` : '', safe(inv.seller.email), safe(inv.seller.phone), inv.host?.name ? `Villa hosted by ${safe(inv.host.name)}` : ''])
  party(M + colW + 6, 'BILLED TO', [safe(inv.billTo.name), inv.billTo.phone, inv.billTo.gstin ? `GSTIN: ${inv.billTo.gstin}` : '', safe(inv.billTo.address)])

  // ---- The stay ----
  y = 118
  const s = inv.stay
  const night = ['night', 'fullDayNight', 'weekly', 'monthly'].includes(s.mode)
  doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.3); doc.roundedRect(M, y, CW, 26, 2, 2, 'S')
  y += 8; text(safe(s.villa) + (s.city ? `, ${safe(s.city)}` : ''), M + 5, 12, true, INK)
  const cells = [['CHECK-IN', when(s.checkIn)], ['CHECK-OUT', when(s.checkOut)], ['STAY', `${MODE_LABEL[s.mode] || 'Stay'}${night && s.nights > 0 ? `, ${s.nights} ${s.nights === 1 ? 'night' : 'nights'}` : ''}`], ['GUESTS', s.guests ? String(s.guests) : '-']]
  const cx = [M + 5, M + 58, M + 111, M + 160]
  cells.forEach(([k, v], i) => { y = 120 + 15; text(k, cx[i], 7, true, MUTED); y += 5; text(v, cx[i], 8.5, true, INK) })

  // ---- Bill table ----
  y = 154
  const tableHead = (cols) => {
    fill(BRAND); doc.roundedRect(M, y, CW, 9, 1.5, 1.5, 'F')
    cols.forEach(([label, x, align]) => { doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(255, 255, 255); doc.text(label, x, y + 6, { align }) })
    y += 9
  }
  tableHead([['#', M + 4, 'left'], ['DESCRIPTION', M + 16, 'left'], ['AMOUNT', R - 4, 'right']])
  const rows = inv.taxPaise > 0 ? inv.lines.filter((l) => !/^GST/i.test(l.label)) : inv.lines
  rows.forEach((l, i) => {
    if (i % 2 === 1) { fill([248, 250, 252]); doc.rect(M, y, CW, 9, 'F') }
    const neg = l.amountPaise < 0
    y += 6; text(String(i + 1), M + 4, 9.5, false, MUTED); text(safe(l.label), M + 16, 9.5, false, INK); text(`${neg ? '-' : ''}${rs(Math.abs(l.amountPaise))}`, R - 4, 9.5, false, neg ? GREEN : INK, { align: 'right' })
    y += 3
  })
  hline(y, LINE, 0.3)

  // ---- Payments (left) and summary (right) ----
  y += 9
  const top = y
  const SX = 116
  const sumRow = (label, value, opts = {}) => {
    text(label, SX, opts.size || 9.5, opts.bold, opts.c || MUTED)
    text(value, R - 4, opts.size || 9.5, opts.bold, opts.c || INK, { align: 'right' })
    y += opts.gap || 7
  }
  sumRow('Subtotal', rs(inv.totalPaise - inv.taxPaise))
  if (inv.taxPaise > 0) sumRow('GST', rs(inv.taxPaise))
  fill(BRAND); doc.roundedRect(SX - 4, y - 5, R - SX + 4, 11, 1.5, 1.5, 'F')
  y += 2.2; text('TOTAL', SX, 11, true, [255, 255, 255]); text(rs(inv.totalPaise), R - 4, 11, true, [255, 255, 255], { align: 'right' }); y += 11
  sumRow('Paid so far', rs(inv.paidPaise), { c: GREEN })
  if (inv.refundedPaise > 0) sumRow('Refunded', rs(inv.refundedPaise))
  sumRow('Balance due', rs(inv.duePaise), { bold: true, size: 11, c: inv.duePaise ? AMBER : MUTED })
  const sumEnd = y

  y = top - 1
  text('PAYMENTS RECEIVED', M, 8, true, BRAND); y += 5
  const pw = SX - M - 10
  if (inv.payments.length) {
    inv.payments.forEach((p) => {
      fill(BRAND_SOFT); doc.roundedRect(M, y, pw, 13, 1.5, 1.5, 'F')
      y += 5.5; text(`${p.kind}  |  ${p.method}`, M + 3, 9, true, INK); text(rs(p.amountPaise), M + pw - 3, 9, true, GREEN, { align: 'right' })
      y += 4.5; text(`${when(p.at)}${p.ref ? `  |  ${p.ref}` : ''}`, M + 3, 7.5, false, MUTED)
      y += 6
    })
  } else {
    text('No payment received yet.', M, 9.5, false, MUTED); y += 8
  }
  if (inv.duePaise > 0 && inv.paymentPlan) {
    const msg = doc.splitTextToSize(`${rs(inv.duePaise)} is still due and can be paid from check-in time. This invoice updates automatically once it is paid.`, pw)
    text(msg, M, 8.5, false, AMBER); y += msg.length * 4.4
  }
  y = Math.max(y, sumEnd) + 4

  // ---- Add-ons: paid to the host at the villa, so listed apart from the bill ----
  const room = (h) => { if (y + h > H - 18) { doc.addPage(); y = 18 } }
  if (inv.addOns?.length) {
    const state = { Requested: 'Waiting for host', Accepted: 'To be paid at villa', Collected: 'Paid at villa' }
    y += 2; room(26)
    text('ADD-ONS (PAID AT THE VILLA)', M, 8, true, BRAND); y += 3
    tableHead([['ITEM', M + 4, 'left'], ['STATUS', 128, 'left'], ['AMOUNT', R - 4, 'right']])
    inv.addOns.forEach((a) => {
      const when = (a.dates || []).map((d) => dateOnly(d)).join(', ')
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
      const parts = doc.splitTextToSize(safe(`${a.name}${when ? ` (${when})` : ''}${a.gstPaise ? `, incl. ${a.gstRate}% GST` : ''}`), 108)
      room(parts.length * 4.4 + 5)
      y += 6; text(state[a.status] || a.status, 128, 8.5, false, a.status === 'Collected' ? GREEN : AMBER); text(a.totalPaise ? rs(a.totalPaise) : 'Free', R - 4, 9, false, INK, { align: 'right' })
      parts.forEach((part, i) => { if (i) y += 4.4; text(part, M + 4, 9, false, INK) })
      y += 3; hline(y, LINE, 0.2)
    })
    room(10)
    y += 6; text('Total at the villa (not included in the invoice total)', M + 4, 9, true, INK); text(rs(inv.addOns.reduce((sum, a) => sum + a.totalPaise, 0)), R - 4, 9.5, true, INK, { align: 'right' })
    y += 8
  }

  if (inv.deposit) {
    room(12)
    const msg = doc.splitTextToSize(`Note: a refundable security deposit of ${rs(inv.deposit.amountPaise)} is given to the host at check-in and returned at check-out. It is not part of this bill.`, CW)
    text(msg, M, 8, false, MUTED); y += msg.length * 4.2
  }

  // ---- Signature, fixed near the bottom so every invoice looks the same ----
  if (y > 228) doc.addPage() // a long list must not run into the signature
  const sy = 232
  const SXL = 128
  if (inv.host?.signature) {
    try { doc.addImage(inv.host.signature, 'PNG', SXL + 2, sy, 56, 19) } catch { /* a damaged image is left out */ }
  }
  hline(sy + 22, INK, 0.4, SXL, R)
  y = sy + 28; text('Authorised signatory', SXL, 9.5, true, INK)
  if (inv.host?.name) { y += 4.8; text(safe(inv.host.name), SXL, 8.5, false, MUTED) }
  y = sy + 6; text('Thank you for your stay!', M, 12, true, BRAND)
  y += 6; text('We hope to host you again soon.', M, 9, false, MUTED)

  // ---- Footer ----
  fill(BRAND); doc.rect(0, H - 12, W, 12, 'F')
  y = H - 4.8; text('This is a computer-generated invoice and needs no physical signature.', W / 2, 8, false, [255, 255, 255], { align: 'center' })
  return doc.output('blob')
}
