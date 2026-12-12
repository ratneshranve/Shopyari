// Hands a PDF to the phone's share sheet (so the guest picks WhatsApp and a contact). Where files cannot be shared, for
// example on a computer, it downloads the file instead. No WhatsApp API is involved.
// Returns 'shared', 'cancelled' (the guest closed the sheet) or 'downloaded'.
//
// Inside the Flutter app (flutter_inappwebview) the WebView cannot open the share sheet with a file, so the page gives the
// file to the app instead, through the handler `shareFile`:
//   callHandler('shareFile', { filename, mimeType, base64, title, text })  ->  true (shared), 'cancelled', or false / nothing (cannot)
// If the app has no such handler (an older app), the file is downloaded like on a computer.

const toBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(blob)
})

async function shareThroughApp(blob, filename, { title, text }) {
  const bridge = typeof window !== 'undefined' ? window.flutter_inappwebview : undefined
  if (!bridge?.callHandler) return null
  try {
    const answer = await bridge.callHandler('shareFile', { filename, mimeType: 'application/pdf', base64: await toBase64(blob), title: title || '', text: text || '' })
    if (answer === true || answer === 'shared') return 'shared'
    if (answer === 'cancelled') return 'cancelled'
  } catch { /* the app could not share it: download instead */ }
  return null
}

export async function shareFile(blob, filename, { title, text } = {}) {
  const viaApp = await shareThroughApp(blob, filename, { title, text })
  if (viaApp) return viaApp

  const file = new File([blob], filename, { type: 'application/pdf' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title, text })
      return 'shared'
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled'
      // The browser refused to open the share sheet (the tap was too long ago, or sharing is blocked here): save the file instead
    }
  }
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1500)
  return 'downloaded'
}

export const pdfName = (title, fallback = 'villa') => `${String(title || fallback).replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || fallback}.pdf`

// Saves a PDF to the device without opening the share sheet.
// Inside the app the WebView cannot save a file from a link, so the page asks the app to save it, through the handler saveFile:
//   callHandler('saveFile', { filename, mimeType, base64 })  ->  true (saved)
// An app without that handler gets the share sheet instead (its options include saving to the phone). Returns 'saved' or 'shared'.
export async function downloadFile(blob, filename) {
  const bridge = typeof window !== 'undefined' ? window.flutter_inappwebview : undefined
  if (bridge?.callHandler) {
    try {
      const answer = await bridge.callHandler('saveFile', { filename, mimeType: blob.type || 'application/pdf', base64: await toBase64(blob) })
      if (answer === true || answer === 'saved') return 'saved'
    } catch { /* the app has no saveFile handler: use the share sheet below */ }
    const viaApp = await shareThroughApp(blob, filename, { title: filename })
    if (viaApp === 'shared') return 'shared'
    if (viaApp === 'cancelled') return 'cancelled'
  }
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1500)
  return 'saved'
}
