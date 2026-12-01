const iconoProps = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

export const ChevronIcon = ({ className = '' }: Readonly<{ className?: string }>) =>
  <svg {...iconoProps} className={`h-4 w-4 ${className}`}><path d="m6 9 6 6 6-6" /></svg>

export const LogoutIcon = () =>
  <svg {...iconoProps} className="h-4 w-4"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>

export const MenuIcon = ({ open }: Readonly<{ open: boolean }>) =>
  <svg {...iconoProps} className="h-6 w-6">{open ? <path d="M18 6 6 18M6 6l12 12" /> : <path d="M4 6h16M4 12h16M4 18h16" />}</svg>

/** Same plane mark as the favicon, so the tab and the header match. */
export const LogoMark = () =>
  <svg viewBox="0 0 32 32" aria-hidden="true" className="h-8 w-8">
    <rect width="32" height="32" rx="8" fill="#0369a1" />
    <path fill="white" d="M27 5c-1-1-3 0-4 1l-5 5-10-2-2 2 8 4-5 5-4-1-2 2 5 3 3 5 2-2-1-4 5-5 4 8 2-2-2-10 5-5c1-1 2-3 1-4Z" />
  </svg>
