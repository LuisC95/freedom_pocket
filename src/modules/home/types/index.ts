// ============================================================
// MÓDULO HOME — pantalla de operación diaria
// Types — src/modules/home/types/index.ts
// ============================================================
import type { Liability } from '@/modules/brujula/types'
import type { LiquidityAccount } from '@/types/liquidity'
import type { RecurringTemplate } from '@/modules/dashboard/types'
import type { DebtStatus } from '@/modules/core/lib/debt-status'

// El estado y su paleta viven en core: los comparten la Home y LiabilityModal.
export type { DebtStatus }

export interface HomeDebtRow {
  liability: Liability
  status: DebtStatus
  daysUntilDue: number | null      // negativo = vencida
  remaining: number                 // saldo actual
  creditUsagePct: number | null     // solo tarjetas con límite
  costOfInaction: string | null     // solo en 'hoy' y 'pronto'
  hoursOfLife: number | null        // saldo ÷ precio real por hora
  /** Débito automático vencido sin registrar. Ver regla 2 de getDebtStatus. */
  autoFallido: boolean
  /** Nombre de la cuenta de la que se debita. Solo en modo automático. */
  autoDebitAccountName: string | null
}

/**
 * Gasto fijo recurrente: renta, seguros, suscripciones.
 *
 * Se modelan como recurring_templates y NO como pasivos, a propósito: no son
 * deuda, y al vivir en otra tabla no pueden colarse en deudas_total,
 * patrimonio_neto ni debt_ratio por descuido.
 */
export interface HomeFixedRow {
  template: RecurringTemplate
  daysUntilDue: number | null
  /** Todavía no se registró el pago de este ciclo. */
  pendiente: boolean
  accountName: string | null
}

export interface HomeAccountChip {
  account: LiquidityAccount
  holderName: string | null
  syncMode: 'manual' | 'auto'
  isShared: boolean
}

/** Un punto de la curva de patrimonio. Sale de `net_worth_snapshots`. */
export interface PuntoPatrimonio {
  /** 'YYYY-MM' del mes que representa. */
  mes: string
  patrimonio: number
  /**
   * true = reconstruido hacia atrás desde los movimientos, no medido.
   *
   * La parte de activos de esa reconstrucción es exacta, pero la de pasivos es
   * una inferencia: editar un saldo a mano no deja rastro. Se dibuja punteado
   * para no presentar como medición algo que es una estimación.
   */
  estimado: boolean
}

export interface HomeData {
  periodo_activo: { id: string; start_date: string; end_date: string | null } | null

  // Resumen del período
  ingresos_periodo: number
  gastos_periodo: number
  neto_periodo: number
  retention_rate: number            // 0–1
  precio_real_hora: number | null
  receipt_coverage_pct: number | null  // null si no hay gastos en el período

  // Patrimonio neto — acumulado, no del período. Incluye activos NO líquidos.
  activos_total: number
  pasivos_total: number
  patrimonio_neto: number           // activos − pasivos
  debt_ratio: number                // 0–1; 0 si no hay activos

  /**
   * Desglose de `pasivos_total` para la leyenda del medidor. Suman exactamente
   * `pasivos_total`: la dona sería mentira si las dos partes no cerraran.
   */
  tarjetas_total: number
  prestamos_total: number
  /** Suma de límites de las tarjetas. 0 si ninguna tiene límite cargado. */
  credito_limite_total: number
  /** Uso agregado del crédito, 0–100. null si no hay límites contra los que medir. */
  uso_credito_pct: number | null

  /**
   * Patrimonio neto de los meses anteriores, del más viejo al más reciente y
   * SIN incluir el actual. Sale de `net_worth_snapshots`, que getHomeData
   * actualiza en cada carga. Vacío = todavía no hay un mes cerrado.
   */
  historial_patrimonio: PuntoPatrimonio[]

  // Tira Disponible
  cuentas: HomeAccountChip[]
  disponible_total: number

  // Gastos fijos — total aparte, NO se suma a las deudas
  fijos: HomeFixedRow[]
  fijos_total: number

  // Deudas
  deudas: HomeDebtRow[]
  deudas_total: number
  atencion: HomeDebtRow[]           // subset: status 'hoy' o 'pronto'

  currency: string
}
