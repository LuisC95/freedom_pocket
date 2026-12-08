// C-6 — Listas blancas de campos editables (specs/008-c6-listas-blancas).
//
// Un esquema `.strict()` por entidad y operación. Cualquier clave que no esté
// en la lista se rechaza y la acción no escribe nada. Los campos de identidad
// y titularidad (user_id, household_id, contributed_by, …) los fija el
// servidor: algunos formularios aún mandan un marcador vacío ('' o null), que
// se acepta y se descarta; cualquier otro valor se rechaza.
//
// Sin imports con alias '@/': se prueba directamente con node --test.

import { z } from 'zod'

// ── Piezas comunes ───────────────────────────────────────────────────────────

/** Campo que fija el servidor: solo se admite el marcador vacío del formulario. */
const serverOwned = z.union([z.literal(''), z.null()]).optional()

const id = z.string().min(1).max(64)
const text = (max: number) => z.string().trim().max(max)
const name = z.string().trim().min(1).max(120)
const notes = text(2000).nullable()
const currency = z.string().regex(/^[A-Z]{3}$/, 'Moneda inválida')
const finite = z.number().finite()
const twoDecimals = (v: number) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6
const money = finite.refine(twoDecimals, 'Máximo 2 decimales')
const positiveMoney = money.refine(v => v > 0, 'Debe ser mayor a 0')
const nonNegMoney = money.refine(v => v >= 0, 'No puede ser negativo')
const nonNeg = finite.refine(v => v >= 0, 'No puede ser negativo')
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida')
  .refine(v => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), 'Fecha inválida')
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Hora inválida')
const dayOfMonth = z.number().int().min(1).max(31)

// ── Cuentas y activos ────────────────────────────────────────────────────────

const assetFields = {
  name,
  asset_type: z.enum(['liquid', 'fixed_yield', 'variable_yield', 'cashflow', 'appreciation', 'mixed']),
  current_value: nonNeg,
  currency,
  institution: text(120).nullable(),
  liquidity_kind: z.enum(['bank', 'cash']).nullable(),
  account_ownership: z.enum(['regular', 'joint']),
  household_manage_access: z.boolean(),
  value_in_usd: nonNeg.nullable(),
  monthly_yield: finite.nullable(),
  annual_rate_pct: finite.nullable(),
  ticker_symbol: text(20).nullable(),
  quantity: nonNeg.nullable(),
  is_liquid: z.boolean(),
  is_active: z.boolean(),
  is_shared: z.boolean(),
  notes,
  holder_name: text(120).nullable(),
  sync_mode: z.enum(['manual', 'auto']),
}

const ownership = {
  user_id: serverOwned,
  household_id: serverOwned,
  registered_by_name: z.string().optional(), // solo de presentación; se descarta
}

export const assetCreateSchema = z
  .object({ ...assetFields, ...ownership })
  .partial({ holder_name: true, sync_mode: true, ticker_symbol: true, quantity: true, notes: true, value_in_usd: true, monthly_yield: true, annual_rate_pct: true, institution: true, liquidity_kind: true, is_shared: true })
  .strict()

export const assetUpdateSchema = z
  .object({ id, ...assetFields, ...ownership })
  .partial()
  .required({ id: true })
  .strict()

// ── Deudas y tarjetas ────────────────────────────────────────────────────────

const liabilityFields = {
  name,
  liability_type: z.enum(['mortgage', 'car', 'credit_card', 'student_loan', 'personal_loan', 'other']),
  current_balance: nonNeg,
  currency,
  balance_in_usd: nonNeg.nullable(),
  credit_limit: nonNeg.nullable(),
  interest_rate_pct: finite.nullable(),
  monthly_payment: nonNeg.nullable(),
  is_active: z.boolean(),
  is_shared: z.boolean(),
  notes,
  due_day: dayOfMonth.nullable(),
  statement_day: dayOfMonth.nullable(),
  payment_mode: z.enum(['auto', 'manual']),
  minimum_payment: nonNeg.nullable(),
  late_fee_amount: nonNeg.nullable(),
  last_four: z.string().regex(/^\d{4}$/, 'Últimos 4 dígitos inválidos').nullable(),
  auto_debit_asset_id: id.nullable(),
}

export const liabilityCreateSchema = z
  .object({ ...liabilityFields, ...ownership })
  .partial({
    balance_in_usd: true, credit_limit: true, interest_rate_pct: true, monthly_payment: true, notes: true,
    due_day: true, statement_day: true, payment_mode: true, minimum_payment: true, late_fee_amount: true,
    last_four: true, auto_debit_asset_id: true, is_shared: true,
  })
  .strict()

export const liabilityUpdateSchema = z
  .object({ id, ...liabilityFields, ...ownership })
  .partial()
  .required({ id: true })
  .strict()

// ── Negocios y metas (privados del dueño, D-7) ───────────────────────────────

const businessFields = {
  name,
  business_model: z.enum(['saas', 'producto_fisico', 'servicio', 'contenido', 'renta', 'custom']),
  status: z.enum(['active', 'paused', 'sold']),
  monthly_net_profit: money,
  reinvestment_percentage: finite.refine(v => v >= 0 && v <= 100, 'Entre 0 y 100'),
  sector_multiplier: finite.refine(v => v > 0, 'Debe ser mayor a 0'),
  currency,
  started_at: isoDate.nullable(),
  is_passive: z.boolean(),
  include_in_fastlane: z.boolean(),
  // Lo vincula el servidor al convertir una idea; el formulario manda null.
  source_idea_id: z.null(),
}

export const businessCreateSchema = z.object({ ...businessFields, user_id: serverOwned }).strict()
export const businessUpdateSchema = z
  .object({ id, ...businessFields, user_id: serverOwned })
  .partial()
  .required({ id: true })
  .strict()

const goalFields = {
  label: name,
  target_days: z.number().int().min(0).nullable(),
  is_system_suggested: z.boolean(),
  is_completed: z.boolean(),
  completed_at: z.string().max(40).nullable(),
  projected_date: z.string().max(40).nullable(),
}

export const goalCreateSchema = z.object({ ...goalFields, user_id: serverOwned }).strict()
export const goalUpdateSchema = z
  .object({ id, ...goalFields, user_id: serverOwned })
  .partial()
  .required({ id: true })
  .strict()

// ── Gastos e ingresos extra ──────────────────────────────────────────────────

const paymentSource = z.enum(['cash_debit', 'credit_card'])
const transactionType = z.enum(['income', 'expense'])

export const transactionCreateSchema = z
  .object({
    period_id: id,
    category_id: id,
    // Se acepta solo si coincide con el hogar del actor (lo comprueba la acción).
    household_id: id.nullable().optional(),
    type: transactionType,
    amount: positiveMoney,
    currency: currency.optional(),
    transaction_date: isoDate,
    notes: notes.optional(),
    // Lo calcula el servidor; el valor del cliente se descarta.
    price_per_hour_snapshot: finite.nullable().optional(),
    recurring_template_id: id.nullable().optional(),
    payment_source: paymentSource.optional(),
    liability_id: id.nullable().optional(),
    liquidity_asset_id: id.nullable().optional(),
    status: z.enum(['pending', 'confirmed']).optional(),
    entry_method: z.enum(['manual', 'receipt_scan', 'recurring', 'import']).optional(),
    user_id: serverOwned,
  })
  .strict()

export const transactionUpdateSchema = z
  .object({
    type: transactionType,
    amount: positiveMoney,
    category_id: id,
    transaction_date: isoDate,
    notes,
    currency,
    payment_source: paymentSource,
    liability_id: id.nullable(),
    liquidity_asset_id: id.nullable(),
  })
  .partial()
  .strict()

// ── Plantillas (gastos fijos) ────────────────────────────────────────────────

const templateFields = {
  category_id: id,
  name,
  type: transactionType,
  payment_source: paymentSource,
  liability_id: id.nullable(),
  liquidity_asset_id: id.nullable(),
  amount: positiveMoney,
  currency,
  frequency: z.enum(['daily', 'weekly', 'biweekly', 'monthly', 'annual', 'custom', 'manual']),
  day_of_month: dayOfMonth,
  month_of_year: z.number().int().min(1).max(12).nullable(),
  custom_interval_days: z.number().int().min(1).max(3650).nullable(),
  contract_start_date: isoDate.nullable(),
  contract_end_date: isoDate.nullable(),
  total_debt_amount: nonNegMoney.nullable(),
  ping_frequency_days: z.number().int().min(1).max(365).nullable(),
}

export const templateCreateSchema = z
  .object({ ...templateFields, household_id: id.nullable(), user_id: serverOwned })
  .partial()
  .required({ category_id: true, name: true, type: true, amount: true, day_of_month: true })
  .strict()

export const templateUpdateSchema = z
  .object({ ...templateFields, is_active: z.boolean() })
  .partial()
  .strict()

export const categoryCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    applies_to: z.enum(['expense', 'income', 'both']),
    color: z.string().regex(/^#[0-9a-fA-F]{3,8}$/, 'Color inválido').nullable().optional(),
    icon: text(16).nullable().optional(),
  })
  .strict()

// ── Ingresos y horas reales ──────────────────────────────────────────────────

const incomeFields = {
  label: name,
  amount: nonNegMoney,
  type: z.enum(['hourly', 'commission', 'fixed', 'passive', 'project']),
  frequency: z.enum(['weekly', 'biweekly', 'monthly', 'irregular']).nullable(),
  currency,
  effective_from: isoDate,
  effective_to: isoDate.nullable(),
  updates_retroactively: z.boolean(),
}

export const incomeCreateSchema = z
  .object({
    ...incomeFields,
    period_id: id,
    user_id: serverOwned,
    household_id: serverOwned,
    contributed_by: serverOwned,
  })
  .partial({ effective_to: true, updates_retroactively: true, frequency: true })
  .strict()

export const incomeUpdateSchema = z
  .object({ id, ...incomeFields })
  .partial()
  .required({ id: true })
  .strict()

export const realHoursSchema = z
  .object({
    period_id: id,
    user_id: serverOwned,
    contracted_hours_per_week: nonNeg.refine(v => v <= 168, 'Máximo 168'),
    extra_hours_per_week: nonNeg.refine(v => v <= 168, 'Máximo 168'),
    commute_minutes_per_day: nonNeg.refine(v => v <= 1440, 'Máximo 1440'),
    preparation_minutes_per_day: nonNeg.refine(v => v <= 1440, 'Máximo 1440'),
    mental_load_hours_per_week: nonNeg.refine(v => v <= 168, 'Máximo 168'),
    working_days_per_week: z.number().int().min(0).max(7),
    recovery_start_time: clockTime,
    arrival_home_time: clockTime,
  })
  .strict()

export const registerPaymentSchema = z
  .object({
    entry_date: isoDate,
    liquidity_splits: z.array(z.object({ asset_id: id, amount: positiveMoney }).strict()).min(1).max(10),
    components: z
      .array(
        z
          .object({
            income_id: id,
            amount: nonNegMoney,
            hours_worked: nonNeg.refine(v => v <= 744, 'Máximo 744').nullable(),
            entry_type: z.enum(['earning', 'deduction']),
            deduction_category: z
              .enum(['federal_tax', 'state_tax', 'social_security', 'medicare', 'health_insurance', 'dental_insurance', 'vision_insurance', 'retirement_401k', 'other'])
              .nullable(),
            notes: text(500).nullable(),
          })
          .strict(),
      )
      .min(1)
      .max(50),
  })
  .strict()

export const incomeEntryUpdateSchema = z
  .object({
    amount: nonNegMoney,
    entry_date: isoDate,
    hours_worked: nonNeg.refine(v => v <= 744, 'Máximo 744').nullable(),
    notes: text(500).nullable(),
  })
  .strict()

// ── Uso desde las acciones ───────────────────────────────────────────────────

/** Campos que el servidor nunca toma del cliente (se descartan tras validar). */
const DISCARD = new Set(['user_id', 'household_id', 'contributed_by', 'registered_by_name', 'price_per_hour_snapshot'])

export type Parsed<T> = { ok: true; data: T } | { ok: false; error: string }

/**
 * Valida contra la lista blanca y devuelve solo los campos aceptados, sin los
 * que fija el servidor. `keep` conserva alguno de esos para que la acción lo
 * compruebe (p. ej. household_id de un gasto contra el hogar del actor).
 */
export function parseInput<S extends z.ZodType>(
  schema: S,
  input: unknown,
  keep: readonly string[] = [],
): Parsed<z.infer<S>> {
  const result = schema.safeParse(input)
  if (!result.success) {
    const issue = result.error.issues[0]
    const field = issue?.path?.join('.') || ''
    const detail = issue?.code === 'unrecognized_keys'
      ? `campo no permitido: ${(issue as { keys?: string[] }).keys?.join(', ')}`
      : `${field ? `${field}: ` : ''}${issue?.message ?? 'valor inválido'}`
    return { ok: false, error: `Datos no válidos (${detail})` }
  }
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(result.data as Record<string, unknown>)) {
    if (!DISCARD.has(k) || keep.includes(k)) out[k] = v
  }
  return { ok: true, data: out as z.infer<S> }
}
