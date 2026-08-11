'use client'

import { CreditCard, HandCoins, Landmark } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { HomeData } from '../types'
import { TEXTO, labelMicro, money } from './estilos'

// ── Geometría del medidor ────────────────────────────────────────────────────
// Semicírculo de radio 100 centrado en (114, 118). El viewBox recorta la mitad
// inferior, así que el arco ocupa la tarjeta entera sin aire muerto abajo.
const CX = 114
const CY = 118
const R = 100
const ARCO = `M${CX - R} ${CY} A${R} ${R} 0 0 1 ${CX + R} ${CY}`
const TRACK_VACIO = 'rgba(255,255,255,0.07)'
const GRADIENTE_ID = 'fc-gauge-patrimonio'

// ── Geometría de la curva de 6 meses ─────────────────────────────────────────
const SPARK_W = 300
const SPARK_H = 42

const clamp01 = (n: number) => Math.max(0, Math.min(1, n))
const pct = (f: number) => `${(clamp01(f) * 100).toFixed(1)}%`

/**
 * ⭐ Patrimonio neto — la primera cosa que se ve al abrir la app.
 *
 * El medidor NO es una barra de progreso: el arco entero son tus activos, y el
 * color vira de verde a ámbar a rojo a medida que la deuda se los come. El
 * marcador cae donde termina lo que de verdad es tuyo. Por eso no hay cortes
 * duros entre tramos — la deuda no te quita el patrimonio de golpe.
 *
 * Reemplaza a NetWorthBar de v1. Ver "Home Fastlane Compass v2".
 */
export function NetWorthCard({ data }: { data: HomeData }) {
  const { activos_total, pasivos_total, patrimonio_neto, prestamos_total, tarjetas_total } = data

  // Sin activos no hay escala contra la cual medir nada: el arco se apaga en
  // vez de fingir una proporción. Es el estado de un usuario que recién entra.
  const sinActivos = activos_total <= 0

  const fPatrimonio = sinActivos ? 0 : clamp01(patrimonio_neto / activos_total)
  const fPrestamos = sinActivos ? 0 : Math.max(0, prestamos_total / activos_total)
  const fDeuda = Math.min(1, fPatrimonio + fPrestamos)

  // Los tramos van de menor a mayor offset siempre (fPat·0.72 ≤ el punto medio
  // ≤ fDeuda ≤ el arranque del rojo), que es lo que exige un linearGradient.
  const tramos = sinActivos
    ? [{ o: '0%', c: TRACK_VACIO }, { o: '100%', c: TRACK_VACIO }]
    : [
        { o: '0%', c: '#4DC98A' },
        { o: pct(fPatrimonio * 0.72), c: '#3A9E6A' },
        { o: pct((fPatrimonio + fDeuda) / 2), c: '#C69B30' },
        { o: pct(fDeuda + (1 - fDeuda) * 0.55), c: '#E84434' },
        { o: '100%', c: '#E84434' },
      ]

  // 180° a la izquierda del arco, 360° a la derecha.
  const angulo = Math.PI + fPatrimonio * Math.PI
  const marcadorX = CX + R * Math.cos(angulo)
  const marcadorY = CY + R * Math.sin(angulo)

  // ── Salud de la deuda ──
  // Mismos umbrales que DebtMeter de Brújula: las dos pantallas muestran el
  // mismo número y no pueden contradecirse sobre si tu deuda está sana.
  const pctDeuda = Math.round(data.debt_ratio * 100)
  const saludColor = pctDeuda < 30 ? '#3A9E6A' : pctDeuda < 60 ? '#C69B30' : '#E84434'
  const saludTexto = pctDeuda < 30 ? 'saludable' : pctDeuda < 60 ? 'moderado' : 'alto'

  // Con activos en cero, debt_ratio también es cero y el medidor diría
  // "saludable · 0%" aunque debas dinero. Ese caso se nombra aparte.
  const salud = sinActivos
    ? pasivos_total > 0 ? 'solo deuda' : 'sin deuda'
    : `${saludTexto} · ${pctDeuda}% en deuda`
  const saludColorFinal = sinActivos
    ? pasivos_total > 0 ? '#E84434' : '#3A9E6A'
    : saludColor

  const subtitulo = sinActivos
    ? pasivos_total > 0
      ? `debes ${money(pasivos_total)} y no cargaste activos`
      : 'sin activos cargados'
    : `de ${money(activos_total)} en activos`

  return (
    <div style={{
      margin: '8px 14px 0', padding: '18px 16px 16px', borderRadius: '20px',
      background: 'linear-gradient(180deg, rgba(255,255,255,0.075), rgba(255,255,255,0.03))',
      border: '1px solid rgba(255,255,255,0.10)',
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.07)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
        <div style={labelMicro}>patrimonio neto</div>
        <Delta historial={data.historial_patrimonio} actual={patrimonio_neto} />
      </div>

      {/* ── Medidor ── */}
      <div style={{ position: 'relative', width: '228px', height: '140px', margin: '14px auto 0' }}>
        <svg width="228" height="134" viewBox="0 0 228 134" aria-hidden="true">
          <defs>
            <linearGradient id={GRADIENTE_ID} x1="0" y1="0" x2="1" y2="0">
              {tramos.map((t, i) => <stop key={i} offset={t.o} stopColor={t.c} />)}
            </linearGradient>
          </defs>
          <path d={ARCO} fill="none" stroke={TRACK_VACIO} strokeWidth="9" strokeLinecap="round" />
          <path d={ARCO} fill="none" stroke={`url(#${GRADIENTE_ID})`} strokeWidth="9" strokeLinecap="round" />
          {!sinActivos && (
            <circle
              cx={marcadorX.toFixed(1)} cy={marcadorY.toFixed(1)} r="5.5"
              fill={TEXTO.pleno} stroke="#0D1810" strokeWidth="2"
            />
          )}
        </svg>

        <div style={{
          position: 'absolute', left: 0, right: 0, top: '60px',
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px',
        }}>
          <div style={{
            fontFamily: 'var(--font-mono)', fontSize: '28px', fontWeight: 700, lineHeight: 1,
            color: patrimonio_neto >= 0 ? TEXTO.pleno : TEXTO.rojo,
          }}>
            {money(patrimonio_neto)}
          </div>
          <div style={{ fontSize: '10px', color: TEXTO.fondo, textAlign: 'center' }}>{subtitulo}</div>
          <div style={{
            marginTop: '4px', padding: '3px 9px', borderRadius: '9999px',
            fontFamily: 'var(--font-mono)', fontSize: '9px',
            letterSpacing: '0.09em', textTransform: 'uppercase',
            color: saludColorFinal,
            background: `${saludColorFinal}22`,
            border: `1px solid ${saludColorFinal}55`,
          }}>
            {salud}
          </div>
        </div>
      </div>

      {/* ── Leyenda: de qué está hecho el número de arriba ── */}
      <div style={{ display: 'flex', gap: '8px', marginTop: '14px' }}>
        <Leyenda icono={Landmark} label="activos" valor={activos_total} color={TEXTO.verde} />
        <Leyenda icono={HandCoins} label="préstamos" valor={prestamos_total} color={TEXTO.ambar} />
        <Leyenda icono={CreditCard} label="tarjetas" valor={tarjetas_total} color={TEXTO.rojo} />
      </div>

      <Sparkline historial={data.historial_patrimonio} actual={patrimonio_neto} />
    </div>
  )
}

function Leyenda({ icono: Icono, label, valor, color }: {
  icono: LucideIcon
  label: string
  valor: number
  color: string
}) {
  return (
    <div style={{
      flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '5px',
      padding: '9px 10px', borderRadius: '12px',
      background: 'rgba(255,255,255,0.045)', border: '1px solid rgba(255,255,255,0.08)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color, minWidth: 0 }}>
        <Icono size={14} style={{ flex: '0 0 auto' }} />
        <div style={{ fontSize: '10px', color: TEXTO.medio, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {label}
        </div>
      </div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '14px', color: TEXTO.pleno }}>
        {money(valor)}
      </div>
    </div>
  )
}

/**
 * Variación contra el mes anterior.
 *
 * El divisor es el VALOR ABSOLUTO del mes pasado: pasar de −$5.000 a −$4.000 es
 * una mejora del 20%, y dividir por el negativo la mostraría como una caída.
 */
function Delta({ historial, actual }: { historial: number[]; actual: number }) {
  const previo = historial.length > 0 ? historial[historial.length - 1] : null

  if (previo == null || previo === 0) {
    return <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: TEXTO.tenue }}>tu punto de partida</div>
  }

  const variacion = ((actual - previo) / Math.abs(previo)) * 100
  const subio = variacion >= 0
  return (
    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: subio ? TEXTO.verde : TEXTO.rojo }}>
      {subio ? '▲' : '▼'} {Math.abs(variacion).toFixed(1)}% vs. mes pasado
    </div>
  )
}

/**
 * Curva de los últimos meses. Con un solo punto no hay tendencia que mostrar:
 * se aplana en gris y lo dice, en vez de dibujar una línea plana que se leería
 * como "tu patrimonio no se movió".
 */
function Sparkline({ historial, actual }: { historial: number[]; actual: number }) {
  const serie = [...historial, actual]
  const sinHistorial = serie.length < 2

  const puntos = sinHistorial
    ? [[2, SPARK_H / 2], [SPARK_W - 2, SPARK_H / 2]]
    : (() => {
        const min = Math.min(...serie)
        const max = Math.max(...serie)
        // El divisor nunca es cero: una serie plana se dibuja en la banda alta.
        const rango = Math.max(1, max - min)
        return serie.map((v, i) => [
          (i / (serie.length - 1)) * (SPARK_W - 4) + 2,
          38 - ((v - min) / rango) * 32,
        ])
      })()

  const linea = puntos.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')
  const area = `${linea} L${SPARK_W - 2} ${SPARK_H} L2 ${SPARK_H} Z`
  const ultimo = puntos[puntos.length - 1]

  const trazo = sinHistorial ? 'rgba(238,245,240,0.18)' : TEXTO.verde
  const relleno = sinHistorial ? 'rgba(255,255,255,0.04)' : 'rgba(46,125,82,0.20)'

  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '10px', marginTop: '14px' }}>
      <svg
        width="100%" height={SPARK_H} viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
        preserveAspectRatio="none" style={{ flex: '1 1 auto' }} aria-hidden="true"
      >
        <path d={area} fill={relleno} />
        <path d={linea} fill="none" stroke={trazo} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        {!sinHistorial && <circle cx={ultimo[0].toFixed(1)} cy={ultimo[1].toFixed(1)} r="3.5" fill={trazo} />}
      </svg>
      <div style={{ ...labelMicro, flex: '0 0 auto', paddingBottom: '2px' }}>
        {sinHistorial ? 'sin historial' : `${serie.length} meses`}
      </div>
    </div>
  )
}
