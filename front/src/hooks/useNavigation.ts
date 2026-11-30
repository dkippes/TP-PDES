import { useLocation, useNavigate } from 'react-router'
import { rutas, type DestinoState } from '../routes/rutas'
import type { PaqueteBusquedaDTO } from '../types/paquete'

/** The list a package detail was opened from, so going back returns there and says where it goes. */
type Listado = 'inicio' | 'resultados' | 'favoritos'
type NavigationState = { busqueda?: PaqueteBusquedaDTO; desde?: Listado }

const textoVolver: Record<Listado, string> = {
  inicio: 'Volver al inicio',
  resultados: 'Volver a los resultados',
  favoritos: 'Volver a mis favoritos',
}

const listadoDe = (pathname: string): Listado =>
  pathname === rutas.resultados ? 'resultados' : pathname === rutas.favoritos ? 'favoritos' : 'inicio'

// Stable identity: the results reload whenever the filters object changes.
const sinFiltros: PaqueteBusquedaDTO = {}

/** Search filters and the source list live in history state, so back/forward and reloads keep them. */
export function useNavigation() {
  const navigate = useNavigate()
  const location = useLocation()
  const state = (location.state ?? {}) as NavigationState

  const search = (busqueda: PaqueteBusquedaDTO) => navigate(rutas.resultados, { state: { busqueda } })
  const changeSearch = (busqueda: PaqueteBusquedaDTO) => navigate(rutas.resultados, { replace: true, state: { busqueda } })
  const openPackage = (paqueteId: number) => navigate(rutas.paquete(paqueteId), { state: { desde: listadoDe(location.pathname) } })
  // After logging in the visitor lands on the package detail, where it can buy.
  const logInToBuy = (paqueteId: number) => navigate(rutas.login, { state: { from: rutas.paquete(paqueteId) } satisfies DestinoState })
  const backToList = () => {
    if (state.desde) void navigate(-1)
    else void navigate(rutas.inicio)
  }

  return { busqueda: state.busqueda ?? sinFiltros, search, changeSearch, openPackage, backToList, backLabel: textoVolver[state.desde ?? 'inicio'], logInToBuy }
}
