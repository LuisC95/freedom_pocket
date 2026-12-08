// Pruebas de lookupPin (C-4). Datos sintéticos.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lookupPin, MAX_PIN_DIGITS } from '../../src/lib/pin.ts'

const MAP: Record<string, string> = { '1234567890': 'perfil-a', '0987654321': 'perfil-b' }

test('PIN largo válido devuelve su perfil', () => {
  assert.equal(lookupPin(MAP, '1234567890'), 'perfil-a')
  assert.equal(lookupPin(MAP, '0987654321'), 'perfil-b')
})
test('PIN incorrecto o antiguo no entra', () => {
  assert.equal(lookupPin(MAP, '123456'), undefined)
  assert.equal(lookupPin(MAP, '12345678901'), undefined)
})
test('claves heredadas no cuentan como PIN', () => {
  for (const k of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf']) assert.equal(lookupPin(MAP, k), undefined, k)
})
test('tipos y longitudes raras se rechazan', () => {
  for (const v of [null, undefined, 1234567890, {}, [], '', 'x'.repeat(65)]) assert.equal(lookupPin(MAP, v), undefined)
})
test('la pantalla admite al menos 10 dígitos', () => { assert.ok(MAX_PIN_DIGITS >= 10) })
