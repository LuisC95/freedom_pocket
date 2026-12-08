'use server'

// ============================================================
// MÓDULO HOME — server actions de la pantalla de operación diaria
// Ver HANDOFF_HOME.md § 5
// ============================================================
import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/server'
import { getDevUserId } from '@/lib/dev-user'
import { getHouseholdVisibilityScope } from '@/lib/household'
import { getLiquidityAccounts } from '@/lib/liquidity'
import { guardAccountMovement, guardLiability, guardTemplate, loadActor } from '@/lib/authz/guards'
import { countsAsLiquidityExpense, getPricePerHour, redondear2, usdAmount, ventanaRodante } from '@/modules/dashboard/lib/metrics'
import { diasHastaProximo, isTemplatePending } from '@/modules/dashboard/lib/recurrencia'
import { approveRecurringTransaction, registerLiabilityPayment } from '@/modules/dashboard/actions'
import { payOffCreditCard } from '@/modules/brujula/actions'
import type { Liability } from '@/modules/brujula/types'
import type { CreditCardOption, RecurringTemplate, TransactionCategory } from '@/modules/dashboard/types'
import type { HomeAccountChip, HomeData, HomeDebtRow, HomeFixedRow, PuntoPatrimonio } from '../types'
import { buildCostOfInaction, cubiertoEnCicloActual, diasHastaVencimiento, getDebtStatus, inicioDeCicloActual, minimoDelCiclo, ORDEN_ESTADO } from '@/modules/core/lib/debt-status'

/**
 * Fecha en que se aplicó la migración `home_operational_fields`.
 * Todo gasto anterior quedó con entry_method = 'manual' por el default de la
 * columna. Contarlos hundiría el indicador de cobertura de facturas a ~0% y
 * parecería un bug. Ver HANDOFF_HOME.md § 5.1 paso 6.
 */
const FECHA_MIGRACION_ENTRY_METHOD = '2026-08-06'

/** Muestra mínima para que el porcentaje de cobertura signifique algo. */
const MINIMO_GASTOS_PARA_COBERTURA = 10

/** Día 1 del mes de una fecha, en 'YYYY-MM-DD'. Es la clave de los snapshots. */
function primerDiaDelMes(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

/**
 * Guarda la foto de patrimonio del mes en curso y devuelve la serie de los
 * meses YA CERRADOS.
 *
 * Una fila por usuario y mes, con SUS propios activos y pasivos — el mismo
 * criterio con el que la migración `net_worth_snapshots` sembró el backfill —,
 * y al leer se suman los miembros visibles. Se escriben las filas de todos los
 * miembros del scope, no solo las del que abrió la app: si cada uno guardara
 * solo la suya, el mes quedaría corto porque alguien no entró.
 *
 * El upsert es idempotente, así que cargar la Home diez veces deja una sola
 * fila por mes, siempre con los últimos saldos conocidos.
 */
async function snapshotYHistorial(
  supabase: ReturnType<typeof createAdminClient>,
  userIds: string[],
  householdId: string | null,
  activos: Array<Record<string, unknown>>,
  pasivos: Array<Record<string, unknown>>,
): Promise<PuntoPatrimonio[]> {
  const mesActual = primerDiaDelMes(new Date())

  const porUsuario = new Map<string, { activos: number; pasivos: number }>()
  const acumular = (rows: Array<Record<string, unknown>>, campo: 'activos' | 'pasivos') => {
    for (const row of rows) {
      const uid = String(row.user_id ?? '')
      if (!uid) continue
      const acc = porUsuario.get(uid) ?? { activos: 0, pasivos: 0 }
      acc[campo] += usdAmount(row as Parameters<typeof usdAmount>[0])
      porUsuario.set(uid, acc)
    }
  }
  acumular(activos, 'activos')
  acumular(pasivos, 'pasivos')

  const filas = [...porUsuario.entries()]
    // Un usuario sin nada cargado no genera punto: una foto en cero no es un
    // dato, es la ausencia de uno, y aplastaría la curva contra el eje.
    .filter(([, v]) => v.activos !== 0 || v.pasivos !== 0)
    .map(([uid, v]) => ({
      user_id: uid,
      household_id: householdId,
      snapshot_month: mesActual,
      assets_total: redondear2(v.activos),
      liabilities_total: redondear2(v.pasivos),
      net_worth: redondear2(v.activos - v.pasivos),
      source: 'live',
      updated_at: new Date().toISOString(),
    }))

  if (filas.length > 0) {
    // Si falla, la Home tiene que cargar igual: el historial es un extra, no
    // puede tumbar la pantalla de operación diaria.
    const { error } = await supabase
      .from('net_worth_snapshots')
      .upsert(filas, { onConflict: 'user_id,snapshot_month' })
    if (error) console.error('[home] no se pudo guardar el snapshot de patrimonio:', error.message)
  }

  const { data, error } = await supabase
    .from('net_worth_snapshots')
    .select('snapshot_month, net_worth, source')
    .in('user_id', userIds)
    .lt('snapshot_month', mesActual)
    .order('snapshot_month', { ascending: true })

  if (error || !data) return []

  // Un mes es "estimado" si CUALQUIER miembro aportó un punto reconstruido: la
  // suma no puede presentarse como medida si una de sus partes no lo es.
  const porMes = new Map<string, { patrimonio: number; estimado: boolean }>()
  for (const row of data as Array<{ snapshot_month: string; net_worth: number; source: string }>) {
    const mes = String(row.snapshot_month).slice(0, 7)
    const acc = porMes.get(mes) ?? { patrimonio: 0, estimado: false }
    acc.patrimonio += Number(row.net_worth)
    acc.estimado = acc.estimado || row.source === 'backfill'
    porMes.set(mes, acc)
  }

  return [...porMes.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([mes, v]) => ({ mes, patrimonio: redondear2(v.patrimonio), estimado: v.estimado }))
}

// ─── getHomeData ──────────────────────────────────────────────────────────────

export async function getHomeData(): Promise<HomeData> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()
  const scope = await getHouseholdVisibilityScope(supabase, DEV_USER_ID)
  const period = scope.activePeriod

  const vacio: HomeData = {
    periodo_activo: null,
    ingresos_periodo: 0,
    gastos_periodo: 0,
    neto_periodo: 0,
    retention_rate: 0,
    precio_real_hora: null,
    receipt_coverage_pct: null,
    activos_total: 0,
    pasivos_total: 0,
    patrimonio_neto: 0,
    debt_ratio: 0,
    tarjetas_total: 0,
    prestamos_total: 0,
    credito_limite_total: 0,
    uso_credito_pct: null,
    historial_patrimonio: [],
    cuentas: [],
    disponible_total: 0,
    fijos: [],
    fijos_total: 0,
    deudas: [],
    deudas_total: 0,
    atencion: [],
    currency: 'USD',
  }

  const { ventanaStr } = ventanaRodante()

  // ── Cuentas de liquidez + pasivos + movimientos del período, en paralelo ──
  const [cuentasLiquidez, pasivosRes, activosRes, fijosRes, txRes, entriesRes] = await Promise.all([
    getLiquidityAccounts(supabase, DEV_USER_ID, true),
    supabase
      .from('liabilities')
      .select('*')
      .in('user_id', scope.visibleExpenseUserIds)
      .eq('is_active', true),
    // Patrimonio neto: TODOS los activos, incluidos los no líquidos
    // (propiedades, inversiones). getLiquidityAccounts filtra esos afuera.
    supabase
      .from('assets')
      // `user_id` viaja para poder guardar la foto mensual por usuario, con el
      // mismo criterio con el que la migración sembró el backfill.
      .select('user_id, current_value, value_in_usd, currency')
      .in('user_id', scope.visibleExpenseUserIds)
      .eq('is_active', true),
    // Gastos fijos: viven en recurring_templates, no en liabilities.
    supabase
      .from('recurring_templates')
      .select('*')
      .in('user_id', scope.visibleExpenseUserIds)
      .eq('is_active', true)
      .eq('type', 'expense'),
    period
      ? supabase
          .from('transactions')
          .select('type, amount, payment_source, exclude_from_metrics, transaction_date, entry_method')
          .in('user_id', scope.visibleExpenseUserIds)
          .gte('transaction_date', ventanaStr)
      : Promise.resolve({ data: [] as never[] }),
    period
      ? supabase
          .from('income_entries')
          .select('amount, entry_type, entry_date')
          .in('user_id', scope.visibleIncomeUserIds)
          .gte('entry_date', ventanaStr)
      : Promise.resolve({ data: [] as never[] }),
  ])

  // ── Patrimonio neto ──
  // Todos los totales se redondean a centavos: sumar floats en JS arrastra
  // error binario y el número termina en pantalla con doce decimales.
  const activos_total = redondear2(((activosRes.data ?? []) as Array<Record<string, unknown>>)
    .reduce((s, a) => s + usdAmount(a as Parameters<typeof usdAmount>[0]), 0))
  const pasivosCrudos = (pasivosRes.data ?? []) as Array<Record<string, unknown>>
  const pasivos_total = redondear2(pasivosCrudos
    .reduce((s, l) => s + usdAmount(l as Parameters<typeof usdAmount>[0]), 0))
  const patrimonio_neto = redondear2(activos_total - pasivos_total)
  const debt_ratio = activos_total > 0 ? pasivos_total / activos_total : 0

  // ── Desglose tarjetas / préstamos ──
  // Se calcula sobre las MISMAS filas que pasivos_total (no sobre los saldos ya
  // formateados de más abajo) para que las dos partes cierren exactamente con
  // el total: el medidor pinta un arco continuo y un centavo de diferencia se
  // ve como una franja de color que no corresponde a nada.
  const esTarjeta = (l: Record<string, unknown>) => l.liability_type === 'credit_card'
  const tarjetas_total = redondear2(pasivosCrudos.filter(esTarjeta)
    .reduce((s, l) => s + usdAmount(l as Parameters<typeof usdAmount>[0]), 0))
  const prestamos_total = redondear2(pasivos_total - tarjetas_total)

  const credito_limite_total = redondear2(pasivosCrudos.filter(esTarjeta)
    .reduce((s, l) => s + Number(l.credit_limit ?? 0), 0))
  const uso_credito_pct = credito_limite_total > 0
    ? Math.round((tarjetas_total / credito_limite_total) * 100)
    : null

  const historial_patrimonio = await snapshotYHistorial(
    supabase,
    scope.visibleExpenseUserIds,
    scope.householdId,
    (activosRes.data ?? []) as Array<Record<string, unknown>>,
    pasivosCrudos,
  )

  const acumulado = {
    activos_total,
    pasivos_total,
    patrimonio_neto,
    debt_ratio,
    tarjetas_total,
    prestamos_total,
    credito_limite_total,
    uso_credito_pct,
    historial_patrimonio,
  }

  if (!period) {
    return {
      ...vacio,
      ...acumulado,
      cuentas: await construirChips(supabase, cuentasLiquidez),
      disponible_total: redondear2(cuentasLiquidez.reduce((s, c) => s + Number(c.current_value), 0)),
    }
  }

  // ── Agregados del período ──
  const transacciones = (txRes.data ?? []) as Array<{
    type: string
    amount: number | string
    payment_source: string | null
    exclude_from_metrics: boolean | null
    transaction_date: string
    entry_method: string | null
  }>

  const ingresos_periodo = redondear2(((entriesRes.data ?? []) as Array<{ amount: number | string; entry_type: string }>)
    .reduce((s, e) => {
      const amt = Number(e.amount)
      return e.entry_type === 'deduction' ? s - amt : s + amt
    }, 0))

  const gastosLiquidez = transacciones.filter(t =>
    countsAsLiquidityExpense({
      type: t.type,
      payment_source: t.payment_source as never,
      exclude_from_metrics: t.exclude_from_metrics,
    })
  )
  const gastos_periodo = redondear2(gastosLiquidez.reduce((s, t) => s + Number(t.amount), 0))
  const neto_periodo = redondear2(ingresos_periodo - gastos_periodo)
  const retention_rate = ingresos_periodo > 0 ? neto_periodo / ingresos_periodo : 0

  const precio_real_hora = await getPricePerHour(supabase, period.id, DEV_USER_ID)

  // ── Cobertura de facturas: solo gastos posteriores a la migración ──
  const gastosPostMigracion = transacciones.filter(
    t => t.type === 'expense' && t.transaction_date >= FECHA_MIGRACION_ENTRY_METHOD
  )
  const receipt_coverage_pct =
    gastosPostMigracion.length >= MINIMO_GASTOS_PARA_COBERTURA
      ? Math.round(
          (gastosPostMigracion.filter(t => t.entry_method === 'receipt_scan').length /
            gastosPostMigracion.length) * 100
        )
      : null

  // ── Deudas ──
  const hoy = new Date()
  // Nombre de la cuenta de débito automático: se resuelve contra las cuentas
  // de liquidez que ya cargamos, sin una query extra.
  const nombrePorCuenta = new Map(cuentasLiquidez.map(c => [c.id, c.name]))
  const nombrePorPasivo = new Map(
    ((pasivosRes.data ?? []) as Array<{ id: string; name: string }>).map(l => [l.id, l.name])
  )
  const pasivos = (pasivosRes.data ?? []) as Liability[]

  const deudas: HomeDebtRow[] = pasivos.map(raw => {
    const liability: Liability = {
      ...raw,
      current_balance: Number(raw.current_balance),
      credit_limit: raw.credit_limit != null ? Number(raw.credit_limit) : null,
      interest_rate_pct: raw.interest_rate_pct != null ? Number(raw.interest_rate_pct) : null,
      monthly_payment: raw.monthly_payment != null ? Number(raw.monthly_payment) : null,
      late_fee_amount: raw.late_fee_amount != null ? Number(raw.late_fee_amount) : null,
      minimum_payment: raw.minimum_payment != null ? Number(raw.minimum_payment) : null,
    }

    const { status, daysUntilDue, autoFallido } = getDebtStatus(liability, hoy)
    const remaining = liability.current_balance

    const creditUsagePct =
      liability.liability_type === 'credit_card' && liability.credit_limit && liability.credit_limit > 0
        ? Math.round((remaining / liability.credit_limit) * 100)
        : null

    const costOfInaction =
      status === 'hoy' || status === 'pronto'
        ? buildCostOfInaction(liability, remaining, daysUntilDue)
        : null

    const hoursOfLife =
      precio_real_hora && precio_real_hora > 0 ? Math.round(remaining / precio_real_hora) : null

    const autoDebitAccountName = liability.auto_debit_asset_id
      ? nombrePorCuenta.get(liability.auto_debit_asset_id) ?? null
      : null

    return { liability, status, daysUntilDue, remaining, creditUsagePct, costOfInaction, hoursOfLife, autoFallido, autoDebitAccountName }
  })

  // Orden por urgencia; dentro de cada grupo, por daysUntilDue ascendente.
  deudas.sort((a, b) => {
    const orden = ORDEN_ESTADO[a.status] - ORDEN_ESTADO[b.status]
    if (orden !== 0) return orden
    const da = a.daysUntilDue ?? Number.MAX_SAFE_INTEGER
    const db = b.daysUntilDue ?? Number.MAX_SAFE_INTEGER
    return da - db
  })

  // ── Gastos fijos ──
  // Usa la MISMA lógica de frecuencias que el Dashboard. Antes calculaba todo
  // como si fuera mensual, y en los semanales llegaba a leer mal el dato:
  // ahí day_of_month guarda el día de la SEMANA, no el del mes.
  const fijos: HomeFixedRow[] = ((fijosRes.data ?? []) as RecurringTemplate[]).map(raw => {
    const template = { ...raw, amount: Number(raw.amount) }
    return {
      template,
      daysUntilDue: diasHastaProximo(template, hoy),
      pendiente: isTemplatePending(template, hoy, new Set()),
      // Un gasto fijo puede salir de una cuenta O cobrarse a una tarjeta.
      // Buscar solo entre cuentas dejaba a los de tarjeta sin nombre.
      accountName: template.payment_source === 'credit_card'
        ? (template.liability_id ? nombrePorPasivo.get(template.liability_id) ?? null : null)
        : (template.liquidity_asset_id ? nombrePorCuenta.get(template.liquidity_asset_id) ?? null : null),
    }
  })

  // Los pendientes primero, y dentro de cada grupo por cercanía al vencimiento.
  fijos.sort((a, b) => {
    if (a.pendiente !== b.pendiente) return a.pendiente ? -1 : 1
    return (a.daysUntilDue ?? Number.MAX_SAFE_INTEGER) - (b.daysUntilDue ?? Number.MAX_SAFE_INTEGER)
  })

  const cuentas = await construirChips(supabase, cuentasLiquidez)

  return {
    periodo_activo: { id: period.id, start_date: period.start_date, end_date: period.end_date ?? null },
    ingresos_periodo,
    gastos_periodo,
    neto_periodo,
    retention_rate,
    precio_real_hora,
    receipt_coverage_pct,
    ...acumulado,
    cuentas,
    disponible_total: redondear2(cuentas.reduce((s, c) => s + Number(c.account.current_value), 0)),
    fijos,
    // Total propio. NO se suma a deudas_total ni afecta patrimonio_neto:
    // un gasto fijo es un compromiso del mes, no un saldo que debas.
    fijos_total: redondear2(fijos.reduce((s, f) => s + f.template.amount, 0)),
    deudas,
    deudas_total: redondear2(deudas.reduce((s, d) => s + d.remaining, 0)),
    atencion: deudas.filter(d => d.status === 'hoy' || d.status === 'pronto'),
    currency: 'USD',
  }
}

/**
 * getLiquidityAccounts no trae holder_name / sync_mode / is_shared —
 * se completan desde assets. Ver HANDOFF_HOME.md § 5.1 paso 3.
 */
async function construirChips(
  supabase: ReturnType<typeof createAdminClient>,
  cuentas: Awaited<ReturnType<typeof getLiquidityAccounts>>
): Promise<HomeAccountChip[]> {
  if (cuentas.length === 0) return []

  const { data: extra } = await supabase
    .from('assets')
    .select('id, holder_name, sync_mode, is_shared')
    .in('id', cuentas.map(c => c.id))

  const porId = new Map(
    (extra ?? []).map(a => [a.id, a as { id: string; holder_name: string | null; sync_mode: 'manual' | 'auto'; is_shared: boolean }])
  )

  return cuentas.map(account => {
    const meta = porId.get(account.id)
    return {
      account: { ...account, current_value: Number(account.current_value) },
      holderName: meta?.holder_name ?? null,
      syncMode: meta?.sync_mode ?? 'manual',
      isShared: Boolean(meta?.is_shared),
    }
  })
}

// ─── getExpenseFormData ───────────────────────────────────────────────────────

/**
 * Datos mínimos que necesita AddTransactionModal para el botón "Gasto".
 * Se carga bajo demanda al abrir el modal — no en getHomeData, que tiene que
 * ser rápido por ser la pantalla de arranque.
 */
export async function getExpenseFormData(): Promise<{
  periodId: string | null
  pricePerHour: number | null
  categories: TransactionCategory[]
  creditCardOptions: CreditCardOption[]
  liquidityAccounts: Awaited<ReturnType<typeof getLiquidityAccounts>>
  defaultPaymentSource: 'cash_debit' | 'credit_card'
  defaultLiabilityId: string | null
}> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()
  const scope = await getHouseholdVisibilityScope(supabase, DEV_USER_ID)
  const period = scope.activePeriod

  const [catRes, cardsRes, cuentas, settingsRes] = await Promise.all([
    supabase
      .from('transaction_categories')
      .select('*')
      .or(`user_id.is.null,user_id.eq.${DEV_USER_ID}`)
      .in('applies_to', ['expense', 'both']),
    supabase
      .from('liabilities')
      .select('id, name, liability_type, current_balance, credit_limit, monthly_payment, currency')
      .in('user_id', scope.visibleExpenseUserIds)
      .eq('is_active', true)
      .eq('liability_type', 'credit_card'),
    getLiquidityAccounts(supabase, DEV_USER_ID, true),
    supabase
      .from('user_settings')
      .select('default_payment_source, default_liability_id')
      .eq('user_id', DEV_USER_ID)
      .maybeSingle(),
  ])

  const creditCardOptions = ((cardsRes.data ?? []) as Array<Record<string, unknown>>).map(c => ({
    id: String(c.id),
    name: String(c.name),
    liability_type: c.liability_type as string | undefined,
    current_balance: Number(c.current_balance ?? 0),
    credit_limit: c.credit_limit != null ? Number(c.credit_limit) : null,
    monthly_payment: c.monthly_payment != null ? Number(c.monthly_payment) : null,
    currency: String(c.currency ?? 'USD'),
  })) as CreditCardOption[]

  const defaultLiabilityId = (settingsRes.data?.default_liability_id as string | null) ?? null
  const cardSigueDisponible = creditCardOptions.some(c => c.id === defaultLiabilityId)

  return {
    periodId: period?.id ?? null,
    pricePerHour: period ? await getPricePerHour(supabase, period.id, DEV_USER_ID) : null,
    categories: (catRes.data ?? []) as TransactionCategory[],
    creditCardOptions,
    liquidityAccounts: cuentas.map(c => ({ ...c, current_value: Number(c.current_value) })),
    defaultPaymentSource:
      settingsRes.data?.default_payment_source === 'credit_card' && cardSigueDisponible
        ? 'credit_card'
        : 'cash_debit',
    defaultLiabilityId: cardSigueDisponible ? defaultLiabilityId : null,
  }
}

// ─── payDebtFromAccount ───────────────────────────────────────────────────────

/**
 * Envoltorio delgado sobre las acciones que YA existen. No reimplementa lógica
 * financiera: rutea a payOffCreditCard o a registerLiabilityPayment.
 */
export async function payDebtFromAccount(input: {
  liability_id: string
  liquidity_asset_id: string
  amount: number
  currency: string
}): Promise<{ error: string | null; parcial?: boolean; restante?: number }> {
  if (input.amount <= 0) return { error: 'El monto debe ser mayor a 0' }

  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()
  // C-5: deuda del titular y cuenta con permiso de movimiento, antes de nada.
  const actor = await loadActor(supabase, DEV_USER_ID)
  const liabilityGuard = await guardLiability(supabase, actor, input.liability_id)
  if (!liabilityGuard.ok) return { error: liabilityGuard.error }
  const accountGuard = await guardAccountMovement(supabase, actor, input.liquidity_asset_id, { allowCash: false })
  if (!accountGuard.ok) return { error: accountGuard.error }

  const { data: liability } = await supabase
    .from('liabilities')
    .select('*')
    .eq('id', input.liability_id)
    .eq('is_active', true)
    .eq('user_id', DEV_USER_ID)
    .maybeSingle()

  if (!liability) return { error: 'Deuda no encontrada' }

  const saldo = Number(liability.current_balance)
  if (input.amount > saldo) return { error: 'El monto supera la deuda actual' }

  // period_id sale del período activo. Sin período no se intenta el pago.
  const scope = await getHouseholdVisibilityScope(supabase, DEV_USER_ID)
  if (!scope.activePeriod) return { error: 'No hay un período activo' }

  const resultado =
    liability.liability_type === 'credit_card'
      ? await payOffCreditCard({
          liability_id: input.liability_id,
          splits: [{ asset_id: input.liquidity_asset_id, amount: input.amount }],
        }).then(r => ({ error: r.error }))
      : await registerLiabilityPayment({
          liability_id: input.liability_id,
          liquidity_asset_id: input.liquidity_asset_id,
          amount: input.amount,
          currency: input.currency || liability.currency || 'USD',
          transaction_date: new Date().toISOString().slice(0, 10),
          period_id: scope.activePeriod.id,
        })

  if (resultado.error) return { error: resultado.error }

  // ⚠️ Un pago parcial NO apaga la alerta.
  // Sin esta condición, pagar $50 de una Visa de $890 marcaría la deuda como
  // pagada, apagaría el color y la sacaría de "necesita tu atención" — llegando
  // al vencimiento con $840 sin pagar y sin ninguna señal.
  const { monto: umbral } = minimoDelCiclo(liability as Liability)
  const cubreElCiclo = input.amount >= umbral
  if (cubreElCiclo) {
    await supabase
      .from('liabilities')
      .update({ last_paid_cycle: new Date().toISOString().slice(0, 10) })
      .eq('id', input.liability_id)
      .eq('user_id', DEV_USER_ID)
  }

  revalidatePath('/home')
  return {
    error: null,
    parcial: !cubreElCiclo,
    restante: Math.max(0, saldo - input.amount),
  }
}

// ─── markDebtVerified ─────────────────────────────────────────────────────────

/** Para deudas en modo automático: el usuario no paga, confirma que el débito salió. */
/**
 * El usuario no paga: confirma que el débito automático salió. Y como salió de
 * verdad, la app tiene que registrarlo — si solo marcáramos una bandera, el
 * banco habría cobrado y el saldo de la cuenta quedaría inflado para siempre.
 *
 * Delega en payDebtFromAccount, que ya inserta la transacción, descuenta la
 * cuenta con adjustLiquidityBalance (dejando la fila en liquidity_movements con
 * related_liability_id) y baja el saldo de la deuda.
 */
export async function markDebtVerified(
  liabilityId: string
): Promise<{ error: string | null; parcial?: boolean; restante?: number }> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()
  // C-5: solo el titular confirma el débito de su deuda.
  const liabilityGuard = await guardLiability(supabase, await loadActor(supabase, DEV_USER_ID), liabilityId)
  if (!liabilityGuard.ok) return { error: liabilityGuard.error }

  const { data: liability } = await supabase
    .from('liabilities')
    .select('*')
    .eq('id', liabilityId)
    .eq('is_active', true)
    .eq('user_id', DEV_USER_ID)
    .maybeSingle()

  if (!liability) return { error: 'Deuda no encontrada' }
  if (!liability.auto_debit_asset_id) {
    return { error: 'Esta deuda no tiene una cuenta de débito atada. Editala y elegí de qué cuenta se debita.' }
  }

  // Mismo orden de preferencia que usa el botón en DebtRow (montoAutoDebito),
  // para que el monto prometido y el cobrado no puedan divergir.
  const monto =
    liability.monthly_payment != null
      ? Number(liability.monthly_payment)
      : liability.minimum_payment != null
        ? Number(liability.minimum_payment)
        : Number(liability.current_balance)

  return payDebtFromAccount({
    liability_id: liabilityId,
    liquidity_asset_id: liability.auto_debit_asset_id,
    amount: monto,
    currency: liability.currency || 'USD',
  })
}

// ─── Merge: vincular una transacción que YA existe con su gasto fijo ──────────

export interface MergeCandidate {
  id: string
  amount: number
  transaction_date: string
  notes: string | null
  /** Por qué se propone. Se muestra para que la decisión no sea a ciegas. */
  motivo: string
  mismaCategoria: boolean
}

/**
 * Transacciones sueltas que PODRÍAN ser el pago de este gasto fijo.
 *
 * El filtro pesa más que el ranking: `exclude_from_metrics = false` descarta
 * los pagos de deuda y los ajustes de saldo, que son la mayoría del ruido.
 * Emparejar por monto es engañoso — una cena de $81,59 queda a 4% de un seguro
 * de $85,08 — así que el monto solo desempata: primero manda la categoría y
 * después que el nombre de la plantilla aparezca en la nota.
 *
 * NUNCA vincula sola. Devuelve candidatas para que el usuario elija.
 */
export async function getMergeCandidates(templateId: string): Promise<MergeCandidate[]> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()
  const scope = await getHouseholdVisibilityScope(supabase, DEV_USER_ID)

  const { data: template } = await supabase
    .from('recurring_templates')
    .select('id, name, amount, category_id, day_of_month, liquidity_asset_id')
    .eq('id', templateId)
    .in('user_id', scope.visibleExpenseUserIds)
    .maybeSingle()
  if (!template) return []

  const desde = inicioDeCicloActual(template.day_of_month, new Date())
    .toISOString()
    .slice(0, 10)

  const { data: filas } = await supabase
    .from('transactions')
    .select('id, amount, transaction_date, notes, category_id, liquidity_asset_id')
    .in('user_id', scope.visibleExpenseUserIds)
    .eq('type', 'expense')
    .is('recurring_template_id', null)
    .eq('exclude_from_metrics', false)
    .gte('transaction_date', desde)

  const esperado = Number(template.amount)
  const nombre = template.name.trim().toLowerCase()

  return (filas ?? [])
    .map(t => {
      const mismaCategoria = t.category_id === template.category_id
      const nota = (t.notes ?? '').toLowerCase()
      const nombreCoincide = nombre.length >= 3 && nota.includes(nombre)
      const monto = Number(t.amount)
      const difPct = esperado > 0 ? Math.abs(monto - esperado) / esperado : 1

      // Se ordena por señal, no por monto: el monto es el dato más engañoso.
      const puntaje = (mismaCategoria ? 100 : 0) + (nombreCoincide ? 50 : 0) + (1 - Math.min(difPct, 1)) * 10

      const motivos: string[] = []
      if (nombreCoincide) motivos.push('el nombre coincide')
      if (mismaCategoria) motivos.push('misma categoría')
      if (difPct <= 0.02) motivos.push('mismo monto')
      else if (difPct <= 0.15) motivos.push(`${Math.round(difPct * 100)}% de diferencia`)

      return {
        id: t.id,
        amount: redondear2(monto),
        transaction_date: t.transaction_date,
        notes: t.notes,
        mismaCategoria,
        motivo: motivos.join(' · ') || 'mismo ciclo',
        puntaje,
        nombreCoincide,
        difPct,
      }
    })
    // Hace falta una señal fuerte Y que el monto sea plausible. Medido contra
    // datos reales: la categoría sola le proponía a "Chordify" ($9) un gasto de
    // $94,91 — diez veces el monto — solo por compartir categoría.
    .filter(c =>
      c.nombreCoincide ||                             // el nombre manda
      (c.mismaCategoria && c.difPct <= 0.5) ||        // categoría + monto plausible
      c.difPct <= 0.10                                // monto casi exacto
    )
    .sort((a, b) => b.puntaje - a.puntaje)
    .slice(0, 4)
    .map(({ puntaje: _p, nombreCoincide: _n, difPct: _d, ...c }) => c)
}

/**
 * Marca que una transacción existente cubre el gasto fijo del ciclo.
 *
 * ⚠️ NO mueve plata, a propósito. Esa transacción ya descontó de la cuenta
 * cuando se creó; ajustar saldos acá cobraría dos veces. Es solo escribir el
 * vínculo en los dos lados.
 */
export async function linkTransactionToTemplate(
  transactionId: string,
  templateId: string
): Promise<{ error: string | null }> {
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()
  const scope = await getHouseholdVisibilityScope(supabase, DEV_USER_ID)

  const { data: tx } = await supabase
    .from('transactions')
    .select('id, recurring_template_id')
    .eq('id', transactionId)
    .in('user_id', scope.visibleExpenseUserIds)
    .maybeSingle()

  if (!tx) return { error: 'Transacción no encontrada' }
  // Dos toques rápidos no pueden vincularla dos veces.
  if (tx.recurring_template_id) return { error: 'Esa transacción ya está vinculada a un gasto fijo' }
  // C-5 (S10): la plantilla debe ser visible del hogar ANTES de escribir el vínculo.
  const templateGuard = await guardTemplate(supabase, await loadActor(supabase, DEV_USER_ID), templateId)
  if (!templateGuard.ok) return { error: templateGuard.error }

  const { error: txError } = await supabase
    .from('transactions')
    .update({ recurring_template_id: templateId })
    .eq('id', transactionId)
    .in('user_id', scope.visibleExpenseUserIds)
  if (txError) return { error: txError.message }

  const { error: tplError } = await supabase
    .from('recurring_templates')
    .update({ last_confirmed_at: new Date().toISOString() })
    .eq('id', templateId)
    .in('user_id', scope.visibleExpenseUserIds)

  if (tplError) {
    // Deshacer el vínculo para no dejar la transacción marcada sin que el fijo
    // quede cerrado: sería invisible y no se podría reintentar.
    await supabase.from('transactions').update({ recurring_template_id: null }).eq('id', transactionId)
    return { error: tplError.message }
  }

  revalidatePath('/home')
  revalidatePath('/dashboard')
  return { error: null }
}

/**
 * Anota el gasto fijo del mes SIN tocar el saldo de la cuenta.
 *
 * Para quien actualiza los saldos por captura de pantalla: el saldo ya refleja
 * el pago, así que descontarlo acá lo contaría dos veces. El gasto igual queda
 * registrado, así cuenta para los totales del mes y para las categorías.
 */
export async function registrarFijoSinDescontar(
  templateId: string,
  monto?: number
): Promise<{ error: string | null }> {
  return approveRecurringTransaction(templateId, {
    amount: monto,
    entry_method: 'recurring',
    ajustarSaldo: false,
  })
}
