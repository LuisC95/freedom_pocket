'use server'

import { categoryCreateSchema, parseInput, templateCreateSchema, templateUpdateSchema, transactionCreateSchema, transactionUpdateSchema } from '@/lib/validations/finance'
import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/server'
import { getDevUserId } from '@/lib/dev-user'
import { getHouseholdScope, getHouseholdVisibilityScope } from '@/lib/household'
import { adjustLiquidityBalance, getLiquidityAccounts } from '@/lib/liquidity'
import { guardAccountMovement, guardCategory, guardLiability, guardMoneyRefs, guardOwnPeriod, guardTemplate, loadActor, loadVisible } from '@/lib/authz/guards'
import { canDeleteRecord, canEditSharedRecord, stripOwnershipFields } from '@/lib/authz/policy'
import type { ActionResult } from '@/types/actions'
import { countsAsLiquidityExpense, getCompleteExpenseBucket, getPricePerHour, redondear2, usdAmount, ventanaRodante } from '../lib/metrics'
import { getOrCreateLiabilityPaymentCategory } from '../lib/categories'
import { isTemplatePending } from '../lib/recurrencia'
import type {
  CreditCardOption,
  DashboardUserSettings,
  LiabilityPaymentOption,
  PaymentSource,
  Transaction,
  TransactionInsert,
  TransactionCategory,
  Budget,
  RecurringTemplate,
  RecurringFrequency,
  RecurringTemplateInsert,
  EntryMethod,
  TransactionGroup,
  MonthlySnapshot,
  DashboardMetrics,
  DashboardNetWorth,
  DashboardData,
} from '../types'

// ─── Helpers ──────────────────────────────────────────────────────────────────

const MONTH_LABELS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

/**
 * Casi todo lo que se registra acá se ve en las DOS pantallas. Antes varias de
 * estas acciones no revalidaban nada y otras solo /dashboard, así que la Home
 * mostraba datos viejos hasta recargar de nuevo.
 */
function revalidarPantallas() {
  revalidatePath('/dashboard')
  revalidatePath('/home')
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapCategory(raw: any): TransactionCategory {
  return {
    id: raw.id,
    user_id: raw.user_id,
    name: raw.name,
    icon: raw.icon,
    color: raw.color,
    is_custom: raw.is_custom,
    applies_to: raw.applies_to,
    created_at: raw.created_at,
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapTransaction(raw: any, ownerNames: Record<string, string> = {}): Transaction {
  return {
    id: raw.id,
    user_id: raw.user_id,
    registered_by_name: ownerNames[raw.user_id],
    period_id: raw.period_id,
    category_id: raw.category_id,
    household_id: raw.household_id,
    recurring_template_id: raw.recurring_template_id,
    payment_source: raw.payment_source ?? 'cash_debit',
    liability_id: raw.liability_id ?? null,
    liquidity_asset_id: raw.liquidity_asset_id ?? null,
    exclude_from_metrics: Boolean(raw.exclude_from_metrics),
    type: raw.type,
    amount: Number(raw.amount),
    currency: raw.currency,
    transaction_date: raw.transaction_date,
    notes: raw.notes,
    price_per_hour_snapshot: raw.price_per_hour_snapshot ? Number(raw.price_per_hour_snapshot) : null,
    split_type: raw.split_type,
    split_percentage: raw.split_percentage,
    status: raw.status,
    entry_method: raw.entry_method ?? 'manual',
    created_at: raw.created_at,
    updated_at: raw.updated_at,
    category: raw.transaction_categories ? mapCategory(raw.transaction_categories) : undefined,
  }
}

function normalizePaymentFields(input: {
  type?: string
  payment_source?: PaymentSource
  liability_id?: string | null
}): { payment_source: PaymentSource; liability_id: string | null } {
  if (input.type === 'expense' && input.payment_source === 'credit_card') {
    return {
      payment_source: 'credit_card',
      liability_id: input.liability_id ?? null,
    }
  }

  return {
    payment_source: 'cash_debit',
    liability_id: null,
  }
}

async function getProfileNames(
  supabase: ReturnType<typeof createAdminClient>,
  userIds: string[]
): Promise<Record<string, string>> {
  const ids = Array.from(new Set(userIds.filter(Boolean)))
  if (ids.length === 0) return {}

  const { data } = await supabase
    .from('profiles')
    .select('id, display_name')
    .in('id', ids)

  return (data ?? []).reduce<Record<string, string>>((acc, profile) => {
    acc[profile.id] = profile.display_name || 'Miembro'
    return acc
  }, {})
}

// ─── Payment source helpers ──────────────────────────────────────────────────

export async function getCreditCardOptions(): Promise<ActionResult<CreditCardOption[]>> {
  const result = await getLiabilityPaymentOptions()
  if (!result.ok) return result
  return {
    ok: true,
    data: result.data.filter(liability => liability.liability_type === 'credit_card'),
  }
}

export async function getLiabilityPaymentOptions(): Promise<ActionResult<LiabilityPaymentOption[]>> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()
  const scope = await getHouseholdScope(supabase, DEV_USER_ID)

  const liabilityQuery = supabase
    .from('liabilities')
    .select('id, name, liability_type, current_balance, credit_limit, monthly_payment, currency, is_shared, user_id, household_id')
    .eq('is_active', true)

  const { data, error } = scope.householdId
    ? await liabilityQuery.in('user_id', scope.memberUserIds)
    : await liabilityQuery.eq('user_id', DEV_USER_ID)

  if (error) return { ok: false, error: error.message }

  const visibleLiabilities = data ?? []

  const otherUserIds = Array.from(new Set(
    visibleLiabilities
      .filter(liability => liability.user_id !== DEV_USER_ID && liability.is_shared)
      .map(liability => liability.user_id)
  ))

  let ownerNames: Record<string, string> = {}
  if (otherUserIds.length > 0) {
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, display_name')
      .in('id', otherUserIds)

    ownerNames = (profiles ?? []).reduce<Record<string, string>>((acc, profile) => {
      acc[profile.id] = profile.display_name || 'Miembro'
      return acc
    }, {})
  }

  return {
    ok: true,
    data: visibleLiabilities.map(liability => ({
      id: liability.id,
      name: liability.name,
      liability_type: liability.liability_type,
      current_balance: Number(liability.current_balance),
      credit_limit: liability.credit_limit != null ? Number(liability.credit_limit) : null,
      monthly_payment: liability.monthly_payment != null ? Number(liability.monthly_payment) : null,
      currency: liability.currency ?? 'USD',
      is_shared: liability.is_shared,
      owner_name: liability.user_id !== DEV_USER_ID ? ownerNames[liability.user_id] : undefined,
    })),
  }
}

export async function updateDefaultPayment(
  payment_source: PaymentSource,
  liability_id?: string | null
): Promise<ActionResult<void>> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()
  const settingsPayload = {
    user_id: DEV_USER_ID,
    default_payment_source: payment_source,
    default_liability_id: payment_source === 'credit_card' ? liability_id ?? null : null,
  }

  if (settingsPayload.default_payment_source === 'credit_card' && !settingsPayload.default_liability_id) {
    return { ok: false, error: 'Selecciona una tarjeta de credito' }
  }
  if (settingsPayload.default_liability_id) {
    // C-5: solo una tarjeta propia puede ser la forma de pago por defecto.
    const actor = await loadActor(supabase, DEV_USER_ID)
    const card = await guardLiability(supabase, actor, settingsPayload.default_liability_id, { creditCardOnly: true })
    if (!card.ok) return { ok: false, error: card.error }
  }

  const { error } = await (supabase as any)
    .from('user_settings')
    .upsert(settingsPayload, { onConflict: 'user_id' })

  if (error) return { ok: false, error: error.message }
  return { ok: true, data: undefined }
}

// ─── getDashboardData ─────────────────────────────────────────────────────────

export async function getDashboardData(): Promise<DashboardData> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()
  const scope = await getHouseholdVisibilityScope(supabase, DEV_USER_ID)
  const period = scope.activePeriod

  const emptyMetrics: DashboardMetrics = {
    total_income_period: 0,
    total_expense_period: 0,
    total_complete_expense_period: 0,
    total_credit_expense_period: 0,
    complete_net_period: 0,
    complete_spend_rate: 0,
    net_period: 0,
    retention_rate: 0,
    dias_autonomia: null,
    gasto_diario: null,
    price_per_hour: null,
  }
  const emptyNetWorth: DashboardNetWorth = {
    total_assets_usd: 0,
    total_liabilities_usd: 0,
    net_worth_usd: 0,
    currency: 'USD',
  }

  if (!period) {
    return {
      periodo_activo: null,
      metrics: emptyMetrics,
      net_worth: emptyNetWorth,
      transaction_groups: [],
      monthly_history: [],
      budgets: [],
      recurring_templates: [],
      pending_recurring: [],
      categories: [],
      credit_card_options: [],
      liability_options: [],
      user_settings: {
        default_payment_source: 'cash_debit',
        default_liability_id: null,
      },
      liquidity_accounts: [],
    }
  }

  const hoy = new Date()
  const inicioMesActual = new Date(hoy.getFullYear(), hoy.getMonth(), 1)
  const seisAtras = new Date(hoy.getFullYear(), hoy.getMonth() - 6, 1)
  const todayStr = hoy.toISOString().slice(0, 10)
  const inicioMesStr = inicioMesActual.toISOString().slice(0, 10)
  const seisAtrasStr = seisAtras.toISOString().slice(0, 10)

  // Ventana rodante: días del mes actual - 1
  const { ventanaStr, diasEnVentana } = ventanaRodante(hoy)

  const [
    { data: txRaw },
    { data: txHistoryRaw },
    { data: budgetsRaw },
    { data: templatesRaw },
    { data: categoriesRaw },
    { data: settingsRaw },
    { data: incomesRaw },
    { data: incomeEntriesRaw },
    { data: assetsRaw },
    { data: liabilitiesRaw },
  ] = await Promise.all([
    supabase
      .from('transactions')
      .select('*, transaction_categories(*)')
      .in('user_id', scope.visibleExpenseUserIds)
      .in('period_id', scope.visibleExpensePeriodIds)
      .eq('type', 'expense')
      .order('transaction_date', { ascending: false }),
    supabase
      .from('transactions')
      .select('type, amount, transaction_date, payment_source, liability_id, exclude_from_metrics')
      .in('user_id', scope.visibleExpenseUserIds)
      .gte('transaction_date', seisAtrasStr)
      .lte('transaction_date', todayStr),
    supabase
      .from('budgets')
      .select('*, transaction_categories(*)')
      .eq('user_id', DEV_USER_ID)
      .eq('is_active', true),
    supabase
      .from('recurring_templates')
      .select('*, transaction_categories(*)')
      .in('user_id', scope.visibleExpenseUserIds)
      .eq('is_active', true),
    supabase
      .from('transaction_categories')
      .select('*')
      .or(`user_id.is.null,user_id.eq.${DEV_USER_ID}`)
      .order('name'),
    supabase
      .from('user_settings')
      .select('hidden_category_ids, default_payment_source, default_liability_id')
      .eq('user_id', DEV_USER_ID)
      .single(),
    supabase
      .from('incomes')
      .select('amount, frequency')
      .in('user_id', scope.visibleIncomeUserIds)
      .in('period_id', scope.visibleIncomePeriodIds),
    supabase
      .from('income_entries')
      .select('amount, entry_type, entry_date')
      .in('user_id', scope.visibleIncomeUserIds)
      .gte('entry_date', seisAtrasStr)
      .lte('entry_date', todayStr),
    supabase
      .from('assets')
      .select('current_value, value_in_usd')
      .in('user_id', scope.visibleExpenseUserIds)
      .eq('is_active', true),
    supabase
      .from('liabilities')
      .select('current_balance, balance_in_usd')
      .in('user_id', scope.visibleExpenseUserIds)
      .eq('is_active', true),
  ])

  const pricePerHour = await getPricePerHour(supabase, period.id, DEV_USER_ID)
  const liquidity_accounts = await getLiquidityAccounts(supabase, DEV_USER_ID, true)
  const profileNames = await getProfileNames(supabase, [
    ...(txRaw ?? []).map(tx => tx.user_id),
    ...(templatesRaw ?? []).map(template => template.user_id),
  ])

  // ── Transactions → TransactionGroup[] ────────────────────────────────────
  const transactions: Transaction[] = (txRaw ?? []).map(tx => mapTransaction(tx, profileNames))
  const groupMap: Map<string, Transaction[]> = new Map()
  for (const tx of transactions) {
    const key = tx.transaction_date
    if (!groupMap.has(key)) groupMap.set(key, [])
    groupMap.get(key)!.push(tx)
  }
  const transaction_groups: TransactionGroup[] = Array.from(groupMap.entries()).map(([date, txs]) => ({
    date,
    transactions: txs,
    day_total_income: txs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0),
    day_total_expense: txs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
  }))

  // ── Monthly history ───────────────────────────────────────────────────────
  const monthlyMap: Map<string, { income: number; cashExpense: number; creditExpense: number }> = new Map()
  for (let i = 5; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    monthlyMap.set(key, { income: 0, cashExpense: 0, creditExpense: 0 })
  }
  for (const tx of txHistoryRaw ?? []) {
    const key = tx.transaction_date.slice(0, 7)
    if (monthlyMap.has(key)) {
      const entry = monthlyMap.get(key)!
      const bucket = getCompleteExpenseBucket(tx)
      if (bucket === 'credit') entry.creditExpense += Number(tx.amount)
      else if (bucket === 'cash') entry.cashExpense += Number(tx.amount)
    }
  }
  for (const entry of incomeEntriesRaw ?? []) {
    const key = entry.entry_date.slice(0, 7)
    if (monthlyMap.has(key)) {
      const m = monthlyMap.get(key)!
      const amt = Number(entry.amount)
      if (entry.entry_type === 'earning') m.income += amt
      else m.income -= amt
    }
  }
  const monthly_history: MonthlySnapshot[] = Array.from(monthlyMap.entries()).map(([month, v]) => {
    const [year, mon] = month.split('-').map(Number)
    const totalExpense = v.cashExpense + v.creditExpense
    return {
      month,
      month_label: MONTH_LABELS[mon - 1],
      total_income: v.income,
      total_cash_expense: v.cashExpense,
      total_credit_expense: v.creditExpense,
      total_expense: totalExpense,
      net: v.income - totalExpense,
    }
  })

  // ── Budgets ───────────────────────────────────────────────────────────────
  const metricTransactions = transactions.filter(t => !t.exclude_from_metrics)
  const txThisMonth = metricTransactions.filter(t => t.transaction_date >= inicioMesStr && t.type === 'expense')
  const spentByCategory: Record<string, number> = {}
  for (const tx of txThisMonth) {
    spentByCategory[tx.category_id] = (spentByCategory[tx.category_id] ?? 0) + tx.amount
  }

  const budgets: Budget[] = (budgetsRaw ?? []).map(b => {
    const spent = spentByCategory[b.category_id] ?? 0
    const avg = b.avg_amount ? Number(b.avg_amount) : null
    return {
      id: b.id,
      user_id: b.user_id,
      category_id: b.category_id,
      expense_type: b.expense_type,
      source: b.source,
      is_active: b.is_active,
      avg_amount: avg,
      suggested_amount: b.suggested_amount ? Number(b.suggested_amount) : null,
      created_at: b.created_at,
      updated_at: b.updated_at,
      category: b.transaction_categories ? mapCategory(b.transaction_categories) : undefined,
      spent_this_month: spent,
      pct_of_avg: avg && avg > 0 ? Math.round((spent / avg) * 100) : undefined,
    }
  })

  // ── Recurring templates ───────────────────────────────────────────────────
  const confirmedTemplateIds = new Set(
    transactions.filter(t => t.recurring_template_id).map(t => t.recurring_template_id!)
  )

  const recurring_templates: RecurringTemplate[] = (templatesRaw ?? []).map(t => ({
    id: t.id,
    user_id: t.user_id,
    registered_by_name: profileNames[t.user_id],
    household_id: t.household_id,
    category_id: t.category_id,
    payment_source: t.payment_source ?? 'cash_debit',
    liability_id: t.liability_id ?? null,
    liquidity_asset_id: t.liquidity_asset_id ?? null,
    name: t.name,
    type: t.type,
    amount: Number(t.amount),
    currency: t.currency,
    frequency: (t.frequency ?? 'monthly') as RecurringTemplate['frequency'],
    day_of_month: t.day_of_month,
    month_of_year: t.month_of_year ?? null,
    custom_interval_days: t.custom_interval_days ?? null,
    is_active: t.is_active,
    contract_start_date: t.contract_start_date,
    contract_end_date: t.contract_end_date,
    total_debt_amount: t.total_debt_amount ? Number(t.total_debt_amount) : null,
    ping_frequency_days: t.ping_frequency_days,
    last_confirmed_at: t.last_confirmed_at,
    created_at: t.created_at,
    updated_at: t.updated_at,
    category: t.transaction_categories ? mapCategory(t.transaction_categories) : undefined,
    is_pending_this_period: isTemplatePending(t, hoy, confirmedTemplateIds, t.id),
  }))

  const pending_recurring = recurring_templates.filter(t => t.is_pending_this_period)

  // ── Categories ────────────────────────────────────────────────────────────
  const hiddenIds: string[] = (settingsRaw as any)?.hidden_category_ids ?? []
  const categories: TransactionCategory[] = (categoriesRaw ?? [])
    .filter(c => !hiddenIds.includes(c.id))
    .map(mapCategory)

  const liabilitiesResult = await getLiabilityPaymentOptions()
  const liability_options = liabilitiesResult.ok ? liabilitiesResult.data : []
  const credit_card_options = liability_options.filter(liability => liability.liability_type === 'credit_card')
  const defaultPaymentSource = (settingsRaw as any)?.default_payment_source === 'credit_card'
    ? 'credit_card'
    : 'cash_debit'
  const defaultLiabilityId = (settingsRaw as any)?.default_liability_id ?? null
  const defaultCardStillAvailable = defaultLiabilityId
    ? credit_card_options.some(card => card.id === defaultLiabilityId)
    : false
  const user_settings: DashboardUserSettings = {
    default_payment_source: defaultPaymentSource === 'credit_card' && defaultCardStillAvailable
      ? 'credit_card'
      : 'cash_debit',
    default_liability_id: defaultPaymentSource === 'credit_card' && defaultCardStillAvailable
      ? defaultLiabilityId
      : null,
  }

  const total_assets_usd = (assetsRaw ?? [])
    .reduce((s, asset) => s + usdAmount(asset), 0)
  const total_liabilities_usd = (liabilitiesRaw ?? [])
    .reduce((s, liability) => s + usdAmount(liability), 0)
  const net_worth: DashboardNetWorth = {
    total_assets_usd,
    total_liabilities_usd,
    net_worth_usd: total_assets_usd - total_liabilities_usd,
    currency: 'USD',
  }

  // ── Métricas ──────────────────────────────────────────────────────────────
  // Ingresos: entradas reales en la ventana rodante; fallback a proyección mensual
  const entries = (incomeEntriesRaw ?? []).filter(e => e.entry_date >= ventanaStr)
  const total_income_period = entries.length > 0
    ? entries.reduce((s, e) => {
        const amt = Number(e.amount)
        return e.entry_type === 'deduction' ? s - amt : s + amt
      }, 0)
    : (incomesRaw ?? []).reduce((s, i) => {
        const amt = Number(i.amount)
        if (i.frequency === 'weekly') return s + amt * 4.33
        if (i.frequency === 'biweekly') return s + amt * 2
        return s + amt
      }, 0)

  // Gastos de liquidez: cash/debit y pagos de tarjeta, no compras hechas con tarjeta.
  const total_expense_period = transactions
    .filter(t => t.transaction_date >= ventanaStr && countsAsLiquidityExpense(t))
    .reduce((s, t) => s + t.amount, 0)
  const completeExpenseTransactions = transactions
    .filter(t => t.transaction_date >= ventanaStr && getCompleteExpenseBucket(t))
  const total_complete_expense_period = completeExpenseTransactions.reduce((s, t) => s + t.amount, 0)
  const total_credit_expense_period = completeExpenseTransactions
    .filter(t => getCompleteExpenseBucket(t) === 'credit')
    .reduce((s, t) => s + t.amount, 0)
  const complete_net_period = total_income_period - total_complete_expense_period
  const complete_spend_rate = total_income_period > 0
    ? Math.round((total_complete_expense_period / total_income_period) * 100)
    : 0
  const net_period = total_income_period - total_expense_period
  const retention_rate = total_income_period > 0 ? Math.round((net_period / total_income_period) * 100) : 0
  const gasto_diario = diasEnVentana > 0 && total_expense_period > 0
    ? total_expense_period / diasEnVentana
    : null
  const dias_autonomia = gasto_diario && gasto_diario > 0
    ? Math.round((net_period / gasto_diario) * 10) / 10
    : null

  return {
    periodo_activo: period,
    metrics: {
      total_income_period,
      total_expense_period,
      total_complete_expense_period,
      total_credit_expense_period,
      complete_net_period,
      complete_spend_rate,
      net_period,
      retention_rate,
      dias_autonomia,
      gasto_diario,
      price_per_hour: pricePerHour,
    },
    net_worth,
    transaction_groups,
    monthly_history,
    budgets,
    recurring_templates,
    pending_recurring,
    categories,
    credit_card_options,
    liability_options,
    user_settings,
    liquidity_accounts,
  }
}

// ─── getMonthlyHistory ────────────────────────────────────────────────────────

export async function getMonthlyHistory(months: number): Promise<MonthlySnapshot[]> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = await createAdminClient()
  const scope = await getHouseholdVisibilityScope(supabase, DEV_USER_ID)
  const hoy = new Date()
  const nAtras = new Date(hoy.getFullYear(), hoy.getMonth() - months, 1)
  const nAtrasStr = nAtras.toISOString().slice(0, 10)
  const todayStr = hoy.toISOString().slice(0, 10)

  const [{ data: txRaw }, { data: entriesRaw }] = await Promise.all([
    supabase
      .from('transactions')
      .select('type, amount, transaction_date, payment_source, liability_id, exclude_from_metrics')
      .in('user_id', scope.visibleExpenseUserIds)
      .gte('transaction_date', nAtrasStr)
      .lte('transaction_date', todayStr),
    supabase
      .from('income_entries')
      .select('amount, entry_type, entry_date')
      .in('user_id', scope.visibleIncomeUserIds)
      .gte('entry_date', nAtrasStr)
      .lte('entry_date', todayStr),
  ])

  const monthlyMap = new Map<string, { income: number; cashExpense: number; creditExpense: number }>()
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    monthlyMap.set(key, { income: 0, cashExpense: 0, creditExpense: 0 })
  }

  for (const tx of txRaw ?? []) {
    const key = tx.transaction_date.slice(0, 7)
    if (monthlyMap.has(key)) {
      const m = monthlyMap.get(key)!
      const bucket = getCompleteExpenseBucket(tx)
      if (bucket === 'credit') m.creditExpense += Number(tx.amount)
      else if (bucket === 'cash') m.cashExpense += Number(tx.amount)
    }
  }

  for (const entry of entriesRaw ?? []) {
    const key = entry.entry_date.slice(0, 7)
    if (monthlyMap.has(key)) {
      const m = monthlyMap.get(key)!
      const amt = Number(entry.amount)
      if (entry.entry_type === 'earning') m.income += amt
      else m.income -= amt
    }
  }

  return Array.from(monthlyMap.entries()).map(([month, v]) => {
    const [, mon] = month.split('-').map(Number)
    const totalExpense = v.cashExpense + v.creditExpense
    return {
      month,
      month_label: MONTH_LABELS[mon - 1],
      total_income: v.income,
      total_cash_expense: v.cashExpense,
      total_credit_expense: v.creditExpense,
      total_expense: totalExpense,
      net: v.income - totalExpense,
    }
  })
}

// ─── adjustLiabilityBalance (internal helper) ─────────────────────────────────

async function adjustLiabilityBalance(
  supabase: ReturnType<typeof createAdminClient>,
  liability_id: string,
  delta: number,
  ownerId: string
) {
  // C-5: solo ajusta deudas del titular indicado (los llamadores ya verificaron permiso).
  const { data: lib } = await supabase
    .from('liabilities')
    .select('current_balance, currency')
    .eq('id', liability_id)
    .eq('user_id', ownerId)
    .single()
  if (!lib) return
  const newBalance = Math.max(0, redondear2(Number(lib.current_balance) + delta))
  await supabase
    .from('liabilities')
    .update({
      current_balance: newBalance,
      balance_in_usd: lib.currency === 'USD' ? newBalance : null,
    })
    .eq('id', liability_id)
    .eq('user_id', ownerId)
}

// ─── createTransaction ────────────────────────────────────────────────────────

export async function createTransaction(
  data: TransactionInsert
): Promise<{ data: Transaction | null; error: string | null }> {
  // C-6: solo los campos de la lista blanca; el resto se rechaza sin escribir.
  const parsedInput = parseInput(transactionCreateSchema, data, ['household_id'])
  if (!parsedInput.ok) return { data: null, error: parsedInput.error }
  data = parsedInput.data as unknown as typeof data
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()

  const { data: period } = await supabase
    .from('periods')
    .select('id')
    .eq('user_id', DEV_USER_ID)
    .eq('is_active', true)
    .single()

  const pricePerHour = period ? await getPricePerHour(supabase, period.id, DEV_USER_ID) : null
  const paymentFields = normalizePaymentFields(data)

  if (paymentFields.payment_source === 'credit_card' && !paymentFields.liability_id) {
    return { data: null, error: 'Selecciona una tarjeta de credito' }
  }
  if (data.type === 'expense' && paymentFields.payment_source === 'cash_debit' && !data.liquidity_asset_id) {
    return { data: null, error: 'Selecciona una cuenta o cash' }
  }

  // C-5: todas las referencias del cliente se verifican ANTES de escribir.
  const actor = await loadActor(supabase, DEV_USER_ID)
  const refs = await guardMoneyRefs(supabase, actor, {
    category_id: data.category_id,
    period_id: data.period_id,
    liability_id: paymentFields.liability_id,
    payment_source: paymentFields.payment_source,
    liquidity_asset_id: data.liquidity_asset_id,
    recurring_template_id: (data as { recurring_template_id?: string | null }).recurring_template_id,
  }, { requirePeriod: true })
  if (!refs.ok) return { data: null, error: refs.error }
  const requestedHousehold = (data as { household_id?: string | null }).household_id ?? null

  const { data: row, error } = await supabase
    .from('transactions')
    .insert({
      ...stripOwnershipFields(data),
      ...paymentFields,
      period_id: data.period_id,
      household_id: requestedHousehold && requestedHousehold === actor.householdId ? requestedHousehold : null,
      user_id: DEV_USER_ID,
      price_per_hour_snapshot: data.price_per_hour_snapshot ?? pricePerHour,
      status: data.status ?? 'confirmed',
      entry_method: data.entry_method ?? 'manual',
    } as any)
    .select('*, transaction_categories(*)')
    .single()

  if (error) return { data: null, error: error.message }

  // El saldo de la tarjeta lo mantiene el disparador trg_credit_card_balance
  // en la base de datos, que ya cubre alta, edición y borrado. Ajustarlo acá
  // también hacía que un gasto de $30 subiera la deuda $60.
  if (paymentFields.payment_source === 'cash_debit' && data.type === 'expense' && data.liquidity_asset_id) {
    const result = await adjustLiquidityBalance(supabase, {
      assetId: data.liquidity_asset_id,
      currentUserId: DEV_USER_ID,
      delta: -Number(data.amount),
      movementType: 'expense_payment',
      currency: data.currency,
      allowCash: true,
      relatedTransactionId: row.id,
      notes: data.notes,
    })
    if (result.error) {
      await supabase.from('transactions').delete().eq('id', row.id)
      return { data: null, error: result.error }
    }
  }

  await recalculateBudgetAvgs(DEV_USER_ID)
  revalidarPantallas()
  return { data: mapTransaction(row), error: null }
}

// ─── updateTransaction ────────────────────────────────────────────────────────

export async function updateTransaction(
  id: string,
  data: Partial<Omit<TransactionInsert, 'period_id'>>
): Promise<{ data: Transaction | null; error: string | null }> {
  // C-6: solo los campos de la lista blanca; el resto se rechaza sin escribir.
  const parsedInput = parseInput(transactionUpdateSchema, data)
  if (!parsedInput.ok) return { data: null, error: parsedInput.error }
  data = parsedInput.data as unknown as typeof data
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()
  const paymentFields: Partial<{ payment_source: PaymentSource; liability_id: string | null }> = data.payment_source
    ? normalizePaymentFields(data)
    : {}

  if (paymentFields.payment_source === 'credit_card' && !paymentFields.liability_id) {
    return { data: null, error: 'Selecciona una tarjeta de credito' }
  }
  if (data.type === 'expense' && paymentFields.payment_source === 'cash_debit' && !data.liquidity_asset_id) {
    return { data: null, error: 'Selecciona una cuenta o cash' }
  }

  // C-5 (S4): la transacción previa debe ser visible y editable (D-3: el hogar
  // edita registros compartidos, sin cambiar titularidad). Si toca dinero, el
  // actor necesita permiso sobre la cuenta y la tarjeta, antes y después.
  const actor = await loadActor(supabase, DEV_USER_ID)
  const previous = await loadVisible(supabase, actor, 'transactions', id,
    'id, user_id, amount, type, payment_source, liability_id, liquidity_asset_id')
  if (!previous || !canEditSharedRecord(actor, previous)) return { data: null, error: 'Transacción no encontrada' }
  if (previous.liability_id) {
    const g = await guardLiability(supabase, actor, previous.liability_id, { allowInactive: true })
    if (!g.ok) return { data: null, error: g.error }
  }
  if (previous.type === 'expense' && previous.payment_source === 'cash_debit' && previous.liquidity_asset_id) {
    const g = await guardAccountMovement(supabase, actor, previous.liquidity_asset_id, { allowCash: true })
    if (!g.ok) return { data: null, error: g.error }
  }
  const safeData = stripOwnershipFields(data)
  const refs = await guardMoneyRefs(supabase, actor, {
    category_id: safeData.category_id,
    liability_id: paymentFields.liability_id,
    payment_source: paymentFields.payment_source,
    liquidity_asset_id: safeData.liquidity_asset_id,
    recurring_template_id: safeData.recurring_template_id,
  })
  if (!refs.ok) return { data: null, error: refs.error }

  const { data: row, error } = await supabase
    .from('transactions')
    .update({ ...safeData, ...paymentFields } as any)
    .eq('id', id)
    .eq('user_id', previous.user_id as string)
    .select('*, transaction_categories(*)')
    .single()

  if (error) return { data: null, error: error.message }

  if (previous?.type === 'expense') {
    if (previous.payment_source === 'cash_debit' && previous.liquidity_asset_id) {
      await adjustLiquidityBalance(supabase, {
        assetId: previous.liquidity_asset_id as string,
        currentUserId: DEV_USER_ID,
        delta: Number(previous.amount),
        movementType: 'manual_adjustment',
        allowCash: true,
        relatedTransactionId: previous.id as string,
      })
    }
  }

  if (row.type === 'expense') {
    if (row.payment_source === 'cash_debit' && row.liquidity_asset_id) {
      const result = await adjustLiquidityBalance(supabase, {
        assetId: row.liquidity_asset_id,
        currentUserId: DEV_USER_ID,
        delta: -Number(row.amount),
        movementType: 'expense_payment',
        currency: row.currency,
        allowCash: true,
        relatedTransactionId: row.id,
        notes: row.notes,
      })
      if (result.error) return { data: null, error: result.error }
    }
  }

  revalidarPantallas()
  return { data: mapTransaction(row), error: null }
}

// ─── deleteTransaction ────────────────────────────────────────────────────────

export async function deleteTransaction(id: string): Promise<{ error: string | null }> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()
  const scope = await getHouseholdVisibilityScope(supabase, DEV_USER_ID)

  const { data: txn } = await supabase
    .from('transactions')
    .select('id, user_id, period_id, payment_source, liability_id, liquidity_asset_id, amount, type')
    .eq('id', id)
    .maybeSingle()

  if (!txn) return { error: 'Transacción no encontrada' }

  const visibleUserIds =
    txn.type === 'income' ? scope.visibleIncomeUserIds : scope.visibleExpenseUserIds
  const visiblePeriodIds =
    txn.type === 'income' ? scope.visibleIncomePeriodIds : scope.visibleExpensePeriodIds
  const canDelete =
    visibleUserIds.includes(txn.user_id) &&
    visiblePeriodIds.includes(txn.period_id)

  if (!canDelete) return { error: 'No tienes permiso para eliminar esta transacción' }
  // C-5 / D-3: borrar un registro ajeno exige aprobación del titular (aún no existe).
  const actor = await loadActor(supabase, DEV_USER_ID)
  if (!canDeleteRecord(actor, txn)) return { error: 'Solo el titular puede eliminar este registro' }

  const { data: paymentMovement } = await supabase
    .from('liquidity_movements')
    .select('movement_type, related_liability_id, amount')
    .eq('related_transaction_id', txn.id)
    .eq('movement_type', 'credit_card_payment')
    .maybeSingle()

  const { data: deleted, error } = await supabase
    .from('transactions')
    .delete()
    .select('id')
    .eq('id', id)
    .eq('user_id', txn.user_id)

  if (error) return { error: error.message }
  if (!deleted?.length) return { error: 'No se pudo eliminar la transacción' }

  if (txn?.type === 'expense' && txn.payment_source === 'cash_debit' && txn.liquidity_asset_id) {
    await adjustLiquidityBalance(supabase, {
      assetId: txn.liquidity_asset_id,
      currentUserId: DEV_USER_ID,
      delta: Number(txn.amount),
      movementType: 'manual_adjustment',
      allowCash: true,
      relatedTransactionId: txn.id,
    })
  }
  if (paymentMovement?.related_liability_id) {
    await adjustLiabilityBalance(
      supabase,
      paymentMovement.related_liability_id,
      Number(paymentMovement.amount),
      DEV_USER_ID
    )
  }

  await recalculateBudgetAvgs(DEV_USER_ID)
  revalidarPantallas()
  return { error: null }
}

// ─── registerCCPayment ────────────────────────────────────────────────────────

export async function registerLiabilityPayment({
  liability_id,
  liquidity_asset_id,
  amount,
  currency,
  transaction_date,
  period_id,
  notes,
}: {
  liability_id: string
  liquidity_asset_id: string
  amount: number
  currency: string
  transaction_date: string
  period_id: string
  notes?: string | null
}): Promise<{ error: string | null }> {
  if (amount <= 0) return { error: 'El monto debe ser mayor a 0' }
  if (!liquidity_asset_id) return { error: 'Selecciona una cuenta bancaria' }
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()

  // C-5 (S1): deuda del titular, cuenta con permiso de movimiento y periodo
  // propio, todo verificado antes de la primera escritura.
  const actor = await loadActor(supabase, DEV_USER_ID)
  const liabilityGuard = await guardLiability(supabase, actor, liability_id)
  if (!liabilityGuard.ok) return { error: liabilityGuard.error }
  const accountGuard = await guardAccountMovement(supabase, actor, liquidity_asset_id, { allowCash: false })
  if (!accountGuard.ok) return { error: accountGuard.error }
  const periodGuard = await guardOwnPeriod(supabase, actor, period_id)
  if (!periodGuard.ok) return { error: periodGuard.error }
  const liability = liabilityGuard.row as unknown as { id: string; name: string; current_balance: number; currency: string | null }
  if (amount > Number(liability.current_balance)) return { error: 'El monto supera la deuda actual' }

  const category = await getOrCreateLiabilityPaymentCategory(supabase, DEV_USER_ID)
  if (!category) return { error: 'No se pudo preparar la categoría de pago de deuda' }

  const pricePerHour = await getPricePerHour(supabase, period_id, DEV_USER_ID)

  const { data: txRow, error: txErr } = await supabase
    .from('transactions')
    .insert({
      user_id: DEV_USER_ID,
      period_id,
      category_id: category!.id,
      payment_source: 'cash_debit',
      liability_id: null,
      liquidity_asset_id,
      type: 'expense',
      amount,
      currency: currency || liability.currency || 'USD',
      transaction_date,
      notes: notes?.trim() || `Pago de deuda: ${liability.name}`,
      status: 'confirmed',
      price_per_hour_snapshot: pricePerHour,
      exclude_from_metrics: true,
    })
    .select('id')
    .single()

  if (txErr) return { error: txErr.message }

  const liquidityResult = await adjustLiquidityBalance(supabase, {
    assetId: liquidity_asset_id,
    currentUserId: DEV_USER_ID,
    delta: -amount,
    movementType: 'credit_card_payment',
    currency: currency || liability.currency || 'USD',
    allowCash: false,
    relatedTransactionId: txRow.id,
    relatedLiabilityId: liability_id,
    notes: notes?.trim() || `Pago de deuda: ${liability.name}`,
  })
  if (liquidityResult.error) {
    await supabase.from('transactions').delete().eq('id', txRow.id)
    return { error: liquidityResult.error }
  }

  await adjustLiabilityBalance(supabase, liability_id, -amount, DEV_USER_ID)
  await recalculateBudgetAvgs(DEV_USER_ID)
  revalidarPantallas()
  return { error: null }
}

export async function registerCCPayment(input: {
  liability_id: string
  liquidity_asset_id: string
  amount: number
  currency: string
  transaction_date: string
  period_id: string
  notes?: string | null
}): Promise<{ error: string | null }> {
  return registerLiabilityPayment(input)
}

export async function createLiabilityPaymentTemplate(input: {
  liability_id: string
  liquidity_asset_id: string
  name?: string | null
  amount: number
  currency: string
  frequency?: RecurringFrequency
  day_of_month: number
  month_of_year?: number | null
  custom_interval_days?: number | null
}): Promise<{ data: RecurringTemplate | null; error: string | null }> {
  if (input.amount <= 0) return { data: null, error: 'El monto debe ser mayor a 0' }
  if (!input.liability_id) return { data: null, error: 'Selecciona una deuda' }
  if (!input.liquidity_asset_id) return { data: null, error: 'Selecciona una cuenta bancaria' }

  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()
  // C-5 (S8): la deuda debe ser del titular y la cuenta debe permitir movimientos.
  const actor = await loadActor(supabase, DEV_USER_ID)
  const liabilityGuard = await guardLiability(supabase, actor, input.liability_id)
  if (!liabilityGuard.ok) return { data: null, error: liabilityGuard.error }
  const accountGuard = await guardAccountMovement(supabase, actor, input.liquidity_asset_id, { allowCash: false })
  if (!accountGuard.ok) return { data: null, error: accountGuard.error }
  const liability = liabilityGuard.row as unknown as { name: string; currency: string | null }

  const category = await getOrCreateLiabilityPaymentCategory(supabase, DEV_USER_ID)
  if (!category) return { data: null, error: 'No se pudo preparar la categoría de pago de deuda' }

  return createRecurringTemplate({
    category_id: category.id,
    name: input.name?.trim() || `Pago de deuda: ${liability.name}`,
    type: 'expense',
    payment_source: 'cash_debit',
    liability_id: input.liability_id,
    liquidity_asset_id: input.liquidity_asset_id,
    amount: input.amount,
    currency: input.currency || liability.currency || 'USD',
    frequency: input.frequency ?? 'monthly',
    day_of_month: input.day_of_month,
    month_of_year: input.month_of_year ?? null,
    custom_interval_days: input.custom_interval_days ?? null,
  })
}

// ─── getCategories ────────────────────────────────────────────────────────────

export async function getCategories(
  applies_to?: 'expense' | 'income' | 'both'
): Promise<TransactionCategory[]> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()

  let query = supabase
    .from('transaction_categories')
    .select('*')
    .or(`user_id.is.null,user_id.eq.${DEV_USER_ID}`)
    .order('name')

  if (applies_to && applies_to !== 'both') {
    query = supabase
      .from('transaction_categories')
      .select('*')
      .or(`user_id.is.null,user_id.eq.${DEV_USER_ID}`)
      .in('applies_to', [applies_to, 'both'])
      .order('name')
  }

  const { data } = await query
  return (data ?? []).map(mapCategory)
}

// ─── createCategory ───────────────────────────────────────────────────────────

export async function createCategory(data: {
  name: string
  applies_to: 'expense' | 'income' | 'both'
  color?: string | null
  icon?: string | null
}): Promise<{ data: TransactionCategory | null; error: string | null }> {
  // C-6: solo los campos de la lista blanca; el resto se rechaza sin escribir.
  const parsedInput = parseInput(categoryCreateSchema, data)
  if (!parsedInput.ok) return { data: null, error: parsedInput.error }
  data = parsedInput.data as unknown as typeof data
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()

  const { data: row, error } = await supabase
    .from('transaction_categories')
    .insert({ ...data, user_id: DEV_USER_ID, is_custom: true })
    .select()
    .single()

  if (error) return { data: null, error: error.message }
  return { data: mapCategory(row), error: null }
}

// ─── deleteCategory ───────────────────────────────────────────────────────────

export async function deleteCategory(
  id: string,
  replacementCategoryId?: string
): Promise<{ error: string | null; hasLinkedTransactions?: boolean }> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()

  // Check if category has linked transactions
  const { count } = await supabase
    .from('transactions')
    .select('id', { count: 'exact', head: true })
    .eq('category_id', id)
    .eq('user_id', DEV_USER_ID)

  if (count && count > 0) {
    if (!replacementCategoryId) return { error: null, hasLinkedTransactions: true }
    // C-5: la categoría de reemplazo debe ser del sistema o del hogar.
    const replacement = await guardCategory(supabase, await loadActor(supabase, DEV_USER_ID), replacementCategoryId)
    if (!replacement.ok) return { error: replacement.error }
    // Reassign transactions to replacement
    const { error: reassignError } = await supabase
      .from('transactions')
      .update({ category_id: replacementCategoryId })
      .eq('category_id', id)
      .eq('user_id', DEV_USER_ID)
    if (reassignError) return { error: reassignError.message }
  }

  // Determine if system or custom category
  const { data: cat } = await supabase
    .from('transaction_categories')
    .select('user_id, is_custom')
    .eq('id', id)
    .single()

  if (!cat) return { error: 'Categoría no encontrada' }

  if (cat.is_custom && cat.user_id === DEV_USER_ID) {
    // Custom: hard delete from DB
    const { error } = await supabase
      .from('transaction_categories')
      .delete()
      .eq('id', id)
      .eq('user_id', DEV_USER_ID)
    if (error) return { error: error.message }
  } else {
    // System: soft-hide via user_settings.hidden_category_ids
    const { data: settings } = await supabase
      .from('user_settings')
      .select('hidden_category_ids')
      .eq('user_id', DEV_USER_ID)
      .single()

    const current: string[] = (settings as any)?.hidden_category_ids ?? []
    if (!current.includes(id)) {
      await supabase
        .from('user_settings')
        .update({ hidden_category_ids: [...current, id] })
        .eq('user_id', DEV_USER_ID)
    }
  }

  return { error: null }
}

// ─── upsertBudget ─────────────────────────────────────────────────────────────

export async function upsertBudget(
  category_id: string,
  suggested_amount: number
): Promise<{ error: string | null }> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()
  // C-5: solo presupuestos sobre categorías del sistema o del hogar.
  const categoryGuard = await guardCategory(supabase, await loadActor(supabase, DEV_USER_ID), category_id)
  if (!categoryGuard.ok) return { error: categoryGuard.error }

  const { data: existing } = await supabase
    .from('budgets')
    .select('id')
    .eq('user_id', DEV_USER_ID)
    .eq('category_id', category_id)
    .single()

  if (existing) {
    const { error } = await supabase
      .from('budgets')
      .update({ suggested_amount, source: 'user', updated_at: new Date().toISOString() })
      .eq('id', existing.id)
    return { error: error?.message ?? null }
  } else {
    const { error } = await supabase
      .from('budgets')
      .insert({
        user_id: DEV_USER_ID,
        category_id,
        expense_type: 'variable',
        source: 'user',
        suggested_amount,
        is_active: true,
      })
    return { error: error?.message ?? null }
  }
}

// ─── recalculateBudgetAvgs ────────────────────────────────────────────────────

async function recalculateBudgetAvgs(userId: string): Promise<void> {
  const supabase = createAdminClient()

  const hoy = new Date()
  const tresMesesAtras = new Date(hoy.getFullYear(), hoy.getMonth() - 3, 1)
  const inicioMesActual = new Date(hoy.getFullYear(), hoy.getMonth(), 1)

  const { data: txs } = await supabase
    .from('transactions')
    .select('category_id, amount, transaction_date, exclude_from_metrics')
    .eq('user_id', userId)
    .eq('type', 'expense')
    .gte('transaction_date', tresMesesAtras.toISOString().slice(0, 10))
    .lt('transaction_date', inicioMesActual.toISOString().slice(0, 10))

  if (!txs?.length) return

  // Agrupar por categoría y por mes
  const byCategory: Record<string, Record<string, number>> = {}
  for (const tx of txs.filter(tx => !tx.exclude_from_metrics)) {
    const month = tx.transaction_date.slice(0, 7)
    if (!byCategory[tx.category_id]) byCategory[tx.category_id] = {}
    byCategory[tx.category_id][month] = (byCategory[tx.category_id][month] ?? 0) + Number(tx.amount)
  }

  // Calcular promedio por categoría
  for (const [category_id, monthMap] of Object.entries(byCategory)) {
    const monthTotals = Object.values(monthMap)
    const avg_amount = monthTotals.reduce((s, v) => s + v, 0) / monthTotals.length

    const { data: existing } = await supabase
      .from('budgets')
      .select('id, source')
      .eq('user_id', userId)
      .eq('category_id', category_id)
      .single()

    if (existing) {
      await supabase
        .from('budgets')
        .update({ avg_amount, updated_at: new Date().toISOString() })
        .eq('id', existing.id)
    } else {
      await supabase.from('budgets').insert({
        user_id: userId,
        category_id,
        expense_type: 'variable',
        source: 'system',
        avg_amount,
        is_active: true,
      })
    }
  }
}

// ─── getPendingRecurringTransactions ─────────────────────────────────────────

export async function getPendingRecurringTransactions(): Promise<RecurringTemplate[]> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()

  const { data: period } = await supabase
    .from('periods')
    .select('id')
    .eq('user_id', DEV_USER_ID)
    .eq('is_active', true)
    .single()

  if (!period) return []

  const { data: templates } = await supabase
    .from('recurring_templates')
    .select('*, transaction_categories(*)')
    .eq('user_id', DEV_USER_ID)
    .eq('is_active', true)

  if (!templates?.length) return []

  const { data: confirmed } = await supabase
    .from('transactions')
    .select('recurring_template_id')
    .eq('user_id', DEV_USER_ID)
    .eq('period_id', period.id)
    .not('recurring_template_id', 'is', null)

  const confirmedIds = new Set((confirmed ?? []).map(t => t.recurring_template_id))
  const hoy = new Date()

  return templates
    .filter(t => isTemplatePending(t, hoy, confirmedIds, t.id))
    .map(t => ({ ...t, amount: Number(t.amount), is_pending_this_period: true, category: t.transaction_categories ? mapCategory(t.transaction_categories) : undefined }))
}

// ─── approveRecurringTransaction ─────────────────────────────────────────────

export async function approveRecurringTransaction(
  template_id: string,
  /** Permite registrar el monto REAL (una factura de luz nunca coincide con la
   *  plantilla) y de dónde vino el dato. Opcional: sin esto se comporta igual
   *  que antes, así que los llamadores del Dashboard no cambian. */
  opciones?: {
    amount?: number
    entry_method?: EntryMethod
    /** Anotar el gasto SIN tocar el saldo de la cuenta. Para quien actualiza
     *  los saldos por captura: descontar acá lo contaría dos veces. */
    ajustarSaldo?: boolean
  }
): Promise<{ error: string | null }> {
  if (opciones?.amount != null && !(opciones.amount > 0)) {
    return { error: 'El monto debe ser mayor a 0' }
  }
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()

  // C-5 (S7): la plantilla debe ser visible del hogar y el actor necesita
  // permiso sobre la tarjeta/deuda y la cuenta que usa. Todo antes de escribir.
  const actor = await loadActor(supabase, DEV_USER_ID)
  const templateGuard = await guardTemplate(supabase, actor, template_id)
  if (!templateGuard.ok) return { error: templateGuard.error }

  const [{ data: template }, { data: period }] = await Promise.all([
    supabase.from('recurring_templates').select('*').eq('id', template_id).in('user_id', [...actor.memberIds]).single(),
    supabase.from('periods').select('id').eq('user_id', DEV_USER_ID).eq('is_active', true).single(),
  ])

  if (!template) return { error: 'Plantilla no encontrada' }
  if (!period) return { error: 'Sin período activo' }

  const refsGuard = await guardMoneyRefs(supabase, actor, {
    category_id: template.category_id,
    liability_id: template.liability_id,
    payment_source: template.payment_source === 'credit_card' ? 'credit_card' : undefined,
    liquidity_asset_id: template.liquidity_asset_id,
  })
  if (!refsGuard.ok) return { error: refsGuard.error }

  // Un solo monto para TODO el flujo. Si el insert y los ajustes de saldo
  // usaran números distintos, la transacción y la cuenta dirían cosas distintas.
  const monto = redondear2(opciones?.amount ?? Number(template.amount))
  const ajustarSaldo = opciones?.ajustarSaldo ?? true

  const pricePerHour = await getPricePerHour(supabase, period.id, DEV_USER_ID)
  const isLiabilityPayment =
    template.type === 'expense' &&
    (template.payment_source ?? 'cash_debit') === 'cash_debit' &&
    Boolean(template.liability_id)

  // Validaciones que antes ocurrían DESPUÉS de insertar (dejaban un gasto huérfano).
  if (isLiabilityPayment && ajustarSaldo && !template.liquidity_asset_id) {
    return { error: 'Esta recurrencia no tiene cuenta bancaria configurada' }
  }
  if (!isLiabilityPayment && ajustarSaldo && template.type === 'expense'
      && (template.payment_source ?? 'cash_debit') === 'cash_debit' && !template.liquidity_asset_id) {
    return { error: 'Esta recurrencia no tiene cuenta o cash configurado' }
  }

  const { data: txRow, error } = await supabase.from('transactions').insert({
    user_id: DEV_USER_ID,
    period_id: period.id,
    category_id: template.category_id,
    recurring_template_id: template.id,
    payment_source: template.payment_source ?? 'cash_debit',
    liability_id: isLiabilityPayment ? null : template.liability_id ?? null,
    liquidity_asset_id: template.liquidity_asset_id ?? null,
    type: template.type,
    amount: monto,
    currency: template.currency,
    transaction_date: new Date().toISOString().slice(0, 10),
    notes: template.name,
    price_per_hour_snapshot: pricePerHour,
    status: 'confirmed',
    exclude_from_metrics: isLiabilityPayment,
    entry_method: opciones?.entry_method ?? 'recurring',
  })
  .select('id')
  .single()

  if (error) return { error: error.message }

  if (isLiabilityPayment) {
    if (ajustarSaldo && !template.liquidity_asset_id) return { error: 'Esta recurrencia no tiene cuenta bancaria configurada' }
    const liquidityResult = !ajustarSaldo ? { error: null } : await adjustLiquidityBalance(supabase, {
      assetId: template.liquidity_asset_id,
      currentUserId: DEV_USER_ID,
      delta: -monto,
      movementType: 'credit_card_payment',
      currency: template.currency,
      allowCash: false,
      relatedTransactionId: txRow.id,
      relatedLiabilityId: template.liability_id,
      notes: template.name,
    })
    if (liquidityResult.error) {
      await supabase.from('transactions').delete().eq('id', txRow.id)
      return { error: liquidityResult.error }
    }
    await adjustLiabilityBalance(supabase, template.liability_id, -monto, DEV_USER_ID)
    await supabase
      .from('recurring_templates')
      .update({ last_confirmed_at: new Date().toISOString() })
      .eq('id', template_id)
      .in('user_id', [...actor.memberIds])
    await recalculateBudgetAvgs(DEV_USER_ID)
    revalidarPantallas()
    return { error: null }
  }

  // Cargar a una tarjeta sube la deuda, pero de eso ya se encarga el disparador
  // al insertar la transacción. Si pediste NO tocar saldos, hay que
  // contrarrestarlo: es la única forma, porque el disparador no se puede saltear.
  if (!ajustarSaldo && template.type === 'expense'
      && (template.payment_source ?? 'cash_debit') === 'credit_card' && template.liability_id) {
    await adjustLiabilityBalance(supabase, template.liability_id, -monto, DEV_USER_ID)
  }
  if (ajustarSaldo && template.type === 'expense' && (template.payment_source ?? 'cash_debit') === 'cash_debit') {
    if (!template.liquidity_asset_id) return { error: 'Esta recurrencia no tiene cuenta o cash configurado' }
    const liquidityResult = await adjustLiquidityBalance(supabase, {
      assetId: template.liquidity_asset_id,
      currentUserId: DEV_USER_ID,
      delta: -monto,
      movementType: 'expense_payment',
      currency: template.currency,
      allowCash: true,
      notes: template.name,
    })
    if (liquidityResult.error) {
      // Sin cambios parciales: si la cuenta rechaza el movimiento, se retira el gasto.
      if (txRow?.id) await supabase.from('transactions').delete().eq('id', txRow.id).eq('user_id', DEV_USER_ID)
      return { error: liquidityResult.error }
    }
  }

  await supabase
    .from('recurring_templates')
    .update({ last_confirmed_at: new Date().toISOString() })
    .eq('id', template_id)
    .in('user_id', [...actor.memberIds])

  await recalculateBudgetAvgs(DEV_USER_ID)
  revalidarPantallas()
  return { error: null }
}

// ─── createRecurringTemplate ──────────────────────────────────────────────────

export async function createRecurringTemplate(
  data: RecurringTemplateInsert
): Promise<{ data: RecurringTemplate | null; error: string | null }> {
  // C-6: solo los campos de la lista blanca; el resto se rechaza sin escribir.
  const parsedInput = parseInput(templateCreateSchema, data, ['household_id'])
  if (!parsedInput.ok) return { data: null, error: parsedInput.error }
  data = parsedInput.data as unknown as typeof data
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()

  // C-5: categoría, deuda/tarjeta y cuenta verificadas; titularidad fijada por el servidor.
  const actor = await loadActor(supabase, DEV_USER_ID)
  const refs = await guardMoneyRefs(supabase, actor, {
    category_id: data.category_id,
    liability_id: data.liability_id,
    payment_source: data.payment_source === 'credit_card' ? 'credit_card' : undefined,
    liquidity_asset_id: data.liquidity_asset_id,
  })
  if (!refs.ok) return { data: null, error: refs.error }
  const requestedHousehold = (data as { household_id?: string | null }).household_id ?? null

  const { data: row, error } = await supabase
    .from('recurring_templates')
    .insert({
      ...stripOwnershipFields(data),
      household_id: requestedHousehold && requestedHousehold === actor.householdId ? requestedHousehold : null,
      user_id: DEV_USER_ID,
      is_active: true,
    } as any)
    .select('*, transaction_categories(*)')
    .single()

  if (error) return { data: null, error: error.message }
  return {
    data: {
      ...row,
      amount: Number(row.amount),
      category: row.transaction_categories ? mapCategory(row.transaction_categories) : undefined,
    },
    error: null,
  }
}

// ─── updateRecurringTemplate ──────────────────────────────────────────────────

export async function updateRecurringTemplate(
  id: string,
  data: Partial<RecurringTemplateInsert>
): Promise<{ error: string | null }> {
  // C-6: solo los campos de la lista blanca; el resto se rechaza sin escribir.
  const parsedInput = parseInput(templateUpdateSchema, data)
  if (!parsedInput.ok) return { error: parsedInput.error }
  data = parsedInput.data as unknown as typeof data
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()

  // C-5: solo el titular la modifica; nuevas referencias verificadas.
  const actor = await loadActor(supabase, DEV_USER_ID)
  const owned = await guardTemplate(supabase, actor, id, 'owner')
  if (!owned.ok) return { error: owned.error }
  const safeData = stripOwnershipFields(data)
  const refs = await guardMoneyRefs(supabase, actor, {
    category_id: safeData.category_id,
    liability_id: safeData.liability_id,
    payment_source: safeData.payment_source === 'credit_card' ? 'credit_card' : undefined,
    liquidity_asset_id: safeData.liquidity_asset_id,
  })
  if (!refs.ok) return { error: refs.error }

  const { error } = await supabase
    .from('recurring_templates')
    .update({ ...safeData, updated_at: new Date().toISOString() } as any)
    .eq('id', id)
    .eq('user_id', DEV_USER_ID)

  if (!error) revalidarPantallas()
  return { error: error?.message ?? null }
}

// ─── deleteRecurringTemplate ──────────────────────────────────────────────────

export async function deleteRecurringTemplate(id: string): Promise<{ error: string | null }> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()
  const scope = await getHouseholdVisibilityScope(supabase, DEV_USER_ID)

  const { data, error } = await supabase
    .from('recurring_templates')
    .delete()
    .select('id')
    .eq('id', id)
    // C-5 / D-3: solo el titular borra (antes: cualquier miembro del hogar).
    .eq('user_id', DEV_USER_ID)
    .in('user_id', scope.visibleExpenseUserIds)

  if (error) return { error: error.message }
  if (!data?.length) return { error: 'No tienes permiso para eliminar esta recurrencia' }
  return { error: null }
}

// ─── confirmRecurringTemplate ─────────────────────────────────────────────────

export async function confirmRecurringTemplate(id: string): Promise<{ error: string | null }> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()

  const { error } = await supabase
    .from('recurring_templates')
    .update({ last_confirmed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', DEV_USER_ID)

  return { error: error?.message ?? null }
}

// ─── transferBetweenLiquidityAccounts ─────────────────────────────────────────

export async function transferBetweenLiquidityAccounts(input: {
  fromAssetId: string
  toAssetId: string
  amount: number
  currency: string
  notes?: string | null
}): Promise<{ error: string | null }> {
  if (input.amount <= 0) return { error: 'El monto debe ser mayor a 0' }
  if (input.fromAssetId === input.toAssetId) return { error: 'No puedes transferir a la misma cuenta' }

  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()

  // C-5: los dos extremos se verifican antes de mover nada.
  const actor = await loadActor(supabase, DEV_USER_ID)
  const fromGuard = await guardAccountMovement(supabase, actor, input.fromAssetId, { allowCash: true })
  if (!fromGuard.ok) return { error: fromGuard.error }
  const toGuard = await guardAccountMovement(supabase, actor, input.toAssetId, { allowCash: true })
  if (!toGuard.ok) return { error: toGuard.error }
  if (redondear2(Number(fromGuard.row.current_value) - input.amount) < 0) {
    return { error: `Saldo insuficiente en ${String(fromGuard.row.name ?? 'la cuenta')}` }
  }

  // Descontar de origen
  const deductResult = await adjustLiquidityBalance(supabase, {
    assetId: input.fromAssetId,
    currentUserId: DEV_USER_ID,
    delta: -input.amount,
    movementType: 'manual_adjustment',
    currency: input.currency,
    allowCash: true,
    notes: input.notes ?? `Transferencia a cuenta de liquidez`,
  })
  if (deductResult.error) return deductResult

  // Acreditar en destino
  const addResult = await adjustLiquidityBalance(supabase, {
    assetId: input.toAssetId,
    currentUserId: DEV_USER_ID,
    delta: input.amount,
    movementType: 'cash_deposit',
    currency: input.currency,
    allowCash: true,
    notes: input.notes ?? `Transferencia desde cuenta de liquidez`,
  })
  if (addResult.error) {
    // Reversión: devolver a origen
    await adjustLiquidityBalance(supabase, {
      assetId: input.fromAssetId,
      currentUserId: DEV_USER_ID,
      delta: input.amount,
      movementType: 'manual_adjustment',
      currency: input.currency,
      allowCash: true,
      notes: 'Reversión por error en transferencia',
    })
    return addResult
  }

  revalidarPantallas()
  return { error: null }
}
