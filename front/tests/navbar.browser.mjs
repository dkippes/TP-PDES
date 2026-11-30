import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { createServer } from 'vite'

const baseURL = 'http://127.0.0.1:15180'
const paquete = {
  id: 1, origen: 'Buenos Aires', destino: 'Bariloche', precio: 1500, disponibilidad: 12,
  fechaInicial: '2027-12-01', fechaFinal: '2027-12-10',
  hotel: { nombre: 'Hotel del Lago', pais: 'Argentina', foto: '' },
  agencia: { id: 2, nombre: 'Viajes del Sur' },
}
const usuario = (role) => ({ id: 5, nombre: 'Ana', apellido: 'Pérez', correo: 'ana@example.com', direccion: 'Quilmes', role })
const desktop = { width: 1280, height: 800 }
const phone = { width: 390, height: 844 }
let server
let browser

before(async () => {
  server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    server: { host: '127.0.0.1', port: 15180, strictPort: true },
    define: { 'import.meta.env.VITE_API_URL': JSON.stringify(baseURL) },
  })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
})

after(async () => {
  await browser?.close()
  await server?.close()
})

/** `role` is the session restored from the refresh cookie; without it the page opens as a visitor. */
async function openHome(t, { role, viewport = desktop } = {}) {
  const context = await browser.newContext({ baseURL, viewport })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  const errors = []
  let restored = role
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const method = request.method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204 })
    if (path === '/api/auth/refresh') return route.fulfill(restored
      ? { json: { accessToken: 'test-token', expiresIn: 900, user: usuario(restored) } }
      : { status: 401, json: {} })
    if (path === '/api/auth/logout') {
      restored = undefined
      return route.fulfill({ status: 204 })
    }
    if (path === '/api/paquetes') return route.fulfill({ json: [paquete] })
    if (['/api/favoritos', '/api/compras', '/api/valoraciones/mias'].includes(path)) return route.fulfill({ json: [] })
    errors.push(`Unexpected request: ${method} ${path}`)
    return route.fulfill({ status: 500, json: {} })
  })
  t.after(async () => { await context.close(); assert.deepEqual(errors, []) })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Todos los paquetes' })).toBeVisible()
  return page
}

const nav = (page) => page.getByRole('navigation', { name: 'Navegación principal' })
const cuenta = (page) => nav(page).getByRole('button', { name: 'Cuenta de Ana', exact: true })
const menu = (page) => nav(page).getByRole('button', { name: 'Menú', exact: true })

test('a visitor sees the session buttons and no account menu', async (t) => {
  const page = await openHome(t)
  await expect(nav(page).getByRole('button', { name: 'Iniciar sesión', exact: true })).toBeVisible()
  await expect(nav(page).getByRole('button', { name: 'Registrarse', exact: true })).toBeVisible()
  await expect(nav(page).getByRole('button', { name: /^Cuenta de/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Cerrar sesión', exact: true })).toHaveCount(0)
})

test('the visitor home leaves login to the navbar instead of repeating it in a banner', async (t) => {
  const page = await openHome(t)
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Registrate o iniciá sesión' })).toHaveCount(0)
  await expect(main.getByRole('button', { name: /^(Registrarse|Iniciar sesión)$/ })).toHaveCount(0)
  await expect(main.getByText('AterrizAR', { exact: true })).toHaveCount(0)
})

test('every page ends with a footer that names AterrizAR and what it offers', async (t) => {
  const page = await openHome(t)
  for (const ruta of ['/', '/login']) {
    await page.goto(ruta)
    const footer = page.getByRole('contentinfo')
    await expect(footer).toContainText('AterrizAR')
    await expect(footer).toContainText('Paquetes de viaje con vuelo y hotel')
    await expect(footer).toContainText(`© ${new Date().getFullYear()} AterrizAR`)
  }
})

test('the account menu shows who is signed in and keeps logout inside it', async (t) => {
  const page = await openHome(t, { role: 'COMPRADOR' })
  await expect(cuenta(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(cuenta(page)).toContainText('AP')
  await expect(cuenta(page)).toContainText('Ana')
  await expect(page.getByRole('button', { name: 'Cerrar sesión', exact: true })).toHaveCount(0)

  await cuenta(page).click()
  await expect(cuenta(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(nav(page).getByText('Ana Pérez', { exact: true })).toBeVisible()
  await expect(nav(page).getByText('ana@example.com', { exact: true })).toBeVisible()
  await expect(nav(page).getByText('Comprador', { exact: true })).toBeVisible()

  await nav(page).getByRole('button', { name: 'Cerrar sesión', exact: true }).click()
  await expect(nav(page).getByRole('button', { name: 'Iniciar sesión', exact: true })).toBeVisible()
  await expect(nav(page).getByRole('button', { name: /^Cuenta de/ })).toHaveCount(0)
})

test('the account menu names the role of each account', async (t) => {
  for (const [role, etiqueta] of [['AGENTE', 'Agente'], ['ADMINISTRADOR', 'Administrador']]) {
    const page = await openHome(t, { role })
    await cuenta(page).click()
    await expect(nav(page).getByText(etiqueta, { exact: true })).toBeVisible()
  }
})

test('the account menu closes with Escape and with a click outside it', async (t) => {
  const page = await openHome(t, { role: 'COMPRADOR' })
  await cuenta(page).click()
  await page.keyboard.press('Escape')
  await expect(cuenta(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(cuenta(page)).toBeFocused()
  await expect(page.getByRole('button', { name: 'Cerrar sesión', exact: true })).toHaveCount(0)

  await cuenta(page).click()
  await page.getByRole('heading', { name: 'Todos los paquetes' }).click()
  await expect(cuenta(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('button', { name: 'Cerrar sesión', exact: true })).toHaveCount(0)
})

test('on a desktop the links are always visible and there is no menu button', async (t) => {
  const page = await openHome(t, { role: 'COMPRADOR' })
  await expect(nav(page).getByRole('button', { name: 'Mis favoritos', exact: true })).toBeVisible()
  await expect(menu(page)).toHaveCount(0)
})

test('on a phone the links and the account collapse behind a menu button', async (t) => {
  const page = await openHome(t, { role: 'COMPRADOR', viewport: phone })
  await expect(nav(page).getByRole('button', { name: 'Mis favoritos', exact: true })).toHaveCount(0)
  await expect(cuenta(page)).toHaveCount(0)
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false')

  await menu(page).click()
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(nav(page).getByText('Ana Pérez', { exact: true })).toBeVisible()
  await expect(nav(page).getByText('Comprador', { exact: true })).toBeVisible()
  await expect(nav(page).getByRole('button', { name: 'Cerrar sesión', exact: true })).toBeVisible()

  await nav(page).getByRole('button', { name: 'Mis favoritos', exact: true }).click()
  await expect(page).toHaveURL(`${baseURL}/favoritos`)
  await expect(page.getByRole('heading', { name: 'Mis favoritos', exact: true })).toBeVisible()
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(nav(page).getByRole('button', { name: 'Mis favoritos', exact: true })).toHaveCount(0)
})

test('on a phone a visitor finds login and registration inside the menu', async (t) => {
  const page = await openHome(t, { viewport: phone })
  await expect(nav(page).getByRole('button', { name: 'Iniciar sesión', exact: true })).toHaveCount(0)
  await menu(page).click()
  await nav(page).getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
  await expect(page).toHaveURL(`${baseURL}/login`)
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false')
})

test('on a phone the menu closes with Escape', async (t) => {
  const page = await openHome(t, { role: 'COMPRADOR', viewport: phone })
  await menu(page).click()
  await page.keyboard.press('Escape')
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(menu(page)).toBeFocused()
})
