import assert from 'node:assert/strict'
import { test } from 'node:test'
import { navItems } from './api-modules.mjs'

test('the first navbar link is Home and points to the catalog', () => {
  const [home] = navItems(undefined, '/', false)
  assert.equal(home.label, 'Home')
  assert.equal(home.path, '/')
  assert.equal(home.current, true)
})

test('a buyer sees Home before their own pages', () => {
  assert.deepEqual(navItems('COMPRADOR', '/compras', false).map((item) => item.label), ['Home', 'Mis favoritos', 'Mis compras'])
})
