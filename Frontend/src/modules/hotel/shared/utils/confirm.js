// Asks "are you sure?" in a proper dialog instead of the browser's own pop-up (which looks plain, and different on every phone).
//   if (!(await confirmDialog('Delete this review?'))) return
//   await confirmDialog('Remove this guest?', { title: 'Remove guest', confirmText: 'Remove', tone: 'danger' })
// Resolves true (confirmed) or false (cancelled, Escape or a tap outside). <ConfirmHost /> must be on the page once; without it
// the browser's own confirm is used, so nothing ever breaks.
let show = null

export const registerConfirm = (fn) => {
  show = fn
  return () => { if (show === fn) show = null }
}

export const confirmDialog = (message, options = {}) => new Promise((resolve) => {
  if (!show) return resolve(typeof window !== 'undefined' ? window.confirm(message) : false)
  show({ message, ...options, resolve })
})
