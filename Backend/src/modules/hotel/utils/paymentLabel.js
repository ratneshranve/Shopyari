// How a booking was paid, in words the admin can scan: whole amount at once, or an advance with the balance later.
export function bookingPaymentLabel(b) {
  if (b?.paymentPlan?.type !== 'partial') return 'Full'
  if (b.balance?.status === 'Paid') return 'Partial - balance paid'
  if (b.balance?.status === 'Due') return 'Partial - balance due'
  return 'Partial'
}

// What one payment row is: the whole price, the advance, the balance, or the commission a host paid back
export const PAYMENT_KIND_LABEL = { full: 'Full payment', advance: 'Advance (partial)', balance: 'Balance (partial)', dues: 'Commission dues' }
