'use client'

import { useState } from 'react'
import { nivelDeUrgencia, colorDeEstado } from '@/modules/core/lib/debt-status'
import type { HomeFixedRow } from '../types'
import { TEXTO, money } from './estilos'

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
  onEditar,
  onEliminar,
  pendiente,
}: {
  row: HomeFixedRow
  onRegistrar: () => void
  onEditar: () => void
  onEliminar: () => void
  pendiente: boolean
}) {
  const [expandido, setExpandido] = useState(false)
  const [confirmarBorrado, setConfirmarBorrado] = useState(false)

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
            <button type="button" onClick={onEditar} style={btnSecundario}>Editar</button>
          </div>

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
