// Pruebas de la redirección tras el PIN (specs/003-redireccion-segura).
// Ejecutar: node --test tests/security/safe-redirect.test.mts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { safeInternalPath } from '../../src/lib/safe-redirect.ts'

const HOME = '/home'

test('acepta rutas internas normales', () => {
  assert.equal(safeInternalPath('/gastos'), '/gastos')
  assert.equal(safeInternalPath('/gastos?mes=3#top'), '/gastos?mes=3#top')
  assert.equal(safeInternalPath('/mi-realidad/ingresos'), '/mi-realidad/ingresos')
})

test('sin destino o vacío usa /home', () => {
  assert.equal(safeInternalPath(null), HOME)
  assert.equal(safeInternalPath(undefined), HOME)
  assert.equal(safeInternalPath(''), HOME)
  assert.equal(safeInternalPath(42 as unknown as string), HOME)
})

const malos = [
  'https://malo.example',
  'http://malo.example/home',
  '//malo.example',
  '///malo.example',
  '/\\malo.example',
  '\\\\malo.example',
  '\\/malo.example',
  '/%2F%2Fmalo.example',
  '/%5Cmalo.example',
  'javascript:alert(1)',
  ' /home',
  '/home\n//malo.example',
  '/\tmalo.example',
  'home',
  './/malo.example',
  'data:text/html,hola',
  '/' + 'a'.repeat(3000),
]

for (const m of malos) {
  test(`rechaza destino externo o malformado: ${JSON.stringify(m.slice(0, 40))}`, () => {
    assert.equal(safeInternalPath(m), HOME)
  })
}

test('no devuelve a las pantallas de acceso (evita bucles)', () => {
  assert.equal(safeInternalPath('/dev-login'), HOME)
  assert.equal(safeInternalPath('/dev-login?from=/x'), HOME)
  assert.equal(safeInternalPath('/login'), HOME)
})

test('el fallback se puede cambiar', () => {
  assert.equal(safeInternalPath('//malo.example', '/dashboard'), '/dashboard')
})
