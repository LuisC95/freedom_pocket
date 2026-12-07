// Pruebas de C-2. Ejecutar: node --test tests/security/identity.test.mts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveIdentity } from '../../src/lib/identity.ts'

// IDs sintéticos: nunca usar IDs reales en pruebas.
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const FORGED = '99999999-9999-4999-8999-999999999999'
const PIN = new Set([A, B])
const NONE = new Set<string>()

test('modo PIN: sin cookie no hay identidad', () => {
  assert.equal(resolveIdentity(null, PIN, null), null)
})
test('modo PIN: cookie con un perfil configurado es aceptada', () => {
  assert.equal(resolveIdentity(A, PIN, null), A)
  assert.equal(resolveIdentity(B, PIN, null), B)
})
test('modo PIN: cookie con un UUID inventado es rechazada', () => {
  assert.equal(resolveIdentity(FORGED, PIN, null), null)
})
test('modo PIN: texto arbitrario en la cookie es rechazado', () => {
  assert.equal(resolveIdentity("' OR 1=1 --", PIN, null), null)
  assert.equal(resolveIdentity('', PIN, null), null)
})
test('modo Supabase: cookie sin sesión es rechazada', () => {
  assert.equal(resolveIdentity(A, NONE, null), null)
})
test('modo Supabase: cookie distinta de la sesión es rechazada (IDOR)', () => {
  assert.equal(resolveIdentity(B, NONE, A), null)
})
test('modo Supabase: cookie igual a la sesión es aceptada', () => {
  assert.equal(resolveIdentity(A, NONE, A), A)
})
test('modo Supabase: sesión sin cookie no inventa identidad desde la cookie', () => {
  assert.equal(resolveIdentity(null, NONE, A), null)
})
