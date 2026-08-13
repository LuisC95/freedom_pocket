// ============================================================
// Paleta y helpers de formato compartidos por los componentes de la Home.
// Ver HANDOFF_HOME.md § 6.5
// ============================================================

// La paleta por estado vive junto a la lógica que la produce.
export { ESTADO_COLOR, ESTADO_LABEL, colorDeEstado } from '@/modules/core/lib/debt-status'

/**
 * Escala de texto de la Home, sobre tokens de la paleta v5.
 *
 * Antes eran alfas de blanco calibradas para el fondo oscuro. Con los dos temas
 * eso no se sostiene: en claro, un blanco al 55% sobre superficie blanca no se
 * ve. Los tres escalones de la v5 (`text` → `text-2` → `text-3`) reemplazan a
 * los siete niveles de alfa que había.
 */
export const TEXTO = {
  /** Lo que debe leerse primero: montos y etiquetas protagonistas. */
  pleno: 'var(--fc-text)',
  primario: 'var(--fc-text)',
  /** Valores del detalle expandido: más presentes que `suave`. */
  detalle: 'var(--fc-text)',
  suave: 'var(--fc-text-2)',
  medio: 'var(--fc-text-2)',
  /** Nombre de una deuda ya pagada: se apaga, dejó de pedir algo. */
  apagado: 'var(--fc-text-3)',
  tenue: 'var(--fc-text-3)',
  /** Subtítulos sin urgencia. */
  fondo: 'var(--fc-text-3)',
  /** Texto e iconos SOBRE el relleno verde del botón primario. */
  sobreVerde: 'var(--fc-accent-ink)',
  verde: 'var(--fc-accent)',
  verdeOscuro: 'var(--fc-accent-strong)',
  rojo: 'var(--fc-danger)',
  ambar: 'var(--fc-warn)',
  /** Acero: links y filas navegables. Nunca un estado ni un valor. */
  link: 'var(--fc-link)',
}

/** Etiqueta micro en mono, mayúsculas. Espeja a `.fc-label-micro`. */
export const labelMicro: React.CSSProperties = {
  fontFamily: 'var(--font-mono)',
  fontSize: '9px',
  fontWeight: 500,
  letterSpacing: '0.12em',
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

// ── v2 ───────────────────────────────────────────────────────────────────────

/**
 * Cuadro de identidad: el icono del tipo de deuda, cuenta o fijo.
 *
 * Reemplaza al punto de color de v1. El punto solo decía urgencia; el badge
 * dice urgencia (por el color) Y de qué se trata la fila (por el icono), que es
 * lo que permite barrer la lista sin leer los nombres.
 *
 * Fondo y borde ya NO se derivan en runtime. Antes se calculaban multiplicando
 * el alfa del fondo de la fila, porque el badge necesita un punto más de cuerpo
 * para no desaparecer contra ella. Con la paleta v5 los colores llegan como
 * `var(--fc-…)` y no hay alfa que leer: cada estado trae su par `badgeBg` /
 * `badgeBorder` ya calibrado por tema en globals.css.
 */
export function badge(
  color: string,
  fondo: string,
  borde: string,
  size = 38
): React.CSSProperties {
  return {
    width: `${size}px`, height: `${size}px`, borderRadius: '12px', flex: '0 0 auto',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    color, background: fondo, border: `1px solid ${borde}`,
  }
}

/**
 * Botonera compartida por DebtRow, FixedRow, AccountChipDetail y AttentionSection.
 *
 * Verde solo en el primario: es la única acción disponible de la fila. Lo
 * secundario es navegación y va en acero.
 */
export const btnPrimario: React.CSSProperties = {
  padding: '8px 13px', borderRadius: '9px', border: 'none',
  background: 'var(--fc-accent-soft)', fontSize: '11px', fontWeight: 700,
  color: TEXTO.verde, cursor: 'pointer',
}

export const btnSecundario: React.CSSProperties = {
  padding: '8px 13px', borderRadius: '9px', border: 'none',
  background: 'var(--fc-surface-2)', fontSize: '11px', fontWeight: 600,
  color: TEXTO.link, cursor: 'pointer',
}

export const btnApagado: React.CSSProperties = {
  padding: '8px 13px', borderRadius: '9px', border: 'none',
  background: 'transparent', fontSize: '11px', color: TEXTO.tenue, cursor: 'not-allowed',
}

/** Enlace de borrado: sin caja, se pinta rojo solo al confirmar. */
export const btnEliminar: React.CSSProperties = {
  ...btnSecundario, background: 'transparent', padding: '6px 0', color: TEXTO.tenue,
}
