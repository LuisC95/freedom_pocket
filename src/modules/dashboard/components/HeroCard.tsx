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
import type { DashboardMetrics, DashboardNetWorth, MonthlySnapshot } from '../types'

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


const FRAMES = [3, 6, 12] as const
type Frame = typeof FRAMES[number]

function fmt(n: number, currency = 'USD') {
  const abs = Math.abs(n)
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(abs)
}

function fmtDays(d: number) {
  return `${Math.abs(d).toFixed(1)}d`
}

interface HeroCardProps {
  metrics: DashboardMetrics
  net_worth: DashboardNetWorth
  monthly_history: MonthlySnapshot[]
  periodo_label?: string
  onExpand?: () => void
}

export function HeroCard({ metrics, net_worth, monthly_history, periodo_label, onExpand }: HeroCardProps) {
  // `?? FALLBACK_CHART` cubre el primer render, antes de que el efecto lea los
  // tokens: sin eso Recharts recibiría `undefined` y pintaría en negro.
  const chart = useTokenColors(CHART_TOKENS) ?? FALLBACK_CHART
  const {
    net_period,
    total_income_period,
    total_expense_period,
    retention_rate,
    dias_autonomia,
    gasto_diario,
    price_per_hour,
  } = metrics
  const isPositive = net_period >= 0
  const netColor = isPositive ? 'var(--fc-accent-strong)' : 'var(--fc-danger)'
  const retPct = Math.max(0, Math.min(100, retention_rate))

  const [frame, setFrame] = useState<Frame>(6)
  const [chartData, setChartData] = useState<MonthlySnapshot[]>(monthly_history)
  const [isPending, startTransition] = useTransition()

  const frameTotals = chartData.reduce(
    (acc, month) => ({
      income: acc.income + month.total_income,
      cashExpense: acc.cashExpense + month.total_cash_expense,
      creditExpense: acc.creditExpense + month.total_credit_expense,
    }),
    { income: 0, cashExpense: 0, creditExpense: 0 }
  )
  const frameExpense = frameTotals.cashExpense + frameTotals.creditExpense
  const frameNet = frameTotals.income - frameExpense
  const spendPct = frameTotals.income > 0 ? Math.round((frameExpense / frameTotals.income) * 100) : 0
  const cashSpendPct = frameTotals.income > 0 ? (frameTotals.cashExpense / frameTotals.income) * 100 : 0
  const creditSpendPct = frameTotals.income > 0 ? (frameTotals.creditExpense / frameTotals.income) * 100 : 0
  const netWorthPositive = net_worth.net_worth_usd >= 0
  const balanceBase = net_worth.total_assets_usd + net_worth.total_liabilities_usd
  const assetsBalancePct = balanceBase > 0
    ? Math.round((net_worth.total_assets_usd / balanceBase) * 100)
    : 0
  const liabilitiesBalancePct = balanceBase > 0
    ? 100 - assetsBalancePct
    : 0

  useEffect(() => {
    startTransition(async () => {
      const result = await getMonthlyHistory(frame)
      setChartData(result)
    })
  }, [frame])

  return (
    <div className="glass-hero mb-4 p-4 sm:p-5">
      {/* Período */}
      {periodo_label && (
        <p style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', letterSpacing: '0.09em', color: 'var(--fc-text-2)', textTransform: 'uppercase' }} className="mb-2.5">
          {periodo_label}
        </p>
      )}

      {/* Neto — protagonista */}
      <div className="mb-1 flex flex-col items-start gap-3 min-[430px]:flex-row min-[430px]:items-end min-[430px]:justify-between">
        <div style={{ minWidth: 0 }}>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--fc-accent-strong)' }} className="mb-1">
            retenido este mes
          </p>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 'clamp(30px, 9vw, 38px)', fontWeight: 600, color: netColor, lineHeight: 1, overflowWrap: 'anywhere' }}>
            {isPositive ? '+' : '−'}{fmt(net_period)}
          </p>
        </div>
        {/* Autonomía chip */}
        {dias_autonomia !== null ? (
          <div style={{ backgroundColor: 'var(--fc-warn-soft)', border: '0.5px solid var(--fc-warn)', borderRadius: '5px', padding: '4px 9px' }}>
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--fc-warn)' }}>
              {isPositive ? '+' : '−'}{fmtDays(dias_autonomia)} autonomía
            </p>
          </div>
        ) : price_per_hour === null ? (
          <div style={{ backgroundColor: 'var(--fc-surface-2)', border: '0.5px solid var(--fc-line)', borderRadius: '5px', padding: '4px 9px' }}>
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--fc-text-2)' }}>
              completa M1
            </p>
          </div>
        ) : null}
      </div>

      {/* Fila secundaria */}
      <div style={{ backgroundColor: 'var(--fc-accent-soft)', borderRadius: '8px', padding: '9px 12px' }} className="my-3 grid grid-cols-1 gap-3 min-[430px]:grid-cols-[1fr_auto_1fr] min-[430px]:items-center min-[430px]:gap-0">
        <div className="min-w-0">
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--fc-text-2)' }} className="mb-0.5">
            ingresos
          </p>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 'clamp(17px, 5vw, 19px)', fontWeight: 500, color: 'var(--fc-accent-strong)', overflowWrap: 'anywhere' }}>
            {fmt(total_income_period)}
          </p>
        </div>
        <div className="hidden min-[430px]:block" style={{ width: '0.5px', backgroundColor: 'var(--fc-accent-soft)', height: '36px', margin: '0 8px' }} />
        <div className="min-w-0 min-[430px]:text-right">
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--fc-text-2)' }} className="mb-0.5">
            salidas cash
          </p>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 'clamp(17px, 5vw, 19px)', fontWeight: 500, color: 'var(--fc-danger)', overflowWrap: 'anywhere' }}>
            {fmt(total_expense_period)}
          </p>
        </div>
      </div>

      {/* Medidor ingreso vs gasto completo */}
      <div className="mt-3">
        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--fc-text-2)' }}>
            gasto vs ingreso · {frame}m
          </p>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: frameNet >= 0 ? 'var(--fc-accent-strong)' : 'var(--fc-danger)' }}>
            {spendPct}% gastado · {fmt(frameExpense)}
          </p>
        </div>
        <div style={{ backgroundColor: 'var(--fc-accent-soft)', borderRadius: '4px', height: '7px', overflow: 'hidden', display: 'flex', position: 'relative' }}>
          {/* Fondo: 100% del ingreso */}
          <div style={{ width: '100%', height: '7px', backgroundColor: 'var(--fc-accent)', borderRadius: '4px', transition: 'width 0.4s' }} />
          {/* Gastos superpuestos */}
          <div style={{ position: 'absolute', top: 0, left: 0, height: '7px', width: `${Math.min(cashSpendPct + creditSpendPct, 100)}%`, borderRadius: '4px', overflow: 'hidden', display: 'flex' }}>
            <div style={{ width: `${cashSpendPct > 0 ? (cashSpendPct / Math.min(cashSpendPct + creditSpendPct, 100)) * 100 : 0}%`, height: '7px', backgroundColor: 'var(--fc-danger)', transition: 'width 0.4s' }} />
            <div style={{ width: `${creditSpendPct > 0 ? (creditSpendPct / Math.min(cashSpendPct + creditSpendPct, 100)) * 100 : 0}%`, height: '7px', backgroundColor: 'var(--fc-warn)', transition: 'width 0.4s', borderRadius: creditSpendPct > 0 ? '0 4px 4px 0' : 0 }} />
          </div>
        </div>
        <p style={{ fontFamily: 'var(--font-sans)', fontSize: '10px', color: 'var(--fc-text-2)', marginTop: '5px', lineHeight: 1.4 }}>
          Retenido por liquidez: <span style={{ color: netColor, fontFamily: 'var(--font-mono)' }}>{retPct}% libre</span>.
          {' '}Gasto total {frame}m: <span style={{ color: 'var(--fc-text)', fontFamily: 'var(--font-mono)' }}>{fmt(frameExpense)}</span>,
          {' '}incluye <span style={{ color: 'var(--fc-warn)', fontFamily: 'var(--font-mono)' }}>{fmt(frameTotals.creditExpense)}</span> en tarjeta.
        </p>
      </div>

      {/* Patrimonio actual */}
      <div style={{ backgroundColor: 'var(--fc-accent-soft)', border: '0.5px solid var(--fc-accent)', borderRadius: '8px', padding: '9px 12px', marginTop: '10px' }}>
        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--fc-text-2)' }}>
            activos vs pasivos
          </p>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: netWorthPositive ? 'var(--fc-accent-strong)' : 'var(--fc-danger)' }}>
            {netWorthPositive ? '+' : '−'}{fmt(net_worth.net_worth_usd)}
          </p>
        </div>
        <div style={{ backgroundColor: 'var(--fc-danger-soft)', borderRadius: '4px', height: '6px', overflow: 'hidden', display: 'flex' }}>
          <div style={{ width: `${assetsBalancePct}%`, height: '6px', backgroundColor: 'var(--fc-accent)', transition: 'width 0.4s' }} />
          <div style={{ width: `${liabilitiesBalancePct}%`, height: '6px', backgroundColor: 'var(--fc-danger)', transition: 'width 0.4s' }} />
        </div>
        <div className="flex flex-col gap-1.5 mt-1.5 min-[430px]:flex-row min-[430px]:items-center min-[430px]:justify-between min-[430px]:gap-3">
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: 'var(--fc-accent-strong)', overflowWrap: 'anywhere' }}>
            {fmt(net_worth.total_assets_usd)} activos
          </p>
          <p className="min-[430px]:text-right" style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: 'var(--fc-danger)', overflowWrap: 'anywhere' }}>
            {fmt(net_worth.total_liabilities_usd)} pasivos
          </p>
        </div>
      </div>

      {/* Explicación autonomía económica */}
      {gasto_diario !== null && (
        <div style={{ backgroundColor: 'var(--fc-warn-soft)', border: '0.5px solid var(--fc-warn)', borderRadius: '8px', padding: '10px 12px', marginTop: '12px' }}>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--fc-warn)', marginBottom: '6px' }}>
            autonomía económica
          </p>
          <p style={{ fontFamily: 'var(--font-sans)', fontSize: '11px', color: 'var(--fc-text-2)', lineHeight: 1.5, marginBottom: '6px' }}>
            Tu ritmo de gasto actual es{' '}
            <span style={{ color: 'var(--fc-text)', fontFamily: 'var(--font-mono)' }}>{fmt(gasto_diario)}/día</span>.
            Cada gasto se traduce en días que dejas de ser libre.
          </p>
          {dias_autonomia !== null && (
            <p style={{ fontFamily: 'var(--font-sans)', fontSize: '11px', color: 'var(--fc-text-2)', lineHeight: 1.5 }}>
              {net_period >= 0
                ? <>Con lo que retuviste puedes vivir{' '}<span style={{ color: 'var(--fc-accent-strong)', fontFamily: 'var(--font-mono)' }}>{fmtDays(dias_autonomia)}</span>{' '}sin trabajar.</>
                : <>Estás en déficit de{' '}<span style={{ color: 'var(--fc-danger)', fontFamily: 'var(--font-mono)' }}>{fmtDays(dias_autonomia)}</span>{' '}— gastaste más de lo que ingresó.</>
              }
            </p>
          )}
        </div>
      )}

      {/* Gráfica historial */}
      {chartData.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 mt-3.5 mb-1.5">
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--fc-text-2)' }}>
              historial {frame}m
            </p>
            <div style={{ display: 'flex', gap: '4px' }}>
              {FRAMES.map(f => (
                <button
                  key={f}
                  onClick={() => setFrame(f)}
                  style={{
                    padding: '2px 7px',
                    borderRadius: '10px',
                    border: 'none',
                    cursor: 'pointer',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '9px',
                    backgroundColor: frame === f ? 'var(--fc-accent)' : 'var(--fc-accent-soft)',
                    color: frame === f ? 'var(--fc-accent-ink)' : 'var(--fc-text-2)',
                  }}
                >
                  {f}M
                </button>
              ))}
            </div>
          </div>
          <div onClick={onExpand} style={{ cursor: onExpand ? 'pointer' : 'default', opacity: isPending ? 0.5 : 1, transition: 'opacity 0.15s' }}>
          <ResponsiveContainer width="100%" height={72}>
            <ComposedChart data={chartData} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barGap={1} barCategoryGap="35%">
              <XAxis
                dataKey="month_label"
                tick={{ fontFamily: 'var(--font-mono)', fontSize: 9, fill: chart.axis }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{ backgroundColor: 'var(--fc-surface)', border: '0.5px solid var(--fc-accent)', borderRadius: '8px', fontFamily: 'var(--font-mono)', fontSize: '11px' }}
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
                strokeWidth={1}
                strokeDasharray="3 3"
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  )
}
