import { expect, test } from '@playwright/test'
import type { SesionAutenticada } from '../src/api/auth.ts'
import type { CompraRequestDTO, CompraResponseDTO } from '../src/types/compra.ts'
import type { ValoracionPropiaDTO, ValoracionRequestDTO } from '../src/types/valoracion.ts'

const credenciales = { correo: 'ana@example.com', password: 'password123' }
const sesion: SesionAutenticada = {
  accessToken: 'token-comprador',
  tokenType: 'Bearer',
  expiresIn: 900,
  user: { id: 5, nombre: 'Ana', apellido: 'Pérez', correo: credenciales.correo, direccion: 'Buenos Aires', role: 'COMPRADOR' },
}
const paquete = {
  id: 1, origen: 'Buenos Aires', destino: 'Bariloche', precio: 1500,
  fechaInicial: '2027-12-01', fechaFinal: '2027-12-10',
  hotel: { nombre: 'Hotel del Lago', pais: 'Argentina', foto: '' },
  agencia: { id: 2, nombre: 'Viajes del Sur' },
}

test('un comprador inicia sesión, compra un paquete y lo valora desde Mis compras', async ({ page }) => {
  const compras: CompraResponseDTO[] = []
  const valoraciones: ValoracionPropiaDTO[] = []
  const paqueteDisponible = () => ({ ...paquete, disponibilidad: 12 - compras.length })

  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const request = route.request()
    const endpoint = `${request.method()} ${new URL(request.url()).pathname}`
    switch (endpoint) {
      case 'POST /api/auth/refresh':
        return route.fulfill({ status: 401, json: {} })
      case 'POST /api/auth/login':
        expect(request.postDataJSON()).toEqual(credenciales)
        return route.fulfill({ json: sesion })
      case 'GET /api/paquetes':
        return route.fulfill({ json: [paqueteDisponible()] })
      case `GET /api/paquetes/${paquete.id}`:
        return route.fulfill({ json: paqueteDisponible() })
    }

    expect(request.headers().authorization, endpoint).toBe(`Bearer ${sesion.accessToken}`)
    switch (endpoint) {
      case 'GET /api/favoritos':
        return route.fulfill({ json: [] })
      case 'GET /api/compras':
        return route.fulfill({ json: compras })
      case 'GET /api/valoraciones/mias':
        return route.fulfill({ json: valoraciones })
      case 'POST /api/compras': {
        const { operacionId, paqueteId } = request.postDataJSON() as CompraRequestDTO
        expect(paqueteId).toBe(paquete.id)
        expect(operacionId).toBeTruthy()
        const compra = { id: 1, operacionId, precio: paquete.precio, fecha: '2026-10-25', paquete }
        compras.push(compra)
        return route.fulfill({ status: 201, json: compra })
      }
      case `PUT /api/paquetes/${paquete.id}/valoracion`: {
        const { puntaje, comentario } = request.postDataJSON() as ValoracionRequestDTO
        const valoracion = { id: 1, puntaje, comentario: comentario ?? null, fecha: '2026-10-25T12:00:00Z' }
        const propia = { paqueteId: paquete.id, valoracion }
        valoraciones.push(propia)
        return route.fulfill({ json: propia })
      }
      default:
        throw new Error(`Solicitud inesperada: ${endpoint}`)
    }
  })

  await page.goto('/login')
  await page.getByLabel('Correo electrónico').fill(credenciales.correo)
  await page.getByLabel('Contraseña').fill(credenciales.password)
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { name: 'Todos los paquetes' })).toBeVisible()

  await page.getByRole('button', { name: `Comprar viaje a ${paquete.destino}` }).click()
  const confirmacion = page.getByRole('dialog', { name: 'Confirmar compra' })
  await confirmacion.getByRole('button', { name: 'Confirmar compra' }).click()
  const compraConfirmada = page.getByRole('dialog', { name: '¡Compra confirmada!' })
  await expect(compraConfirmada.getByRole('status')).toContainText(paquete.destino)
  await compraConfirmada.getByRole('button', { name: 'Ver mis compras' }).click()

  await expect(page).toHaveURL('/compras')
  await expect(page.getByRole('heading', { name: 'Mis compras' })).toBeVisible()
  const viajeComprado = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: `${paquete.destino} ${paquete.hotel.pais}` }) })
  await viajeComprado.getByRole('button', { name: 'Valorar viaje' }).click()
  const valoracion = page.getByRole('dialog', { name: `Valorar viaje a ${paquete.destino}` })
  const comentario = 'El hotel y los vuelos estuvieron excelentes.'
  await valoracion.getByLabel('Puntaje (0 a 10)').fill('9')
  await valoracion.getByLabel('Comentario (opcional)').fill(comentario)
  await valoracion.getByRole('button', { name: 'Guardar valoración' }).click()
  const avisoGuardado = viajeComprado.getByRole('status').filter({ hasText: /^Valoración guardada\.$/ })
  await expect(avisoGuardado).toBeVisible()
  await expect(viajeComprado.getByText('Tu puntaje: 9/10')).toBeVisible()
  await expect(viajeComprado.getByText(comentario)).toBeVisible()
})
