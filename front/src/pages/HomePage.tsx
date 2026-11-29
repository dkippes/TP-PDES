import type { CompraControls } from '../types/compra'
import type { PaquetesApi } from '../api/paquetes'
import { GuestInvitation, type GuestInvitationProps } from '../components/home/GuestInvitation'
import { FavoritosStatus } from '../components/paquetes/FavoritosStatus'
import { PaquetesCatalog } from '../components/paquetes/PaquetesCatalog'
import { PaquetesSearchBar } from '../components/paquetes/PaquetesSearchBar'
import { usePaquetesCatalogo } from '../hooks/usePaquetesCatalogo'
import type { FavoritosControls } from '../types/favorito'
import type { PaqueteBusquedaDTO } from '../types/paquete'

type HomePageProps = {
  api: PaquetesApi
  onVerDetalle: (id: number) => void
  onSearch: (filtros: PaqueteBusquedaDTO) => void
  /** Shown to visitors only. */
  invitacion?: GuestInvitationProps
  /** Present for buyers, who can save packages as favorites. */
  favoritos?: FavoritosControls
  /** Present for buyers, who can purchase packages. */
  compra?: CompraControls
  onIniciarSesion?: (paqueteId: number) => void
}

export function HomePage({ api, onVerDetalle, onSearch, invitacion, favoritos, compra, onIniciarSesion }: Readonly<HomePageProps>) {
  const { data, loading, error, reload, sugerencias } = usePaquetesCatalogo(api)
  return <div className="space-y-8">
    <PaquetesSearchBar sugerencias={sugerencias} onSearch={onSearch} />
    {invitacion && <GuestInvitation {...invitacion} />}
    {favoritos && <FavoritosStatus favoritos={favoritos} />}
    <PaquetesCatalog paquetes={data} onVerDetalle={onVerDetalle} loading={loading} error={error} onRetry={reload} favoritos={favoritos} compra={compra} onIniciarSesion={onIniciarSesion} />
  </div>
}
