import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

// A QR code for a link, drawn on this device. The host shows it to the guest, who scans it to open their booking and pay.
export default function PayQr({ url, size = 176 }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let alive = true
    QRCode.toDataURL(url, { margin: 1, width: size * 2, color: { dark: '#14213D', light: '#ffffff' } }).then((d) => alive && setSrc(d)).catch(() => alive && setSrc(''))
    return () => { alive = false }
  }, [url, size])
  if (!src) return <div className="rounded-lg border border-slate-200 bg-slate-50" style={{ width: size, height: size }} aria-hidden />
  return <img src={src} alt="QR code to pay the balance" width={size} height={size} className="rounded-lg border border-slate-200 bg-white p-1" />
}
