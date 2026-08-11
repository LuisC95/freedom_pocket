'use client'

import type { HomeAccountChip } from '../types'
import { TEXTO, btnSecundario, labelMicro, money, moneyCorto } from './estilos'
import { iconoCuenta } from './iconos'

const KIND_LABEL: Record<string, string> = {
  bank: 'Cuenta bancaria',
  cash: 'Efectivo',
}

export function AccountChip({
  chip,
  seleccionable,
  seleccionado,
  abierto,
  onClick,
}: {
  chip: HomeAccountChip
  seleccionable: boolean
  seleccionado: boolean
  abierto: boolean
  onClick: () => void
}) {
  // Tres estados visuales distintos: elegible para pago, abierto en detalle, y normal.
  const { fondo, borde } = seleccionable
    ? seleccionado
      ? { fondo: 'rgba(46,125,82,0.30)', borde: '#4DC98A' }
      : { fondo: 'rgba(46,125,82,0.12)', borde: 'rgba(58,158,106,0.45)' }
    : abierto
      ? { fondo: 'rgba(255,255,255,0.10)', borde: 'rgba(255,255,255,0.22)' }
      : { fondo: 'rgba(255,255,255,0.055)', borde: 'rgba(255,255,255,0.10)' }

  const Icono = iconoCuenta(chip.account.liquidity_kind)

  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        flex: '0 0 auto',
        display: 'flex', alignItems: 'center', gap: '9px',
        padding: '8px 12px', borderRadius: '14px',
        background: fondo,
        border: `1px solid ${borde}`,
        cursor: 'pointer', textAlign: 'left',
        transition: 'background 0.15s, border-color 0.15s',
      }}
    >
      {/* Banco o efectivo de un vistazo: en modo pago hay que elegir de dónde
          sale la plata y el nombre solo no siempre lo dice. */}
      <div style={{
        width: '32px', height: '32px', borderRadius: '10px', flex: '0 0 auto',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: TEXTO.verde, background: 'rgba(46,125,82,0.18)',
      }}>
        <Icono size={17} />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
        <div style={{ fontSize: '10px', color: TEXTO.medio, whiteSpace: 'nowrap' }}>
          {chip.account.name}
        </div>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '14px', color: TEXTO.pleno, whiteSpace: 'nowrap' }}>
          {moneyCorto(chip.account.current_value)}
        </div>
      </div>
    </button>
  )
}

/** Panel de detalle que se abre debajo de la tira al tocar un chip. */
export function AccountChipDetail({
  chip,
  onActualizarSaldo,
  onEditar,
}: {
  chip: HomeAccountChip
  onActualizarSaldo: () => void
  onEditar: () => void
}) {
  const filas: { k: string; v: string }[] = [
    { k: 'institución', v: chip.account.institution || '—' },
    { k: 'titular', v: chip.holderName || '—' },
    { k: 'tipo', v: KIND_LABEL[chip.account.liquidity_kind] ?? '—' },
    { k: 'moneda', v: chip.account.currency || 'USD' },
    { k: 'actualiza', v: chip.syncMode === 'auto' ? 'Automático' : 'Manual' },
    { k: 'compartida', v: chip.isShared ? 'Sí' : 'No' },
  ]

  return (
    <div style={{
      margin: '11px 14px 0', padding: '11px 12px', borderRadius: '14px',
      background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.09)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '9px', gap: '10px' }}>
        <div style={{ fontSize: '13px', fontWeight: 600, color: TEXTO.primario }}>{chip.account.name}</div>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '15px', color: TEXTO.primario, flex: '0 0 auto' }}>
          {money(chip.account.current_value)}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 12px' }}>
        {filas.map(r => (
          <div key={r.k} style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
            <div style={labelMicro}>{r.k}</div>
            <div style={{ fontSize: '11px', color: TEXTO.suave, overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.v}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
        <button type="button" onClick={onActualizarSaldo} style={btnSecundario}>Actualizar saldo</button>
        <button type="button" onClick={onEditar} style={btnSecundario}>Editar</button>
      </div>
    </div>
  )
}
