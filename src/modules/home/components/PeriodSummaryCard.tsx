'use client'

import { Camera } from 'lucide-react'
import type { HomeData } from '../types'
import { TEXTO, labelMicro, money } from './estilos'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

export function PeriodSummaryCard({ data }: { data: HomeData }) {
  const hoy = new Date()
  const fecha = `${DIAS[hoy.getDay()]} ${hoy.getDate()} · ${MESES[hoy.getMonth()]}`

  const neto = data.neto_periodo
  const netoColor = neto > 0 ? TEXTO.verde : neto < 0 ? TEXTO.rojo : TEXTO.medio

  // Ancho de la barra: gastos ÷ ingresos, topeado a 100%.
  const ratio = data.ingresos_periodo > 0
    ? Math.min(100, (data.gastos_periodo / data.ingresos_periodo) * 100)
    : 0

  const retienePct = Math.round(data.retention_rate * 100)
  const gastosEnHoras = data.precio_real_hora && data.precio_real_hora > 0
    ? Math.round(data.gastos_periodo / data.precio_real_hora)
    : null

  const sinMovimientos = data.ingresos_periodo === 0 && data.gastos_periodo === 0

  return (
    <>
      {/* Header: Hoy + fecha, y el chip de cobertura de facturas */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 16px 12px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <div style={{ fontSize: '22px', fontWeight: 700, color: TEXTO.primario, letterSpacing: '-0.01em' }}>Hoy</div>
          <div style={{ ...labelMicro, fontSize: '10px' }}>{fecha}</div>
        </div>

        {/* Si receipt_coverage_pct es null, el chip no se muestra. */}
        {data.receipt_coverage_pct != null && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: '6px',
            padding: '6px 10px', borderRadius: '8px',
            background: 'rgba(46,125,82,0.14)', border: '1px solid rgba(58,158,106,0.28)',
          }}>
            <Camera size={13} color={TEXTO.verde} />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: TEXTO.verde }}>
              {data.receipt_coverage_pct}%
            </span>
            <span style={{ fontSize: '10px', color: TEXTO.medio }}>con factura</span>
          </div>
        )}
      </div>

      {/* Tarjeta de resumen */}
      <div style={{
        margin: '0 16px 14px', padding: '14px 16px 15px', borderRadius: '16px',
        background: 'linear-gradient(180deg, rgba(255,255,255,0.075), rgba(255,255,255,0.035))',
        border: '1px solid rgba(255,255,255,0.10)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.07)',
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', minWidth: 0 }}>
            <div style={labelMicro}>neto del período</div>
            <div style={{
              fontFamily: 'var(--font-mono)', fontSize: '30px', fontWeight: 600,
              lineHeight: 1, color: netoColor,
            }}>
              {money(neto, neto > 0)}
            </div>
          </div>
          <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', gap: '4px', flex: '0 0 auto' }}>
            <div style={{ fontSize: '11px', color: TEXTO.medio }}>
              ingresos <span style={{ fontFamily: 'var(--font-mono)', color: TEXTO.verde }}>{money(data.ingresos_periodo)}</span>
            </div>
            <div style={{ fontSize: '11px', color: TEXTO.medio }}>
              gastos <span style={{ fontFamily: 'var(--font-mono)', color: TEXTO.rojo }}>{money(data.gastos_periodo)}</span>
            </div>
          </div>
        </div>

        {/* Barra de relación gastos/ingresos */}
        <div style={{
          display: 'flex', height: '6px', borderRadius: '3px', overflow: 'hidden',
          marginTop: '13px', background: 'rgba(232,68,52,0.22)',
        }}>
          <div style={{ width: `${ratio}%`, background: 'linear-gradient(90deg,#2E7D52,#4DC98A)' }} />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', marginTop: '7px' }}>
          <div style={{ fontSize: '10px', color: TEXTO.tenue }}>
            {sinMovimientos ? 'Registra tu primer movimiento del mes' : `Retienes ${retienePct}% de lo que entró`}
          </div>
          {gastosEnHoras != null && (
            <div style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', color: TEXTO.tenue, flex: '0 0 auto' }}>
              {gastosEnHoras.toLocaleString('en-US')} h de vida
            </div>
          )}
        </div>
      </div>
    </>
  )
}
