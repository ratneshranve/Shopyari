import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@hotelapp/services/api/axios.js'
import { loadRazorpay } from '@hotelapp/shared/utils/razorpay.js'
import { formatPaise } from '@hotelapp/shared/utils/booking.js'
import { ownerAPI } from '../services/ownerAPI.js'
import { Btn } from './ui.jsx'

// Pays all of the host's commission dues in one payment. With Razorpay keys on the server this opens Razorpay checkout; in
// development without keys it records a clearly labelled test payment. The server checks the payment itself either way.
export default function DuesPayButton({ amountPaise, onPaid, size = 'md' }) {
  const [busy, setBusy] = useState(false)

  const pay = async () => {
    setBusy(true)
    try {
      const order = await ownerAPI.payDues()
      if (order.mode === 'mock') {
        await ownerAPI.mockDues()
        toast.success('Dues paid. Thank you!')
        onPaid?.()
        return setBusy(false)
      }
      if (!(await loadRazorpay())) throw new Error('Could not load the payment window. Check your connection.')
      const rz = new window.Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amountPaise,
        currency: order.currency,
        name: 'Zomzo Hotel',
        description: 'Commission dues',
        theme: { color: '#003B97' },
        handler: async (r) => {
          try {
            await ownerAPI.verifyDues({ orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature })
            toast.success('Dues paid. Thank you!')
            onPaid?.()
          } catch (err) {
            toast.error(errorMessage(err))
          } finally {
            setBusy(false)
          }
        },
        modal: { ondismiss: () => setBusy(false) },
      })
      rz.on('payment.failed', (r) => { toast.error(r.error?.description || 'Payment failed'); setBusy(false) })
      rz.open()
    } catch (err) {
      toast.error(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Btn size={size} onClick={pay} disabled={busy || !amountPaise}>
      {busy && <Loader2 className="h-4 w-4 animate-spin" />} Pay dues {formatPaise(amountPaise)}
    </Btn>
  )
}
