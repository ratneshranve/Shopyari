/**
 * Artwork for the customer login screen, drawn as SVG so it stays sharp on every screen size and needs no image files.
 * ids are prefixed "la-" so they cannot clash with other SVGs on the page.
 */

/** Yellow shopping bag with a white "S": the logo shown when no logo has been uploaded in the developer panel. */
export function BagLogo({ className = "h-16 w-16", style }) {
  return (
    <svg className={className} style={style} viewBox="0 0 96 96" aria-hidden="true">
      <defs>
        <linearGradient id="la-logo-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFD54A" />
          <stop offset="1" stopColor="#F4A300" />
        </linearGradient>
        <linearGradient id="la-logo-side" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E9A100" />
          <stop offset="1" stopColor="#C77F00" />
        </linearGradient>
      </defs>
      <path d="M30 30 C30 10, 62 10, 62 30" fill="none" stroke="#FFC21A" strokeWidth="6" strokeLinecap="round" />
      <path d="M70 34 L84 30 L88 80 L74 86 Z" fill="url(#la-logo-side)" />
      <path d="M12 34 L74 34 L74 86 L8 84 Z" fill="url(#la-logo-body)" />
      <path d="M12 34 L74 34 L72 40 L12 40 Z" fill="#000" opacity=".08" />
      <circle cx="30" cy="38" r="3" fill="#fff" />
      <circle cx="62" cy="38" r="3" fill="#fff" />
      <text x="41" y="76" textAnchor="middle" fontFamily="'Poppins', 'Inter', sans-serif" fontStyle="italic" fontWeight="900"
        fontSize="48" fill="#fff" stroke="#F4A300" strokeWidth="1.5">S</text>
    </svg>
  )
}

/** The 3D bag standing on a glowing podium (hero art, right side). */
export function HeroBag({ className = "" }) {
  return (
    <svg className={className} viewBox="0 0 260 260" aria-hidden="true">
      <defs>
        <linearGradient id="la-bag-front" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFE27A" />
          <stop offset=".55" stopColor="#FFC21A" />
          <stop offset="1" stopColor="#F29A00" />
        </linearGradient>
        <linearGradient id="la-bag-side" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F2A900" />
          <stop offset="1" stopColor="#C77700" />
        </linearGradient>
        <linearGradient id="la-handle" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8E8AA6" />
          <stop offset=".45" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#7C7894" />
        </linearGradient>
        <linearGradient id="la-podium-top" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8B5CF6" />
          <stop offset="1" stopColor="#5B21B6" />
        </linearGradient>
        <linearGradient id="la-podium-side" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4C1D95" />
          <stop offset="1" stopColor="#2E1065" />
        </linearGradient>
        <filter id="la-glow" x="-30%" y="-80%" width="160%" height="260%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <filter id="la-soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>

      {/* glowing rings */}
      <ellipse cx="130" cy="212" rx="122" ry="30" fill="none" stroke="#FFB648" strokeWidth="3" filter="url(#la-glow)" opacity=".9" />
      <ellipse cx="130" cy="212" rx="122" ry="30" fill="none" stroke="#FFF3D6" strokeWidth="1.2" opacity=".95" />
      <ellipse cx="130" cy="200" rx="104" ry="24" fill="none" stroke="#FFD9A0" strokeWidth="1" opacity=".6" />

      {/* podium */}
      <ellipse cx="130" cy="214" rx="92" ry="20" fill="url(#la-podium-side)" />
      <rect x="38" y="200" width="184" height="14" fill="url(#la-podium-side)" />
      <ellipse cx="130" cy="200" rx="92" ry="20" fill="url(#la-podium-top)" />
      <ellipse cx="130" cy="198" rx="80" ry="15" fill="#A78BFA" opacity=".35" />

      {/* bag shadow */}
      <ellipse cx="132" cy="196" rx="62" ry="10" fill="#1E0B4B" opacity=".45" filter="url(#la-soft)" />

      {/* handle */}
      <path d="M92 86 C88 20, 160 18, 158 82" fill="none" stroke="url(#la-handle)" strokeWidth="9" strokeLinecap="round" />
      <path d="M92 86 C88 20, 160 18, 158 82" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".55" />

      {/* bag: side, front, opening */}
      <path d="M176 84 L208 72 L214 178 L180 194 Z" fill="url(#la-bag-side)" />
      <path d="M62 84 L178 84 L180 194 L56 190 Z" fill="url(#la-bag-front)" />
      <path d="M62 84 L178 84 L176 76 L66 76 Z" fill="#FFD54A" />
      <path d="M176 76 L178 84 L208 72 L202 66 Z" fill="#E09A00" />
      <path d="M62 84 L178 84 L178 92 L62 92 Z" fill="#B76E00" opacity=".18" />
      {/* soft highlight */}
      <path d="M70 92 L110 92 L94 186 L60 184 Z" fill="#fff" opacity=".18" />

      {/* rivets */}
      <circle cx="92" cy="92" r="6" fill="#F7F5FF" stroke="#9E9AB6" strokeWidth="2" />
      <circle cx="158" cy="92" r="6" fill="#F7F5FF" stroke="#9E9AB6" strokeWidth="2" />

      {/* the S */}
      <text x="120" y="172" textAnchor="middle" fontFamily="'Poppins', 'Inter', sans-serif" fontStyle="italic" fontWeight="900"
        fontSize="104" fill="#fff" stroke="#F29A00" strokeWidth="3" paintOrder="stroke">S</text>
    </svg>
  )
}

/** Indian flag for the +91 country code. */
export function IndiaFlag({ className = "h-5 w-7" }) {
  return (
    <svg className={className} viewBox="0 0 30 20" aria-hidden="true">
      <rect width="30" height="20" rx="2.5" fill="#fff" />
      <path d="M0 2.5 A2.5 2.5 0 0 1 2.5 0 H27.5 A2.5 2.5 0 0 1 30 2.5 V6.67 H0 Z" fill="#FF9933" />
      <path d="M0 13.33 H30 V17.5 A2.5 2.5 0 0 1 27.5 20 H2.5 A2.5 2.5 0 0 1 0 17.5 Z" fill="#138808" />
      <circle cx="15" cy="10" r="2.6" fill="none" stroke="#000080" strokeWidth=".7" />
      <circle cx="15" cy="10" r=".55" fill="#000080" />
    </svg>
  )
}

/** Yellow + purple waves with a faint city skyline, along the bottom of the screen. */
export function BottomWaves({ className = "" }) {
  return (
    <svg className={className} viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true">
      <g fill="#C4B5FD" opacity=".35">
        <rect x="258" y="38" width="10" height="50" />
        <rect x="270" y="20" width="8" height="68" />
        <rect x="272" y="10" width="4" height="12" />
        <rect x="282" y="46" width="14" height="42" />
        <rect x="300" y="30" width="12" height="58" />
        <rect x="316" y="52" width="16" height="36" />
        <rect x="336" y="26" width="10" height="62" />
        <rect x="350" y="44" width="14" height="44" />
        <rect x="368" y="36" width="10" height="52" />
        <rect x="382" y="50" width="18" height="38" />
        <rect x="30" y="60" width="12" height="30" />
        <rect x="46" y="48" width="10" height="42" />
        <rect x="60" y="64" width="16" height="26" />
      </g>
      <path d="M0 74 C90 40, 170 110, 280 82 C340 66, 375 60, 400 62 V120 H0 Z" fill="#FBBF24" />
      <path d="M0 92 C100 62, 180 122, 290 96 C345 84, 380 82, 400 84 V120 H0 Z" fill="#7C3AED" />
      <path d="M0 106 C110 86, 210 126, 400 102 V120 H0 Z" fill="#5B21B6" />
    </svg>
  )
}
