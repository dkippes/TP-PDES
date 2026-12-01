import type { UsuarioAutenticado } from '../../api/auth'
import { esRol } from '../../types/admin'
import { roleLabels } from '../admin/controls'

function iniciales(user: UsuarioAutenticado): string {
  return `${user.nombre.charAt(0)}${user.apellido.charAt(0)}`.toUpperCase()
}

export function Avatar({ user, size = 'sm' }: Readonly<{ user: UsuarioAutenticado; size?: 'sm' | 'md' }>) {
  const dimension = size === 'md' ? 'h-10 w-10 text-sm' : 'h-8 w-8 text-xs'
  return <span aria-hidden="true" className={`${dimension} flex shrink-0 items-center justify-center rounded-full bg-sky-100 font-bold text-sky-800`}>
    {iniciales(user)}
  </span>
}

/** Who is signed in: shown at the top of the account menu on every screen size. */
export function AccountSummary({ user }: Readonly<{ user: UsuarioAutenticado }>) {
  return <div className="flex items-center gap-3">
    <Avatar user={user} size="md" />
    <div className="min-w-0">
      <p className="truncate font-semibold text-slate-900">{user.nombre} {user.apellido}</p>
      <p className="truncate text-sm text-slate-500">{user.correo}</p>
      <span className="mt-1 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
        {esRol(user.role) ? roleLabels[user.role] : user.role}
      </span>
    </div>
  </div>
}
