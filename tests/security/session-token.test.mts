// Pruebas de la sesión firmada (specs/004-c3-sesion-verificable).
// Datos sintéticos: ni IDs ni secretos reales.
// Ejecutar: node --test tests/security/session-token.test.mts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { signSession, verifySession, SESSION_TTL_SECONDS } from '../../src/lib/session-token.ts'

const SECRET = 'secreto-sintetico-de-prueba-0123456789abcdef'
const OTRO_SECRETO = 'otro-secreto-sintetico-de-prueba-0123456789'
const A = '00000000-0000-4000-8000-00000000000a'
const B = '00000000-0000-4000-8000-00000000000b'
const NOW = 1_800_000_000

test('una sesión válida devuelve su perfil', async () => {
  const t = await signSession(A, SECRET, NOW)
  assert.equal(await verifySession(t, SECRET, NOW + 60), A)
})

test('el ID en claro (cookie antigua) se rechaza', async () => {
  assert.equal(await verifySession(A, SECRET, NOW), null)
})

test('suplantación: cambiar A por B manteniendo la firma se rechaza', async () => {
  const t = await signSession(A, SECRET, NOW)
  const forjada = t.replace(A, B)
  assert.notEqual(forjada, t)
  assert.equal(await verifySession(forjada, SECRET, NOW), null)
})

test('alterar la caducidad se rechaza', async () => {
  const t = await signSession(A, SECRET, NOW)
  const [v, id, exp, sig] = t.split('.')
  const alargada = [v, id, String(Number(exp) + 10_000_000), sig].join('.')
  assert.equal(await verifySession(alargada, SECRET, NOW), null)
})

test('alterar la firma se rechaza', async () => {
  const t = await signSession(A, SECRET, NOW)
  const last = t.at(-1) === 'A' ? 'B' : 'A'
  assert.equal(await verifySession(t.slice(0, -1) + last, SECRET, NOW), null)
})

test('alterar la versión se rechaza', async () => {
  const t = await signSession(A, SECRET, NOW)
  assert.equal(await verifySession('v2' + t.slice(2), SECRET, NOW), null)
})

test('una sesión caducada se rechaza', async () => {
  const t = await signSession(A, SECRET, NOW)
  assert.equal(await verifySession(t, SECRET, NOW + SESSION_TTL_SECONDS + 1), null)
})

test('firmada con otro secreto (secreto rotado) se rechaza', async () => {
  const t = await signSession(A, OTRO_SECRETO, NOW)
  assert.equal(await verifySession(t, SECRET, NOW), null)
})

test('sin secreto no se firma ni se verifica', async () => {
  await assert.rejects(signSession(A, '', NOW))
  const t = await signSession(A, SECRET, NOW)
  assert.equal(await verifySession(t, null, NOW), null)
  assert.equal(await verifySession(t, 'corto', NOW), null)
})

test('ausencia y basura se rechazan', async () => {
  for (const v of [null, undefined, '', '.', 'v1...', 'v1.a.b.c.d', 'v1.' + A + '.abc.zzz', 'x'.repeat(5000)]) {
    assert.equal(await verifySession(v as string | null, SECRET, NOW), null, String(v).slice(0, 30))
  }
})

test('no se firman IDs con caracteres no permitidos', async () => {
  await assert.rejects(signSession('a.b', SECRET, NOW))
  await assert.rejects(signSession('', SECRET, NOW))
})
