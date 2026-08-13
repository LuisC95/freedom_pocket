'use client'

import { CreditCard, HandCoins, Landmark } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { HomeData, PuntoPatrimonio } from '../types'
import { TEXTO, labelMicro, money } from './estilos'

// ── Geometría del medidor ────────────────────────────────────────────────────
// Semicírculo de radio 100 centrado en (114, 118). El viewBox recorta la mitad
// inferior, así que el arco ocupa la tarjeta entera sin aire muerto abajo.
const CX = 114
const CY = 118
const R = 100
const ARCO = `M${CX - R} ${CY} A${R} ${R} 0 0 1 ${CX + R} ${CY}`
const TRACK_VACIO = 'var(--fc-surface-3)'
const GRADIENTE_ID = 'fc-gauge-patrimonio'

// ── Geometría de la curva de 6 meses ─────────────────────────────────────────
const SPARK_W = 300
const SPARK_H = 42

const clamp01 = (n: number) => Math.max(0, Math.min(1, n))

/**
 * ⭐ Patrimonio neto — la primera cosa que se ve al abrir la app.
 *
 * El arco es un medidor de RATIO DE DEUDA, con la misma orientación que
 * `DebtMeter` en Brújula y que `.meter-track`: el extremo izquierdo es 0% de
 * deuda (bueno) y el derecho es 100% o más (malo). Las zonas de color son fijas
 * —no dependen de tus números— así que el arco se lee como una escala: se ve
 * dónde estás respecto de "saludable", no solo de qué color quedaste.
 *
 * Antes iba al revés: el marcador se posicionaba en `patrimonio / activos`, así
 * que caía en la zona verde justo cuando peor estabas, y con patrimonio
 * negativo quedaba clavado en 0 contradiciendo a su propia etiqueta ("109% en
 * deuda" con el marcador en el extremo bueno).
 *
 * Reemplaza a NetWorthBar de v1. Ver "Home Fastlane Compass v2".
 */
export function NetWorthCard({ data }: { data: HomeData }) {
  const { activos_total, pasivos_total, patrimonio_neto, prestamos_total, tarjetas_total } = data

  // Sin activos no hay escala contra la cual medir nada: el arco se apaga en
  // vez de fingir una proporción. Es el estado de un usuario que recién entra.
  const sinActivos = activos_total <= 0

  // Cuánto de tus activos se lo come la deuda. Topeado en 1: por encima del
  // 100% el marcador ya no tiene a dónde ir, y el porcentaje real lo dice la
  // etiqueta de abajo, que NO se topea.
  const ratioDeuda = sinActivos ? 0 : clamp01(pasivos_total / activos_total)
  // Debés más de lo que tenés. El marcador queda en el tope y se pinta rojo,
  // para que se lea como estado y no como "se acabó la barra".
  const bajoElAgua = !sinActivos && pasivos_total > activos_total

  // Zonas fijas, no derivadas de los datos: las transiciones están centradas en
  // los umbrales 30% y 60% que usan `saludTexto` acá y `DebtMeter` en Brújula.
  const tramos = sinActivos
    ? [{ o: '0%', c: TRACK_VACIO }, { o: '100%', c: TRACK_VACIO }]
    : [
        { o: '0%',   c: 'var(--fc-accent-strong)' },
        { o: '22%',  c: 'var(--fc-accent-strong)' },
        { o: '45%',  c: 'var(--fc-warn)' },
        { o: '72%',  c: 'var(--fc-danger)' },
        { o: '100%', c: 'var(--fc-danger)' },
      ]

  // 180° a la izquierda del arco (0% de deuda), 360° a la derecha (100%).
  const angulo = Math.PI + ratioDeuda * Math.PI
  const marcadorX = CX + R * Math.cos(angulo)
  const marcadorY = CY + R * Math.sin(angulo)

  // ── Salud de la deuda ──
  // Mismos umbrales que DebtMeter de Brújula: las dos pantallas muestran el
  // mismo número y no pueden contradecirse sobre si tu deuda está sana.
  const pctDeuda = Math.round(data.debt_ratio * 100)
  const saludColor = pctDeuda < 30 ? 'var(--fc-accent-strong)' : pctDeuda < 60 ? 'var(--fc-warn)' : 'var(--fc-danger)'
  const saludTexto = pctDeuda < 30 ? 'saludable' : pctDeuda < 60 ? 'moderado' : 'alto'

  // Con activos en cero, debt_ratio también es cero y el medidor diría
  // "saludable · 0%" aunque debas dinero. Ese caso se nombra aparte.
  const salud = sinActivos
    ? pasivos_total > 0 ? 'solo deuda' : 'sin deuda'
    : `${saludTexto} · ${pctDeuda}% en deuda`
  const saludColorFinal = sinActivos
    ? pasivos_total > 0 ? 'var(--fc-danger)' : 'var(--fc-accent-strong)'
    : saludColor

  const subtitulo = sinActivos
    ? pasivos_total > 0
      ? `debes ${money(pasivos_total)} y no cargaste activos`
      : 'sin activos cargados'
    : `de ${money(activos_total)} en activos`

  return (
    <div style={{
      margin: '8px 14px 0', padding: '18px 16px 16px', borderRadius: '20px',
      background: 'var(--fc-surface-2)',
      border: '1px solid var(--fc-line)',
      boxShadow: 'inset 0 1px 0 var(--fc-surface-3)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
        <div style={labelMicro}>patrimonio neto</div>
        <Delta historial={data.historial_patrimonio} actual={patrimonio_neto} />
      </div>

      {/* ── Medidor ── */}
      <div style={{ position: 'relative', width: '228px', height: '140px', margin: '14px auto 0' }}>
        <svg width="228" height="134" viewBox="0 0 228 134" aria-hidden="true">
          {/* Los colores van por `style`, NO por atributo de presentación:
              Chrome no resuelve var() en atributos SVG (stroke=, fill=,
              stop-color=) y el arco se dibujaba sin color, como si no hubiera
              datos. En `style` sí son declaraciones CSS y se sustituyen. */}
          <defs>
            <linearGradient id={GRADIENTE_ID} x1="0" y1="0" x2="1" y2="0">
              {tramos.map((t, i) => <stop key={i} offset={t.o} style={{ stopColor: t.c }} />)}
            </linearGradient>
          </defs>
          <path d={ARCO} fill="none" style={{ stroke: TRACK_VACIO }} strokeWidth="9" strokeLinecap="round" />
          <path d={ARCO} fill="none" stroke={`url(#${GRADIENTE_ID})`} strokeWidth="9" strokeLinecap="round" />
          {!sinActivos && (
            <circle
              cx={marcadorX.toFixed(1)} cy={marcadorY.toFixed(1)} r="5.5"
              style={{
                fill: bajoElAgua ? 'var(--fc-danger)' : TEXTO.pleno,
                stroke: 'var(--fc-bg)',
              }}
              strokeWidth="2"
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
            // color-mix y no concatenar un alfa: `var(--fc-danger)22` no es un
            // color válido y el chip quedaba sin fondo ni borde.
            background: `color-mix(in srgb, ${saludColorFinal} 14%, transparent)`,
            border: `1px solid color-mix(in srgb, ${saludColorFinal} 36%, transparent)`,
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
      background: 'var(--fc-surface-2)', border: '1px solid var(--fc-line)',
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
function Delta({ historial, actual }: { historial: PuntoPatrimonio[]; actual: number }) {
  const anterior = historial.length > 0 ? historial[historial.length - 1] : null

  if (anterior == null || anterior.patrimonio === 0) {
    return <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: TEXTO.tenue }}>tu punto de partida</div>
  }

  const variacion = ((actual - anterior.patrimonio) / Math.abs(anterior.patrimonio)) * 100
  const subio = variacion >= 0
  return (
    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: subio ? TEXTO.verde : TEXTO.rojo }}>
      {subio ? '▲' : '▼'} {Math.abs(variacion).toFixed(1)}% vs. mes pasado
      {/* Si la base de comparación es reconstruida, el porcentaje hereda esa
          incertidumbre y hay que decirlo donde se lee el número. */}
      {anterior.estimado && <span style={{ color: TEXTO.tenue }}> (est.)</span>}
    </div>
  )
}

/**
 * Curva de los últimos meses. Con un solo punto no hay tendencia que mostrar:
 * se aplana en gris y lo dice, en vez de dibujar una línea plana que se leería
 * como "tu patrimonio no se movió".
 */
function Sparkline({ historial, actual }: { historial: PuntoPatrimonio[]; actual: number }) {
  // El mes en curso siempre es medido: son los saldos que estás viendo arriba.
  const serie = [...historial, { patrimonio: actual, estimado: false }]
  const sinHistorial = serie.length < 2

  const puntos = sinHistorial
    ? [[2, SPARK_H / 2], [SPARK_W - 2, SPARK_H / 2]]
    : (() => {
        const valores = serie.map(p => p.patrimonio)
        const min = Math.min(...valores)
        const max = Math.max(...valores)
        // El divisor nunca es cero: una serie plana se dibuja en la banda alta.
        const rango = Math.max(1, max - min)
        return serie.map((p, i) => [
          (i / (serie.length - 1)) * (SPARK_W - 4) + 2,
          38 - ((p.patrimonio - min) / rango) * 32,
        ])
      })()

  const d = (ps: number[][]) =>
    ps.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')

  // La curva se parte en dos trazos: lo reconstruido va punteado y lo medido
  // sólido. El corte incluye el primer punto medido en los DOS tramos, para que
  // la línea no quede con un hueco en la unión.
  //
  // Un tramo de UN solo punto no es una línea: con tres meses reconstruidos y
  // el mes en curso recién empezado, lo medido es un único punto y solo se
  // dibuja como el círculo del final. El trazo sólido y el área aparecen recién
  // cuando hay dos meses medidos.
  const nEstimados = serie.filter(p => p.estimado).length
  const corte = Math.min(nEstimados, puntos.length - 1)
  const tramoEstimado = nEstimados > 0 && !sinHistorial ? puntos.slice(0, corte + 1) : []
  const tramoMedido = sinHistorial ? puntos : puntos.slice(corte)
  const hayTramoMedido = tramoMedido.length > 1

  // El área solo se pinta bajo lo medido: rellenar debajo de una estimación le
  // daría el mismo peso visual que a un dato real.
  const area = hayTramoMedido
    ? `${d(tramoMedido)} L${tramoMedido[tramoMedido.length - 1][0].toFixed(1)} ${SPARK_H} L${tramoMedido[0][0].toFixed(1)} ${SPARK_H} Z`
    : null
  const ultimo = puntos[puntos.length - 1]

  const trazo = sinHistorial ? 'var(--fc-text-3)' : TEXTO.verde
  const relleno = sinHistorial ? 'var(--fc-surface-2)' : 'var(--fc-accent-soft)'

  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '10px', marginTop: '14px' }}>
      <svg
        width="100%" height={SPARK_H} viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
        preserveAspectRatio="none" style={{ flex: '1 1 auto' }} aria-hidden="true"
      >
        {/* Igual que en el medidor: el color va por `style`, no por atributo. */}
        {area && <path d={area} style={{ fill: relleno }} />}
        {tramoEstimado.length > 1 && (
          <path
            d={d(tramoEstimado)} fill="none"
            style={{ stroke: 'var(--fc-text-3)' }}
            strokeWidth="2" strokeDasharray="3 3" strokeLinecap="round" strokeLinejoin="round"
          />
        )}
        {hayTramoMedido && (
          <path d={d(tramoMedido)} fill="none" style={{ stroke: trazo }} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        )}
        {!sinHistorial && <circle cx={ultimo[0].toFixed(1)} cy={ultimo[1].toFixed(1)} r="3.5" style={{ fill: trazo }} />}
      </svg>
      <div style={{ ...labelMicro, flex: '0 0 auto', paddingBottom: '2px', textAlign: 'right' }}>
        {sinHistorial
          ? 'sin historial'
          : nEstimados > 0
            ? `${serie.length} meses · ${nEstimados} est.`
            : `${serie.length} meses`}
      </div>
    </div>
  )
}
