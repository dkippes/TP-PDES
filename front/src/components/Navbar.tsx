import { useLocation, useNavigate } from 'react-router'
import type { UsuarioAutenticado } from '../api/auth'
import { rutas } from '../routes/rutas'
import { AccountMenu } from './navigation/AccountMenu'
import { LogoMark } from './navigation/icons'
import { MobileMenu } from './navigation/MobileMenu'
import { navItems } from './navigation/navItems'

type NavbarProps = {
  user: UsuarioAutenticado | null
  onLogout: () => void
  busy: boolean
}

const linkClass = 'rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 aria-[current=page]:bg-red-600 aria-[current=page]:text-white aria-[current=page]:hover:bg-red-700 aria-[current=page]:hover:text-white'

export function Navbar({ user, onLogout, busy }: Readonly<NavbarProps>) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const items = navItems(user?.role, pathname, busy)

  return (
    <header className="relative border-b border-slate-200 bg-white">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5" aria-label="Navegación principal">
        <button className="flex items-center gap-2 text-xl font-bold text-slate-900" type="button" onClick={() => navigate(rutas.inicio)}>
          <LogoMark />
          <span>Aterriz<span className="text-sky-700">AR</span></span>
        </button>
        <div className="hidden items-center gap-1 text-sm font-medium md:flex">
          {items.map((item) => <button key={item.path} className={linkClass} type="button" aria-current={item.current ? 'page' : undefined}
            disabled={item.disabled} onClick={() => navigate(item.path)}>{item.label}</button>)}
          <div className="ml-3 flex items-center gap-2 border-l border-slate-200 pl-4">
            {user
              ? <AccountMenu user={user} busy={busy} onLogout={onLogout} />
              : <>
                <button className={linkClass} type="button" onClick={() => navigate(rutas.login)} disabled={busy}>Iniciar sesión</button>
                <button className="rounded-lg bg-emerald-600 px-4 py-2 text-white hover:bg-emerald-700 disabled:opacity-50" type="button" onClick={() => navigate(rutas.registro)} disabled={busy}>Registrarse</button>
              </>}
          </div>
        </div>
        <MobileMenu items={items} user={user} busy={busy} onNavigate={(path) => navigate(path)} onLogout={onLogout} />
      </nav>
    </header>
  )
}
