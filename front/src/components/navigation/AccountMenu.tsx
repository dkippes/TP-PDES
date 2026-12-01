import { useId } from 'react'
import type { UsuarioAutenticado } from '../../api/auth'
import { useDisclosure } from '../../hooks/useDisclosure'
import { AccountSummary, Avatar } from './AccountSummary'
import { ChevronIcon, LogoutIcon } from './icons'

type AccountMenuProps = { user: UsuarioAutenticado; busy: boolean; onLogout: () => void }

/** Desktop account button; logout lives inside it so it is not the loudest action in the header. */
export function AccountMenu({ user, busy, onLogout }: Readonly<AccountMenuProps>) {
  const { open, toggle, close, container, trigger } = useDisclosure()
  const panelId = useId()

  return <div ref={container} className="relative">
    <button ref={trigger} type="button" aria-label={`Cuenta de ${user.nombre}`} aria-expanded={open} aria-controls={panelId} onClick={toggle}
      className="flex items-center gap-2 rounded-full border border-slate-200 py-1 pl-1 pr-3 text-sm font-medium text-slate-700 hover:bg-slate-50 aria-expanded:bg-slate-50">
      <Avatar user={user} />
      <span>{user.nombre}</span>
      <ChevronIcon className={`text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
    {open && <div id={panelId} className="absolute right-0 top-full z-30 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-4 shadow-lg">
      <AccountSummary user={user} />
      <hr className="my-3 border-slate-100" />
      <LogoutButton busy={busy} onLogout={() => { close(); onLogout() }} />
    </div>}
  </div>
}

export function LogoutButton({ busy, onLogout }: Readonly<{ busy: boolean; onLogout: () => void }>) {
  return <button type="button" onClick={onLogout} disabled={busy}
    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-red-50 hover:text-red-700 disabled:opacity-50">
    <LogoutIcon />
    Cerrar sesión
  </button>
}
