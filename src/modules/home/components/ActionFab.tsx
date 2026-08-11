'use client'

import { useEffect, useState } from 'react'
import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Camera, Plus, Repeat, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { TEXTO } from './estilos'

export interface AccionFab {
  label: string
  icono: LucideIcon
  /** Motivo visible cuando no aplica. La acción NUNCA se esconde. */
  motivo: string | null
  onClick: () => void
}

/**
 * ⭐ Acciones de la Home — botón flotante en vez de la barra de v1.
 *
 * La barra de cuatro botones competía con el nav inferior: dos franjas
 * apiladas, y la acción más frecuente (registrar un gasto) valía lo mismo que
 * las otras tres. Acá el gasto es el botón grande y el resto se despliega.
 *
 * Se mantiene la regla no negociable de v1: al abrirse siguen visibles TODAS
 * las acciones, y las que no aplican muestran el motivo en vez de desaparecer.
 */
export function ActionFab({
  sinDeudas,
  menosDeDosCuentas,
  sinIngresos,
  onGasto,
  onPagar,
  onTransferir,
  onIngreso,
  onGastoFijo,
}: {
  sinDeudas: boolean
  menosDeDosCuentas: boolean
  sinIngresos: boolean
  onGasto: () => void
  onPagar: () => void
  onTransferir: () => void
  onIngreso: () => void
  onGastoFijo: () => void
}) {
  const [abierto, setAbierto] = useState(false)

  // Escape cierra el abanico: si se abrió sin querer, salir no puede requerir
  // apuntarle al mismo botón chico otra vez.
  useEffect(() => {
    if (!abierto) return
    const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [abierto])

  const acciones: AccionFab[] = [
    { label: 'Pagar', icono: ArrowUpFromLine, motivo: sinDeudas ? 'Agrega una deuda' : null, onClick: onPagar },
    { label: 'Transferir', icono: ArrowLeftRight, motivo: menosDeDosCuentas ? 'Necesitas 2 cuentas' : null, onClick: onTransferir },
    { label: 'Ingreso', icono: ArrowDownToLine, motivo: sinIngresos ? 'Configura un ingreso' : null, onClick: onIngreso },
    { label: 'Gasto fijo', icono: Repeat, motivo: null, onClick: onGastoFijo },
  ]

  const ejecutar = (a: AccionFab) => { setAbierto(false); a.onClick() }

  return (
    <>
      {abierto && (
        <div
          onClick={() => setAbierto(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 28, background: 'rgba(5,10,7,0.55)' }}
          aria-hidden="true"
        />
      )}

      <div className="fc-home-fab">
        {abierto && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '10px' }}>
            {acciones.map(a => <AccionView key={a.label} accion={a} onEjecutar={() => ejecutar(a)} />)}
          </div>
        )}

        <button
          type="button"
          onClick={() => setAbierto(v => !v)}
          aria-expanded={abierto}
          style={{
            display: 'flex', alignItems: 'center', gap: '5px', padding: '6px 11px', borderRadius: '9999px',
            color: abierto ? TEXTO.pleno : TEXTO.suave,
            background: 'rgba(13,24,16,0.92)', border: '1px solid rgba(255,255,255,0.12)',
            boxShadow: '0 6px 18px rgba(0,0,0,0.45)', cursor: 'pointer',
          }}
        >
          {abierto ? <X size={13} /> : <Plus size={13} />}
          <span style={{ fontSize: '10px', fontWeight: 600, letterSpacing: '0.02em' }}>
            {abierto ? 'Cerrar' : 'Más'}
          </span>
        </button>

        {/* El gasto es la acción más frecuente del día: es el único botón que no
            hay que desplegar, y el contraste más alto de la pantalla. */}
        <button
          type="button"
          onClick={() => { setAbierto(false); onGasto() }}
          aria-label="Registrar gasto"
          style={{
            width: '62px', height: '62px', borderRadius: '50%',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: TEXTO.sobreVerde, background: 'linear-gradient(180deg,#4DC98A,#2E7D52)',
            border: '1px solid rgba(77,201,138,0.55)',
            boxShadow: '0 10px 26px rgba(46,125,82,0.45)', cursor: 'pointer',
          }}
        >
          <Camera size={26} />
        </button>
      </div>
    </>
  )
}

function AccionView({ accion, onEjecutar }: { accion: AccionFab; onEjecutar: () => void }) {
  const { label, icono: Icono, motivo } = accion
  const deshabilitado = motivo != null

  return (
    <button
      type="button"
      onClick={deshabilitado ? undefined : onEjecutar}
      disabled={deshabilitado}
      style={{
        display: 'flex', alignItems: 'center', gap: '10px',
        background: 'transparent', border: 'none', padding: 0,
        cursor: deshabilitado ? 'not-allowed' : 'pointer',
      }}
    >
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '1px',
        padding: '7px 12px', borderRadius: '9999px',
        background: 'rgba(13,24,16,0.92)', border: '1px solid rgba(255,255,255,0.12)',
        boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
      }}>
        <div style={{ fontSize: '12px', fontWeight: 600, color: deshabilitado ? TEXTO.tenue : TEXTO.pleno, whiteSpace: 'nowrap' }}>
          {label}
        </div>
        {motivo && (
          <div style={{ fontSize: '9px', color: TEXTO.tenue, whiteSpace: 'nowrap' }}>{motivo}</div>
        )}
      </div>

      <div style={{
        width: '46px', height: '46px', borderRadius: '50%', flex: '0 0 auto',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: deshabilitado ? TEXTO.tenue : TEXTO.verde,
        background: deshabilitado ? 'rgba(8,18,12,0.90)' : 'rgba(13,24,16,0.95)',
        border: `1px solid ${deshabilitado ? 'rgba(255,255,255,0.07)' : 'rgba(58,158,106,0.40)'}`,
        boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
      }}>
        <Icono size={19} />
      </div>
    </button>
  )
}
