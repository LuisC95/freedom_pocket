// Pruebas de autorización por recurso (C-5, specs/007-c5-autorizacion).
// Datos sintéticos: dos hogares, un usuario sin hogar. Ningún dato real.
// Ejecutar: node --test tests/security/authz.test.mts
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  actorFromScope,
  canDeleteRecord,
  canEditAccount,
  canEditPrivate,
  canEditSharedRecord,
  canMoveMoney,
  canOperateLiability,
  canUseCategory,
  canView,
  stripOwnershipFields,
  type Actor,
} from '../../src/lib/authz/policy.ts'
import {
  guardAccountMovement,
  guardAccountOwner,
  guardCategory,
  guardLiability,
  guardMoneyRefs,
  guardOwnPeriod,
  guardTemplate,
  loadActor,
  loadVisible,
} from '../../src/lib/authz/guards.ts'
import { fakeDb } from './helpers/fake-db.mts'

// Hogar H1: A (titular) y B (pareja). Hogar H2: C. D sin hogar.
const A = 'u-a', B = 'u-b', C = 'u-c', D = 'u-d'
const actorA: Actor = { userId: A, householdId: 'h1', memberIds: [A, B] }
const actorB: Actor = { userId: B, householdId: 'h1', memberIds: [A, B] }
const actorC: Actor = { userId: C, householdId: 'h2', memberIds: [C] }
const actorD: Actor = { userId: D, householdId: null, memberIds: [D] }

const acc = (id: string, user_id: string, extra: Record<string, unknown> = {}) => ({
  id, user_id, is_active: true, is_liquid: true, liquidity_kind: 'bank',
  account_ownership: 'regular', household_manage_access: false, current_value: 100, ...extra,
})
const tables = {
  household_members: [
    { household_id: 'h1', user_id: A }, { household_id: 'h1', user_id: B }, { household_id: 'h2', user_id: C },
  ],
  assets: [
    acc('acc-a', A),
    acc('acc-a-permitida', A, { household_manage_access: true }),
    acc('acc-conjunta', A, { account_ownership: 'joint' }),
    acc('cash-a', A, { liquidity_kind: 'cash' }),
    acc('acc-a-inactiva', A, { is_active: false }),
    acc('acc-b', B),
    acc('acc-c', C),
    { id: 'casa-a', user_id: A, is_active: true, is_liquid: false, liquidity_kind: null },
  ],
  liabilities: [
    { id: 'tarjeta-a', user_id: A, liability_type: 'credit_card', is_active: true },
    { id: 'prestamo-a', user_id: A, liability_type: 'personal_loan', is_active: true },
    { id: 'tarjeta-b', user_id: B, liability_type: 'credit_card', is_active: true },
    { id: 'tarjeta-c', user_id: C, liability_type: 'credit_card', is_active: true },
    { id: 'tarjeta-a-cerrada', user_id: A, liability_type: 'credit_card', is_active: false },
  ],
  transaction_categories: [
    { id: 'cat-sistema', user_id: null }, { id: 'cat-a', user_id: A }, { id: 'cat-c', user_id: C },
  ],
  periods: [{ id: 'per-a', user_id: A }, { id: 'per-b', user_id: B }, { id: 'per-c', user_id: C }],
  recurring_templates: [{ id: 'tpl-a', user_id: A }, { id: 'tpl-c', user_id: C }],
  ideas: [{ id: 'idea-a', user_id: A }],
}

describe('políticas puras', () => {
  test('ver: dueño y su hogar; nunca otro hogar ni filas sin dueño', () => {
    assert.ok(canView(actorA, { user_id: A }))
    assert.ok(canView(actorB, { user_id: A }))
    assert.ok(!canView(actorC, { user_id: A }))
    assert.ok(!canView(actorD, { user_id: A }))
    assert.ok(!canView(actorA, { user_id: null }))
    assert.ok(!canView(actorA, null))
  })
  test('D-3: editar registro compartido sí; borrar solo el titular', () => {
    assert.ok(canEditSharedRecord(actorB, { user_id: A }))
    assert.ok(!canEditSharedRecord(actorC, { user_id: A }))
    assert.ok(canDeleteRecord(actorA, { user_id: A }))
    assert.ok(!canDeleteRecord(actorB, { user_id: A }))
  })
  test('D-7: privados solo el dueño', () => {
    assert.ok(canEditPrivate(actorA, { user_id: A }))
    assert.ok(!canEditPrivate(actorB, { user_id: A }))
  })
  test('D-2: mover dinero ajeno solo con permiso de la cuenta', () => {
    assert.ok(canMoveMoney(actorA, { user_id: A }))
    assert.ok(!canMoveMoney(actorB, { user_id: A, account_ownership: 'regular', household_manage_access: false }))
    assert.ok(canMoveMoney(actorB, { user_id: A, household_manage_access: true }))
    assert.ok(canMoveMoney(actorB, { user_id: A, account_ownership: 'joint' }))
    assert.ok(!canMoveMoney(actorC, { user_id: A, account_ownership: 'joint', household_manage_access: true }))
    assert.ok(!canEditAccount(actorB, { user_id: A, household_manage_access: true }), 'permiso de movimiento no da edición')
  })
  test('deudas y tarjetas: solo el titular', () => {
    assert.ok(canOperateLiability(actorA, { user_id: A }))
    assert.ok(!canOperateLiability(actorB, { user_id: A }))
    assert.ok(!canOperateLiability(actorC, { user_id: A }))
  })
  test('categorías: sistema y hogar', () => {
    assert.ok(canUseCategory(actorC, { user_id: null }))
    assert.ok(canUseCategory(actorB, { user_id: A }))
    assert.ok(!canUseCategory(actorC, { user_id: A }))
  })
  test('titularidad: el cliente no puede fijar dueño, hogar ni periodo', () => {
    const out = stripOwnershipFields({
      amount: 5, notes: 'x', user_id: C, household_id: 'h2', contributed_by: C, period_id: 'per-c', id: 'otro', created_by: C,
    })
    assert.deepEqual(out, { amount: 5, notes: 'x' })
    assert.deepEqual(stripOwnershipFields({ name: 'n', household_manage_access: true }, ['household_manage_access']), { name: 'n' })
  })
  test('actorFromScope: sin hogar solo uno mismo', () => {
    assert.deepEqual(actorFromScope(D, { householdId: null, memberUserIds: [D, A] }).memberIds, [D])
    assert.deepEqual(actorFromScope(B, { householdId: 'h1', memberUserIds: [A, B] }).memberIds, [A, B])
  })
})

describe('guards con base falsa', () => {
  test('loadActor: miembros del hogar o solo uno mismo', async () => {
    const { db } = fakeDb(tables)
    assert.deepEqual(await loadActor(db, B), actorB)
    assert.deepEqual(await loadActor(db, D), actorD)
  })

  test('hogares distintos: todo "no encontrado", sin revelar existencia', async () => {
    const { db } = fakeDb(tables)
    assert.deepEqual(await guardAccountMovement(db, actorC, 'acc-conjunta'), { ok: false, error: 'Cuenta no encontrada' })
    assert.deepEqual(await guardLiability(db, actorC, 'tarjeta-a'), { ok: false, error: 'Deuda no encontrada' })
    assert.deepEqual(await guardCategory(db, actorC, 'cat-a'), { ok: false, error: 'Categoría no encontrada' })
    assert.deepEqual(await guardOwnPeriod(db, actorC, 'per-a'), { ok: false, error: 'Periodo no encontrado' })
    assert.deepEqual(await guardTemplate(db, actorC, 'tpl-a'), { ok: false, error: 'Plantilla no encontrada' })
    assert.equal(await loadVisible(db, actorC, 'ideas', 'idea-a', 'id'), null)
    assert.deepEqual(await guardAccountOwner(db, actorD, 'acc-a'), { ok: false, error: 'Cuenta no encontrada' })
  })

  test('mismo hogar sin permiso de cuenta: no mueve dinero', async () => {
    const { db } = fakeDb(tables)
    const g = await guardAccountMovement(db, actorB, 'acc-a')
    assert.equal(g.ok, false)
    assert.match((g as { error: string }).error, /no permite/)
  })

  test('mismo hogar con permiso o cuenta conjunta: sí mueve dinero, pero no edita la cuenta', async () => {
    const { db } = fakeDb(tables)
    assert.equal((await guardAccountMovement(db, actorB, 'acc-a-permitida')).ok, true)
    assert.equal((await guardAccountMovement(db, actorB, 'acc-conjunta')).ok, true)
    assert.equal((await guardAccountOwner(db, actorB, 'acc-a-permitida')).ok, false)
    assert.equal((await guardAccountOwner(db, actorA, 'acc-a-permitida')).ok, true)
  })

  test('cuentas: cash, inactivas y activos no líquidos', async () => {
    const { db } = fakeDb(tables)
    assert.equal((await guardAccountMovement(db, actorA, 'cash-a')).ok, false)
    assert.equal((await guardAccountMovement(db, actorA, 'cash-a', { allowCash: true })).ok, true)
    assert.equal((await guardAccountMovement(db, actorA, 'acc-a-inactiva')).ok, false)
    assert.equal((await guardAccountMovement(db, actorA, 'casa-a')).ok, false)
  })

  test('deudas y tarjetas: la pareja no carga ni paga la del otro; el titular sí', async () => {
    const { db } = fakeDb(tables)
    assert.equal((await guardLiability(db, actorA, 'tarjeta-a', { creditCardOnly: true })).ok, true)
    assert.equal((await guardLiability(db, actorA, 'prestamo-a')).ok, true)
    const g = await guardLiability(db, actorB, 'tarjeta-a')
    assert.deepEqual(g, { ok: false, error: 'Solo el titular puede operar esta deuda o tarjeta' })
    assert.equal((await guardLiability(db, actorA, 'prestamo-a', { creditCardOnly: true })).ok, false)
    assert.equal((await guardLiability(db, actorA, 'tarjeta-a-cerrada')).ok, false)
  })

  test('plantillas: el hogar las ve; solo el titular las modifica', async () => {
    const { db } = fakeDb(tables)
    assert.equal((await guardTemplate(db, actorB, 'tpl-a')).ok, true)
    assert.equal((await guardTemplate(db, actorB, 'tpl-a', 'owner')).ok, false)
  })

  test('IDs basura no consultan nada útil', async () => {
    const { db } = fakeDb(tables)
    for (const v of [null, undefined, '', 42, {}, 'x'.repeat(65)]) {
      assert.equal((await guardAccountMovement(db, actorA, v)).ok, false)
      assert.equal((await guardLiability(db, actorA, v)).ok, false)
    }
  })

  test('operación con dos extremos: si un extremo falla, se rechaza todo y no se escribe nada', async () => {
    const { db, writes } = fakeDb(tables)
    // Cuenta permitida + tarjeta ajena del mismo hogar → rechazo por la tarjeta.
    const g1 = await guardMoneyRefs(db, actorB, {
      category_id: 'cat-sistema', period_id: 'per-b', liability_id: 'tarjeta-a', payment_source: 'credit_card',
      liquidity_asset_id: 'acc-a-permitida',
    })
    assert.equal(g1.ok, false)
    // Tarjeta propia + cuenta ajena sin permiso → rechazo por la cuenta.
    const g2 = await guardMoneyRefs(db, actorB, { liability_id: 'tarjeta-b', liquidity_asset_id: 'acc-a' })
    assert.equal(g2.ok, false)
    // Periodo ajeno → rechazo.
    assert.equal((await guardMoneyRefs(db, actorB, { period_id: 'per-a' })).ok, false)
    // Plantilla de otro hogar → rechazo.
    assert.equal((await guardMoneyRefs(db, actorB, { recurring_template_id: 'tpl-c' })).ok, false)
    // Todo válido → aceptado.
    const ok = await guardMoneyRefs(db, actorB, {
      category_id: 'cat-a', period_id: 'per-b', liability_id: 'tarjeta-b', payment_source: 'credit_card',
      liquidity_asset_id: 'acc-conjunta', recurring_template_id: 'tpl-a',
    })
    assert.equal(ok.ok, true)
    assert.deepEqual(writes, [], 'los guards nunca escriben')
  })

  test('periodo obligatorio cuando se pide', async () => {
    const { db } = fakeDb(tables)
    assert.equal((await guardMoneyRefs(db, actorA, {}, { requirePeriod: true })).ok, false)
    assert.equal((await guardMoneyRefs(db, actorA, { period_id: 'per-a' }, { requirePeriod: true })).ok, true)
  })
})
