import { useEffect } from "react"
import { createPortal } from "react-dom"
import { X } from "lucide-react"
import BackToClose from "./BackToClose.jsx"

// One photo over the whole screen. Closes with the cross, Esc, the Back button or a click.
export default function PhotoViewer({ src, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/90 p-4" onClick={onClose}>
      <BackToClose onClose={onClose} />
      <img src={src} alt="Full size" className="max-h-full max-w-full object-contain" />
      <button type="button" onClick={onClose} aria-label="Close photo" className="absolute right-3 top-3 rounded-full bg-white p-2 text-neutral-800"><X className="h-5 w-5" /></button>
    </div>,
    document.body
  )
}
