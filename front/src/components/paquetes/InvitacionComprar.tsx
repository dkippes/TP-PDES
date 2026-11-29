import type { MouseEvent } from 'react'
import { rutas } from '../../routes/rutas'

type InvitacionComprarProps = {
  onIniciarSesion: () => void
  agotado: boolean
  /** Id of the availability text, so a sold out invitation says why it is disabled. */
  describedBy?: string
  className?: string
}

/** What a visitor sees instead of the buy button: a link to log in that comes back to buy. */
export function InvitacionComprar({ onIniciarSesion, agotado, describedBy, className = '' }: Readonly<InvitacionComprarProps>) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // Modified clicks keep the browser's behavior (new tab, new window) when the link is enabled.
    if (!agotado && (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return
    event.preventDefault()
    if (!agotado) onIniciarSesion()
  }

  // An anchor cannot be disabled; without href and with aria-disabled it is announced like the buyer's disabled button.
  return <a href={agotado ? undefined : rutas.login} role="link" aria-disabled={agotado || undefined} aria-describedby={describedBy} onClick={handleClick}
    className={`inline-block rounded-lg bg-sky-700 px-6 py-3 text-center font-semibold text-white not-aria-disabled:hover:bg-sky-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 aria-disabled:cursor-not-allowed aria-disabled:bg-slate-200 aria-disabled:text-slate-500 ${className}`}>
    Iniciá sesión para comprar
  </a>
}
