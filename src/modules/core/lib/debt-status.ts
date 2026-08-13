// ============================================================
// Motor de urgencia de deudas — lógica de dominio compartida.
//
// Vive en `core` porque la usan tanto la Home (para derivar el estado de cada
// deuda) como LiabilityModal (para mostrar en vivo qué implica el día que estás
// cargando). Funciones PURAS, sin acceso a DB.
// Ver HANDOFF_HOME.md § 5.2 y § 5.3
// ============================================================
import type { Liability } from '@/modules/brujula/types'

/** Estado derivado de una deuda. NO se persiste — se calcula en cada carga. */
export type DebtStatus = 'hoy' | 'pronto' | 'neutro' | 'auto' | 'pagado'

/**
 * Paleta por estado. `neutro` y `auto` comparten colores a propósito: ninguno
 * de los dos te pide nada. Se diferencian por el texto del subtítulo.
 *
 * Son referencias a tokens, no colores literales: los valores viven en
 * `globals.css` por tema (ver el bloque "Estado de deuda"), porque un rgba
 * calibrado para fondo oscuro es ilegible en modo claro.
 *
 * `badge` es el cuadro de identidad de la fila. Antes se derivaba en runtime
 * multiplicando el alfa del fondo, y esa aritmética no sobrevive a un `var()`:
 * ahora cada estado trae su par de tokens ya calibrado.
 */
export interface EstadoColor {
  dot: string
  text: string
  bg: string
  border: string
  badgeBg: string
  badgeBorder: string
}

export const ESTADO_COLOR: Record<DebtStatus, EstadoColor> = {
  hoy: {
    dot: 'var(--fc-estado-hoy-dot)', text: 'var(--fc-estado-hoy-text)',
    bg: 'var(--fc-estado-hoy-bg)', border: 'var(--fc-estado-hoy-border)',
    badgeBg: 'var(--fc-estado-hoy-badge-bg)', badgeBorder: 'var(--fc-estado-hoy-badge-border)',
  },
  pronto: {
    dot: 'var(--fc-estado-pronto-dot)', text: 'var(--fc-estado-pronto-text)',
    bg: 'var(--fc-estado-pronto-bg)', border: 'var(--fc-estado-pronto-border)',
    badgeBg: 'var(--fc-estado-pronto-badge-bg)', badgeBorder: 'var(--fc-estado-pronto-badge-border)',
  },
  neutro: {
    dot: 'var(--fc-estado-neutro-dot)', text: 'var(--fc-estado-neutro-text)',
    bg: 'var(--fc-estado-neutro-bg)', border: 'var(--fc-estado-neutro-border)',
    badgeBg: 'var(--fc-estado-neutro-badge-bg)', badgeBorder: 'var(--fc-estado-neutro-badge-border)',
  },
  auto: {
    dot: 'var(--fc-estado-neutro-dot)', text: 'var(--fc-estado-neutro-text)',
    bg: 'var(--fc-estado-neutro-bg)', border: 'var(--fc-estado-neutro-border)',
    badgeBg: 'var(--fc-estado-neutro-badge-bg)', badgeBorder: 'var(--fc-estado-neutro-badge-border)',
  },
  pagado: {
    dot: 'var(--fc-estado-pagado-dot)', text: 'var(--fc-estado-pagado-text)',
    bg: 'var(--fc-estado-pagado-bg)', border: 'var(--fc-estado-pagado-border)',
    badgeBg: 'var(--fc-estado-pagado-badge-bg)', badgeBorder: 'var(--fc-estado-pagado-badge-border)',
  },
}

/** Piso y porcentaje de la fórmula de mínimo más común entre emisores. */
const MINIMO_PISO = 25
const MINIMO_PCT = 0.02

/**
 * Cuánto hay que pagar para dar el ciclo por cubierto.
 *
 * El dato real SIEMPRE gana sobre el estimado. El estimado existe solo porque
 * el fallback anterior era el saldo completo: una tarjeta sin mínimo ni cuota
 * cargados solo se cerraba pagándola entera, que no es cómo funciona una
 * tarjeta. `estimado` viaja para que la UI pueda decir que el número es
 * derivado — el mínimo verdadero lo fija el emisor y puede incluir intereses
 * y cargos del mes.
 */
export function minimoDelCiclo(l: Liability): { monto: number; estimado: boolean } {
  const saldo = Number(l.current_balance)
  if (l.minimum_payment != null) return { monto: Number(l.minimum_payment), estimado: false }
  if (l.monthly_payment != null) return { monto: Number(l.monthly_payment), estimado: false }
  if (l.liability_type === 'credit_card') {
    // Topeado al saldo: una tarjeta con $10 no puede tener un mínimo de $25.
    return { monto: Math.min(Math.max(MINIMO_PISO, saldo * MINIMO_PCT), saldo), estimado: true }
  }
  // Préstamos y demás sin datos: no hay concepto de mínimo, se pide el total.
  return { monto: saldo, estimado: false }
}

export type NivelUrgencia = 'pagado' | 'alta' | 'media' | 'ninguna'

export function nivelDeUrgencia(status: DebtStatus, daysUntilDue: number | null): NivelUrgencia {
  if (status === 'pagado') return 'pagado'
  if (status === 'hoy') return 'alta'                     // incluye autoFallido
  if (daysUntilDue != null && daysUntilDue <= 0) return 'alta'
  if (daysUntilDue != null && daysUntilDue <= 3) return 'media'
  return 'ninguna'
}

const COLOR_POR_NIVEL: Record<NivelUrgencia, keyof typeof ESTADO_COLOR> = {
  pagado: 'pagado',
  alta: 'hoy',
  media: 'pronto',
  ninguna: 'neutro',
}

/**
 * Color de la fila. Se deriva de la FECHA, no del modo de pago.
 *
 * `status` dice qué acción hace falta (Verificar vs. Pagar); el color dice qué
 * tan inminente es. Son dos cosas distintas: una deuda automática que vence en
 * dos días es tan inminente como una manual, y antes se veía gris porque el
 * estado `auto` tapaba la fecha. Que es automática lo aclara el texto.
 */
export function colorDeEstado(
  status: DebtStatus,
  daysUntilDue: number | null
): EstadoColor {
  return ESTADO_COLOR[COLOR_POR_NIVEL[nivelDeUrgencia(status, daysUntilDue)]]
}

/** Etiqueta corta del estado, para chips. */
export const ESTADO_LABEL: Record<DebtStatus, string> = {
  hoy: 'vence hoy',
  pronto: 'vence pronto',
  neutro: 'al día',
  auto: 'automático',
  pagado: 'pagado este ciclo',
}

/**
 * Texto compacto para el chip del modal: dice qué pasaría HOY con el ciclo
 * que estás cargando. "vence en 3 días" · "vencida hace 4 días" · "automático".
 */
export function textoVencimientoCorto(status: DebtStatus, daysUntilDue: number | null): string {
  if (status === 'pagado') return ESTADO_LABEL.pagado
  if (daysUntilDue == null) return status === 'auto' ? ESTADO_LABEL.auto : 'sin fecha de vencimiento'
  if (daysUntilDue === 0) return 'vence hoy'
  if (daysUntilDue > 0) return `vence en ${daysUntilDue} ${daysUntilDue === 1 ? 'día' : 'días'}`
  const d = Math.abs(daysUntilDue)
  return `vencida hace ${d} ${d === 1 ? 'día' : 'días'}`
}

// ─── Helpers de calendario ────────────────────────────────────────────────────

/** Días que tiene el mes de una fecha dada. */
function diasDelMes(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate()
}

/**
 * Fecha de vencimiento dentro de un mes concreto.
 * Meses cortos: si due_day = 31 y el mes tiene 30, vence el último día del mes.
 */
function vencimientoEnMes(year: number, monthIndex: number, dueDay: number): Date {
  const dia = Math.min(dueDay, diasDelMes(year, monthIndex))
  return new Date(year, monthIndex, dia)
}

/** Medianoche local, para que las restas den días enteros. */
function aMedianoche(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

export function diferenciaEnDias(desde: Date, hasta: Date): number {
  const MS_DIA = 24 * 60 * 60 * 1000
  return Math.round((aMedianoche(hasta).getTime() - aMedianoche(desde).getTime()) / MS_DIA)
}

/**
 * Inicio del ciclo actual: el último vencimiento que ya pasó.
 * Si el vencimiento de este mes todavía no llegó, retrocede un mes.
 */
export function inicioDeCicloActual(dueDay: number, today: Date): Date {
  const hoy = aMedianoche(today)
  const venceEsteMes = vencimientoEnMes(hoy.getFullYear(), hoy.getMonth(), dueDay)
  if (hoy.getTime() >= venceEsteMes.getTime()) return venceEsteMes
  return vencimientoEnMes(hoy.getFullYear(), hoy.getMonth() - 1, dueDay)
}

/** Parsea una fecha ISO (YYYY-MM-DD) como fecha local, sin corrimiento por zona horaria. */
function parseISODate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

/**
 * Días hasta el vencimiento de ESTE mes. Negativo = ya venció.
 * Lo usan las deudas y los gastos fijos: un fijo que vence en dos días es tan
 * inminente como una deuda, y tiene que verse igual.
 */
export function diasHastaVencimiento(dueDay: number | null, today: Date): number | null {
  if (dueDay == null) return null
  return diferenciaEnDias(today, vencimientoEnMes(today.getFullYear(), today.getMonth(), dueDay))
}

/**
 * ¿La obligación ya quedó cubierta en el ciclo actual?
 * Para deudas mira last_paid_cycle; para gastos fijos, last_confirmed_at.
 * Sin due_day no hay ciclo definido: se usa el mes calendario como aproximación.
 */
export function cubiertoEnCicloActual(
  lastPaidCycle: string | null,
  dueDay: number | null,
  today: Date
): boolean {
  if (!lastPaidCycle) return false
  const pagado = parseISODate(lastPaidCycle)
  if (!pagado) return false

  if (dueDay == null) {
    const hoy = aMedianoche(today)
    return pagado.getFullYear() === hoy.getFullYear() && pagado.getMonth() === hoy.getMonth()
  }

  return pagado.getTime() >= inicioDeCicloActual(dueDay, today).getTime()
}

// ─── getDebtStatus ────────────────────────────────────────────────────────────

/**
 * Deriva el estado de una deuda. Las reglas se evalúan EN ESTE ORDEN — cambiarlo
 * cambia el resultado. Ver HANDOFF_HOME.md § 5.2.
 */
export function getDebtStatus(
  liability: Liability,
  today: Date
): { status: DebtStatus; daysUntilDue: number | null; autoFallido: boolean } {
  const dueDay = liability.due_day
  const esAuto = liability.payment_mode === 'auto'

  // daysUntilDue se mide contra el vencimiento de ESTE mes. Negativo = ya venció.
  const daysUntilDue = diasHastaVencimiento(dueDay, today)

  const yaPagado = cubiertoEnCicloActual(liability.last_paid_cycle, dueDay, today)

  // Regla 1 — pagado en el ciclo actual.
  if (yaPagado) return { status: 'pagado', daysUntilDue, autoFallido: false }

  // Regla 2 — débito automático que no se registró.
  // Nunca aplica sin due_day: exige daysUntilDue < -3 y ese valor no existiría.
  // El margen de 3 días existe porque los débitos suelen acreditarse con retraso.
  if (esAuto && daysUntilDue != null && daysUntilDue < -3) {
    return { status: 'hoy', daysUntilDue, autoFallido: true }
  }

  // Regla 3 — automático al día: no requiere acción, solo verificación.
  if (esAuto) return { status: 'auto', daysUntilDue, autoFallido: false }

  // Reglas 4 y 5 — manual. (Vencida cae en 'hoy'.)
  if (daysUntilDue != null && daysUntilDue <= 0) {
    return { status: 'hoy', daysUntilDue, autoFallido: false }
  }
  if (daysUntilDue != null && daysUntilDue <= 3) {
    return { status: 'pronto', daysUntilDue, autoFallido: false }
  }

  // Regla 6 — el resto.
  return { status: 'neutro', daysUntilDue, autoFallido: false }
}

// ─── buildCostOfInaction ──────────────────────────────────────────────────────

function money(n: number): string {
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
}

/**
 * El monto seco de la deuda no mueve a nadie; el costo del retraso sí.
 * Devuelve null si no hay datos — no se inventan cifras.
 * Ver HANDOFF_HOME.md § 5.3
 */
export function buildCostOfInaction(
  liability: Liability,
  remaining: number,
  daysUntilDue: number | null
): string | null {
  // Un valor en 0 es lo mismo que no tener el dato: "0% anual sobre $1,623" no
  // informa nada y ensucia el mensaje. Solo cuentan los valores mayores a 0.
  const lateFee = liability.late_fee_amount != null && liability.late_fee_amount > 0
    ? liability.late_fee_amount
    : null
  const tasa = liability.interest_rate_pct != null && liability.interest_rate_pct > 0
    ? liability.interest_rate_pct
    : null

  if (lateFee == null && tasa == null) return null

  const cuando = daysUntilDue != null && daysUntilDue <= 0
    ? 'hoy'
    : liability.due_day != null
      ? `el ${liability.due_day}`
      : 'a tiempo'

  if (lateFee != null && tasa != null) {
    return `Si no pagas ${cuando}: ${money(lateFee)} de cargo + ${tasa}% anual sobre ${money(remaining)}.`
  }
  if (lateFee != null) {
    return `Si no pagas ${cuando}: ${money(lateFee)} de cargo por atraso.`
  }
  return `Si no pagas ${cuando}: ${tasa}% anual sobre ${money(remaining)}.`
}

// ─── Orden de urgencia ────────────────────────────────────────────────────────

/** hoy → pronto → neutro → auto → pagado */
export const ORDEN_ESTADO: Record<DebtStatus, number> = {
  hoy: 0,
  pronto: 1,
  neutro: 2,
  auto: 3,
  pagado: 4,
}
