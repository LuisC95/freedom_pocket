'use client'

import type { HomeData } from '../types'
import { TEXTO, labelMicro, money } from './estilos'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** Encabezado de la pantalla: qué día es. Va antes de cualquier número. */
export function HomeHeader() {
  const hoy = new Date()
  const fecha = `${DIAS[hoy.getDay()]} ${hoy.getDate()} · ${MESES[hoy.getMonth()]}`

  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '8px 18px 4px' }}>
      <div style={{ fontSize: '22px', fontWeight: 700, color: TEXTO.pleno, letterSpacing: '-0.01em' }}>Hoy</div>
      <div style={{ ...labelMicro, fontSize: '10px' }}>{fecha}</div>
    </div>
  )
}

// Radio y circunferencia del anillo. r=24 con trazo de 5 cabe en 58px con aire.
const R = 24
const CIRCUNFERENCIA = 2 * Math.PI * R

/**
 * Los cuatro números del período, cada uno como un anillo.
 *
 * Reemplaza al "neto del período" de v1. El neto ya está contado arriba dentro
 * del patrimonio; lo que esta tarjeta responde es cómo vas ESTE mes, que son
 * cuatro preguntas distintas y ninguna se contesta con un solo monto.
 */
export function PeriodRingsCard({ data }: { data: HomeData }) {
  const retienePct = Math.round(data.retention_rate * 100)
  const fijosHechos = data.fijos.filter(f => !f.pendiente).length

  const anillos: Anillo[] = [
    {
      label: 'retienes',
      pct: retienePct,
      // El mismo signo menos tipográfico que usan los montos: el guion del
      // teclado al lado de un "−$402" se ve como otra fuente.
      valor: `${retienePct < 0 ? '−' : ''}${Math.abs(retienePct)}%`,
      // Retener menos de lo que gastás no es "poco bueno", es negativo.
      color: retienePct < 0 ? TEXTO.rojo : retienePct >= 20 ? TEXTO.verde : TEXTO.ambar,
    },
    {
      label: 'facturas',
      // null = todavía no hay gastos suficientes para que el % signifique algo.
      pct: data.receipt_coverage_pct ?? 0,
      valor: data.receipt_coverage_pct != null ? `${data.receipt_coverage_pct}%` : '—',
      color: data.receipt_coverage_pct != null ? TEXTO.verde : TEXTO.medio,
    },
    {
      label: 'crédito',
      pct: data.uso_credito_pct ?? 0,
      valor: data.uso_credito_pct != null ? `${data.uso_credito_pct}%` : '—',
      // Arriba de 30% afecta el score aunque pagues a tiempo.
      color: data.uso_credito_pct == null
        ? TEXTO.medio
        : data.uso_credito_pct > 30 ? TEXTO.ambar : TEXTO.verde,
    },
    {
      label: 'fijos',
      pct: data.fijos.length > 0 ? (fijosHechos / data.fijos.length) * 100 : 0,
      valor: `${fijosHechos}/${data.fijos.length}`,
      color: data.fijos.length > 0 && fijosHechos === data.fijos.length ? TEXTO.verde : TEXTO.medio,
    },
  ]

  // Ancho de la barra: cuánto de lo que entró ya se gastó, topeado a 100%.
  const ratio = data.ingresos_periodo > 0
    ? Math.min(100, (data.gastos_periodo / data.ingresos_periodo) * 100)
    : 0

  const sinMovimientos = data.ingresos_periodo === 0 && data.gastos_periodo === 0
  const gastosEnHoras = data.precio_real_hora && data.precio_real_hora > 0
    ? Math.round(data.gastos_periodo / data.precio_real_hora)
    : null

  return (
    <div style={{
      margin: '12px 14px 0', padding: '14px 14px 13px', borderRadius: '18px',
      background: 'var(--fc-surface-2)', border: '1px solid var(--fc-line)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        {anillos.map(a => <AnilloView key={a.label} {...a} />)}
      </div>

      <div style={{
        display: 'flex', height: '6px', borderRadius: '3px', overflow: 'hidden',
        marginTop: '14px', background: 'var(--fc-danger-soft)',
      }}>
        <div style={{ width: `${ratio}%`, background: 'var(--fc-accent)' }} />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '10px', marginTop: '8px' }}>
        <div style={{ display: 'flex', gap: '12px' }}>
          <div style={{ fontSize: '10px', color: TEXTO.medio }}>
            ingresos <span style={{ fontFamily: 'var(--font-mono)', color: TEXTO.verde }}>{money(data.ingresos_periodo)}</span>
          </div>
          <div style={{ fontSize: '10px', color: TEXTO.medio }}>
            gastos <span style={{ fontFamily: 'var(--font-mono)', color: TEXTO.rojo }}>{money(data.gastos_periodo)}</span>
          </div>
        </div>

        {/* Un mes recién arrancado no tiene nada que convertir a horas: en su
            lugar la línea dice qué hacer para que estos números existan. */}
        {sinMovimientos ? (
          <div style={{ fontSize: '10px', color: TEXTO.tenue, flex: '0 0 auto' }}>
            Registra tu primer movimiento
          </div>
        ) : gastosEnHoras != null && (
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: TEXTO.tenue, flex: '0 0 auto' }}>
            {gastosEnHoras.toLocaleString('en-US')} h de vida
          </div>
        )}
      </div>
    </div>
  )
}

interface Anillo {
  label: string
  pct: number
  valor: string
  color: string
}

function AnilloView({ label, pct, valor, color }: Anillo) {
  const relleno = Math.max(0, Math.min(100, pct))
  const dash = `${((relleno / 100) * CIRCUNFERENCIA).toFixed(1)} ${CIRCUNFERENCIA.toFixed(1)}`

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '7px' }}>
      <div style={{ position: 'relative', width: '58px', height: '58px' }}>
        <svg width="58" height="58" viewBox="0 0 58 58" style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
          {/* El color va por `style`: Chrome no resuelve var() en el atributo
              `stroke` y el anillo se dibujaría sin relleno. */}
          <circle cx="29" cy="29" r={R} fill="none" style={{ stroke: 'var(--fc-surface-3)' }} strokeWidth="5" />
          <circle cx="29" cy="29" r={R} fill="none" style={{ stroke: color }} strokeWidth="5" strokeLinecap="round" strokeDasharray={dash} />
        </svg>
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: 'var(--font-mono)', fontSize: '13px', fontWeight: 500, color: TEXTO.pleno,
        }}>
          {valor}
        </div>
      </div>
      <div style={labelMicro}>{label}</div>
    </div>
  )
}
