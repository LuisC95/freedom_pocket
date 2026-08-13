'use client'

import { useState } from 'react'
import Link from 'next/link'
import { signUp } from '@/actions/auth'

export default function RegisterPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const result = await signUp({ email, password, inviteCode })
    if (result && 'error' in result) {
      setError(result.error)
      setLoading(false)
    }
  }

  const inputStyle = {
    background: 'var(--fc-surface-2)',
    border: '1px solid var(--fc-line)',
    color: 'var(--fc-text)',
    fontFamily: 'var(--font-sans)',
  }

  return (
    <div>
      {/* Logo */}
      <div className="flex flex-col items-center mb-8">
        <div
          className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 font-bold text-[var(--fc-accent-ink)] text-lg"
          style={{ backgroundColor: 'var(--fc-accent)', fontFamily: 'var(--font-mono)' }}
        >
          FC
        </div>
        <h1 className="text-xl font-semibold" style={{ color: 'var(--fc-text)', fontFamily: 'var(--font-sans)' }}>
          Crear cuenta
        </h1>
        <p className="text-sm mt-1" style={{ color: 'var(--fc-text-2)' }}>
          Necesitas un código de invitación
        </p>
      </div>

      {/* Card */}
      <div
        className="rounded-2xl p-6 border"
        style={{
          background: 'var(--fc-surface)',
          borderColor: 'var(--fc-line)',
        }}
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--fc-text-2)', fontFamily: 'var(--font-sans)' }}>
              Email
            </label>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none transition-colors"
              style={inputStyle}
              onFocus={e => e.currentTarget.style.borderColor = 'var(--fc-accent)'}
              onBlur={e => e.currentTarget.style.borderColor = 'var(--fc-line)'}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--fc-text-2)', fontFamily: 'var(--font-sans)' }}>
              Contraseña
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              minLength={8}
              className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none transition-colors"
              style={inputStyle}
              onFocus={e => e.currentTarget.style.borderColor = 'var(--fc-accent)'}
              onBlur={e => e.currentTarget.style.borderColor = 'var(--fc-line)'}
            />
            <p className="text-xs" style={{ color: 'var(--fc-text-3)' }}>Mínimo 8 caracteres</p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--fc-text-2)', fontFamily: 'var(--font-sans)' }}>
              Código de invitación
            </label>
            <input
              type="text"
              value={inviteCode}
              onChange={e => setInviteCode(e.target.value.toUpperCase())}
              required
              placeholder="XXXXXXXX"
              className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none transition-colors tracking-widest"
              style={{ ...inputStyle, fontFamily: 'var(--font-mono)' }}
              onFocus={e => e.currentTarget.style.borderColor = 'var(--fc-accent)'}
              onBlur={e => e.currentTarget.style.borderColor = 'var(--fc-line)'}
            />
          </div>

          {error && (
            <p className="text-xs text-center" style={{ color: 'var(--fc-danger)' }}>{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl py-3 text-sm font-semibold transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed mt-1"
            style={{
              backgroundColor: 'var(--fc-accent)',
              color: 'var(--fc-accent-ink)',
              fontFamily: 'var(--font-sans)',
            }}
          >
            {loading ? 'Creando cuenta...' : 'Crear cuenta'}
          </button>
        </form>
      </div>

      <p className="text-center text-xs mt-4" style={{ color: 'var(--fc-text-3)' }}>
        ¿Ya tienes cuenta?{' '}
        <Link href="/login" className="transition-colors" style={{ color: 'var(--fc-accent)' }}>
          Inicia sesión
        </Link>
      </p>
    </div>
  )
}
