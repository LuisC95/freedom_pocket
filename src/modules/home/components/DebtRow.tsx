'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { LIABILITY_TYPE_LABELS } from '@/modules/brujula/types'
import type { HomeDebtRow } from '../types'
import { TEXTO, colorDeEstado, labelMicro, money, textoVencimiento } from './estilos'
import { nivelDeUrgencia } from '@/modules/core/lib/debt-status'

/**
 * Monto que se va a registrar al verificar un débito automático.
 * Mismo orden de preferencia que usa markDebtVerified en el servidor, para que
 * el botón no prometa un número distinto del que termina cobrándose.
 */
export function montoAutoDebito(row: HomeDebtRow): number {
  return row.liability.monthly_payment ?? row.liability.minimum_payment ?? row.remaining
}

export interface DebtRowProps {
  row: HomeDebtRow
  precioHora: number | null
  /** 'operativo' (Home) muestra botones de acción; 'analitico' (Brújula) no. */
  modo: 'operativo' | 'analitico'
  expanded: boolean
  onToggle: () => void
  onPay?: () => void
  onVerify?: () => void
  onEdit?: () => void
  onDelete?: () => void
  onActualizarSaldo?: () => void
}

export function DebtRow({
  row, precioHora, modo, expanded, onToggle,
  onPay, onVerify, onEdit, onDelete, onActualizarSaldo,
}: DebtRowProps) {
  const [confirmarBorrado, setConfirmarBorrado] = useState(false)
  const { liability: l, status, daysUntilDue, remaining, creditUsagePct, autoFallido } = row
  const color = colorDeEstado(status, daysUntilDue)
  const urgencia = nivelDeUrgencia(status, daysUntilDue)

  // Subtítulo compacto: se arma con los campos que existan, sin separadores colgando.
  const partes: string[] = []
  if (autoFallido) {
    partes.push('El débito automático no se registró')
  } else if (status === 'auto') {
    partes.push('Automático')
    if (l.due_day) partes.push(`vence ${l.due_day}`)
  } else {
    if (l.due_day) partes.push(`Vence ${l.due_day}`)
    partes.push(l.payment_mode === 'auto' ? 'automático' : 'manual')
  }
  // De qué cuenta sale la plata: solo aplica a las automáticas.
  if (l.payment_mode === 'auto' && row.autoDebitAccountName) {
    partes.push(row.autoDebitAccountName)
  }
  if (l.interest_rate_pct != null) partes.push(`${l.interest_rate_pct}%`)
  if (creditUsagePct != null) partes.push(`${creditUsagePct}% de uso`)
  const subtitulo = partes.join(' · ')

  const detalle: { k: string; v: string; color?: string }[] = [
    { k: 'saldo', v: money(remaining) },
  ]
  if (l.minimum_payment != null) detalle.push({ k: 'pago mínimo', v: money(l.minimum_payment) })
  // vence y corte se distinguen sin ambigüedad: son dos fechas distintas y
  // confundirlas causa cobros sorpresa.
  detalle.push({ k: 'vence', v: l.due_day ? `día ${l.due_day}` : '—', color: color.text })
  detalle.push({ k: 'corte', v: l.statement_day ? `día ${l.statement_day}` : '—' })
  if (l.interest_rate_pct != null) detalle.push({ k: 'tasa', v: `${l.interest_rate_pct}% anual` })
  if (l.late_fee_amount != null) detalle.push({ k: 'cargo por atraso', v: money(l.late_fee_amount) })
  detalle.push({ k: 'modo', v: l.payment_mode === 'auto' ? 'Automático' : 'Manual' })
  if (l.payment_mode === 'auto') {
    detalle.push({ k: 'se debita de', v: row.autoDebitAccountName ?? 'sin cuenta' })
  }

  const utilColor = creditUsagePct != null && creditUsagePct > 30 ? TEXTO.ambar : TEXTO.verdeOscuro

  const nota = l.minimum_payment != null && (status === 'hoy' || status === 'pronto')
    ? `El mínimo evita el cargo, pero deja los ${money(remaining)} generando intereses.`
    : null

  // El botón principal cambia según el estado.
  const botonPrincipal =
    status === 'pagado' ? { label: 'Pagado este ciclo', accion: null as null | (() => void), apagado: true }
    : autoFallido ? { label: 'Revisar', accion: onToggle, apagado: false }
    // Un toque que mueve plata real no puede ser opaco sobre cuánta.
    : status === 'auto' ? { label: `Verificar ${money(montoAutoDebito(row))}`, accion: onVerify ?? null, apagado: false }
    : { label: `Pagar ${money(l.monthly_payment ?? remaining)}`, accion: onPay ?? null, apagado: false }

  return (
    <div style={{
      borderRadius: '14px', background: color.bg,
      border: `1px solid ${color.border}`, overflow: 'hidden',
    }}>
      {/* Fila colapsada */}
      <div onClick={onToggle} style={{ padding: '12px 13px', cursor: 'pointer' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <div style={{ width: '7px', height: '7px', borderRadius: '50%', background: color.dot, flex: '0 0 auto' }} />
            <div style={{
              fontSize: '13px', fontWeight: 600,
              // Una deuda pagada deja de pedir algo: su nombre se apaga.
              color: status === 'pagado' ? TEXTO.apagado : TEXTO.pleno,
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }}>
              {l.name}{l.last_four ? ` ·${l.last_four}` : ''}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '9px', flex: '0 0 auto' }}>
            {l.registered_by_name && (
              <div style={{ fontSize: '10px', color: TEXTO.tenue }}>{l.registered_by_name}</div>
            )}
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '15px', color: color.text }}>
              {money(remaining)}
            </div>
            <ChevronDown
              size={14}
              color={TEXTO.tenue}
              style={{ transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s' }}
            />
          </div>
        </div>
        {/* El subtítulo toma el color del estado solo cuando hay urgencia. Sin
            esto la fila entera se lee gris y el vencimiento pasa desapercibido. */}
        <div style={{
          fontSize: '11px',
          color: urgencia === 'alta' || urgencia === 'media' ? color.text : TEXTO.fondo,
          marginTop: '6px',
        }}>
          {subtitulo}
        </div>
      </div>

      {/* Fila expandida */}
      {expanded && (
        <div style={{ padding: '2px 13px 13px' }}>
          <div style={{ height: '1px', background: 'rgba(255,255,255,0.08)', marginBottom: '11px' }} />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '11px 10px' }}>
            {detalle.map(r => (
              <div key={r.k} style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
                <div style={labelMicro}>{r.k}</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: r.color ?? TEXTO.detalle }}>{r.v}</div>
              </div>
            ))}
          </div>

          {/* Utilización de crédito: arriba de 30% afecta el score aunque pagues a tiempo. */}
          {creditUsagePct != null && (
            <div style={{ marginTop: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px' }}>
                <div style={{ fontSize: '10px', color: TEXTO.medio }}>Uso del crédito</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: utilColor }}>
                  {creditUsagePct}% · {money(remaining)} de {money(l.credit_limit ?? 0)}
                </div>
              </div>
              <div style={{ height: '4px', borderRadius: '2px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(100, creditUsagePct)}%`, height: '100%', background: utilColor }} />
              </div>
            </div>
          )}

          {row.hoursOfLife != null && precioHora && (
            <div style={{ marginTop: '10px', fontFamily: 'var(--font-mono)', fontSize: '11px', color: TEXTO.tenue }}>
              {row.hoursOfLife.toLocaleString('en-US')} h de vida
            </div>
          )}

          {nota && (
            <div style={{ marginTop: '11px', fontSize: '11px', color: TEXTO.medio, lineHeight: 1.45 }}>
              {nota}
            </div>
          )}

          {/* Modo analítico (Brújula): sin botones. */}
          {modo === 'operativo' && (
            <>
              {/* autoFallido: dos desenlaces explícitos, sin que el usuario deduzca cuál le toca. */}
              {autoFallido ? (
                <div style={{ marginTop: '12px' }}>
                  <div style={{ fontSize: '12px', color: TEXTO.primario, marginBottom: '8px' }}>¿Salió el débito?</div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" onClick={onVerify} style={btnPrimario}>Sí, ya salió</button>
                    <button type="button" onClick={onPay} style={btnSecundario}>No, pagar ahora</button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={botonPrincipal.accion ?? undefined}
                    disabled={botonPrincipal.apagado}
                    style={botonPrincipal.apagado ? btnApagado : btnPrimario}
                  >
                    {botonPrincipal.label}
                  </button>
                  <button type="button" onClick={onActualizarSaldo} style={btnSecundario}>Actualizar saldo</button>
                  <button type="button" onClick={onEdit} style={btnSecundario}>Editar</button>
                </div>
              )}

              {/* Eliminar con confirmación en línea, no confirm() del navegador.
                  Es obligatorio acá: la Fase 8 le quita el borrado a Brújula. */}
              <div style={{ marginTop: '8px' }}>
                {confirmarBorrado ? (
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', color: TEXTO.medio }}>¿Eliminar esta deuda?</span>
                    <button type="button" onClick={onDelete} style={{ ...btnSecundario, color: TEXTO.rojo, borderColor: 'rgba(232,68,52,0.35)' }}>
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
            </>
          )}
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
  background: 'transparent', fontSize: '11px', color: 'rgba(58,158,106,0.75)', cursor: 'not-allowed',
}

/** Reexport para que Brújula arme filas en modo analítico sin importar el tipo completo. */
export { textoVencimiento, LIABILITY_TYPE_LABELS }
