import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@hotelapp/services/api/axios.js'
import { useAsync } from '../components/useAsync.js'
import { Btn, Card, ErrorBox, Spinner } from '../components/ui.jsx'
import { ownerAPI } from '../services/ownerAPI.js'

// The host draws their signature with a finger, a pen or the mouse. It is printed above "Authorised signatory" on the invoices.
const W = 600
const H = 200

export default function SignaturePage() {
  const { data: p, error, loading, reload } = useAsync(() => ownerAPI.profile(), [])
  const canvas = useRef(null)
  const drawing = useRef(false)
  const [drawn, setDrawn] = useState(false)
  const [busy, setBusy] = useState(false)

  const ctx = () => {
    const c = canvas.current.getContext('2d')
    c.lineWidth = 3; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#14213d'
    return c
  }
  const point = (e) => {
    const r = canvas.current.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }
  }
  const start = (e) => {
    e.preventDefault()
    canvas.current.setPointerCapture?.(e.pointerId)
    drawing.current = true
    const { x, y } = point(e)
    const c = ctx(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + 0.1, y + 0.1); c.stroke()
    setDrawn(true)
  }
  const move = (e) => {
    if (!drawing.current) return
    e.preventDefault()
    const { x, y } = point(e)
    const c = ctx(); c.lineTo(x, y); c.stroke()
  }
  const stop = () => { drawing.current = false }
  const clear = () => { canvas.current.getContext('2d').clearRect(0, 0, W, H); setDrawn(false) }

  // Show the saved signature on the pad so the host can see it, or replace it
  useEffect(() => {
    if (!p?.signature || !canvas.current) return
    const img = new Image()
    img.onload = () => { canvas.current?.getContext('2d').drawImage(img, 0, 0, W, H) }
    img.src = p.signature
  }, [p?.signature])

  if (loading && !p) return <Spinner />
  if (error) return <ErrorBox message={error} onRetry={reload} />

  const save = async () => {
    setBusy(true)
    try {
      await ownerAPI.saveProfile({ signature: drawn || p.signature ? canvas.current.toDataURL('image/png') : '' })
      toast.success('Signature saved. It will show on your invoices.')
      reload()
    } catch (err) { toast.error(errorMessage(err)) } finally { setBusy(false) }
  }
  const remove = async () => {
    setBusy(true)
    try { await ownerAPI.saveProfile({ signature: '' }); clear(); toast.success('Signature removed'); reload() } catch (err) { toast.error(errorMessage(err)) } finally { setBusy(false) }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link to="/hotel-partner/profile" className="inline-flex items-center gap-1 text-sm font-semibold text-sky-700"><ChevronLeft className="h-4 w-4" /> Profile</Link>
      <h1 className="text-2xl font-bold text-slate-900">Invoice signature</h1>
      <p className="text-sm text-slate-500">Sign in the box below with your finger or mouse. It is printed on the invoice of every booking at your villas.</p>
      <Card>
        <div className="relative overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-white">
          <canvas ref={canvas} width={W} height={H} className="block w-full touch-none cursor-crosshair"
            onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} />
          {!drawn && !p.signature && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-300">Sign here</span>}
          <span className="pointer-events-none absolute inset-x-6 bottom-6 border-t border-slate-200" />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Btn loading={busy} disabled={!drawn} onClick={save}>Save signature</Btn>
          <Btn variant="outline" disabled={busy} onClick={clear}>Clear</Btn>
          {p.signature && <Btn variant="outline" disabled={busy} onClick={remove}>Remove saved</Btn>}
        </div>
      </Card>
    </div>
  )
}
