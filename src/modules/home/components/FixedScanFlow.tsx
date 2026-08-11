'use client'

import { useRef, useState } from 'react'
import { Camera, ImagePlus, Loader2 } from 'lucide-react'
import { scanReceipt } from '@/modules/dashboard/actions/scan'
import { filesToVisionImages } from '@/lib/client-image'
import type { HomeFixedRow } from '../types'
import { TEXTO, money } from './estilos'

type Leido = { total: number | null; merchant: string | null; confianza: 'high' | 'medium' | 'low'; avisos: string[] }

/**
 * Registrar un gasto fijo escaneando su factura.
 *
 * El monto queda EDITABLE a propósito: el escaneo se equivoca y acá mueve
 * plata de verdad. La app propone el número, no lo impone. Y si el escaneo
 * falla se puede confirmar igual con el monto de la plantilla — nunca queda
 * sin salida.
 */
export function FixedScanFlow({
  row,
  pendiente,
  onConfirmar,
  onCancelar,
}: {
  row: HomeFixedRow
  pendiente: boolean
  onConfirmar: (monto: number, vinoDeEscaneo: boolean) => void
  onCancelar: () => void
}) {
  const camaraRef = useRef<HTMLInputElement>(null)
  const galeriaRef = useRef<HTMLInputElement>(null)

  const esperado = row.template.amount
  const [escaneando, setEscaneando] = useState(false)
  const [leido, setLeido] = useState<Leido | null>(null)
  const [monto, setMonto] = useState(esperado.toString())
  const [error, setError] = useState<string | null>(null)

  async function procesar(files: FileList | null) {
    if (!files?.length) return
    setError(null)
    setEscaneando(true)
    try {
      const imagenes = await filesToVisionImages(files)
      const res = await scanReceipt(imagenes)
      if (res.error || !res.data) {
        setError(res.error ?? 'No se pudo leer la factura')
        return
      }
      setLeido({
        total: res.data.total,
        merchant: res.data.merchant,
        confianza: res.data.confidence,
        avisos: res.data.warnings,
      })
      if (res.data.total != null && res.data.total > 0) setMonto(res.data.total.toString())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar la imagen')
    } finally {
      setEscaneando(false)
      if (camaraRef.current) camaraRef.current.value = ''
      if (galeriaRef.current) galeriaRef.current.value = ''
    }
  }

  const montoNum = parseFloat(monto)
  const montoValido = Number.isFinite(montoNum) && montoNum > 0
  const difiere = montoValido && Math.abs(montoNum - esperado) > 0.01

  return (
    <div style={{
      marginTop: '10px', padding: '11px 12px', borderRadius: '12px',
      background: 'rgba(46,125,82,0.14)', border: '1px solid rgba(58,158,106,0.35)',
    }}>
      {/* capture y multiple son excluyentes: por eso van dos inputs */}
      <input ref={camaraRef} type="file" accept="image/*" capture="environment"
        onChange={e => procesar(e.target.files)} style={{ display: 'none' }} />
      <input ref={galeriaRef} type="file" accept="image/*" multiple
        onChange={e => procesar(e.target.files)} style={{ display: 'none' }} />

      {escaneando ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '10px 0', color: TEXTO.medio, fontSize: '12px' }}>
          <Loader2 size={14} className="animate-spin" />
          Analizando factura…
        </div>
      ) : (
        <>
          {!leido && (
            <div style={{ display: 'flex', gap: '6px', marginBottom: '10px' }}>
              <button type="button" onClick={() => camaraRef.current?.click()} style={{ ...btnEscanear, flex: 2 }}>
                <Camera size={14} /> Tomar foto
              </button>
              <button type="button" onClick={() => galeriaRef.current?.click()} style={{ ...btnEscanear, flex: 1 }}>
                <ImagePlus size={14} /> Subir
              </button>
            </div>
          )}

          {leido && (
            <div style={{ fontSize: '11px', color: TEXTO.medio, marginBottom: '9px', lineHeight: 1.45 }}>
              {leido.merchant ? `${leido.merchant} · ` : ''}
              {leido.total != null ? `factura leída ${money(leido.total)}` : 'no se pudo leer el monto'}
              {leido.confianza === 'low' && ' · confianza baja, revisá el número'}
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '10px', marginBottom: '10px' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '10px', color: TEXTO.tenue, marginBottom: '3px' }}>Monto a registrar</div>
              <input
                type="number" inputMode="decimal" step="0.01" min="0"
                value={monto}
                onChange={e => setMonto(e.target.value)}
                style={{
                  width: '100%', padding: '9px 10px', borderRadius: '10px',
                  background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.10)',
                  color: TEXTO.primario, fontFamily: 'var(--font-mono)', fontSize: '14px',
                }}
              />
            </div>
            <div style={{ flex: '0 0 auto', textAlign: 'right', paddingBottom: '9px' }}>
              <div style={{ fontSize: '10px', color: TEXTO.tenue }}>esperado</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', color: difiere ? TEXTO.ambar : TEXTO.medio }}>
                {money(esperado)}
              </div>
            </div>
          </div>

          {error && (
            <div style={{ fontSize: '11px', color: TEXTO.rojo, marginBottom: '9px', lineHeight: 1.4 }}>{error}</div>
          )}

          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" onClick={onCancelar} style={btnSec}>Cancelar</button>
            <button
              type="button"
              disabled={!montoValido || pendiente}
              onClick={() => onConfirmar(montoNum, leido != null)}
              style={{
                flex: 1, padding: '9px 12px', borderRadius: '10px', border: 'none',
                background: montoValido && !pendiente ? 'linear-gradient(180deg,#3A9E6A,#2E7D52)' : 'rgba(255,255,255,0.06)',
                fontSize: '12px', fontWeight: 600,
                color: montoValido && !pendiente ? '#EEF5F0' : TEXTO.tenue,
                cursor: montoValido && !pendiente ? 'pointer' : 'not-allowed',
              }}
            >
              {pendiente ? 'Registrando…' : `Registrar ${montoValido ? money(montoNum) : ''}`}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

const btnEscanear: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
  padding: '9px 10px', borderRadius: '10px', minWidth: 0,
  background: 'rgba(255,255,255,0.05)', border: '1px dashed rgba(58,158,106,0.45)',
  fontSize: '11px', color: '#3A9E6A', cursor: 'pointer', whiteSpace: 'nowrap',
}

const btnSec: React.CSSProperties = {
  flex: '0 0 auto', padding: '9px 13px', borderRadius: '10px',
  border: '1px solid rgba(255,255,255,0.10)', background: 'transparent',
  fontSize: '12px', color: 'rgba(238,245,240,0.55)', cursor: 'pointer',
}
