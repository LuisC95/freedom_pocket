// ============================================================
// Paleta y helpers de formato compartidos por los componentes de la Home.
// Ver HANDOFF_HOME.md § 6.5
// ============================================================

// La paleta por estado vive junto a la lógica que la produce.
export { ESTADO_COLOR, ESTADO_LABEL, colorDeEstado } from '@/modules/core/lib/debt-status'

export const TEXTO = {
  /** Blanco pleno. Para montos y etiquetas que deben leerse primero. */
  pleno: '#EEF5F0',
  primario: '#EEF5F0',
  /** Valores del detalle expandido: más presentes que `suave`. */
  detalle: 'rgba(238,245,240,0.85)',
  suave: 'rgba(238,245,240,0.75)',
  medio: 'rgba(238,245,240,0.55)',
  /** Nombre de una deuda ya pagada: se apaga, dejó de pedir algo. */
  apagado: 'rgba(238,245,240,0.6)',
  tenue: 'rgba(238,245,240,0.32)',
  /** Subtítulos sin urgencia. Más bajo que `tenue` a propósito. */
  fondo: 'rgba(238,245,240,0.40)',
  /** Texto e iconos SOBRE el verde brillante del botón primario. */
  sobreVerde: '#071009',
  verde: '#4DC98A',
  verdeOscuro: '#3A9E6A',
  rojo: '#F2675A',
  ambar: '#C69B30',
}

/** Etiqueta micro en mono, mayúsculas. */
export const labelMicro: React.CSSProperties = {
  fontFamily: 'var(--font-mono)',
  fontSize: '9px',
  letterSpacing: '0.09em',
  textTransform: 'uppercase',
  color: TEXTO.tenue,
}

export function money(n: number, conSigno = false): string {
  const abs = Math.abs(n)
  const s = `$${abs.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
  if (n < 0) return `−${s}`
  return conSigno ? `+${s}` : s
}

/** Formato corto para chips: $3.5k por encima de mil. */
export function moneyCorto(n: number): string {
  if (Math.abs(n) >= 1000) return `$${(n / 1000).toFixed(1)}k`
  return money(n)
}

export function horasDeVida(n: number | null): string | null {
  if (n == null) return null
  return `${n.toLocaleString('en-US')} h de vida`
}

/** "vence hoy" · "vence en 3 días" · "vencida hace 4 días" */
export function textoVencimiento(daysUntilDue: number | null): string | null {
  if (daysUntilDue == null) return null
  if (daysUntilDue === 0) return 'vence hoy'
  if (daysUntilDue > 0) return `vence en ${daysUntilDue} ${daysUntilDue === 1 ? 'día' : 'días'}`
  const d = Math.abs(daysUntilDue)
  return `vencida hace ${d} ${d === 1 ? 'día' : 'días'}`
}
