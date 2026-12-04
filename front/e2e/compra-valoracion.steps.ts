import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import type { SesionAutenticada } from '../src/api/auth.ts'
import type { CompraRequestDTO, CompraResponseDTO } from '../src/types/compra.ts'
import type { ValoracionPropiaDTO, ValoracionRequestDTO } from '../src/types/valoracion.ts'

const { Given, When, Then } = createBdd()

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

async function simularApi(page: Page) {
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
}

function viajeComprado(page: Page) {
  return page.getByRole('listitem').filter({
    has: page.getByRole('heading', { name: `${paquete.destino} ${paquete.hotel.pais}` }),
  })
}

Given('que el comprador inicia sesión y accede al catálogo', async ({ page }) => {
  await simularApi(page)
  await page.goto('/login')
  await page.getByLabel('Correo electrónico').fill(credenciales.correo)
  await page.getByLabel('Contraseña').fill(credenciales.password)
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { name: 'Todos los paquetes' })).toBeVisible()
})

When('confirma la compra del paquete a {string}', async ({ page }, destino: string) => {
  await page.getByRole('button', { name: `Comprar viaje a ${destino}` }).click()
  const confirmacion = page.getByRole('dialog', { name: 'Confirmar compra' })
  await confirmacion.getByRole('button', { name: 'Confirmar compra' }).click()
  await expect(page.getByRole('dialog', { name: '¡Compra confirmada!' }).getByRole('status')).toContainText(destino)
})

When('abre Mis compras desde la confirmación', async ({ page }) => {
  const compraConfirmada = page.getByRole('dialog', { name: '¡Compra confirmada!' })
  await compraConfirmada.getByRole('button', { name: 'Ver mis compras' }).click()
  await expect(page).toHaveURL('/compras')
  await expect(page.getByRole('heading', { name: 'Mis compras' })).toBeVisible()
})

When('valora el viaje con {int} puntos y el comentario {string}', async ({ page }, puntaje: number, comentario: string) => {
  await viajeComprado(page).getByRole('button', { name: 'Valorar viaje' }).click()
  const valoracion = page.getByRole('dialog', { name: `Valorar viaje a ${paquete.destino}` })
  await valoracion.getByLabel('Puntaje (0 a 10)').fill(String(puntaje))
  await valoracion.getByLabel('Comentario (opcional)').fill(comentario)
  await valoracion.getByRole('button', { name: 'Guardar valoración' }).click()
})

Then('la compra muestra el puntaje {int} y el comentario {string}', async ({ page }, puntaje: number, comentario: string) => {
  const viaje = viajeComprado(page)
  const avisoGuardado = viaje.getByRole('status').filter({ hasText: /^Valoración guardada\.$/ })
  await expect(avisoGuardado).toBeVisible()
  await expect(viaje.getByText(`Tu puntaje: ${puntaje}/10`, { exact: true })).toBeVisible()
  await expect(viaje.getByText(comentario, { exact: true })).toBeVisible()
})
