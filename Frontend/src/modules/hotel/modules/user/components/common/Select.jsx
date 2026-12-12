import { Children, isValidElement, useEffect, useState } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'

// A drop-in replacement for <select> on the guest side. A phone opens its own plain dark list for a real <select>, which does not
// look like the app. This one shows the chosen option on the field and opens a clean card in the middle of the screen
// with the app's colours. It takes the same props as <select> (value, onChange, className, style, aria-label, <option> children),
// and onChange gets { target: { value } } just like a real one, so the pages that use it need no other change.
const BRAND = '#003B97'
const BORDER = '#DCE5F3'

function optionsOf(children) {
  const out = []
  Children.toArray(children).forEach((c) => {
    if (isValidElement(c) && c.type === 'option') out.push({ value: String(c.props.value ?? c.props.children ?? ''), label: c.props.children, disabled: Boolean(c.props.disabled) })
  })
  return out
}

export default function Select({ value, onChange, children, className = '', style, 'aria-label': ariaLabel, disabled = false, title, ...rest }) {
  const [open, setOpen] = useState(false)
  const options = optionsOf(children)
  const current = options.find((o) => o.value === String(value ?? ''))
  const heading = title || ariaLabel || 'Choose'

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey) }
  }, [open])

  const pick = (o) => {
    if (o.disabled) return
    setOpen(false)
    if (o.value !== String(value ?? '')) onChange?.({ target: { value: o.value, name: rest.name }, currentTarget: { value: o.value } })
  }

  return (
    <>
      <button type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel} onClick={() => setOpen(true)}
        className={`${className} flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-60`} style={style}>
        <span className="truncate">{current?.label ?? ''}</span>
        <ChevronDown className="w-4 h-4 shrink-0 opacity-60" />
      </button>
      {open && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-5" role="presentation">
          <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="absolute inset-0 bg-black/40 cursor-default" />
          <div role="dialog" aria-label={heading} className="relative w-full max-w-sm max-h-[80vh] flex flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b" style={{ borderColor: BORDER }}>
              <h2 className="text-base font-bold text-[#14213D]">{heading}</h2>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer" style={{ background: '#F0F5FF', color: BRAND }}><X className="w-4 h-4" /></button>
            </div>
            <ul role="listbox" aria-label={heading} className="overflow-y-auto py-2">
              {options.map((o) => {
                const on = o.value === String(value ?? '')
                return (
                  <li key={o.value} role="option" aria-selected={on}>
                    <button type="button" disabled={o.disabled} onClick={() => pick(o)} className="w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left text-[15px] cursor-pointer disabled:opacity-40" style={on ? { background: '#F0F5FF', color: BRAND, fontWeight: 700 } : { color: '#14213D' }}>
                      <span>{o.label}</span>
                      {on && <Check className="w-5 h-5 shrink-0" />}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      )}
    </>
  )
}
