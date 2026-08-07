'use client'

import type { HomeAccountChip } from '../types'
import { TEXTO, labelMicro, money, moneyCorto } from './estilos'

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

  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        flex: '0 0 auto',
        display: 'flex', flexDirection: 'column', gap: '2px',
        padding: '8px 12px', borderRadius: '12px',
        background: fondo,
        border: `1px solid ${borde}`,
        cursor: 'pointer', textAlign: 'left',
        transition: 'background 0.15s, border-color 0.15s',
      }}
    >
      <div style={{ fontSize: '11px', fontWeight: 500, color: TEXTO.pleno, whiteSpace: 'nowrap' }}>
        {chip.account.name}
      </div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', color: TEXTO.pleno, whiteSpace: 'nowrap' }}>
        {moneyCorto(chip.account.current_value)}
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
      margin: '11px 14px 0', padding: '11px 12px', borderRadius: '12px',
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
        <button type="button" onClick={onActualizarSaldo} style={botonSecundario}>Actualizar saldo</button>
        <button type="button" onClick={onEditar} style={botonSecundario}>Editar</button>
      </div>
    </div>
  )
}

const botonSecundario: React.CSSProperties = {
  padding: '8px 13px', borderRadius: '9px',
  border: '1px solid rgba(255,255,255,0.10)', background: 'transparent',
  fontSize: '11px', color: TEXTO.medio, cursor: 'pointer',
}
