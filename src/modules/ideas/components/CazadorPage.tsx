'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { Observation, ObservationPattern, Streak } from '@/modules/ideas/types'
import { addObservation, deleteObservation } from '@/modules/ideas/actions/observations'
import { convertPatternToIdea } from '@/modules/ideas/actions/patterns'

interface Props {
  observations: Observation[]
  pattern:      ObservationPattern | null
  streak:       Streak
}

export function CazadorPage({ observations: initialObs, pattern, streak }: Props) {
  const router                          = useRouter()
  const [observations, setObservations] = useState(initialObs)
  const [input, setInput]               = useState('')
  const [error, setError]               = useState<string | null>(null)
  const [isPending, startTransition]    = useTransition()

  const handleAdd = () => {
    if (!input.trim() || isPending) return
    const content = input.trim()
    setInput('')
    setError(null)

    startTransition(async () => {
      const result = await addObservation({ content })
      if (result.ok) {
        setObservations(prev => [result.data, ...prev])
        router.refresh()
      } else {
        setError(result.error)
        setInput(content)
      }
    })
  }

  const handleDelete = (id: string) => {
    startTransition(async () => {
      const result = await deleteObservation(id)
      if (result.ok) setObservations(prev => prev.filter(o => o.id !== id))
    })
  }

  const handlePatternToIdea = () => {
    if (!pattern) return
    startTransition(async () => {
      const result = await convertPatternToIdea(pattern.id)
      if (result.ok) router.push('/ideas/banco')
    })
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Back */}
      <button
        onClick={() => router.push('/ideas')}
        style={{ background: 'none', border: 'none', color: 'var(--fc-text-2)', fontSize: 13, cursor: 'pointer', padding: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: 4, fontFamily: 'var(--font-sans)' }}
      >
        ← Volver
      </button>

      {/* Hero card */}
      <div className="glass-hero p-5">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
          <div>
            <div className="fc-label-micro mb-1">Cazador de Problemas</div>
            <h1 style={{ color: 'var(--fc-text)', fontSize: 20, fontWeight: 800, lineHeight: 1.2, fontFamily: 'var(--font-sans)' }}>
              Observa.<br />Registra. Acumula.
            </h1>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div className="glow-gold" style={{ fontFamily: 'var(--font-mono)', fontSize: 30, fontWeight: 800, color: 'var(--fc-warn)', lineHeight: 1 }}>
              {streak.current_count}
            </div>
            <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--fc-text-3)' }}>días seguidos</div>
          </div>
        </div>
        <div style={{ background: 'var(--fc-surface-3)', borderRadius: 10, padding: '10px 12px' }}>
          <div style={{ color: 'var(--fc-text)', fontSize: 12, fontWeight: 600, marginBottom: 2, fontFamily: 'var(--font-sans)' }}>👂 Misión de hoy</div>
          <div style={{ color: 'var(--fc-text-2)', fontSize: 12, fontFamily: 'var(--font-sans)' }}>Registra 1 queja real que escuches en tu entorno</div>
        </div>
      </div>

      {/* Input */}
      <div className="glass p-4">
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--fc-text)', marginBottom: 10, fontFamily: 'var(--font-sans)' }}>
          ¿Qué queja escuchaste hoy?
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleAdd()}
            placeholder="Escríbela tal como la escuchaste..."
            className="fc-input"
            style={{ padding: '10px 12px', fontSize: 12 }}
          />
          <button
            onClick={handleAdd}
            disabled={isPending || !input.trim()}
            style={{
              background: 'var(--fc-accent)',
              color: 'var(--fc-accent-ink)',
              border: '1px solid var(--fc-accent)',
              borderRadius: 10,
              padding: '10px 16px',
              fontSize: 16,
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 16px var(--fc-accent-soft)',
              opacity: isPending || !input.trim() ? 0.5 : 1,
            }}
          >
            +
          </button>
        </div>
        {error && <p style={{ marginTop: 8, fontSize: 11, color: 'var(--fc-danger)', fontFamily: 'var(--font-sans)' }}>{error}</p>}
      </div>

      {/* Patrón detectado */}
      {pattern && (
        <div style={{ borderLeft: '3px solid var(--fc-warn)', background: 'var(--fc-warn-soft)', borderRadius: 12, padding: '12px 14px', border: '1px solid var(--fc-warn)' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <span style={{ fontSize: 14 }}>✨</span>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--fc-warn)', marginBottom: 3, fontFamily: 'var(--font-sans)' }}>Patrón detectado por AI</div>
              <p style={{ fontSize: 12, color: 'var(--fc-text)', lineHeight: 1.5, fontFamily: 'var(--font-sans)' }}>
                <strong>{pattern.title}:</strong> {pattern.description}
              </p>
              <button
                onClick={handlePatternToIdea}
                disabled={isPending}
                style={{
                  marginTop: 8,
                  background: 'none',
                  border: '1px solid var(--fc-warn)',
                  color: 'var(--fc-warn)',
                  borderRadius: 8,
                  padding: '4px 10px',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontFamily: 'var(--font-sans)',
                  opacity: isPending ? 0.5 : 1,
                }}
              >
                Ver en mis ideas →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lista */}
      {observations.length > 0 && (
        <>
          <div className="fc-label-micro mt-1">Radar · {observations.length} observaciones</div>
          <div className="flex flex-col gap-2">
            {observations.map(o => (
              <div key={o.id} className="glass p-3.5">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: 13, color: 'var(--fc-text)', lineHeight: 1.4, marginBottom: 6, fontFamily: 'var(--font-sans)' }}>{o.content}</p>
                    {o.category && (
                      <span className="badge badge-accent">{o.category}</span>
                    )}
                  </div>
                  {o.potential_score != null && (
                    <div style={{ textAlign: 'center', minWidth: 46, flexShrink: 0 }}>
                      <div style={{
                        width: 46, height: 46, borderRadius: '50%',
                        background: `conic-gradient(var(--fc-accent-strong) ${o.potential_score}%, var(--fc-surface-3) 0)`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        boxShadow: o.potential_score >= 80 ? '0 0 12px var(--fc-accent-soft)' : 'none',
                      }}>
                        <div style={{
                          width: 34, height: 34, borderRadius: '50%',
                          background: 'var(--fc-surface)',
                          border: '1px solid var(--fc-line)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 10, fontWeight: 800,
                          color: o.potential_score >= 80 ? 'var(--fc-accent-strong)' : 'var(--fc-text-2)',
                          fontFamily: 'var(--font-mono)',
                        }}>
                          {o.potential_score}
                        </div>
                      </div>
                      <div style={{ fontSize: 9, color: 'var(--fc-text-3)', marginTop: 3, fontFamily: 'var(--font-sans)', letterSpacing: '0.02em' }}>potencial</div>
                    </div>
                  )}
                  <button
                    onClick={() => handleDelete(o.id)}
                    style={{ background: 'none', border: 'none', color: 'var(--fc-text-3)', cursor: 'pointer', fontSize: 16, lineHeight: 1 }}
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {observations.length === 0 && (
        <div className="fc-empty-state">
          <div style={{ marginBottom: 4, fontSize: 22 }}>👂</div>
          <p style={{ fontSize: 13, color: 'var(--fc-text-2)', fontFamily: 'var(--font-sans)' }}>
            Aún no tienes observaciones. Empieza escuchando quejas a tu alrededor.
          </p>
        </div>
      )}
    </div>
  )
}
