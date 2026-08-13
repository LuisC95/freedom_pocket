'use client'

// ============================================================
// Piezas compartidas de los modales de Activo y Pasivo (Modales v4).
//
// Los dos modales son la misma hoja con distinto contenido, así que la cáscara,
// las secciones colapsables, los steppers y el switch viven acá. Antes cada uno
// repetía su propio grid de labels e inputs con clases Tailwind sueltas.
//
// Todo el color sale de tokens de la paleta v5: estos modales son lo primero
// que se ve en los dos temas.
// ============================================================
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, X, AlertCircle, Trash2 } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

// ── Cáscara ───────────────────────────────────────────────────────────────────

interface SheetProps {
  titulo: string
  onClose: () => void
  children: React.ReactNode
  /** Error de validación. Se ancla al pie, pegado al CTA que lo disparó. */
  error?: string | null
  ctaLabel: string
  onCta: () => void
  ctaDisabled?: boolean
  toast?: { title: string; sub: string } | null
}

/**
 * Hoja a pantalla completa: header fijo, cuerpo scrolleable, pie fijo.
 *
 * El cierre vive SOLO en la X del header. El pie tiene un único botón, que es
 * la acción: antes había un par "Cancelar / Guardar" al 50% cada uno, donde
 * cancelar pesaba visualmente lo mismo que guardar.
 */
export function ModalSheet({
  titulo, onClose, children, error, ctaLabel, onCta, ctaDisabled, toast,
}: SheetProps) {
  // Escape cierra, y el scroll del fondo se congela mientras la hoja está
  // abierta: sin esto, al llegar al final del formulario el scroll se
  // "traspasa" a la página de atrás.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 50, display: 'flex',
        alignItems: 'stretch', justifyContent: 'center',
        background: 'rgba(0,0,0,0.55)',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="fc-modal-v4"
        style={{
          position: 'relative', display: 'flex', flexDirection: 'column',
          width: '100%', minHeight: 0,
          background: 'var(--fc-surface)',
        }}
      >
        {/* Header */}
        <div style={{
          flex: '0 0 auto', display: 'flex', alignItems: 'center', gap: 14,
          padding: '14px 18px 16px',
        }}>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            style={{
              width: 38, height: 38, flex: '0 0 auto', display: 'flex',
              alignItems: 'center', justifyContent: 'center', borderRadius: '50%',
              border: 'none', cursor: 'pointer',
              background: 'var(--fc-surface-2)', color: 'var(--fc-text-2)',
            }}
          >
            <X size={17} strokeWidth={2} />
          </button>
          <div style={{
            fontFamily: 'var(--font-serif)', fontSize: 30, fontWeight: 400,
            lineHeight: 1.1, letterSpacing: '-0.01em', color: 'var(--fc-text)',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>
            {titulo}
          </div>
        </div>

        {/* Cuerpo */}
        <div
          className="fc-modal-v4-body"
          style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '0 18px 20px' }}
        >
          {children}
        </div>

        {/* Pie */}
        <div style={{ flex: '0 0 auto', padding: '14px 18px 18px', background: 'var(--fc-surface)' }}>
          {error && (
            <div style={{
              display: 'flex', alignItems: 'flex-start', gap: 9, marginBottom: 12,
              padding: '12px 14px', borderRadius: 14, background: 'var(--fc-danger-soft)',
            }}>
              <AlertCircle size={16} strokeWidth={1.8} style={{ flex: '0 0 auto', marginTop: 1, color: 'var(--fc-danger)' }} />
              <div style={{ fontSize: 13, fontWeight: 500, lineHeight: 1.45, color: 'var(--fc-danger)' }}>{error}</div>
            </div>
          )}
          <button
            type="button"
            onClick={onCta}
            disabled={ctaDisabled}
            style={{
              width: '100%', padding: '17px 16px', borderRadius: 16, border: 'none',
              fontFamily: 'var(--font-sans)', fontSize: 15, fontWeight: 800,
              letterSpacing: '-0.02em', textAlign: 'center',
              cursor: ctaDisabled ? 'default' : 'pointer',
              opacity: ctaDisabled ? 0.6 : 1,
              color: 'var(--fc-accent-ink)', background: 'var(--fc-accent)',
            }}
          >
            {ctaLabel}
          </button>
        </div>

        {toast && (
          <div style={{
            position: 'absolute', left: 18, right: 18, bottom: 100, zIndex: 35,
            padding: '14px 16px', borderRadius: 16, background: 'var(--fc-accent-soft)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
            boxShadow: 'var(--fc-shadow-modal)',
          }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--fc-text)' }}>{toast.title}</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--fc-accent)', flex: '0 0 auto' }}>
              {toast.sub}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Chips de tipo ─────────────────────────────────────────────────────────────

export interface TipoOpcion<T extends string> {
  value: T
  label: string
  icon: LucideIcon
}

/**
 * Fila de tipos. Scrollea en horizontal porque hay seis tipos de deuda y en
 * 390px no entran: partirlos en dos filas escondería los últimos debajo del
 * monto, que es lo primero que se carga.
 */
export function TipoChips<T extends string>({ opciones, valor, onChange }: {
  opciones: TipoOpcion<T>[]
  valor: T
  onChange: (v: T) => void
}) {
  return (
    <div
      className="fc-modal-v4-body"
      style={{ display: 'flex', gap: 9, overflowX: 'auto', paddingBottom: 4 }}
    >
      {opciones.map(o => {
        const on = valor === o.value
        const Icono = o.icon
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={on}
            style={{
              flex: '0 0 auto', display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 7,
              width: 86, height: 82, borderRadius: 18, border: 'none', cursor: 'pointer',
              background: on ? 'var(--fc-accent-soft)' : 'var(--fc-surface-2)',
              transition: 'background .15s',
            }}
          >
            <Icono size={21} strokeWidth={1.8} style={{ color: on ? 'var(--fc-accent)' : 'var(--fc-text-3)' }} />
            <span style={{
              fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap',
              color: on ? 'var(--fc-text)' : 'var(--fc-text-2)',
            }}>
              {o.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

// ── Hero de monto ─────────────────────────────────────────────────────────────

/**
 * El monto es lo único que no puede faltar, así que ocupa el lugar y el tamaño
 * que le corresponde: 42px en mono, sin caja de input alrededor.
 */
export function MontoHero({
  label, valor, onChange, moneda, monedas, onMoneda, children,
}: {
  label: string
  valor: string
  onChange: (v: string) => void
  moneda: string
  monedas: string[]
  onMoneda: (m: string) => void
  /** Sub-bloque opcional (el límite de la tarjeta). */
  children?: React.ReactNode
}) {
  return (
    <div style={{
      marginTop: 16, padding: '20px 18px 18px', borderRadius: 22,
      background: 'var(--fc-surface-2)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--fc-text-2)' }}>{label}</div>
        <div
          className="fc-modal-v4-body"
          style={{ display: 'flex', gap: 4, overflowX: 'auto', flex: '0 1 auto' }}
        >
          {monedas.map(m => (
            <button
              key={m}
              type="button"
              onClick={() => onMoneda(m)}
              style={{
                flex: '0 0 auto', padding: '5px 9px', borderRadius: 8, border: 'none',
                fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 500, cursor: 'pointer',
                background: moneda === m ? 'var(--fc-accent-soft)' : 'transparent',
                color: moneda === m ? 'var(--fc-accent)' : 'var(--fc-text-3)',
              }}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 10 }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 30, fontWeight: 500, color: 'var(--fc-text-3)' }}>$</span>
        <input
          type="number"
          inputMode="decimal"
          placeholder="0"
          min="0"
          step="0.01"
          value={valor}
          onChange={e => onChange(e.target.value)}
          style={{
            flex: '1 1 auto', minWidth: 0, background: 'transparent', border: 'none',
            padding: 0, outline: 'none', color: 'var(--fc-text)',
            fontFamily: 'var(--font-mono)', fontSize: 42, fontWeight: 600,
            letterSpacing: '-0.02em',
          }}
        />
      </div>

      {children}
    </div>
  )
}

// ── Filas de campo ────────────────────────────────────────────────────────────

/** Tarjeta que agrupa filas. Los separadores son borde superior, no margen. */
export function FilaCard({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{
      marginTop: 12, borderRadius: 20, background: 'var(--fc-surface-2)',
      overflow: 'hidden', ...style,
    }}>
      {children}
    </div>
  )
}

/**
 * Fila label-izquierda / valor-derecha.
 *
 * El input no tiene caja: la fila ES la caja. Los numéricos van en mono porque
 * son cifras; el resto en Manrope.
 */
export function FilaInput({
  label, valor, onChange, placeholder, tipo = 'text', primera = false, maxLength, inputMode,
}: {
  label: string
  valor: string
  onChange: (v: string) => void
  placeholder?: string
  tipo?: 'text' | 'number'
  primera?: boolean
  maxLength?: number
  inputMode?: 'text' | 'decimal' | 'numeric'
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12, padding: '15px 16px',
      borderTop: primera ? 'none' : '1px solid var(--fc-line)',
    }}>
      <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--fc-text-2)', flex: '0 0 auto' }}>{label}</div>
      <input
        type={tipo}
        inputMode={inputMode ?? (tipo === 'number' ? 'decimal' : 'text')}
        placeholder={placeholder}
        value={valor}
        maxLength={maxLength}
        min={tipo === 'number' ? '0' : undefined}
        step={tipo === 'number' ? '0.01' : undefined}
        onChange={e => onChange(e.target.value)}
        style={{
          flex: '1 1 auto', minWidth: 0, background: 'transparent', border: 'none',
          padding: 0, outline: 'none', textAlign: 'right', color: 'var(--fc-text)',
          fontSize: tipo === 'number' ? 17 : 16,
          fontWeight: tipo === 'number' ? 500 : 500,
          fontFamily: tipo === 'number' ? 'var(--font-mono)' : 'var(--font-sans)',
        }}
      />
    </div>
  )
}

// ── Secciones colapsables ─────────────────────────────────────────────────────

/**
 * Lo secundario va plegado con un resumen a la derecha.
 *
 * El resumen desaparece al abrir: repetir el valor arriba y abajo hace dudar de
 * cuál de los dos manda.
 */
export function Seccion({
  label, resumen, abierta, onToggle, ultima = false, children,
}: {
  label: string
  resumen: string
  abierta: boolean
  onToggle: () => void
  ultima?: boolean
  children: React.ReactNode
}) {
  return (
    <div style={{ borderBottom: ultima ? 'none' : '1px solid var(--fc-line)' }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={abierta}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 12, padding: '15px 16px', cursor: 'pointer', border: 'none',
          background: 'transparent', textAlign: 'left',
        }}
      >
        <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--fc-text)' }}>{label}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <span style={{
            fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--fc-text-3)',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>
            {abierta ? '' : resumen}
          </span>
          <ChevronDown
            size={15}
            strokeWidth={2}
            style={{
              flex: '0 0 auto', color: 'var(--fc-text-3)',
              transform: abierta ? 'rotate(180deg)' : 'none', transition: 'transform .18s',
            }}
          />
        </span>
      </button>
      {abierta && <div style={{ padding: '0 16px 6px' }}>{children}</div>}
    </div>
  )
}

/** Fila dentro de una sección abierta. */
export function SeccionFila({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12, padding: '13px 0',
      borderTop: '1px solid var(--fc-line)',
    }}>
      {children}
    </div>
  )
}

/** Campo numérico o de texto dentro de una sección abierta. */
export function SeccionInput({
  label, valor, onChange, placeholder, tipo = 'text', maxLength, inputMode,
}: {
  label: string
  valor: string
  onChange: (v: string) => void
  placeholder?: string
  tipo?: 'text' | 'number'
  maxLength?: number
  inputMode?: 'text' | 'decimal' | 'numeric'
}) {
  return (
    <SeccionFila>
      <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--fc-text-2)', flex: '0 0 auto' }}>{label}</div>
      <input
        type={tipo}
        inputMode={inputMode ?? (tipo === 'number' ? 'decimal' : 'text')}
        placeholder={placeholder}
        value={valor}
        maxLength={maxLength}
        min={tipo === 'number' ? '0' : undefined}
        step={tipo === 'number' ? '0.01' : undefined}
        onChange={e => onChange(e.target.value)}
        style={{
          flex: '1 1 auto', minWidth: 0, background: 'transparent', border: 'none',
          padding: 0, outline: 'none', textAlign: 'right', color: 'var(--fc-text)',
          fontSize: tipo === 'number' ? 17 : 16, fontWeight: 500,
          fontFamily: tipo === 'number' ? 'var(--font-mono)' : 'var(--font-sans)',
        }}
      />
    </SeccionFila>
  )
}

// ── Controles ─────────────────────────────────────────────────────────────────

/** Segmento de dos o más opciones excluyentes. */
export function Segmento<T extends string>({ opciones, valor, onChange }: {
  opciones: { value: T; label: string }[]
  valor: T
  onChange: (v: T) => void
}) {
  return (
    <div style={{ display: 'flex', gap: 9, padding: '13px 0', borderTop: '1px solid var(--fc-line)' }}>
      {opciones.map(o => {
        const on = valor === o.value
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={on}
            style={{
              flex: '1 1 0', padding: '11px 12px', borderRadius: 13, border: 'none',
              fontSize: 13, fontWeight: 600, textAlign: 'center', cursor: 'pointer',
              background: on ? 'var(--fc-accent-soft)' : 'var(--fc-surface-3)',
              color: on ? 'var(--fc-accent)' : 'var(--fc-text-2)',
              transition: 'background .15s, color .15s',
            }}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** Interruptor. Verde encendido: es lo que habilita algo. */
export function Switch({ label, ayuda, on, onToggle }: {
  label: string
  ayuda?: string
  on: boolean
  onToggle: () => void
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14,
      padding: '13px 0', borderTop: '1px solid var(--fc-line)',
    }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--fc-text-2)' }}>{label}</div>
        {ayuda && <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--fc-text-3)', marginTop: 2 }}>{ayuda}</div>}
      </div>
      <button
        type="button"
        onClick={onToggle}
        role="switch"
        aria-checked={on}
        aria-label={label}
        style={{
          width: 46, height: 27, flex: '0 0 auto', borderRadius: 999, border: 'none',
          position: 'relative', cursor: 'pointer', padding: 0,
          background: on ? 'var(--fc-accent)' : 'var(--fc-line-strong)',
          transition: 'background .16s',
        }}
      >
        <span style={{
          position: 'absolute', top: 3, left: on ? 22 : 3, width: 21, height: 21,
          borderRadius: 999, background: on ? 'var(--fc-accent-ink)' : 'var(--fc-surface)',
          transition: 'left .16s',
        }} />
      </button>
    </div>
  )
}

/**
 * Stepper de día del mes.
 *
 * Es un día del 1 al 31, no una cantidad libre: los − / + evitan tener que
 * abrir el teclado numérico para corregir de 14 a 15, que es el ajuste más
 * frecuente. El campo sigue aceptando escritura directa.
 */
export function DiaStepper({ label, valor, onChange, onPaso }: {
  label: string
  valor: string
  onChange: (v: string) => void
  onPaso: (delta: number) => void
}) {
  const boton: React.CSSProperties = {
    width: 30, height: 30, flex: '0 0 auto', display: 'flex', alignItems: 'center',
    justifyContent: 'center', borderRadius: '50%', border: 'none', cursor: 'pointer',
    background: 'var(--fc-link-soft)', color: 'var(--fc-text-2)',
    fontSize: 18, lineHeight: 1,
  }
  return (
    <div style={{ minWidth: 0, padding: '12px 10px 11px', borderRadius: 16, background: 'var(--fc-surface-3)' }}>
      <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--fc-text-2)', textAlign: 'center' }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 8 }}>
        <button type="button" onClick={() => onPaso(-1)} aria-label={`${label}: un día menos`} style={boton}>−</button>
        <input
          type="number"
          inputMode="numeric"
          placeholder="—"
          min="1"
          max="31"
          step="1"
          value={valor}
          onChange={e => onChange(e.target.value)}
          style={{
            flex: '1 1 auto', width: '100%', minWidth: 0, background: 'transparent',
            border: 'none', padding: 0, outline: 'none', textAlign: 'center',
            color: 'var(--fc-text)', fontFamily: 'var(--font-mono)', fontSize: 26, fontWeight: 600,
          }}
        />
        <button type="button" onClick={() => onPaso(1)} aria-label={`${label}: un día más`} style={boton}>+</button>
      </div>
    </div>
  )
}

/** Tarjeta con icono para elegir entre dos modos. */
export function ModoCard({ label, icono: Icono, on, disabled, onClick }: {
  label: string
  icono: LucideIcon
  on: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      aria-pressed={on}
      style={{
        display: 'flex', alignItems: 'center', gap: 9, padding: '13px 14px',
        borderRadius: 15, border: 'none', cursor: disabled ? 'not-allowed' : 'pointer',
        background: on ? 'var(--fc-accent-soft)' : 'var(--fc-surface-3)',
        opacity: disabled ? 0.45 : 1,
        transition: 'background .15s',
      }}
    >
      <Icono size={19} strokeWidth={1.8} style={{ flex: '0 0 auto', color: on ? 'var(--fc-accent)' : 'var(--fc-text-3)' }} />
      <span style={{ fontSize: 13, fontWeight: 600, color: on ? 'var(--fc-text)' : 'var(--fc-text-2)' }}>{label}</span>
    </button>
  )
}

// ── Borrado ───────────────────────────────────────────────────────────────────

/**
 * Borrar con confirmación en el mismo lugar, no en un `window.confirm`.
 *
 * El diálogo nativo saca al usuario de la hoja y no dice QUÉ se borra; acá la
 * pregunta aparece donde estaba el botón, con el nombre a la vista.
 */
export function BorrarFila({ label, pregunta, onBorrar }: {
  label: string
  pregunta: string
  onBorrar: () => void
}) {
  const [confirmando, setConfirmando] = useState(false)

  if (confirmando) {
    return (
      <div style={{
        marginTop: 12, display: 'flex', alignItems: 'center', gap: 10,
        padding: '14px 16px', borderRadius: 18, background: 'var(--fc-danger-soft)',
      }}>
        <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--fc-text)', flex: '1 1 auto' }}>{pregunta}</div>
        <button
          type="button"
          onClick={() => setConfirmando(false)}
          style={{
            padding: '9px 14px', borderRadius: 11, border: 'none', background: 'transparent',
            fontSize: 13, fontWeight: 600, color: 'var(--fc-link)', cursor: 'pointer',
          }}
        >
          No
        </button>
        <button
          type="button"
          onClick={onBorrar}
          style={{
            padding: '9px 16px', borderRadius: 11, border: '1px solid var(--fc-danger)',
            background: 'transparent', fontSize: 13, fontWeight: 700,
            color: 'var(--fc-danger)', cursor: 'pointer',
          }}
        >
          Eliminar
        </button>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={() => setConfirmando(true)}
      style={{
        marginTop: 12, width: '100%', display: 'flex', alignItems: 'center',
        justifyContent: 'center', gap: 8, padding: '15px 16px', borderRadius: 18,
        border: 'none', background: 'var(--fc-surface-2)', fontSize: 14, fontWeight: 500,
        color: 'var(--fc-danger)', cursor: 'pointer',
      }}
    >
      <Trash2 size={16} strokeWidth={1.8} />
      {label}
    </button>
  )
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Estado de secciones abiertas, con toggle por clave. */
export function useSecciones() {
  const [abiertas, setAbiertas] = useState<Record<string, boolean>>({})
  const toggle = (k: string) => setAbiertas(p => ({ ...p, [k]: !p[k] }))
  return { abiertas, toggle }
}

/** Toast efímero. Limpia su timer al desmontar para no llamar setState sobre un componente muerto. */
export function useToast(ms = 2200) {
  const [toast, setToast] = useState<{ title: string; sub: string } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const flash = (title: string, sub: string, luego?: () => void) => {
    setToast({ title, sub })
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      setToast(null)
      luego?.()
    }, ms)
  }

  return { toast, flash }
}

export function money(n: number): string {
  return '$' + Math.abs(Math.round(n)).toLocaleString('en-US')
}
