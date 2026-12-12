import { useRef } from 'react'

// A date field that looks the same everywhere. A phone's own date box (Android WebView, some iPhones) shows NOTHING until a date
// is picked, so the field draws its own text: the chosen date ("23 Nov 2026") or the placeholder ("Check-in"). The real date
// input sits invisibly on top, so a tap still opens the phone's calendar and the value, min and onChange work as usual.
const show = (ymd) => (/^\d{4}-\d{2}-\d{2}$/.test(ymd || '') ? new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '')

export default function DateField({ value, onChange, min, max, placeholder = 'Select date', ariaLabel, className = '', style, textClass = '', mutedColor = '#9CA3AF' }) {
  const ref = useRef(null)
  const text = show(value)
  return (
    <span className="relative block w-full">
      <span className={`block truncate ${className}`} style={style} aria-hidden="true">
        <span className={textClass} style={text ? undefined : { color: mutedColor, fontWeight: 400 }}>{text || placeholder}</span>
      </span>
      <input
        ref={ref} type="date" value={value || ''} min={min} max={max} onChange={onChange} aria-label={ariaLabel || placeholder}
        onClick={() => { try { ref.current?.showPicker?.() } catch { /* the browser opens it by itself */ } }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </span>
  )
}
