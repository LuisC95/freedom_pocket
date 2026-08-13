'use client'

import { useState, useTransition } from 'react'
import { updateSettings } from '../actions'
import { useTheme, type ThemePreference } from '@/hooks'
import type { SettingsPreferences } from '../types'

interface Props {
  preferences: SettingsPreferences
  onBack: () => void
}

// El tema NO viaja a la base: es una preferencia del dispositivo, no de la
// cuenta. Vive en localStorage y por eso queda fuera del form que se guarda.
const TEMAS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
]

const CURRENCIES = ['USD', 'COP', 'EUR', 'MXN']
const TIMEZONES = [
  { value: 'America/New_York', label: 'New York (ET)' },
  { value: 'America/Bogota', label: 'Bogotá (COT)' },
  { value: 'America/Mexico_City', label: 'Ciudad de México (CST)' },
  { value: 'Europe/Madrid', label: 'Madrid (CET)' },
]
const PAYMENT_SOURCES = [
  { value: 'cash_debit', label: 'Efectivo / Débito' },
  { value: 'credit_card', label: 'Tarjeta de crédito' },
]

export function PreferencesDetail({ preferences, onBack }: Props) {
  const [currency, setCurrency] = useState(preferences.base_currency)
  const [timezone, setTimezone] = useState(preferences.timezone)
  const [workingDays, setWorkingDays] = useState(String(preferences.working_days_per_week))
  const [paymentSource, setPaymentSource] = useState(preferences.default_payment_source)
  const [saved, setSaved] = useState(false)
  const [isPending, startTransition] = useTransition()
  const { theme, setTheme } = useTheme()

  function handleSubmit() {
    const fd = new FormData()
    fd.set('base_currency', currency)
    fd.set('timezone', timezone)
    fd.set('working_days_per_week', workingDays)
    fd.set('default_payment_source', paymentSource)

    startTransition(async () => {
      await updateSettings(fd)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    })
  }

  return (
    <>
      <div className="detail-header-fc">
        <button className="back-btn-fc" onClick={onBack}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16 }}>
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Atrás
        </button>
        <span className="detail-title-fc">Preferencias</span>
      </div>

      <div className="detail-body-fc">
        {/* Apariencia. Se aplica al tocar, sin pasar por "Guardar cambios":
            el resultado se ve en la misma pantalla, así que confirmarlo sería
            pedir dos pasos para algo que ya es su propia vista previa. */}
        <div className="form-group-fc">
          <label className="fc-label-micro">Apariencia</label>
          <div
            style={{
              display: 'flex', gap: 4, padding: 4, marginTop: 6,
              borderRadius: 'var(--fc-radius-lg)', background: 'var(--fc-surface-2)',
            }}
          >
            {TEMAS.map(t => {
              const activo = theme === t.value
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setTheme(t.value)}
                  aria-pressed={activo}
                  style={{
                    flex: '1 1 0', padding: '9px 12px', border: 'none', cursor: 'pointer',
                    borderRadius: 'var(--fc-radius-md)',
                    fontFamily: 'var(--font-sans)', fontSize: 13, fontWeight: 600,
                    background: activo ? 'var(--fc-accent-soft)' : 'transparent',
                    color: activo ? 'var(--fc-accent)' : 'var(--fc-text-2)',
                    transition: 'background .15s, color .15s',
                  }}
                >
                  {t.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="form-group-fc">
          <label className="fc-label-micro">Moneda base</label>
          <div className="settings-select-wrap">
            <select className="fc-input settings-select" value={currency} onChange={e => setCurrency(e.target.value)}>
              {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="form-group-fc">
          <label className="fc-label-micro">Zona horaria</label>
          <div className="settings-select-wrap">
            <select className="fc-input settings-select" value={timezone} onChange={e => setTimezone(e.target.value)}>
              {TIMEZONES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
        </div>

        <div className="form-group-fc">
          <label className="fc-label-micro">Días laborales por semana</label>
          <div className="settings-select-wrap">
            <select className="fc-input settings-select" value={workingDays} onChange={e => setWorkingDays(e.target.value)}>
              {[4, 5, 6, 7].map(d => <option key={d} value={d}>{d} días</option>)}
            </select>
          </div>
        </div>

        <div className="form-group-fc">
          <label className="fc-label-micro">Método de pago por defecto</label>
          <div className="settings-select-wrap">
            <select className="fc-input settings-select" value={paymentSource} onChange={e => setPaymentSource(e.target.value)}>
              {PAYMENT_SOURCES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </div>
        </div>

        <button
          className="fc-btn-primary"
          style={{ width: '100%', marginTop: 24 }}
          onClick={handleSubmit}
          disabled={isPending}
        >
          {saved ? 'Guardado ✓' : isPending ? 'Guardando...' : 'Guardar cambios'}
        </button>
      </div>
    </>
  )
}
