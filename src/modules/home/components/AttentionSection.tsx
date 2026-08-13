'use client'

import { AlertTriangle } from 'lucide-react'
import type { HomeDebtRow } from '../types'
import {
  TEXTO, badge, btnPrimario, btnSecundario, colorDeEstado, labelMicro, money, textoVencimiento,
} from './estilos'
import { iconoDeuda } from './iconos'

/** Solo se renderiza si atencion.length > 0. Ver HANDOFF_HOME.md § 6.4 */
export function AttentionSection({
  atencion,
  onPay,
  onVerDetalle,
}: {
  atencion: HomeDebtRow[]
  onPay: (row: HomeDebtRow) => void
  onVerDetalle: (row: HomeDebtRow) => void
}) {
  if (atencion.length === 0) return null

  return (
    <div style={{ padding: '20px 16px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '10px' }}>
        <AlertTriangle size={13} style={{ color: TEXTO.ambar }} />
        <div style={{ ...labelMicro, color: TEXTO.ambar }}>necesita tu atención</div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {atencion.map(row => {
          const color = colorDeEstado(row.status, row.daysUntilDue)
          const cuota = row.liability.monthly_payment ?? row.remaining
          const Icono = iconoDeuda(row.liability.liability_type)
          return (
            <div
              key={row.liability.id}
              style={{
                padding: '14px', borderRadius: '18px',
                background: color.bg, border: `1px solid ${color.border}`,
              }}
            >
              {/* Más grande que una fila normal de deuda a propósito: estas son
                  las únicas que piden algo hoy y tienen que ganar la mirada. */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '11px' }}>
                <div style={badge(color.text, color.badgeBg, color.badgeBorder, 44)}>
                  <Icono size={21} />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0, flex: '1 1 auto' }}>
                  <div style={{
                    fontSize: '14px', fontWeight: 600, color: TEXTO.pleno,
                    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                  }}>
                    {row.liability.name}
                  </div>
                  <div style={{ fontSize: '11px', color: color.text }}>
                    {row.autoFallido ? 'sin registrar' : textoVencimiento(row.daysUntilDue)}
                  </div>
                </div>

                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '19px', color: color.text, flex: '0 0 auto' }}>
                  {money(cuota)}
                </div>
              </div>

              {/* Si costOfInaction es null, la tarjeta se muestra igual pero sin esta línea. */}
              {(row.autoFallido || row.costOfInaction) && (
                <div style={{ fontSize: '11px', color: TEXTO.medio, marginTop: '9px', lineHeight: 1.45 }}>
                  {row.autoFallido ? 'El débito automático no se registró.' : row.costOfInaction}
                </div>
              )}

              <div style={{ display: 'flex', gap: '8px', marginTop: '11px' }}>
                <button
                  type="button"
                  onClick={() => (row.autoFallido ? onVerDetalle(row) : onPay(row))}
                  style={{ ...btnPrimario, padding: '8px 16px', borderRadius: '10px' }}
                >
                  {row.autoFallido ? 'Revisar' : 'Pagar'}
                </button>
                <button
                  type="button"
                  onClick={() => onVerDetalle(row)}
                  style={{ ...btnSecundario, padding: '8px 14px', borderRadius: '10px' }}
                >
                  Ver detalle
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
