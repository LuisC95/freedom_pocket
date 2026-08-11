'use client'

import { useEffect, useState } from 'react'
import { Camera } from 'lucide-react'
import { nivelDeUrgencia, colorDeEstado } from '@/modules/core/lib/debt-status'
import { getMergeCandidates, type MergeCandidate } from '../actions'
import type { HomeFixedRow } from '../types'
import { TEXTO, money } from './estilos'
import { FixedScanFlow } from './FixedScanFlow'

/**
 * Fila de gasto fijo: renta, seguros, suscripciones.
 *
 * Comparte el motor de urgencia con las deudas, así que un fijo que vence en
 * dos días se ve tan ámbar como una deuda que vence en dos días. Lo que NO
 * comparte es el total: estos no son deuda y no suman al saldo que debés.
 */
export function FixedRow({
  row,
  onRegistrar,
  onRegistrarConMonto,
  onVincular,
  onEditar,
  onEliminar,
  pendiente,
}: {
  row: HomeFixedRow
  onRegistrar: () => void
  onRegistrarConMonto: (monto: number, vinoDeEscaneo: boolean) => void
  onVincular: (transactionId: string) => void
  onEditar: () => void
  onEliminar: () => void
  pendiente: boolean
}) {
  const [expandido, setExpandido] = useState(false)
  const [confirmarBorrado, setConfirmarBorrado] = useState(false)
  const [escaneando, setEscaneando] = useState(false)
  const [candidatas, setCandidatas] = useState<MergeCandidate[] | null>(null)
  const [verCandidatas, setVerCandidatas] = useState(false)

  // Solo se buscan al abrir la fila y solo si sigue pendiente: no tiene sentido
  // pagar la consulta por 13 filas que nadie abrió.
  useEffect(() => {
    if (!expandido || !row.pendiente || candidatas !== null) return
    let vivo = true
    getMergeCandidates(row.template.id).then(c => { if (vivo) setCandidatas(c) })
    return () => { vivo = false }
  }, [expandido, row.pendiente, row.template.id, candidatas])

  const { template: t, daysUntilDue } = row
  // Cubierto este ciclo → verde, igual que una deuda pagada.
  const estado = row.pendiente ? 'neutro' : 'pagado'
  const color = colorDeEstado(estado, daysUntilDue)
  const urgencia = nivelDeUrgencia(estado, daysUntilDue)

  const partes = [`Vence ${t.day_of_month}`]
  if (row.accountName) partes.push(row.accountName)
  if (!row.pendiente) partes.push('registrado este mes')

  return (
    <div style={{
      borderRadius: '14px', background: color.bg,
      border: `1px solid ${color.border}`, overflow: 'hidden',
    }}>
      <div onClick={() => setExpandido(v => !v)} style={{ padding: '12px 13px', cursor: 'pointer' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <div style={{ width: '7px', height: '7px', borderRadius: '50%', background: color.dot, flex: '0 0 auto' }} />
            <div style={{
              fontSize: '13px', fontWeight: 600,
              color: row.pendiente ? TEXTO.pleno : TEXTO.apagado,
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }}>
              {t.name}
            </div>
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '15px', color: color.text, flex: '0 0 auto' }}>
            {money(t.amount)}
          </div>
        </div>
        <div style={{
          fontSize: '11px', marginTop: '6px',
          color: urgencia === 'alta' || urgencia === 'media' ? color.text : TEXTO.fondo,
        }}>
          {partes.join(' · ')}
        </div>
      </div>

      {expandido && (
        <div style={{ padding: '2px 13px 13px' }}>
          <div style={{ height: '1px', background: 'rgba(255,255,255,0.08)', marginBottom: '11px' }} />
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={onRegistrar}
              disabled={!row.pendiente || pendiente}
              style={row.pendiente ? btnPrimario : btnApagado}
            >
              {row.pendiente ? `Registrar ${money(t.amount)}` : 'Registrado este mes'}
            </button>
            {row.pendiente && (
              <button type="button" onClick={() => setEscaneando(v => !v)} style={btnSecundario}>
                <Camera size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                Con factura
              </button>
            )}
            <button type="button" onClick={onEditar} style={btnSecundario}>Editar</button>
          </div>

          {escaneando && row.pendiente && (
            <FixedScanFlow
              row={row}
              pendiente={pendiente}
              onCancelar={() => setEscaneando(false)}
              onConfirmar={(monto, vinoDeEscaneo) => { setEscaneando(false); onRegistrarConMonto(monto, vinoDeEscaneo) }}
            />
          )}

          {/* Merge: una transacción que YA existe puede ser este pago.
              Vincularla no mueve plata — ese gasto ya descontó de la cuenta. */}
          {row.pendiente && candidatas != null && candidatas.length > 0 && (
            <div style={{ marginTop: '10px' }}>
              <button
                type="button"
                onClick={() => setVerCandidatas(v => !v)}
                style={{ ...btnSecundario, border: 'none', padding: '4px 0', color: TEXTO.medio }}
              >
                ¿Ya lo pagaste? · {candidatas.length} {candidatas.length === 1 ? 'gasto podría ser este' : 'gastos podrían ser este'}
              </button>

              {verCandidatas && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
                  {candidatas.map(c => (
                    <button
                      key={c.id}
                      type="button"
                      disabled={pendiente}
                      onClick={() => onVincular(c.id)}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px',
                        padding: '8px 10px', borderRadius: '10px', textAlign: 'left',
                        background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.10)',
                        cursor: pendiente ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', color: TEXTO.pleno }}>
                          {money(c.amount)}
                        </div>
                        <div style={{ fontSize: '10px', color: TEXTO.tenue, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {c.transaction_date} · {c.motivo}
                        </div>
                      </div>
                      <span style={{ fontSize: '11px', color: TEXTO.verdeOscuro, flex: '0 0 auto' }}>Vincular</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div style={{ marginTop: '8px' }}>
            {confirmarBorrado ? (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '11px', color: TEXTO.medio }}>¿Eliminar este fijo?</span>
                <button type="button" onClick={onEliminar} style={{ ...btnSecundario, color: TEXTO.rojo, borderColor: 'rgba(232,68,52,0.35)' }}>
                  Sí, eliminar
                </button>
                <button type="button" onClick={() => setConfirmarBorrado(false)} style={btnSecundario}>Cancelar</button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmarBorrado(true)}
                style={{ ...btnSecundario, border: 'none', padding: '6px 0', color: TEXTO.tenue }}
              >
                Eliminar
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const btnPrimario: React.CSSProperties = {
  padding: '8px 13px', borderRadius: '9px', border: '1px solid rgba(58,158,106,0.40)',
  background: 'rgba(46,125,82,0.22)', fontSize: '11px', fontWeight: 600,
  color: '#4DC98A', cursor: 'pointer',
}

const btnSecundario: React.CSSProperties = {
  padding: '8px 13px', borderRadius: '9px', border: '1px solid rgba(255,255,255,0.10)',
  background: 'transparent', fontSize: '11px', color: 'rgba(238,245,240,0.55)', cursor: 'pointer',
}

const btnApagado: React.CSSProperties = {
  padding: '8px 13px', borderRadius: '9px', border: '1px solid rgba(46,125,82,0.22)',
  background: 'transparent', fontSize: '11px', color: 'rgba(58,158,106,0.85)', cursor: 'not-allowed',
}
