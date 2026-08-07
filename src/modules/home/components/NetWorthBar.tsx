'use client'

import { TEXTO, labelMicro, money } from './estilos'

/**
 * Patrimonio neto acumulado + ratio de deuda. Primer elemento de la Home.
 *
 * Los umbrales y los colores son los MISMOS que DebtMeter de Brújula
 * (BrujulaClient.tsx) a propósito: las dos pantallas no pueden contradecirse
 * sobre si tu deuda está sana o no.
 *
 * Scrollea — la única tira sticky es Disponible.
 */
export function NetWorthBar({
  patrimonioNeto,
  debtRatio,
}: {
  patrimonioNeto: number
  debtRatio: number
}) {
  const pct = Math.max(0, Math.min(100, debtRatio * 100))
  const etiqueta = pct < 30 ? 'saludable' : pct < 60 ? 'moderado' : 'alto'
  const colorRatio = pct < 30 ? TEXTO.verdeOscuro : pct < 60 ? TEXTO.ambar : '#E84434'

  return (
    // El marcador sobresale 2.5px del track (11px vs 6px): el padding inferior
    // le deja aire para que no lo recorte la tarjeta siguiente.
    <div style={{ padding: '10px 16px 8px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '10px' }}>
        <div style={labelMicro}>patrimonio neto</div>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: colorRatio, flex: '0 0 auto' }}>
          {etiqueta} · {Math.round(pct)}%
        </div>
      </div>

      <div style={{
        fontFamily: 'var(--font-mono)', fontSize: '26px', fontWeight: 700,
        lineHeight: 1.1, marginTop: '3px',
        color: patrimonioNeto >= 0 ? TEXTO.verde : TEXTO.rojo,
      }}>
        {money(patrimonioNeto)}
      </div>

      {/* Mismo track con gradiente y marcador que DebtMeter en Brújula:
          las dos pantallas muestran el mismo número, tienen que verse igual. */}
      <div className="meter-track" style={{ marginTop: '10px' }}>
        <div className="meter-marker" style={{ left: `${pct}%` }} />
      </div>
    </div>
  )
}
