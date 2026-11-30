import { useState } from 'react'
import type { ValoracionPublicaDTO, ValoracionRequestDTO } from '../../types/valoracion'
import { ValoracionForm } from './ValoracionForm'

type Props = {
  destino: string
  valoracion?: ValoracionPublicaDTO
  disabled: boolean
  onGuardar: (datos: ValoracionRequestDTO) => Promise<void>
  onEliminar: () => Promise<void>
}

/** Valoracion propia de un paquete comprado: una sola aunque se haya comprado varias veces. */
export function ValoracionViaje({ destino, valoracion, disabled, onGuardar, onEliminar }: Readonly<Props>) {
  const [editando, setEditando] = useState(false)
  const [aviso, setAviso] = useState('')
  return <div className="mt-3 space-y-2">
    {valoracion && <div className="rounded-lg bg-sky-50 p-3 text-slate-700">
      <p className="font-semibold">Tu puntaje: {valoracion.puntaje}/10</p>
      {valoracion.comentario && <p className="mt-1 whitespace-pre-wrap break-words">{valoracion.comentario}</p>}
    </div>}
    <button type="button" disabled={disabled} onClick={() => { setAviso(''); setEditando(true) }}
      className="font-semibold text-sky-700 hover:text-sky-900 disabled:opacity-50">
      {valoracion ? 'Editar valoración' : 'Valorar viaje'}
    </button>
    <p role="status" className="text-sm text-emerald-700">{aviso}</p>
    {editando && <ValoracionForm destino={destino} valoracion={valoracion} onClose={() => setEditando(false)}
      onGuardar={async (datos) => { await onGuardar(datos); setAviso('Valoración guardada.') }}
      onEliminar={async () => { await onEliminar(); setAviso('Valoración eliminada. Tus compras se conservan.') }} />}
  </div>
}
