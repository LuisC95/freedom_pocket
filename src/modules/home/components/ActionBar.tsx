'use client'

import { ArrowLeftRight, Camera, ArrowDownToLine, ArrowUpFromLine } from 'lucide-react'
import { TEXTO } from './estilos'

export interface AccionBarra {
  label: string
  icono: React.ReactNode
  /** Motivo visible debajo cuando está deshabilitado. Los botones nunca desaparecen. */
  motivo: string | null
  onClick: () => void
  peso: number
  primario?: boolean
}

/**
 * Barra fija de 4 acciones. El segundo y último backdrop-filter permitido.
 *
 * Regla no negociable: los botones NUNCA desaparecen. Si una acción no aplica,
 * se muestra deshabilitada con el motivo visible debajo.
 * Ver HANDOFF_HOME.md § 6.7
 */
export function ActionBar({
  sinDeudas,
  menosDeDosCuentas,
  sinIngresos,
  onGasto,
  onPagar,
  onTransferir,
  onIngreso,
}: {
  sinDeudas: boolean
  menosDeDosCuentas: boolean
  sinIngresos: boolean
  onGasto: () => void
  onPagar: () => void
  onTransferir: () => void
  onIngreso: () => void
}) {
  const acciones: AccionBarra[] = [
    // Gasto nunca se deshabilita.
    { label: 'Gasto', icono: <Camera size={15} />, motivo: null, onClick: onGasto, peso: 1.5, primario: true },
    { label: 'Pagar', icono: <ArrowUpFromLine size={15} />, motivo: sinDeudas ? 'Agrega una deuda' : null, onClick: onPagar, peso: 1 },
    { label: 'Transf.', icono: <ArrowLeftRight size={15} />, motivo: menosDeDosCuentas ? 'Necesitas 2 cuentas' : null, onClick: onTransferir, peso: 1 },
    { label: 'Ingreso', icono: <ArrowDownToLine size={15} />, motivo: sinIngresos ? 'Configura un ingreso' : null, onClick: onIngreso, peso: 1 },
  ]

  return (
    <div style={{
      position: 'fixed', left: 0, right: 0,
      bottom: 'var(--fc-bottomnav-height, 60px)',
      zIndex: 15, padding: '10px 12px 12px',
      background: 'linear-gradient(180deg, rgba(7,14,10,0) 0%, rgba(7,14,10,0.92) 34%, #070E0A 100%)',
      backdropFilter: 'blur(10px)',
      WebkitBackdropFilter: 'blur(10px)',
    }}>
      <div style={{ display: 'flex', gap: '7px', alignItems: 'stretch', maxWidth: '640px', margin: '0 auto' }}>
        {acciones.map(a => {
          const deshabilitado = a.motivo != null
          return (
            <button
              key={a.label}
              type="button"
              onClick={deshabilitado ? undefined : a.onClick}
              disabled={deshabilitado}
              style={{
                flex: a.peso, minWidth: 0,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                // Con motivo debajo el botón necesita menos padding vertical
                // para que la fila no crezca.
                padding: a.motivo ? '8px 6px' : '13px 6px',
                borderRadius: '13px',
                background: deshabilitado
                  ? 'rgba(255,255,255,0.035)'
                  : a.primario
                    ? 'linear-gradient(180deg,#4DC98A,#2E7D52)'
                    : 'rgba(255,255,255,0.06)',
                border: `1px solid ${
                  deshabilitado
                    ? 'rgba(255,255,255,0.07)'
                    : a.primario
                      ? 'rgba(77,201,138,0.55)'
                      : 'rgba(255,255,255,0.10)'
                }`,
                boxShadow: a.primario && !deshabilitado ? '0 6px 18px rgba(46,125,82,0.35)' : 'none',
                cursor: deshabilitado ? 'not-allowed' : 'pointer',
              }}
            >
              {/* El primario lleva texto OSCURO sobre el verde brillante: es el
                  contraste más alto de la pantalla y por eso ancla la vista. */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                color: deshabilitado ? TEXTO.tenue : a.primario ? TEXTO.sobreVerde : TEXTO.pleno,
              }}>
                {a.icono}
                <span style={{ fontSize: '12px', fontWeight: 600, whiteSpace: 'nowrap' }}>{a.label}</span>
              </div>
              {a.motivo && (
                <div style={{ fontSize: '9px', color: TEXTO.tenue, marginTop: '3px', lineHeight: 1.25, textAlign: 'center' }}>
                  {a.motivo}
                </div>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
