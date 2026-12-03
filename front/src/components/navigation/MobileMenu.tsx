import { useId } from 'react'
import type { UsuarioAutenticado } from '../../api/auth'
import { useDisclosure } from '../../hooks/useDisclosure'
import { rutas } from '../../routes/rutas'
import { LogoutButton } from './AccountMenu'
import { AccountSummary } from './AccountSummary'
import { MenuIcon } from './icons'
import type { NavItem } from './navItems'

type MobileMenuProps = {
  items: NavItem[]
  user: UsuarioAutenticado | null
  busy: boolean
  onNavigate: (path: string) => void
  onLogout: () => void
}

const itemClass = 'block w-full rounded-lg px-3 py-2.5 text-left font-medium text-slate-700 hover:bg-slate-50 aria-[current=page]:bg-red-600 aria-[current=page]:text-white aria-[current=page]:hover:bg-red-700 aria-[current=page]:hover:text-white'

/** Phone navigation: links and account collapse behind one button, and the panel closes after choosing. */
export function MobileMenu({ items, user, busy, onNavigate, onLogout }: Readonly<MobileMenuProps>) {
  const { open, toggle, close, container, trigger } = useDisclosure()
  const panelId = useId()
  const go = (path: string) => { close(); onNavigate(path) }

  return <div ref={container} className="md:hidden">
    <button ref={trigger} type="button" aria-label="Menú" aria-expanded={open} aria-controls={panelId} onClick={toggle}
      className="rounded-lg p-2 text-slate-700 hover:bg-slate-100">
      <MenuIcon open={open} />
    </button>
    {open && <div id={panelId} className="absolute inset-x-0 top-full z-30 border-b border-slate-200 bg-white px-5 pb-5 pt-3 shadow-lg">
      {user && <div className="mb-3 border-b border-slate-100 pb-4"><AccountSummary user={user} /></div>}
      <ul className="space-y-1">
        {items.map((item) => <li key={item.path}>
          <button type="button" className={itemClass} aria-current={item.current ? 'page' : undefined} disabled={item.disabled} onClick={() => go(item.path)}>{item.label}</button>
        </li>)}
      </ul>
      <div className="mt-3 border-t border-slate-100 pt-3">
        {user
          ? <LogoutButton busy={busy} onLogout={() => { close(); onLogout() }} />
          : <div className="grid grid-cols-2 gap-3">
            <button type="button" disabled={busy} onClick={() => go(rutas.login)}
              className="rounded-lg border border-slate-300 px-3 py-2.5 font-semibold text-slate-700 hover:bg-slate-50">Iniciar sesión</button>
            <button type="button" disabled={busy} onClick={() => go(rutas.registro)}
              className="rounded-lg bg-emerald-600 px-3 py-2.5 font-semibold text-white hover:bg-emerald-700">Registrarse</button>
          </div>}
      </div>
    </div>}
  </div>
}
