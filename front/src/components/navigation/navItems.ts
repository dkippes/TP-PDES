import { rutas } from '../../routes/rutas'

export type NavItem = { label: string; path: string; current: boolean; disabled: boolean }

const porRol: Record<string, { label: string; path: string }[]> = {
  COMPRADOR: [{ label: 'Mis favoritos', path: rutas.favoritos }, { label: 'Mis compras', path: rutas.compras }],
  AGENTE: [{ label: 'Mi agencia', path: rutas.agencia }],
  ADMINISTRADOR: [{ label: 'Administración', path: rutas.admin }],
}

/** Header links for a role; desktop and phone render the same list. */
export function navItems(role: string | undefined, pathname: string, busy: boolean): NavItem[] {
  const inicio = { label: 'Inicio', path: rutas.inicio, current: pathname === rutas.inicio, disabled: false }
  // Role pages depend on the session, so they wait while it is being restored or closed.
  const propios = (role ? porRol[role] ?? [] : []).map((item) => ({ ...item, current: pathname === item.path, disabled: busy }))
  return [inicio, ...propios]
}
