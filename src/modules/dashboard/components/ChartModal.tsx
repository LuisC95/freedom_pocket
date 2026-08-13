'use client'

import { useState, useEffect, useTransition } from 'react'
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { getMonthlyHistory } from '../actions'
import { useTokenColors } from '@/hooks/use-token-colors'
import type { MonthlySnapshot } from '../types'

// Recharts escribe estos colores como ATRIBUTOS de presentación (y los usa para
// la leyenda), así que tienen que llegar resueltos: `var()` no se sustituye en
// un atributo SVG. Ver src/hooks/use-token-colors.ts
const CHART_TOKENS = {
  income: '--fc-accent-strong',
  cash:   '--fc-danger',
  credit: '--fc-warn',
  axis:   '--fc-text-2',
} as const

/** Valores del tema oscuro. Solo se ven en el primer frame, antes de leer los
 *  tokens reales; el efecto los reemplaza de inmediato. */
const FALLBACK_CHART = {
  income: '#5DCAA5',
  cash:   '#F0776A',
  credit: '#E0B44E',
  axis:   '#A7B4BA',
}


function fmt(n: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.abs(n))
}

const FRAMES = [3, 6, 12] as const
type Frame = typeof FRAMES[number]

export function ChartModal({ onClose }: { onClose: () => void }) {
  const chart = useTokenColors(CHART_TOKENS) ?? FALLBACK_CHART
  const [frame, setFrame] = useState<Frame>(6)
  const [data, setData] = useState<MonthlySnapshot[]>([])
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    startTransition(async () => {
      const result = await getMonthlyHistory(frame)
      setData(result)
    })
  }, [frame])

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 51,
      backgroundColor: 'var(--fc-bg)',
      display: 'flex',
      flexDirection: 'column',
      padding: '24px 20px 32px',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '28px' }}>
        <span style={{
          fontFamily: 'var(--font-mono)',
          fontSize: '11px',
          textTransform: 'uppercase',
          letterSpacing: '0.1em',
          color: 'var(--fc-text-2)',
        }}>
          Historial
        </span>
        <button
          onClick={onClose}
          style={{
            color: 'var(--fc-text-2)',
            background: 'none',
            border: 'none',
            fontSize: '20px',
            cursor: 'pointer',
            lineHeight: 1,
            padding: '4px',
          }}
        >
          ✕
        </button>
      </div>

      {/* Frame selector */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '36px' }}>
        {FRAMES.map(f => (
          <button
            key={f}
            onClick={() => setFrame(f)}
            style={{
              padding: '6px 18px',
              borderRadius: '20px',
              border: 'none',
              cursor: 'pointer',
              fontFamily: 'var(--font-mono)',
              fontSize: '11px',
              backgroundColor: frame === f ? 'var(--fc-accent)' : 'var(--fc-accent-soft)',
              color: frame === f ? 'var(--fc-accent-ink)' : 'var(--fc-text-2)',
              transition: 'background-color 0.15s, color 0.15s',
            }}
          >
            {f}M
          </button>
        ))}
      </div>

      {/* Leyenda */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 16px', marginBottom: '16px' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--fc-text-2)' }}>
          <span style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: 'var(--fc-accent)', display: 'inline-block' }} />
          Ingresos
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--fc-text-2)' }}>
          <span style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: 'var(--fc-danger)', display: 'inline-block' }} />
          Gasto cash
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--fc-text-2)' }}>
          <span style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: 'var(--fc-warn)', display: 'inline-block' }} />
          Gasto tarjeta
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--fc-text-2)' }}>
          <span style={{ width: 20, height: 1, backgroundColor: 'var(--fc-surface-2)', display: 'inline-block', borderTop: '1px dashed var(--fc-line)' }} />
          Neto
        </span>
      </div>

      {/* Gráfico */}
      <div style={{ flex: 1, opacity: isPending ? 0.4 : 1, transition: 'opacity 0.2s' }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 8, right: 8, left: 8, bottom: 8 }}
            barGap={1}
            barCategoryGap="35%"
          >
            <XAxis
              dataKey="month_label"
              tick={{ fontFamily: 'var(--font-mono)', fontSize: 10, fill: chart.axis }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--fc-surface)',
                border: '0.5px solid var(--fc-accent)',
                borderRadius: '8px',
                fontFamily: 'var(--font-mono)',
                fontSize: '11px',
              }}
              labelStyle={{ color: 'var(--fc-text-2)' }}
              itemStyle={{ color: 'var(--fc-text)' }}
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              formatter={(value: any) => [fmt(Number(value)), '']}
            />
            <Bar dataKey="total_income" fill={chart.income} radius={[2, 2, 0, 0]} name="Ingresos" />
            <Bar dataKey="total_cash_expense" stackId="expense" fill={chart.cash} radius={[0, 0, 2, 2]} name="Gasto cash" />
            <Bar dataKey="total_credit_expense" stackId="expense" fill={chart.credit} radius={[2, 2, 0, 0]} name="Gasto tarjeta" />
            <Line
              type="monotone"
              dataKey="net"
              stroke={chart.axis}
              strokeWidth={1.5}
              strokeDasharray="4 3"
              dot={{ fill: chart.axis, r: 3 }}
              name="Neto"
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
