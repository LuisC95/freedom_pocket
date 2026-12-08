'use client'

import { Suspense, useState, useRef } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { validateDevPin } from './actions'
import { safeInternalPath } from '@/lib/safe-redirect'
import { MIN_PIN_DIGITS, MAX_PIN_DIGITS } from '@/lib/pin'

const KEYS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', '⌫'],
]

function DevLoginForm() {
  const router = useRouter()
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const searchParams = useSearchParams()
  const from = safeInternalPath(searchParams.get('from'))

  function handleKey(key: string) {
    if (key === '⌫') {
      setPin(prev => prev.slice(0, -1))
      setError(false)
    } else if (pin.length < MAX_PIN_DIGITS) {
      setPin(prev => prev + key)
      setError(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (pin.length < MIN_PIN_DIGITS) return
    setLoading(true)
    setError(false)

    try {
      const result = await validateDevPin(pin, from)
      if (result.error) {
        setError(true)
        setPin('')
        setLoading(false)
      } else {
        router.push(safeInternalPath(result.redirectTo))
      }
    } catch {
      setError(true)
      setPin('')
      setLoading(false)
    }
  }

  const pinDots = Array.from({ length: Math.max(6, pin.length) }, (_, i) =>
    i < pin.length ? '●' : '○'
  )

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value.replace(/\D/g, '').slice(0, MAX_PIN_DIGITS)
    setPin(val)
    setError(false)
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col items-center gap-8 w-80">
      <div className="text-center">
        <h1 className="text-[var(--fc-text)] text-xl font-semibold">Fastlane Compass</h1>
        <p className="text-slate-400 text-sm mt-1">Acceso de desarrollo</p>
      </div>

      {/* Indicador PIN */}
      <div className={`flex ${pin.length > 8 ? 'gap-1.5' : 'gap-3'} items-center justify-center`}>
        {pinDots.map((dot, i) => (
          <span
            key={i}
            className={`text-2xl font-mono transition-colors ${
              i < pin.length ? 'text-[var(--fc-text)]' : 'text-slate-600'
            }`}
          >
            {dot}
          </span>
        ))}
      </div>

      {error && (
        <p className="text-red-400 text-sm text-center -mt-4">PIN incorrecto</p>
      )}

      {/* Input oculto para soportar autofill + teclado físico */}
      <input
        ref={inputRef}
        type="password"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="one-time-code"
        value={pin}
        onChange={handleInputChange}
        className="absolute opacity-0 pointer-events-none"
        autoFocus
      />

      {/* Teclado numérico */}
      <div className="w-full max-w-[260px]">
        {KEYS.map((row, ri) => (
          <div key={ri} className="flex gap-2 mb-2 justify-center">
            {row.map((key) =>
              key === '' ? (
                <div key="empty" className="w-[76px] h-[52px]" />
              ) : (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleKey(key)}
                  className={`w-[76px] h-[52px] rounded-xl text-lg font-medium transition-all active:scale-95 ${
                    key === '⌫'
                      ? 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                      : 'bg-slate-800 text-[var(--fc-text)] hover:bg-slate-700'
                  }`}
                >
                  {key}
                </button>
              )
            )}
          </div>
        ))}
      </div>

      {/* Botón entrar */}
      <button
        type="submit"
        disabled={loading || pin.length < MIN_PIN_DIGITS}
        className="w-full max-w-[260px] bg-[var(--fc-warn)] text-[var(--fc-warn-ink)] font-semibold rounded-xl py-3.5 text-[15px] hover:bg-[var(--fc-warn)] active:bg-[var(--fc-warn)] transition-all disabled:opacity-30 disabled:cursor-not-allowed"
      >
        {loading ? 'Verificando...' : 'Entrar'}
      </button>
    </form>
  )
}

export default function DevLogin() {
  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--fc-bg)' }}>
      <Suspense>
        <DevLoginForm />
      </Suspense>
    </div>
  )
}
