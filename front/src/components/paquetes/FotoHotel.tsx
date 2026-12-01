import { useState } from 'react'
import placeholder from '../../assets/paquete-placeholder.svg'

type FotoHotelProps = { foto: string; hotel: string; className: string; lazy?: boolean }

/** Hotel photo of a package; without one, or when it fails to load, it shows the travel illustration. */
export function FotoHotel({ foto, hotel, className, lazy = false }: Readonly<FotoHotelProps>) {
  const [fallida, setFallida] = useState(false)
  const src = foto.trim()
  const tieneFoto = !!src && !fallida
  return <img src={tieneFoto ? src : placeholder} alt={tieneFoto ? `Hotel ${hotel}` : 'Ilustración de viaje; foto del hotel no disponible'}
    onError={() => setFallida(true)} className={className} loading={lazy ? 'lazy' : undefined} />
}
