// Loads Razorpay's checkout script once. Resolves false when it cannot be loaded (offline, blocked).
const RAZORPAY_SRC = 'https://checkout.razorpay.com/v1/checkout.js'

export function loadRazorpay() {
  if (typeof window === 'undefined') return Promise.resolve(false)
  if (window.Razorpay) return Promise.resolve(true)
  return new Promise((resolve) => {
    const s = document.createElement('script')
    s.src = RAZORPAY_SRC
    s.onload = () => resolve(true)
    s.onerror = () => resolve(false)
    document.body.appendChild(s)
  })
}
