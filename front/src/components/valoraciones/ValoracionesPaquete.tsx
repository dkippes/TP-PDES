import { useCallback } from 'react'
import { requestJson } from '../../api/http'
import { createValoracionesPublicasApi } from '../../api/valoraciones'
import { useRemoteData } from '../../hooks/useRemoteData'
import type { ValoracionesControls } from '../../hooks/useValoraciones'
import type { ValoracionRequestDTO } from '../../types/valoracion'
import { ValoracionViaje } from './ValoracionViaje'

const api = createValoracionesPublicasApi(requestJson)
const fecha = new Intl.DateTimeFormat('es-AR', { dateStyle: 'long' })
const promedio = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 })

type Props = { paqueteId: number; destino: string; propias?: ValoracionesControls }

export function ValoracionesPaquete({ paqueteId, destino, propias }: Readonly<Props>) {
  const load = useCallback(() => api.listar(paqueteId), [paqueteId])
  const { data, loading, error, reload } = useRemoteData(load, null)
  // The public average changes with the buyer's own rating, so it is read again after each write.
  const guardar = async (datos: ValoracionRequestDTO) => { await propias?.guardar(paqueteId, datos); reload() }
  const eliminar = async () => { await propias?.eliminar(paqueteId); reload() }

  return <section aria-label="Valoraciones del paquete" className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
    <h2 className="text-2xl font-bold text-slate-900">Valoraciones del paquete</h2>
    {propias && <div className="mt-4 border-b border-slate-200 pb-5">
      {propias.error && <div className="mb-2">
        <p role="alert" className="text-sm text-red-700">No se pudo cargar tu valoración. {propias.error}</p>
        <button type="button" onClick={propias.reload} className="mt-1 text-sm font-semibold text-sky-700">Reintentar tu valoración</button>
      </div>}
      <ValoracionViaje destino={destino} valoracion={propias.porPaquete.get(paqueteId)}
        disabled={propias.loading || !!propias.error} onGuardar={guardar} onEliminar={eliminar} />
    </div>}
    {loading ? <p role="status" className="mt-4 text-slate-500">Cargando valoraciones...</p>
      : error ? <div className="mt-4">
        <p role="alert" className="text-red-700">No se pudieron cargar las valoraciones. {error}</p>
        <button type="button" onClick={reload} className="mt-2 font-semibold text-sky-700">Reintentar valoraciones</button>
      </div>
        : data && (data.total === 0 ? <p className="mt-4 text-slate-600">Este paquete todavía no tiene valoraciones.</p>
          : <>
            <p className="mt-4 text-slate-700"><strong className="text-2xl text-sky-800">{promedio.format(data.promedio!)}/10</strong> · {data.total} {data.total === 1 ? 'valoración' : 'valoraciones'}</p>
            <ul className="mt-5 divide-y divide-slate-200">
              {data.valoraciones.map((valoracion) => <li key={valoracion.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{valoracion.puntaje}/10</span>
                  <time dateTime={valoracion.fecha} className="text-sm text-slate-500">{fecha.format(new Date(valoracion.fecha))}</time>
                </div>
                {valoracion.comentario && <p className="mt-2 whitespace-pre-wrap break-words text-slate-700">{valoracion.comentario}</p>}
              </li>)}
            </ul>
          </>)}
  </section>
}
