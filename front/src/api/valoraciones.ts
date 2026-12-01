import type { JsonRequest } from './http'
import type { ValoracionPropiaDTO, ValoracionRequestDTO, ValoracionesPaqueteDTO } from '../types/valoracion'

export interface ValoracionesPublicasApi {
  listar(paqueteId: number): Promise<ValoracionesPaqueteDTO>
}

export interface ValoracionesApi {
  listarPropias(): Promise<ValoracionPropiaDTO[]>
  guardar(paqueteId: number, datos: ValoracionRequestDTO): Promise<ValoracionPropiaDTO>
  eliminar(paqueteId: number): Promise<void>
}

export function createValoracionesPublicasApi(request: JsonRequest): ValoracionesPublicasApi {
  return { listar: (paqueteId) => request('GET', `paquetes/${paqueteId}/valoraciones`) }
}

export function createValoracionesApi(request: JsonRequest): ValoracionesApi {
  return {
    listarPropias: () => request('GET', 'valoraciones/mias'),
    guardar: (paqueteId, datos) => request('PUT', `paquetes/${paqueteId}/valoracion`, datos),
    eliminar: (paqueteId) => request('DELETE', `paquetes/${paqueteId}/valoracion`),
  }
}
