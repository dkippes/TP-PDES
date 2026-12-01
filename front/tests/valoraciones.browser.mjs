import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { createServer } from 'vite'

const baseURL = 'http://127.0.0.1:15177'
const paquete = {
  id: 1, origen: 'Buenos Aires', destino: 'Bariloche', precio: 1500, disponibilidad: 12,
  fechaInicial: '2027-12-01', fechaFinal: '2027-12-10',
  hotel: { nombre: 'Hotel del Lago', pais: 'Argentina', foto: '' }, agencia: { id: 2, nombre: 'Viajes del Sur' },
}
let server
let browser
before(async () => {
  server = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)),
    server: { host: '127.0.0.1', port: 15177, strictPort: true }, define: { 'import.meta.env.VITE_API_URL': JSON.stringify(baseURL) } })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
})
after(async () => { await browser?.close(); await server?.close() })

async function openPage(t, { role = 'COMPRADOR', mobile = false, failSave = false, failRead = false, sinCompras = false } = {}) {
  const context = await browser.newContext({ baseURL, viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 } })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  const errors = []
  const requests = []
  const ratings = new Map()
  const compras = sinCompras ? [] : [1, 2].map((id) => ({ id, precio: 1500, fecha: '2026-10-25', operacionId: `op-${id}`, paquete }))
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const method = request.method()
    requests.push({ method, path })
    if (method === 'OPTIONS') return route.fulfill({ status: 204 })
    if (path === '/api/auth/refresh') return route.fulfill(role
      ? { json: { accessToken: 'buyer-token', expiresIn: 900, user: { id: 5, nombre: 'Ana', apellido: 'Privado', role } } }
      : { status: 401, json: {} })
    if (path === '/api/favoritos') return route.fulfill({ json: [] })
    if (path === '/api/compras' && method === 'GET') return route.fulfill({ json: compras })
    if (path === '/api/paquetes') return route.fulfill({ json: [paquete] })
    if (path === '/api/paquetes/1') return route.fulfill({ json: paquete })
    if (path === '/api/agencias') return route.fulfill({ json: [paquete.agencia] })
    if (path === '/api/valoraciones/mias') {
      if (failRead) return route.fulfill({ status: 503, json: { message: 'Error temporal' } })
      return route.fulfill({ json: [...ratings].map(([paqueteId, valoracion]) => ({ paqueteId, valoracion })) })
    }
    if (path === '/api/paquetes/1/valoraciones') {
      const valoraciones = [...ratings.values()]
      return route.fulfill({ json: { total: valoraciones.length, promedio: valoraciones.length ? valoraciones.reduce((sum, r) => sum + r.puntaje, 0) / valoraciones.length : null, valoraciones } })
    }
    const match = path.match(/^\/api\/paquetes\/(\d+)\/valoracion$/)
    if (match) {
      assert.equal(request.headers().authorization, 'Bearer buyer-token')
      const paqueteId = Number(match[1])
      if (method === 'DELETE') { ratings.delete(paqueteId); return route.fulfill({ status: 204 }) }
      if (failSave) { failSave = false; return route.fulfill({ status: 503, json: { message: 'No se pudo guardar' } }) }
      const datos = request.postDataJSON()
      const valoracion = { id: paqueteId, ...datos, comentario: datos.comentario ?? null, fecha: '2026-10-25T12:00:00Z' }
      ratings.set(paqueteId, valoracion)
      return route.fulfill({ json: { paqueteId, valoracion } })
    }
    errors.push(`Unexpected request: ${method} ${path}`)
    return route.fulfill({ status: 500, json: {} })
  })
  t.after(async () => { await context.close(); assert.deepEqual(errors, []) })
  return { page, ratings, requests, compras, permitirLectura: () => { failRead = false } }
}

async function abrirCompras(page) {
  await page.goto('/compras')
  await expect(page.getByRole('button', { name: 'Valorar viaje' })).toBeEnabled()
}

test('a buyer rates a package once for all its purchases, edits, deletes and sees it public on mobile', async (t) => {
  const { page, requests } = await openPage(t, { mobile: true })
  await abrirCompras(page)
  await expect(page.getByText('Comprado 2 veces')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Valorar viaje' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Valorar viaje' }).click()
  let dialog = page.getByRole('dialog', { name: 'Valorar viaje a Bariloche' })
  await dialog.getByLabel('Puntaje (0 a 10)').fill('0')
  await dialog.getByRole('button', { name: 'Guardar valoración' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Tu puntaje: 0/10')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Valorar viaje' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Editar valoración' }).click()
  dialog = page.getByRole('dialog', { name: 'Editar valoración del viaje a Bariloche' })
  await dialog.getByLabel('Puntaje (0 a 10)').fill('10')
  await dialog.getByLabel('Comentario (opcional)').fill('Excelente viaje')
  await dialog.getByRole('button', { name: 'Guardar valoración' }).click()
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('Tu puntaje: 10/10')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Editar valoración' })).toHaveCount(1)

  await page.goto('/paquetes/1')
  const publicas = page.getByRole('region', { name: 'Valoraciones del paquete' })
  await expect(publicas.getByText('10/10', { exact: true })).toHaveCount(2)
  await expect(publicas.getByText('1 valoración')).toBeVisible()
  // The buyer bought it, so the comment shows in their own rating and in the public list.
  await expect(publicas.getByText('Excelente viaje', { exact: true })).toHaveCount(2)
  await expect(publicas).not.toContainText('Ana')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false)

  await page.goto('/compras')
  await page.getByRole('button', { name: 'Editar valoración' }).click()
  await page.getByRole('button', { name: 'Eliminar valoración' }).click()
  await expect(page.getByText('Valoración eliminada. Tus compras se conservan.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Valorar viaje' })).toBeVisible()
  assert.deepEqual([...new Set(requests.filter(({ method }) => method === 'PUT' || method === 'DELETE').map(({ path }) => path))], ['/api/paquetes/1/valoracion'])
  assert.equal(requests.filter(({ method, path }) => method === 'POST' && path === '/api/compras').length, 0)
})

test('rating failure preserves the form and purchases, and retries only the rating', async (t) => {
  const { page, compras, requests } = await openPage(t, { failSave: true })
  await abrirCompras(page)
  await page.getByRole('button', { name: 'Valorar viaje' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Puntaje (0 a 10)').fill('9')
  await dialog.getByLabel('Comentario (opcional)').fill('Mi comentario')
  await dialog.getByRole('button', { name: 'Guardar valoración' }).click()
  await expect(dialog.getByRole('alert')).toContainText('No se pudo guardar')
  await expect(dialog.getByLabel('Comentario (opcional)')).toHaveValue('Mi comentario')
  await dialog.getByRole('button', { name: 'Guardar valoración' }).click()
  await expect(dialog).toHaveCount(0)
  assert.equal(compras.length, 2)
  assert.equal(requests.filter(({ method }) => method === 'PUT').length, 2)
  assert.equal(requests.some(({ method, path }) => method === 'POST' && path === '/api/compras'), false)
})

test('unknown saved ratings disable editing until their list is successfully retried', async (t) => {
  const { page, permitirLectura } = await openPage(t, { failRead: true })
  await page.goto('/compras')
  await expect(page.getByRole('alert')).toContainText('No se pudieron cargar tus valoraciones')
  await expect(page.getByRole('button', { name: 'Valorar viaje' })).toBeDisabled()
  permitirLectura()
  await page.getByRole('button', { name: 'Reintentar valoraciones' }).click()
  await expect(page.getByRole('button', { name: 'Valorar viaje' })).toBeEnabled()
})

test('visitors and other roles can read anonymous ratings without editing controls', async (t) => {
  for (const role of [null, 'ADMINISTRADOR', 'AGENTE']) {
    const { page, ratings } = await openPage(t, { role })
    ratings.set(1, { id: 1, puntaje: 0, comentario: 'Opinion publica', fecha: '2026-10-25T12:00:00Z' })
    await page.goto('/paquetes/1')
    const publicas = page.getByRole('region', { name: 'Valoraciones del paquete' })
    await expect(publicas.getByText('Opinion publica')).toBeVisible()
    await expect(publicas.getByText('0/10', { exact: true })).toHaveCount(2)
    await expect(page.getByRole('button', { name: /Valorar viaje|Editar valoración/ })).toHaveCount(0)
  }
})

test('a buyer rates a bought package from its page and the public ratings and Mis compras follow', async (t) => {
  const { page } = await openPage(t)
  await page.goto('/paquetes/1')
  const publicas = page.getByRole('region', { name: 'Valoraciones del paquete' })
  await expect(publicas.getByText('Este paquete todavía no tiene valoraciones.')).toBeVisible()
  await publicas.getByRole('button', { name: 'Valorar viaje' }).click()
  const dialog = page.getByRole('dialog', { name: 'Valorar viaje a Bariloche' })
  await dialog.getByLabel('Puntaje (0 a 10)').fill('8')
  await dialog.getByLabel('Comentario (opcional)').fill('Muy lindo')
  await dialog.getByRole('button', { name: 'Guardar valoración' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(publicas.getByText('Tu puntaje: 8/10')).toBeVisible()
  await expect(publicas.getByText('1 valoración')).toBeVisible()
  await expect(publicas.getByText('Muy lindo', { exact: true })).toHaveCount(2)

  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('button', { name: 'Mis compras', exact: true }).click()
  await expect(page.getByText('Tu puntaje: 8/10')).toBeVisible()
  await page.goBack()
  await publicas.getByRole('button', { name: 'Editar valoración' }).click()
  await page.getByRole('button', { name: 'Eliminar valoración' }).click()
  await expect(publicas.getByText('Este paquete todavía no tiene valoraciones.')).toBeVisible()
  await expect(publicas.getByRole('button', { name: 'Valorar viaje' })).toBeVisible()
})

test('a buyer who has not bought the package reads its ratings but cannot rate it', async (t) => {
  const { page, ratings } = await openPage(t, { sinCompras: true })
  ratings.set(1, { id: 1, puntaje: 9, comentario: 'Opinion de otro comprador', fecha: '2026-10-25T12:00:00Z' })
  await page.goto('/paquetes/1')
  const publicas = page.getByRole('region', { name: 'Valoraciones del paquete' })
  await expect(publicas.getByText('Opinion de otro comprador')).toBeVisible()
  await expect(page.getByRole('button', { name: /Valorar viaje|Editar valoración/ })).toHaveCount(0)
})

test('on the package page a failed read of own ratings can be retried before rating', async (t) => {
  const { page, permitirLectura } = await openPage(t, { failRead: true })
  await page.goto('/paquetes/1')
  const publicas = page.getByRole('region', { name: 'Valoraciones del paquete' })
  await expect(publicas.getByRole('alert')).toContainText('No se pudo cargar tu valoración')
  await expect(publicas.getByRole('button', { name: 'Valorar viaje' })).toBeDisabled()
  permitirLectura()
  await publicas.getByRole('button', { name: 'Reintentar tu valoración' }).click()
  await expect(publicas.getByRole('button', { name: 'Valorar viaje' })).toBeEnabled()
})
