'use client'

import { useState } from 'react'
import type { HomeAccountChip, HomeDebtRow } from '../types'
import { TEXTO, money } from './estilos'
import { minimoDelCiclo } from '@/modules/core/lib/debt-status'

export interface EstadoPago {
  deuda: HomeDebtRow
  cuenta: HomeAccountChip | null
  monto: number | null
}

/**
 * Panel de monto del pago in-place. Aparece pegado dentro de la tira Disponible,
 * sin modal a pantalla completa. Ver HANDOFF_HOME.md § 6.6
 */
export function InlinePayFlow({
  estado,
  pendiente,
  onElegirMonto,
  onCancelar,
  onConfirmar,
}: {
  estado: EstadoPago
  pendiente: boolean
  onElegirMonto: (monto: number | null) => void
  onCancelar: () => void
  onConfirmar: () => void
}) {
  const [montoLibre, setMontoLibre] = useState('')
  const [abrirLibre, setAbrirLibre] = useState(false)

  const { deuda, cuenta, monto } = estado
  const saldoDeuda = deuda.remaining
  const totalSugerido = deuda.liability.monthly_payment ?? saldoDeuda
  const minimo = minimoDelCiclo(deuda.liability)

  // Validaciones: el monto no puede superar la deuda ni el saldo de la cuenta.
  let error: string | null = null
  if (monto != null) {
    if (monto > saldoDeuda) {
      error = `El monto supera la deuda. Quedan ${money(saldoDeuda)}.`
    } else if (cuenta && monto > cuenta.account.current_value) {
      error = `${cuenta.account.name} tiene ${money(cuenta.account.current_value)}. Elige otra cuenta o baja el monto.`
    }
  }

  const puedeConfirmar = Boolean(cuenta) && monto != null && monto > 0 && !error && !pendiente

  // El mínimo ahora existe siempre: si no está cargado se estima. Antes esta
  // opción desaparecía y quedaba "Otro monto", así que no había forma de pagar
  // el mínimo de una tarjeta sin cargarlo a mano primero.
  const opciones: { label: string; valor: number | null; libre?: boolean }[] = [
    { label: 'Pago total', valor: Math.min(totalSugerido, saldoDeuda) },
    { label: 'Pago mínimo', valor: Math.min(minimo.monto, saldoDeuda) },
    { label: 'Otro monto', valor: null, libre: true },
  ]

  return (
    <div style={{
      margin: '11px 14px 0', padding: '12px', borderRadius: '14px',
      background: 'rgba(46,125,82,0.16)', border: '1px solid rgba(58,158,106,0.40)',
    }}>
      <div style={{ fontSize: '12px', color: TEXTO.primario, marginBottom: '10px' }}>
        {cuenta
          ? `Pagas ${deuda.liability.name} desde ${cuenta.account.name}`
          : `Pagas ${deuda.liability.name} — elige la cuenta de origen arriba`}
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '11px' }}>
        {opciones.map(o => {
          const activo = o.libre ? abrirLibre : monto != null && o.valor != null && monto === o.valor
          return (
            <button
              key={o.label}
              type="button"
              onClick={() => {
                if (o.libre) {
                  setAbrirLibre(true)
                  onElegirMonto(null)
                } else {
                  setAbrirLibre(false)
                  onElegirMonto(o.valor)
                }
              }}
              style={{
                flex: 1, minWidth: 0, padding: '9px 10px', borderRadius: '10px',
                background: activo ? 'rgba(58,158,106,0.30)' : 'rgba(255,255,255,0.05)',
                border: `1px solid ${activo ? '#4DC98A' : 'rgba(255,255,255,0.10)'}`,
                cursor: 'pointer', textAlign: 'left',
              }}
            >
              <div style={{ fontSize: '10px', color: TEXTO.medio }}>{o.label}</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '14px', color: TEXTO.primario }}>
                {o.valor != null ? money(o.valor) : '—'}
              </div>
            </button>
          )
        })}
      </div>

      {/* Si el mínimo es derivado hay que decirlo: el real lo fija el emisor y
          puede incluir intereses y cargos del mes. */}
      {minimo.estimado && (
        <div style={{ fontSize: '10px', color: TEXTO.tenue, marginTop: '-4px', marginBottom: '10px', lineHeight: 1.4 }}>
          El mínimo es estimado. Cargá el de tu estado de cuenta para que sea exacto.
        </div>
      )}

      {abrirLibre && (
        <input
          type="number"
          inputMode="decimal"
          value={montoLibre}
          autoFocus
          placeholder="Monto"
          onChange={e => {
            setMontoLibre(e.target.value)
            const n = Number(e.target.value)
            onElegirMonto(Number.isFinite(n) && n > 0 ? n : null)
          }}
          style={{
            width: '100%', marginBottom: '11px', padding: '9px 10px', borderRadius: '10px',
            background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.10)',
            color: TEXTO.primario, fontFamily: 'var(--font-mono)', fontSize: '14px',
          }}
        />
      )}

      {error && (
        <div style={{ fontSize: '11px', color: TEXTO.rojo, marginBottom: '10px', lineHeight: 1.45 }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          type="button"
          onClick={onCancelar}
          style={{
            flex: '0 0 auto', padding: '10px 14px', borderRadius: '10px',
            border: '1px solid rgba(255,255,255,0.10)', background: 'transparent',
            fontSize: '12px', color: TEXTO.medio, cursor: 'pointer',
          }}
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onConfirmar}
          disabled={!puedeConfirmar}
          style={{
            flex: 1, padding: '10px 14px', borderRadius: '10px', border: 'none',
            background: puedeConfirmar ? 'linear-gradient(180deg,#3A9E6A,#2E7D52)' : 'rgba(255,255,255,0.06)',
            fontSize: '12px', fontWeight: 600,
            color: puedeConfirmar ? '#EEF5F0' : TEXTO.tenue,
            cursor: puedeConfirmar ? 'pointer' : 'not-allowed',
          }}
        >
          {pendiente ? 'Pagando…' : 'Confirmar pago'}
        </button>
      </div>
    </div>
  )
}
