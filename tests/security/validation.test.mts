// C-6 — listas blancas de campos (specs/008-c6-listas-blancas).
// Payloads legítimos copiados de la forma que envía cada formulario (datos
// sintéticos) y variantes manipuladas. Ejecutar:
//   node --test tests/security/validation.test.mts
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  assetCreateSchema, assetUpdateSchema, businessCreateSchema, businessUpdateSchema,
  categoryCreateSchema, goalCreateSchema, goalUpdateSchema, incomeCreateSchema,
  incomeEntryUpdateSchema, incomeUpdateSchema, liabilityCreateSchema, liabilityUpdateSchema,
  parseInput, realHoursSchema, registerPaymentSchema, templateCreateSchema, templateUpdateSchema,
  transactionCreateSchema, transactionUpdateSchema,
} from '../../src/lib/validations/finance.ts'

const ID = 'id-sintetico-1'
const OTRO = 'usuario-ajeno'

// ── Payloads legítimos (forma exacta de cada modal) ──────────────────────────
const asset = {
  name: 'Cuenta de prueba', asset_type: 'liquid', current_value: 1250.5, currency: 'USD',
  institution: 'Banco Ficticio', liquidity_kind: 'bank', account_ownership: 'regular',
  household_manage_access: false, value_in_usd: 1250.5, monthly_yield: null, annual_rate_pct: null,
  is_liquid: true, is_active: true, is_shared: false, household_id: null, ticker_symbol: null,
  quantity: null, notes: null,
}
const liability = {
  name: 'Tarjeta de prueba', liability_type: 'credit_card', current_balance: 300, currency: 'USD',
  balance_in_usd: 300, credit_limit: 1000, interest_rate_pct: 24.9, monthly_payment: null,
  is_active: true, is_shared: false, household_id: null, notes: null, due_day: 15, statement_day: 28,
  payment_mode: 'manual', minimum_payment: 25, late_fee_amount: null, last_four: '4242', auto_debit_asset_id: null,
}
const business = {
  name: 'Negocio de prueba', business_model: 'servicio', status: 'active', monthly_net_profit: 500,
  reinvestment_percentage: 20, sector_multiplier: 1, currency: 'USD', started_at: '2026-01-01',
  is_passive: false, include_in_fastlane: true, source_idea_id: null,
}
const goal = { label: 'Meta de prueba', target_days: 365, is_system_suggested: false, is_completed: false, completed_at: null, projected_date: null }
const tx = {
  period_id: ID, type: 'expense', amount: 42.1, category_id: ID, transaction_date: '2026-12-08',
  notes: null, currency: 'USD', price_per_hour_snapshot: 17.5, payment_source: 'cash_debit',
  liability_id: null, liquidity_asset_id: ID, status: 'confirmed', entry_method: 'manual',
}
const txUpdate = {
  type: 'expense', amount: 10, category_id: ID, transaction_date: '2026-12-01', notes: 'x',
  currency: 'USD', payment_source: 'credit_card', liability_id: ID, liquidity_asset_id: null,
}
const tpl = {
  category_id: ID, name: 'Alquiler', type: 'expense', payment_source: 'cash_debit', liability_id: null,
  liquidity_asset_id: ID, amount: 900, currency: 'USD', frequency: 'monthly', day_of_month: 1,
  month_of_year: null, custom_interval_days: null,
}
const income = {
  period_id: ID, household_id: null, contributed_by: '', label: 'Sueldo', amount: 3000, type: 'fixed',
  frequency: 'monthly', currency: 'USD', effective_from: '2026-12-01', effective_to: null,
  updates_retroactively: false, user_id: '',
}
const hours = {
  period_id: ID, user_id: '', contracted_hours_per_week: 40, extra_hours_per_week: 0,
  commute_minutes_per_day: 30, preparation_minutes_per_day: 15, mental_load_hours_per_week: 2,
  working_days_per_week: 5, recovery_start_time: '18:00:00', arrival_home_time: '18:30:00',
}
const payment = {
  entry_date: '2026-12-05',
  liquidity_splits: [{ asset_id: ID, amount: 900 }, { asset_id: 'id-sintetico-2', amount: 100 }],
  components: [
    { income_id: ID, amount: 1200, hours_worked: 80, entry_type: 'earning', deduction_category: null, notes: null },
    { income_id: ID, amount: 200, hours_worked: null, entry_type: 'deduction', deduction_category: 'federal_tax', notes: null },
  ],
}

const ok = (schema: Parameters<typeof parseInput>[0], v: unknown, keep: string[] = []) => {
  const r = parseInput(schema, v, keep)
  assert.ok(r.ok, `debería aceptar: ${r.ok ? '' : r.error}`)
  return r.data as Record<string, unknown>
}
const no = (schema: Parameters<typeof parseInput>[0], v: unknown, pattern?: RegExp) => {
  const r = parseInput(schema, v)
  assert.ok(!r.ok, 'debería rechazar')
  if (pattern) assert.match(r.error, pattern)
}

describe('operaciones legítimas (forma real de cada formulario)', () => {
  test('cuentas: alta (user_id vacío) y edición', () => {
    const d = ok(assetCreateSchema, { ...asset, user_id: '' })
    assert.ok(!('user_id' in d) && !('household_id' in d), 'los campos del servidor se descartan')
    ok(assetUpdateSchema, { id: ID, ...asset })
  })
  test('deudas: alta y edición; pago que recalcula saldo', () => {
    ok(liabilityCreateSchema, { ...liability, user_id: '' })
    ok(liabilityUpdateSchema, { id: ID, ...liability })
    ok(liabilityUpdateSchema, { id: ID, current_balance: 123.456789, balance_in_usd: 123.456789 })
  })
  test('negocios y metas, incluido marcar meta cumplida', () => {
    ok(businessCreateSchema, { ...business, user_id: '' })
    ok(businessUpdateSchema, { id: ID, ...business })
    ok(goalCreateSchema, { ...goal, user_id: '' })
    ok(goalUpdateSchema, { id: ID, is_completed: true, completed_at: '2026-12-08T12:00:00.000Z' })
  })
  test('gastos: alta (el precio por hora del cliente se descarta) y edición', () => {
    const d = ok(transactionCreateSchema, tx, ['household_id'])
    assert.ok(!('price_per_hour_snapshot' in d))
    ok(transactionUpdateSchema, txUpdate)
  })
  test('plantillas: alta desde gasto, desde gasto fijo y semanal (día 1-7)', () => {
    ok(templateCreateSchema, tpl, ['household_id'])
    ok(templateCreateSchema, { ...tpl, frequency: 'weekly', day_of_month: 7 })
    ok(templateUpdateSchema, { name: 'Alquiler', category_id: ID, type: 'expense', amount: 950, currency: 'USD', frequency: 'annual', day_of_month: 3, month_of_year: 6, custom_interval_days: null })
  })
  test('categoría, ingresos, horas, pago y edición de registro', () => {
    ok(categoryCreateSchema, { name: 'Mascotas', applies_to: 'expense', icon: null, color: '#7FB4CE' })
    const d = ok(incomeCreateSchema, income)
    assert.ok(!('contributed_by' in d) && !('user_id' in d) && !('household_id' in d))
    ok(incomeCreateSchema, { ...income, amount: 0 }) // fuente creada desde un recibo sin monto
    ok(incomeUpdateSchema, { id: ID, label: 'Sueldo', amount: 3100, type: 'fixed', frequency: 'monthly', currency: 'USD', effective_from: '2026-12-01' })
    ok(realHoursSchema, hours)
    ok(registerPaymentSchema, payment)
    ok(incomeEntryUpdateSchema, { amount: 1000, entry_date: '2026-12-05', hours_worked: null, notes: null })
  })
})

describe('payloads manipulados: titularidad y campos sensibles', () => {
  test('user_id ajeno se rechaza en todas las altas', () => {
    no(assetCreateSchema, { ...asset, user_id: OTRO })
    no(liabilityCreateSchema, { ...liability, user_id: OTRO })
    no(businessCreateSchema, { ...business, user_id: OTRO })
    no(goalCreateSchema, { ...goal, user_id: OTRO })
    no(transactionCreateSchema, { ...tx, user_id: OTRO })
    no(templateCreateSchema, { ...tpl, user_id: OTRO })
    no(incomeCreateSchema, { ...income, user_id: OTRO })
    no(realHoursSchema, { ...hours, user_id: OTRO })
  })
  test('household_id y contributed_by ajenos se rechazan', () => {
    no(assetCreateSchema, { ...asset, household_id: 'hogar-ajeno' })
    no(assetUpdateSchema, { id: ID, household_id: 'hogar-ajeno' })
    no(liabilityUpdateSchema, { id: ID, household_id: 'hogar-ajeno' })
    no(incomeCreateSchema, { ...income, household_id: 'hogar-ajeno' })
    no(incomeCreateSchema, { ...income, contributed_by: OTRO })
  })
  test('cambiar dueño, periodo o fechas de sistema en ediciones se rechaza', () => {
    no(assetUpdateSchema, { id: ID, user_id: OTRO }, /user_id/)
    no(liabilityUpdateSchema, { id: ID, user_id: OTRO })
    no(businessUpdateSchema, { id: ID, user_id: OTRO })
    no(goalUpdateSchema, { id: ID, user_id: OTRO })
    no(transactionUpdateSchema, { amount: 1, user_id: OTRO }, /campo no permitido: user_id/)
    no(transactionUpdateSchema, { amount: 1, period_id: ID }, /period_id/)
    no(transactionUpdateSchema, { amount: 1, household_id: 'h' }, /household_id/)
    no(incomeUpdateSchema, { id: ID, period_id: ID }, /period_id/)
    no(incomeUpdateSchema, { id: ID, contributed_by: OTRO })
    no(templateUpdateSchema, { user_id: OTRO })
    no(templateUpdateSchema, { household_id: 'h' })
    for (const k of ['created_at', 'updated_at']) {
      no(assetUpdateSchema, { id: ID, [k]: '2020-01-01' })
      no(transactionUpdateSchema, { [k]: '2020-01-01' })
    }
  })
  test('campos internos que el formulario no envía se rechazan', () => {
    no(transactionCreateSchema, { ...tx, exclude_from_metrics: true }, /exclude_from_metrics/)
    no(transactionUpdateSchema, { status: 'pending' }, /status/)
    no(transactionUpdateSchema, { price_per_hour_snapshot: 999 })
    no(liabilityUpdateSchema, { id: ID, last_paid_cycle: '2026-12-01' }, /last_paid_cycle/)
    no(businessCreateSchema, { ...business, source_idea_id: 'idea-ajena' })
    no(categoryCreateSchema, { name: 'X', applies_to: 'expense', is_custom: false }, /is_custom/)
    no(categoryCreateSchema, { name: 'X', applies_to: 'expense', user_id: null })
    no(registerPaymentSchema, { ...payment, user_id: OTRO })
    no(registerPaymentSchema, { ...payment, components: [{ ...payment.components[0], user_id: OTRO }] })
    no(incomeEntryUpdateSchema, { amount: 1, entry_date: '2026-12-05', hours_worked: null, notes: null, liquidity_asset_id: ID })
  })
  test('claves raras: __proto__, constructor y claves desconocidas', () => {
    no(assetUpdateSchema, JSON.parse(`{"id":"${ID}","__proto__":{"is_admin":true}}`))
    no(assetUpdateSchema, { id: ID, constructor: 'x' })
    no(goalUpdateSchema, { id: ID, is_admin: true })
    no(templateUpdateSchema, { role: 'owner' })
  })
})

describe('valores inválidos', () => {
  test('importes: negativos, NaN, Infinity, 3 decimales, texto', () => {
    for (const amount of [-1, 0, Number.NaN, Number.POSITIVE_INFINITY, 1.005, '10']) {
      no(transactionCreateSchema, { ...tx, amount })
    }
    no(templateCreateSchema, { ...tpl, amount: -900 })
    no(incomeCreateSchema, { ...income, amount: -1 })
    no(registerPaymentSchema, { ...payment, liquidity_splits: [{ asset_id: ID, amount: 0 }] })
    no(assetUpdateSchema, { id: ID, current_value: -5 })
    no(liabilityUpdateSchema, { id: ID, current_balance: Number.NaN })
  })
  test('fechas, monedas, enumeraciones y rangos', () => {
    no(transactionCreateSchema, { ...tx, transaction_date: '2026-02-30' })
    no(transactionCreateSchema, { ...tx, transaction_date: '08/12/2026' })
    no(transactionCreateSchema, { ...tx, currency: 'dolares' })
    no(transactionCreateSchema, { ...tx, type: 'transfer' })
    no(assetCreateSchema, { ...asset, account_ownership: 'admin' })
    no(templateCreateSchema, { ...tpl, day_of_month: 0 })
    no(templateCreateSchema, { ...tpl, day_of_month: 32 })
    no(realHoursSchema, { ...hours, working_days_per_week: 8 })
    no(realHoursSchema, { ...hours, recovery_start_time: '25:00' })
    no(liabilityUpdateSchema, { id: ID, last_four: '42a2' })
    no(categoryCreateSchema, { name: 'X', applies_to: 'expense', color: 'red;background:url(x)' })
  })
  test('textos demasiado largos y payload que no es objeto', () => {
    no(assetCreateSchema, { ...asset, name: 'x'.repeat(121) })
    no(assetCreateSchema, { ...asset, name: '   ' })
    no(transactionUpdateSchema, { notes: 'x'.repeat(2001) })
    no(transactionCreateSchema, null)
    no(transactionCreateSchema, [tx])
    no(transactionCreateSchema, 'texto')
  })
})
