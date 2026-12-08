// Comprobaciones con base de datos para C-5 (specs/007-c5-autorizacion).
//
// Cada guard carga la fila referenciada por un ID que llega del cliente y
// decide con policy.ts. No escriben nada: las acciones los ejecutan TODOS antes
// de su primera escritura, así un rechazo nunca deja mutaciones parciales.
//
// Mensajes: si la fila no existe o no es visible, "no encontrado" (no se revela
// que existe en otro hogar). Si es visible pero falta permiso, "sin permiso".
// Sin imports de alias '@/': se prueba con una base falsa y datos sintéticos.

import {
  canMoveMoney,
  canOperateLiability,
  canUseCategory,
  canView,
  isOwner,
  type Actor,
} from './policy.ts'

// Cliente mínimo compatible con el de Supabase (solo lo que usamos aquí).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DbLike = { from: (table: string) => any }

export type Guard<T> = { ok: true; row: T } | { ok: false; error: string }

const deny = <T>(error: string): Guard<T> => ({ ok: false, error })

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any> & { user_id: string | null }

async function loadById(db: DbLike, table: string, id: unknown, columns: string): Promise<Row | null> {
  if (typeof id !== 'string' || id.length === 0 || id.length > 64) return null
  const { data, error } = await db.from(table).select(columns).eq('id', id).maybeSingle()
  if (error || !data) return null
  return data as Row
}

export async function loadActor(db: DbLike, userId: string): Promise<Actor> {
  const { data: membership } = await db
    .from('household_members')
    .select('household_id')
    .eq('user_id', userId)
    .maybeSingle()
  const householdId = (membership?.household_id as string | undefined) ?? null
  if (!householdId) return { userId, householdId: null, memberIds: [userId] }
  const { data: members } = await db.from('household_members').select('user_id').eq('household_id', householdId)
  const ids = ((members ?? []) as { user_id: string }[]).map(m => m.user_id)
  return { userId, householdId, memberIds: ids.includes(userId) ? ids : [userId, ...ids] }
}

const ACCOUNT_COLS =
  'id,user_id,household_id,name,currency,current_value,is_active,is_liquid,liquidity_kind,account_ownership,household_manage_access'

/** D-2: la cuenta existe, es visible, está activa y el actor puede mover su dinero. */
export async function guardAccountMovement(
  db: DbLike,
  actor: Actor,
  assetId: unknown,
  opts: { allowCash?: boolean } = {},
): Promise<Guard<Row>> {
  const row = await loadById(db, 'assets', assetId, ACCOUNT_COLS)
  if (!row || !canView(actor, row) || row.is_active === false || row.is_liquid === false || !row.liquidity_kind) {
    return deny('Cuenta no encontrada')
  }
  if (!opts.allowCash && row.liquidity_kind === 'cash') return deny('No se puede usar cash para esta operación')
  if (!canMoveMoney(actor, row)) return deny('Esta cuenta no permite movimientos de otros miembros del hogar')
  return { ok: true, row }
}

/** El actor puede editar o borrar la cuenta/activo (solo el dueño). */
export async function guardAccountOwner(db: DbLike, actor: Actor, assetId: unknown): Promise<Guard<Row>> {
  const row = await loadById(db, 'assets', assetId, 'id,user_id')
  if (!row || !canView(actor, row)) return deny('Cuenta no encontrada')
  if (!isOwner(actor, row)) return deny('Solo el titular puede modificar esta cuenta')
  return { ok: true, row }
}

const LIABILITY_COLS = 'id,user_id,name,currency,current_balance,liability_type,is_active'

/** Deudas y tarjetas: solo el titular las opera. */
export async function guardLiability(
  db: DbLike,
  actor: Actor,
  liabilityId: unknown,
  opts: { creditCardOnly?: boolean; allowInactive?: boolean } = {},
): Promise<Guard<Row>> {
  const row = await loadById(db, 'liabilities', liabilityId, LIABILITY_COLS)
  if (!row || !canView(actor, row)) return deny('Deuda no encontrada')
  if (!opts.allowInactive && row.is_active === false) return deny('Deuda no encontrada')
  if (opts.creditCardOnly && row.liability_type !== 'credit_card') return deny('Tarjeta no encontrada')
  if (!canOperateLiability(actor, row)) return deny('Solo el titular puede operar esta deuda o tarjeta')
  return { ok: true, row }
}

export async function guardCategory(db: DbLike, actor: Actor, categoryId: unknown): Promise<Guard<Row>> {
  const row = await loadById(db, 'transaction_categories', categoryId, 'id,user_id')
  if (!row || !canUseCategory(actor, row)) return deny('Categoría no encontrada')
  return { ok: true, row }
}

/** Periodos: cada usuario registra solo en los suyos. */
export async function guardOwnPeriod(db: DbLike, actor: Actor, periodId: unknown): Promise<Guard<Row>> {
  const row = await loadById(db, 'periods', periodId, 'id,user_id,is_active')
  if (!row || !isOwner(actor, row)) return deny('Periodo no encontrado')
  return { ok: true, row }
}

const TEMPLATE_COLS =
  'id,user_id,household_id,name,type,amount,currency,category_id,payment_source,liability_id,liquidity_asset_id,is_active'

export async function guardTemplate(
  db: DbLike,
  actor: Actor,
  templateId: unknown,
  mode: 'view' | 'owner' = 'view',
): Promise<Guard<Row>> {
  const row = await loadById(db, 'recurring_templates', templateId, TEMPLATE_COLS)
  if (!row || !canView(actor, row)) return deny('Plantilla no encontrada')
  if (mode === 'owner' && !isOwner(actor, row)) return deny('Solo el titular puede modificar esta plantilla')
  return { ok: true, row }
}

export type MoneyRefs = {
  category_id?: unknown
  period_id?: unknown
  liability_id?: unknown
  liquidity_asset_id?: unknown
  recurring_template_id?: unknown
  payment_source?: unknown
}

/**
 * Todas las referencias de un gasto, ingreso extra o plantilla. Se comprueban
 * TODAS antes de escribir. Si hay tarjeta, solo su titular puede cargarle.
 * Si hay cuenta, el actor necesita permiso de movimiento (D-2).
 */
export async function guardMoneyRefs(
  db: DbLike,
  actor: Actor,
  refs: MoneyRefs,
  opts: { requirePeriod?: boolean; allowCash?: boolean } = {},
): Promise<Guard<null>> {
  if (refs.category_id !== undefined && refs.category_id !== null) {
    const g = await guardCategory(db, actor, refs.category_id)
    if (!g.ok) return g
  }
  if (opts.requirePeriod || (refs.period_id !== undefined && refs.period_id !== null)) {
    const g = await guardOwnPeriod(db, actor, refs.period_id)
    if (!g.ok) return g
  }
  if (refs.liability_id !== undefined && refs.liability_id !== null) {
    const g = await guardLiability(db, actor, refs.liability_id, {
      creditCardOnly: refs.payment_source === 'credit_card',
    })
    if (!g.ok) return g
  }
  if (refs.liquidity_asset_id !== undefined && refs.liquidity_asset_id !== null) {
    const g = await guardAccountMovement(db, actor, refs.liquidity_asset_id, { allowCash: opts.allowCash ?? true })
    if (!g.ok) return g
  }
  if (refs.recurring_template_id !== undefined && refs.recurring_template_id !== null) {
    const g = await guardTemplate(db, actor, refs.recurring_template_id)
    if (!g.ok) return g
  }
  return { ok: true, row: null }
}

/** Carga una fila visible del hogar (o null) para decidir sobre ella. */
export async function loadVisible(
  db: DbLike,
  actor: Actor,
  table: string,
  id: unknown,
  columns: string,
): Promise<Row | null> {
  const cols = columns.split(',').map(c => c.trim()).includes('user_id') ? columns : `${columns},user_id`
  const row = await loadById(db, table, id, cols)
  return row && canView(actor, row) ? row : null
}
