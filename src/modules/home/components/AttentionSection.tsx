'use client'

import { AlertTriangle } from 'lucide-react'
import type { HomeDebtRow } from '../types'
import { TEXTO, colorDeEstado, labelMicro, money, textoVencimiento } from './estilos'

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
    <div style={{ padding: '18px 16px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '9px' }}>
        <AlertTriangle size={13} color={TEXTO.ambar} />
        <div style={{ ...labelMicro, color: TEXTO.ambar }}>necesita tu atención</div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {atencion.map(row => {
          const color = colorDeEstado(row.status, row.daysUntilDue)
          const cuota = row.liability.monthly_payment ?? row.remaining
          return (
            <div
              key={row.liability.id}
              style={{
                padding: '13px 14px', borderRadius: '14px',
                background: color.bg, border: `1px solid ${color.border}`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                  <div style={{ width: '7px', height: '7px', borderRadius: '50%', background: color.dot, flex: '0 0 auto' }} />
                  <div style={{
                    fontSize: '13px', fontWeight: 600, color: TEXTO.pleno,
                    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                  }}>
                    {row.liability.name}
                  </div>
                  <div style={{ fontSize: '11px', color: color.text, flex: '0 0 auto' }}>
                    {row.autoFallido ? 'sin registrar' : textoVencimiento(row.daysUntilDue)}
                  </div>
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '15px', color: color.text, flex: '0 0 auto' }}>
                  {money(cuota)}
                </div>
              </div>

              {/* Si costOfInaction es null, la tarjeta se muestra igual pero sin esta línea. */}
              {(row.autoFallido || row.costOfInaction) && (
                <div style={{ fontSize: '11px', color: TEXTO.medio, marginTop: '7px', lineHeight: 1.45 }}>
                  {row.autoFallido ? 'El débito automático no se registró.' : row.costOfInaction}
                </div>
              )}

              <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => (row.autoFallido ? onVerDetalle(row) : onPay(row))}
                  style={{
                    padding: '7px 14px', borderRadius: '9px',
                    border: '1px solid rgba(58,158,106,0.40)', background: 'rgba(46,125,82,0.22)',
                    fontSize: '11px', fontWeight: 600, color: TEXTO.verde, cursor: 'pointer',
                  }}
                >
                  {row.autoFallido ? 'Revisar' : 'Pagar'}
                </button>
                <button
                  type="button"
                  onClick={() => onVerDetalle(row)}
                  style={{
                    padding: '7px 12px', borderRadius: '9px',
                    border: '1px solid rgba(255,255,255,0.10)', background: 'transparent',
                    fontSize: '11px', color: TEXTO.medio, cursor: 'pointer',
                  }}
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
