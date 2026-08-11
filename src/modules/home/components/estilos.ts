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

// ── v2 ───────────────────────────────────────────────────────────────────────

/**
 * Reemplaza el alfa de un `rgba(...)`, dejando cualquier otro formato intacto.
 *
 * Los colores de `ESTADO_COLOR` vienen calibrados para el fondo de una fila; el
 * badge de identidad se apoya encima y necesita un punto más de opacidad para
 * no desaparecer contra ella.
 */
export function conAlfa(color: string, alfa: number): string {
  const m = /^rgba?\(([^)]+)\)$/.exec(color.trim())
  if (!m) return color
  const [r, g, b] = m[1].split(',').map(p => p.trim())
  // Redondeado: multiplicar alfas produce 0.15400000000000003 y eso termina
  // literal en el atributo style del HTML.
  return `rgba(${r},${g},${b},${Number(alfa.toFixed(3))})`
}

/** Alfa actual de un `rgba(...)`. 1 para cualquier otro formato. */
function alfaDe(color: string): number {
  const m = /^rgba\(([^)]+)\)$/.exec(color.trim())
  if (!m) return 1
  const partes = m[1].split(',')
  return partes.length < 4 ? 1 : Number(partes[3]) || 0
}

/**
 * Cuadro de identidad: el icono del tipo de deuda, cuenta o fijo.
 *
 * Reemplaza al punto de color de v1. El punto solo decía urgencia; el badge
 * dice urgencia (por el color) Y de qué se trata la fila (por el icono), que es
 * lo que permite barrer la lista sin leer los nombres.
 *
 * Fondo y borde se derivan del color de la fila con una sola regla, en vez de
 * fijarse: un badge rojo con borde al 0.5 es un contorno correcto, pero ese
 * mismo 0.5 sobre el blanco de una fila neutra sería el borde más brillante de
 * la pantalla —el más claro en cualquier otro lado es 0.22— y una deuda que no
 * pide nada terminaría gritando más que una vencida.
 */
export function badge(color: string, fondoFila: string, size = 38): React.CSSProperties {
  // El fondo de la fila es demasiado tenue debajo del icono: sube un 40%, pero
  // topeado, para que las filas urgentes no se saturen.
  const fondo = conAlfa(fondoFila, Math.min(0.3, alfaDe(fondoFila) * 1.4))
  const borde = conAlfa(fondo, Math.min(0.5, alfaDe(fondo) * 2.2))
  return {
    width: `${size}px`, height: `${size}px`, borderRadius: '12px', flex: '0 0 auto',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    color, background: fondo, border: `1px solid ${borde}`,
  }
}

/** Botonera compartida por DebtRow, FixedRow, AccountChipDetail y AttentionSection. */
export const btnPrimario: React.CSSProperties = {
  padding: '8px 13px', borderRadius: '9px', border: '1px solid rgba(58,158,106,0.40)',
  background: 'rgba(46,125,82,0.22)', fontSize: '11px', fontWeight: 600,
  color: TEXTO.verde, cursor: 'pointer',
}

export const btnSecundario: React.CSSProperties = {
  padding: '8px 13px', borderRadius: '9px', border: '1px solid rgba(255,255,255,0.10)',
  background: 'transparent', fontSize: '11px', color: TEXTO.medio, cursor: 'pointer',
}

export const btnApagado: React.CSSProperties = {
  padding: '8px 13px', borderRadius: '9px', border: '1px solid rgba(46,125,82,0.22)',
  background: 'transparent', fontSize: '11px', color: 'rgba(58,158,106,0.85)', cursor: 'not-allowed',
}

/** Enlace de borrado: sin caja, se pinta rojo solo al confirmar. */
export const btnEliminar: React.CSSProperties = {
  ...btnSecundario, border: 'none', padding: '6px 0', color: TEXTO.tenue,
}
