import { useCallback, useMemo } from 'react'
import type { ValoracionesApi } from '../api/valoraciones'
import type { ValoracionRequestDTO } from '../types/valoracion'
import { useRemoteData } from './useRemoteData'

export type ValoracionesControls = ReturnType<typeof useValoraciones>

/** Own ratings of the signed-in buyer, one per package, shared by Mis compras and the package page. */
export function useValoraciones(api: ValoracionesApi) {
  const load = useCallback(() => api.listarPropias(), [api])
  const { data, loading, error, reload, updateData } = useRemoteData(load, [])
  const porPaquete = useMemo(() => new Map(data.map(({ paqueteId, valoracion }) => [paqueteId, valoracion])), [data])

  const guardar = async (paqueteId: number, datos: ValoracionRequestDTO) => {
    const confirmada = await api.guardar(paqueteId, datos)
    updateData((current) => [confirmada, ...current.filter((item) => item.paqueteId !== paqueteId)])
  }
  const eliminar = async (paqueteId: number) => {
    await api.eliminar(paqueteId)
    updateData((current) => current.filter((item) => item.paqueteId !== paqueteId))
  }

  return { porPaquete, loading, error, reload, guardar, eliminar }
}
