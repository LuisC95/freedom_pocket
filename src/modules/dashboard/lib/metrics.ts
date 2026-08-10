// ============================================================
// Helpers de métricas del período — compartidos entre Dashboard y Home.
//
// Viven acá y no en dashboard/actions/index.ts porque ese módulo es 'use server'
// y solo puede exportar funciones async. La Home necesita la MISMA aritmética
// (HANDOFF_HOME.md § 5.1 paso 5: "no reimplementar la aritmética"), así que la
// fuente de verdad es única y los dos módulos la importan.
// ============================================================
import type { createAdminClient } from '@/lib/supabase/server'
import type { PaymentSource } from '../types'

type AdminClient = ReturnType<typeof createAdminClient>

/**
 * Redondea a centavos. Toda aritmética de dinero en JS arrastra error binario
 * (0.1 + 0.2 = 0.30000000000000004); sin esto termina guardado en la DB.
 * Las columnas de monto son numeric(12,2) y redondean igual, pero el valor que
 * sale de acá también se muestra y se compara, así que se redondea en origen.
 */
export function redondear2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

/**
 * Valor de un activo o pasivo en USD. Si la moneda ya es USD usa el monto
 * nominal; si no, el convertido, con fallback al nominal.
 * Sirve para assets (current_value/value_in_usd) y liabilities (current_balance/balance_in_usd).
 */
export function usdAmount(row: {
  currency?: string | null
  current_value?: number | null
  value_in_usd?: number | null
  current_balance?: number | null
  balance_in_usd?: number | null
}): number {
  const current = Number(row.current_value ?? row.current_balance ?? 0)
  if ((row.currency ?? 'USD') === 'USD') return current
  return Number(row.value_in_usd ?? row.balance_in_usd ?? current)
}

/** Solo gastos cash/debit cuentan como salida de liquidez real. */
export function countsAsLiquidityExpense(tx: {
  type: string
  payment_source?: PaymentSource | null
  exclude_from_metrics?: boolean | null
}): boolean {
  if (tx.type !== 'expense') return false
  return (tx.payment_source ?? 'cash_debit') === 'cash_debit'
}

export function getCompleteExpenseBucket(tx: {
  type: string
  payment_source?: PaymentSource | null
  exclude_from_metrics?: boolean | null
}): 'cash' | 'credit' | null {
  if (tx.type !== 'expense') return null
  return (tx.payment_source ?? 'cash_debit') === 'credit_card' ? 'credit' : 'cash'
}

export function calcHorasReales(h: {
  contracted_hours_per_week: number
  extra_hours_per_week: number
  commute_minutes_per_day: number
  preparation_minutes_per_day: number
  mental_load_hours_per_week: number
  working_days_per_week: number
}): number {
  const commute = (h.commute_minutes_per_day * 2 * h.working_days_per_week) / 60
  const prep = (h.preparation_minutes_per_day * h.working_days_per_week) / 60
  return h.contracted_hours_per_week + h.extra_hours_per_week + commute + prep + h.mental_load_hours_per_week
}

/**
 * Ventana rodante usada por las métricas del período: los últimos
 * (días del mes actual − 1) días. Misma definición que usa getDashboardData.
 */
export function ventanaRodante(hoy: Date = new Date()): { ventanaStr: string; diasEnVentana: number } {
  const diasDelMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate()
  const ventanaInicio = new Date(hoy)
  ventanaInicio.setDate(ventanaInicio.getDate() - (diasDelMes - 1))
  return {
    ventanaStr: ventanaInicio.toISOString().slice(0, 10),
    diasEnVentana: diasDelMes - 1,
  }
}

/**
 * Precio real por hora: preferencia manual del usuario, si no se deriva de
 * ingresos del período ÷ horas reales.
 */
export async function getPricePerHour(
  supabase: AdminClient,
  periodId: string,
  userId: string
): Promise<number | null> {
  const { data: settings } = await supabase
    .from('user_settings')
    .select('precio_hora_referencia')
    .eq('user_id', userId)
    .single()

  if (settings?.precio_hora_referencia) return Number(settings.precio_hora_referencia)

  const [{ data: incomes }, { data: hours }] = await Promise.all([
    supabase.from('incomes').select('amount, frequency').eq('user_id', userId).eq('period_id', periodId),
    supabase.from('real_hours').select('contracted_hours_per_week, extra_hours_per_week, commute_minutes_per_day, preparation_minutes_per_day, mental_load_hours_per_week, working_days_per_week').eq('user_id', userId).eq('period_id', periodId).single(),
  ])

  if (!incomes?.length || !hours) return null

  const totalMes = incomes.reduce((sum, i) => {
    const amt = Number(i.amount)
    if (i.frequency === 'weekly') return sum + amt * 4.33
    if (i.frequency === 'biweekly') return sum + amt * 2
    return sum + amt
  }, 0)

  const horasSemanales = calcHorasReales(hours)
  return horasSemanales > 0 ? totalMes / (horasSemanales * 4.33) : null
}
