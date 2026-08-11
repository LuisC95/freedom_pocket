'use client'

import type { HomeAccountChip } from '../types'
import { TEXTO, labelMicro, money } from './estilos'
import { AccountChip, AccountChipDetail } from './AccountChip'

/**
 * ⭐ La tira "Disponible" — el corazón de la pantalla.
 * Queda pegada arriba mientras el resto scrollea: el momento de decidir qué
 * deuda pagar requiere ver el saldo disponible simultáneamente.
 *
 * Uno de los DOS únicos backdrop-filter permitidos en esta pantalla.
 * Ver HANDOFF_HOME.md § 6.2
 */
export function AvailableStrip({
  cuentas,
  total,
  modoPago,
  cuentaElegida,
  chipAbierto,
  onChipClick,
  onAgregarCuenta,
  onActualizarSaldo,
  onEditarCuenta,
  children,
}: {
  cuentas: HomeAccountChip[]
  total: number
  modoPago: boolean
  cuentaElegida: HomeAccountChip | null
  chipAbierto: string | null
  onChipClick: (chip: HomeAccountChip) => void
  onAgregarCuenta: () => void
  onActualizarSaldo: (chip: HomeAccountChip) => void
  onEditarCuenta: (chip: HomeAccountChip) => void
  /** El panel de monto del pago in-place se renderiza acá dentro. */
  children?: React.ReactNode
}) {
  // Los tres estados de la tira.
  const etiqueta = !modoPago
    ? 'disponible'
    : cuentaElegida
      ? `origen: ${cuentaElegida.account.name}`
      : 'elige la cuenta de origen'

  const etiquetaColor = modoPago ? TEXTO.verdeOscuro : TEXTO.tenue
  const borde = modoPago ? 'rgba(58,158,106,0.55)' : 'rgba(255,255,255,0.10)'

  const detalle = chipAbierto ? cuentas.find(c => c.account.id === chipAbierto) ?? null : null

  return (
    <div style={{ position: 'sticky', top: 0, zIndex: 10, padding: '12px 0 0' }}>
      <div style={{
        margin: '0 12px', borderRadius: '18px', padding: '12px 0',
        background: 'rgba(13,24,16,0.82)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        border: `1px solid ${borde}`,
        boxShadow: '0 10px 30px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.06)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '0 14px 10px' }}>
          <div style={{ ...labelMicro, color: etiquetaColor, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {etiqueta}
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '19px', fontWeight: 500, color: TEXTO.primario, flex: '0 0 auto' }}>
            {money(total)}
          </div>
        </div>

        <div style={{
          display: 'flex', gap: '8px', overflowX: 'auto',
          scrollbarWidth: 'none', padding: '0 14px 2px',
        }}>
          {cuentas.map(chip => (
            <AccountChip
              key={chip.account.id}
              chip={chip}
              seleccionable={modoPago}
              seleccionado={cuentaElegida?.account.id === chip.account.id}
              abierto={chipAbierto === chip.account.id}
              onClick={() => onChipClick(chip)}
            />
          ))}

          {/* El chip + Cuenta vive acá dentro, así que siempre está visible.
              Por eso las cuentas no necesitan un botón de alta aparte (a diferencia
              de las deudas — ver el encabezado de la sección DEUDAS). */}
          <button
            type="button"
            onClick={onAgregarCuenta}
            style={{
              flex: '0 0 auto', display: 'flex', alignItems: 'center',
              padding: '0 14px', borderRadius: '14px',
              border: '1px dashed rgba(255,255,255,0.16)', background: 'transparent',
              color: TEXTO.medio, fontSize: '11px', whiteSpace: 'nowrap', cursor: 'pointer',
            }}
          >
            + Cuenta
          </button>
        </div>

        {/* Detalle del chip — no se abre durante el modo pago */}
        {!modoPago && detalle && (
          <AccountChipDetail
            chip={detalle}
            onActualizarSaldo={() => onActualizarSaldo(detalle)}
            onEditar={() => onEditarCuenta(detalle)}
          />
        )}

        {children}
      </div>
    </div>
  )
}
