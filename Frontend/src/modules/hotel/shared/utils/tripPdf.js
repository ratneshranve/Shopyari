import { dateOnly, timeOnly, MODE_LABEL } from '@hotelapp/shared/utils/booking.js'
import { loadPhoto, safe } from '@hotelapp/shared/utils/villaPdf.js'

// A PDF of one confirmed booking, to send to the family or friends who are travelling too. Made on the guest's phone from the
// booking the server returned. The server only includes the place, directions and contacts once the booking is confirmed and
// paid, so a pending or cancelled booking gives this nothing to print.
// NOT in the PDF, on purpose: the check-in code (it belongs to the person who booked), prices and payment details.

const BRAND = [0, 59, 151]
const INK = [20, 33, 61]
const MUTED = [100, 116, 139]

/** The only booking fields that go into the PDF, as plain text. Exported so a test can prove the code and prices stay out. */
export function tripPdfFacts(b) {
  const loc = b?.exactLocation
  if (!loc) return null // nothing to share until the booking is confirmed and paid
  const night = ['night', 'fullDayNight', 'weekly', 'monthly'].includes(b.mode)
  return {
    villa: safe(b.villaName),
    code: safe(b.code),
    kind: safe(MODE_LABEL[b.mode] || ''),
    arrive: `${dateOnly(b.checkIn)}, ${timeOnly(b.checkIn)}`,
    leave: night || dateOnly(b.checkOut) !== dateOnly(b.checkIn) ? `${dateOnly(b.checkOut)}, ${timeOnly(b.checkOut)}` : timeOnly(b.checkOut),
    nights: night && b.nights > 0 ? `${b.nights} ${b.nights === 1 ? 'night' : 'nights'}` : '',
    guests: b.guests > 0 ? `${b.guests} ${b.guests === 1 ? 'guest' : 'guests'}${b.groupType ? ` (${safe(b.groupType)})` : ''}` : '',
    address: safe(loc.address),
    directionsUrl: loc.directionsUrl || '',
    instructions: safe(loc.checkInInstructions),
    parking: safe(loc.parkingInfo),
    host: b.host?.phone ? { name: safe(b.host.name) || 'Host', phone: safe(b.host.phone) } : null,
    careTaker: b.careTaker?.phone ? { name: safe(b.careTaker.name) || 'Caretaker', phone: safe(b.careTaker.phone) } : null,
    deposit: b.deposit?.amountPaise > 0 && ['Due', 'Collected'].includes(b.deposit.status)
      ? `Refundable security deposit of Rs ${(b.deposit.amountPaise / 100).toLocaleString('en-IN')}, given to the host at check-in and returned at check-out.`
      : '',
    photo: b.image || '',
  }
}

/** Builds the trip PDF and returns it as a Blob, or null when the booking has no place to share yet. */
export async function buildTripPdf(b) {
  const f = tripPdfFacts(b)
  if (!f) return null
  const [{ jsPDF }, QRCode] = await Promise.all([import('jspdf'), import('qrcode').then((m) => m.default || m)])
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const H = 297
  const M = 14
  const CW = W - M * 2
  let y = 0

  const photo = f.photo ? await loadPhoto(f.photo, CW / 62, 1000) : null
  const qr = f.directionsUrl ? await QRCode.toDataURL(f.directionsUrl, { margin: 1, width: 360 }).catch(() => null) : null

  const color = (c) => doc.setTextColor(c[0], c[1], c[2])
  const room = (h) => { if (y + h > H - 16) { doc.addPage(); y = 16 } }
  const heading = (text) => {
    room(14); y += 4
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); color(BRAND); doc.text(text, M, y)
    doc.setDrawColor(BRAND[0], BRAND[1], BRAND[2]); doc.setLineWidth(0.4); doc.line(M, y + 1.6, M + 12, y + 1.6)
    y += 6.5
  }
  const paragraph = (text) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); color(INK)
    for (const line of doc.splitTextToSize(text, CW)) { room(5.6); doc.text(line, M, y); y += 5.2 }
    y += 1
  }
  const pair = (label, value) => {
    if (!value) return
    room(6)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); color(MUTED); doc.text(label, M, y)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); color(INK); doc.text(String(value), M + 34, y)
    y += 6
  }
  const contact = (label, c) => {
    if (!c) return
    room(7)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); color(MUTED); doc.text(label, M, y)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); color(INK); doc.text(c.name, M + 34, y)
    color(BRAND); doc.textWithLink(c.phone, M + 34 + doc.getTextWidth(`${c.name}   `), y, { url: `tel:${c.phone.replace(/[^\d+]/g, '')}` })
    y += 6
  }

  doc.setFillColor(BRAND[0], BRAND[1], BRAND[2]); doc.rect(0, 0, W, 16, 'F')
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(255, 255, 255); doc.text('Zomzo Hotel', M, 10.5)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text('Trip details', W - M, 10.5, { align: 'right' })
  y = 22

  if (photo) { doc.addImage(photo, 'JPEG', M, y, CW, 62); y += 62 + 7 }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(20); color(INK)
  for (const line of doc.splitTextToSize(f.villa || 'Your villa', CW)) { doc.text(line, M, y); y += 8.5 }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); color(MUTED)
  doc.text(`Booking ${f.code}${f.kind ? `  |  ${f.kind} stay` : ''}`, M, y); y += 4

  heading('Your stay')
  pair('Check-in', f.arrive)
  pair('Check-out', f.leave)
  pair('Duration', f.nights)
  pair('Guests', f.guests)

  heading('Where to go')
  paragraph(f.address || 'Ask the host for the address.')
  if (f.directionsUrl) {
    room(8)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); color(BRAND)
    doc.textWithLink('Get directions in Google Maps', M, y, { url: f.directionsUrl })
    y += 7
    if (qr) { room(40); doc.addImage(qr, 'PNG', M, y, 32, 32); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); color(MUTED); doc.text('Scan for directions', M + 36, y + 17); y += 36 }
  }

  if (f.instructions) { heading('Check-in instructions'); paragraph(f.instructions) }
  if (f.parking) { heading('Parking'); paragraph(f.parking) }
  if (f.host || f.careTaker) {
    heading('Who to call')
    contact('Host', f.host)
    contact('Caretaker', f.careTaker)
  }
  if (f.deposit) { heading('Security deposit'); paragraph(f.deposit) }

  room(14)
  y += 6
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); color(MUTED)
  doc.text('Shared from Zomzo Hotel. Please keep the address and check-in details private.', M, y)
  return doc.output('blob')
}
