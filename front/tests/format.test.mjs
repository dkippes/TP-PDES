import assert from 'node:assert/strict'
import { test } from 'node:test'
import { format } from './api-modules.mjs'

const { formatRango } = format

test('a trip within one month shows the month and the year once', () => {
  assert.equal(formatRango('2027-12-01', '2027-12-10'), '1 – 10 dic 2027')
})

test('a trip across months of the same year shows both months and the year once', () => {
  assert.equal(formatRango('2027-11-25', '2027-12-05'), '25 nov – 5 dic 2027')
})

test('a trip across years shows the year of each date', () => {
  assert.equal(formatRango('2027-12-28', '2028-01-05'), '28 dic 2027 – 5 ene 2028')
})
