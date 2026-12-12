import { useId } from 'react'

// Small illustrated "3D" icons for the villa page, drawn in the app's blue theme (gradients, a highlight and a soft shadow),
// as inline SVG so they never wait for an image and stay sharp at any size.
const BLUE_DARK = '#003B97'
const BLUE = '#2F6FE0'
const BLUE_LIGHT = '#BFD6FF'
const PAPER = '#FFFFFF'
const GOLD = '#F4B942'
const RED = '#E5484D'

function Frame({ size, label, children }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label={label} className="shrink-0" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="24" cy="44" rx="13" ry="2.4" fill="#0B2A66" opacity="0.14" />
      {children}
    </svg>
  )
}

function useIds() {
  const id = useId().replace(/:/g, '')
  return (n) => `${id}-${n}`
}

// Check-in: a door that is slightly open
export function DoorIcon({ size = 40 }) {
  const g = useIds()
  return (
    <Frame size={size} label="Check-in">
      <defs>
        <linearGradient id={g('a')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={BLUE} /><stop offset="1" stopColor={BLUE_DARK} /></linearGradient>
        <linearGradient id={g('b')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFFFFF" /><stop offset="1" stopColor={BLUE_LIGHT} /></linearGradient>
      </defs>
      <rect x="9" y="5" width="30" height="37" rx="3.5" fill={`url(#${g('b')})`} stroke={BLUE_DARK} strokeWidth="1.5" />
      <path d="M13 8.5 L30 6.5 V40.5 L13 42 Z" fill={`url(#${g('a')})`} />
      <rect x="16.5" y="11" width="9.5" height="9" rx="1.5" fill="#fff" opacity="0.28" />
      <rect x="16.5" y="24" width="9.5" height="11" rx="1.5" fill="#fff" opacity="0.18" />
      <circle cx="27" cy="25" r="1.8" fill={GOLD} />
      <path d="M11 9.5 L13 8.5 V42 L11 42 Z" fill="#fff" opacity="0.5" />
    </Frame>
  )
}

// Availability: a calendar with a tick
export function CalendarIcon({ size = 40 }) {
  const g = useIds()
  return (
    <Frame size={size} label="Availability">
      <defs>
        <linearGradient id={g('a')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={BLUE} /><stop offset="1" stopColor={BLUE_DARK} /></linearGradient>
        <linearGradient id={g('b')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={PAPER} /><stop offset="1" stopColor="#E3ECFB" /></linearGradient>
      </defs>
      <rect x="6" y="9" width="36" height="33" rx="5" fill={`url(#${g('b')})`} stroke={BLUE_DARK} strokeWidth="1.5" />
      <path d="M6 14.5 A5.5 5.5 0 0 1 11.5 9 H36.5 A5.5 5.5 0 0 1 42 14.5 V19 H6 Z" fill={`url(#${g('a')})`} />
      <rect x="13" y="5" width="4" height="9" rx="2" fill={GOLD} stroke="#B07A12" strokeWidth="0.8" />
      <rect x="31" y="5" width="4" height="9" rx="2" fill={GOLD} stroke="#B07A12" strokeWidth="0.8" />
      {[0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => (
        <rect key={`${r}${c}`} x={11 + c * 7.5} y={23 + r * 6} width="4.5" height="3.6" rx="1" fill={r === 1 && c === 2 ? BLUE : BLUE_LIGHT} />
      )))}
    </Frame>
  )
}

// House rules: a clipboard with lines
export function ClipboardIcon({ size = 40 }) {
  const g = useIds()
  return (
    <Frame size={size} label="House rules">
      <defs>
        <linearGradient id={g('a')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFFFFF" /><stop offset="1" stopColor="#D7E4FB" /></linearGradient>
        <linearGradient id={g('b')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={BLUE} /><stop offset="1" stopColor={BLUE_DARK} /></linearGradient>
      </defs>
      <rect x="8" y="7" width="32" height="36" rx="4.5" fill={`url(#${g('a')})`} stroke={BLUE_DARK} strokeWidth="1.5" />
      <rect x="16" y="3.5" width="16" height="9" rx="3" fill={`url(#${g('b')})`} />
      <circle cx="24" cy="7.5" r="1.6" fill={GOLD} />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <circle cx="15" cy={20 + i * 8} r="1.6" fill={BLUE} />
          <rect x="19.5" y={18.6 + i * 8} width={i === 1 ? 14 : 17} height="2.8" rx="1.4" fill={BLUE_LIGHT} />
        </g>
      ))}
    </Frame>
  )
}

// Security deposit: a shield with a tick
export function ShieldIcon({ size = 40 }) {
  const g = useIds()
  return (
    <Frame size={size} label="Security deposit">
      <defs>
        <linearGradient id={g('a')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5B93F2" /><stop offset="1" stopColor={BLUE_DARK} /></linearGradient>
      </defs>
      <path d="M24 4 L39 9.5 V22 C39 31.5 32.5 38.5 24 42 C15.5 38.5 9 31.5 9 22 V9.5 Z" fill={`url(#${g('a')})`} stroke={BLUE_DARK} strokeWidth="1.2" />
      <path d="M24 4 L39 9.5 V22 C39 24 38.8 25.6 38.4 27 C34 24 30 12 24 4 Z" fill="#fff" opacity="0.12" />
      <path d="M13 11 L24 7 V38 C17 34.5 12 28.5 12 22 Z" fill="#fff" opacity="0.18" />
      <path d="M17 23 L22 28 L31.5 17.5" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </Frame>
  )
}

// Cancellation: a calendar with a cross
export function CalendarXIcon({ size = 40 }) {
  const g = useIds()
  return (
    <Frame size={size} label="Cancellation policy">
      <defs>
        <linearGradient id={g('a')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={BLUE} /><stop offset="1" stopColor={BLUE_DARK} /></linearGradient>
        <linearGradient id={g('b')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={PAPER} /><stop offset="1" stopColor="#E3ECFB" /></linearGradient>
        <linearGradient id={g('c')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FF7A7F" /><stop offset="1" stopColor={RED} /></linearGradient>
      </defs>
      <rect x="6" y="9" width="36" height="33" rx="5" fill={`url(#${g('b')})`} stroke={BLUE_DARK} strokeWidth="1.5" />
      <path d="M6 14.5 A5.5 5.5 0 0 1 11.5 9 H36.5 A5.5 5.5 0 0 1 42 14.5 V19 H6 Z" fill={`url(#${g('a')})`} />
      <rect x="13" y="5" width="4" height="9" rx="2" fill={GOLD} stroke="#B07A12" strokeWidth="0.8" />
      <rect x="31" y="5" width="4" height="9" rx="2" fill={GOLD} stroke="#B07A12" strokeWidth="0.8" />
      <circle cx="24" cy="31" r="8" fill={`url(#${g('c')})`} />
      <path d="M20.5 27.5 L27.5 34.5 M27.5 27.5 L20.5 34.5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    </Frame>
  )
}
