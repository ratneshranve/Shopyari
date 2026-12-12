// The Arattai messenger mark: a yellow rounded square with a dark chat bubble. Sized by className like an icon.
export default function ArattaiIcon({ className = 'h-6 w-6', ...rest }) {
  return (
    <svg viewBox="0 0 48 48" className={className} role="img" aria-label="Arattai" {...rest}>
      <rect width="48" height="48" rx="10" fill="#FFD400" />
      <path d="M12 14h15a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H19l-5 5v-5h-2a2 2 0 0 1-2-2V16a2 2 0 0 1 2-2Z" fill="none" stroke="#3A3F5C" strokeWidth="3" strokeLinejoin="round" />
      <path d="M35 17v17" stroke="#3A3F5C" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
