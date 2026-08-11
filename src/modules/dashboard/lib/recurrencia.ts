// ============================================================
// Frecuencias de los gastos recurrentes — lógica compartida.
//
// Vive acá y no en dashboard/actions porque ese módulo es 'use server' y solo
// puede exportar funciones async. La Home la necesita igual que el Dashboard:
// antes tenía su propio cálculo que asumía que todo era mensual.
//
// ⚠️ `day_of_month` cambia de significado según la frecuencia:
//    mensual y anual → día del mes (1–31)
//    semanal y quincenal → día de la SEMANA (1=lunes … 7=domingo)
//    diario, personalizado y manual → no se usa
// Leerlo sin mirar la frecuencia da resultados absurdos: un gasto de los
// martes se interpreta como "vence el día 2 del mes".
// ============================================================
import type { RecurringFrequency } from '../types'

export const FREQ_LABELS: Record<RecurringFrequency, string> = {
  manual: 'Sin frecuencia fija',
  daily: 'Diario',
  weekly: 'Semanal',
  biweekly: 'Quincenal',
  monthly: 'Mensual',
  annual: 'Anual',
  custom: 'Personalizado',
}

export const FREQ_OPTIONS: { value: RecurringFrequency; label: string }[] =
  (['manual', 'daily', 'weekly', 'biweekly', 'monthly', 'annual', 'custom'] as const)
    .map(value => ({ value, label: FREQ_LABELS[value] }))

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** 1=lunes … 7=domingo  →  0=domingo … 6=sábado (el que usa Date.getDay). */
export function aDiaJs(dayOfMonth: number): number {
  return dayOfMonth === 7 ? 0 : dayOfMonth
}

export interface PlantillaRecurrente {
  frequency?: string | null
  day_of_month: number
  month_of_year?: number | null
  custom_interval_days?: number | null
  last_confirmed_at: string | null
}

/** Qué campo pide el formulario según la frecuencia elegida. */
export function campoDelDia(freq: RecurringFrequency): 'dia_mes' | 'dia_semana' | 'intervalo' | 'ninguno' {
  if (freq === 'monthly' || freq === 'annual') return 'dia_mes'
  if (freq === 'weekly' || freq === 'biweekly') return 'dia_semana'
  if (freq === 'custom') return 'intervalo'
  return 'ninguno'
}

/** Texto para la fila: cada frecuencia dice su fecha en su propio idioma. */
export function textoDeVencimiento(t: PlantillaRecurrente): string {
  const freq = (t.frequency ?? 'monthly') as RecurringFrequency
  switch (freq) {
    case 'daily':
      return 'Todos los días'
    case 'weekly':
      return `Todos los ${DIAS_SEMANA[aDiaJs(t.day_of_month)]}`
    case 'biweekly':
      return `Cada 15 días, ${DIAS_SEMANA[aDiaJs(t.day_of_month)]}`
    case 'annual':
      return `Cada ${t.day_of_month} de ${MESES[(t.month_of_year ?? 1) - 1]}`
    case 'custom':
      return `Cada ${t.custom_interval_days ?? 30} días`
    case 'manual':
      return 'Cuando vos lo registres'
    case 'monthly':
    default:
      return `Vence el ${t.day_of_month}`
  }
}

/**
 * ¿Toca pagarlo ahora y todavía no se registró?
 * Es la misma lógica que usaba el Dashboard; se movió tal cual para que las dos
 * pantallas no puedan discrepar sobre si un gasto está pendiente.
 */
export function isTemplatePending(
  t: PlantillaRecurrente,
  hoy: Date,
  confirmedTemplateIds: Set<string>,
  templateId?: string
): boolean {
  const freq = t.frequency ?? 'monthly'
  const last = t.last_confirmed_at ? new Date(t.last_confirmed_at) : null

  switch (freq) {
    case 'daily': {
      const todayStr = hoy.toISOString().slice(0, 10)
      return !last || last.toISOString().slice(0, 10) !== todayStr
    }
    case 'weekly': {
      const targetDay = aDiaJs(t.day_of_month)
      if (hoy.getDay() !== targetDay) return false
      const startOfWeek = new Date(hoy)
      startOfWeek.setDate(hoy.getDate() - hoy.getDay())
      startOfWeek.setHours(0, 0, 0, 0)
      return !last || last < startOfWeek
    }
    case 'biweekly': {
      const targetDay = aDiaJs(t.day_of_month)
      if (hoy.getDay() !== targetDay) return false
      if (!last) return true
      const daysSince = Math.floor((hoy.getTime() - last.getTime()) / 86400000)
      return daysSince >= 14
    }
    case 'monthly':
      return !(templateId ? confirmedTemplateIds.has(templateId) : false) && t.day_of_month <= hoy.getDate()
    case 'annual': {
      const monthOk = (hoy.getMonth() + 1) === (t.month_of_year ?? 1)
      const dayOk = hoy.getDate() >= t.day_of_month
      const yearStart = new Date(hoy.getFullYear(), 0, 1)
      return monthOk && dayOk && (!last || last < yearStart)
    }
    case 'custom': {
      const interval = t.custom_interval_days ?? 30
      if (!last) return true
      const daysSince = Math.floor((hoy.getTime() - last.getTime()) / 86400000)
      return daysSince >= interval
    }
    case 'manual':
      return false
    default:
      return false
  }
}

/**
 * Cuántos días faltan para el próximo vencimiento. Negativo = ya pasó.
 * `null` cuando la frecuencia no tiene una fecha propia (diario, personalizado,
 * sin frecuencia fija): ahí no hay "días que faltan" que mostrar.
 */
export function diasHastaProximo(t: PlantillaRecurrente, hoy: Date): number | null {
  const freq = (t.frequency ?? 'monthly') as RecurringFrequency
  const MS_DIA = 86400000
  const medianoche = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dif = (a: Date, b: Date) => Math.round((medianoche(b).getTime() - medianoche(a).getTime()) / MS_DIA)

  switch (freq) {
    case 'weekly':
    case 'biweekly': {
      const objetivo = aDiaJs(t.day_of_month)
      const delta = (objetivo - hoy.getDay() + 7) % 7
      return delta
    }
    case 'monthly': {
      const dias = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate()
      return dif(hoy, new Date(hoy.getFullYear(), hoy.getMonth(), Math.min(t.day_of_month, dias)))
    }
    case 'annual': {
      const mes = (t.month_of_year ?? 1) - 1
      const dias = new Date(hoy.getFullYear(), mes + 1, 0).getDate()
      return dif(hoy, new Date(hoy.getFullYear(), mes, Math.min(t.day_of_month, dias)))
    }
    default:
      return null
  }
}
