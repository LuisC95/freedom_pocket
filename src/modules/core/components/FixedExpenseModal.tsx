'use client'

import { useState, useTransition } from 'react'
import { createRecurringTemplate, updateRecurringTemplate } from '@/modules/dashboard/actions'
import type { CreditCardOption, RecurringFrequency, RecurringTemplate, TransactionCategory } from '@/modules/dashboard/types'
import type { LiquidityAccount } from '@/types/liquidity'
import { FREQ_OPTIONS, campoDelDia, textoDeVencimiento } from '@/modules/dashboard/lib/recurrencia'

interface FixedExpenseModalProps {
  template?: RecurringTemplate
  categories: TransactionCategory[]
  liquidityAccounts: LiquidityAccount[]
  /** Un gasto fijo puede cobrarse a una tarjeta en vez de salir de una cuenta. */
  creditCardOptions: CreditCardOption[]
  onClose: () => void
  onSaved: () => void
}

const FIELD = 'w-full px-3 py-2.5 rounded-lg border border-[var(--fc-line)] text-[14px] text-[var(--fc-text)] focus:outline-none focus:border-[var(--fc-accent)] transition-colors bg-[var(--fc-surface-2)]%]'
const NUM = `${FIELD} font-mono`
const LABEL = 'block text-[11px] uppercase tracking-widest text-[var(--fc-text-2)] mb-1'
const DIAS_SEMANA_OPC = [[1,'Lunes'],[2,'Martes'],[3,'Miércoles'],[4,'Jueves'],[5,'Viernes'],[6,'Sábado'],[7,'Domingo']] as const
const MESES_OPC = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']
const HELP = 'text-[10px] text-[var(--fc-text-2)] mt-1 leading-snug'

/**
 * Alta y edición de gastos fijos: renta, seguros, suscripciones.
 *
 * Guardan en recurring_templates, NO en liabilities — no son deuda y no deben
 * sumar al saldo que debés. Hasta ahora los recurrentes solo se podían crear
 * desde el check "es recurrente" de AddTransactionModal, que exige registrar
 * un gasto en el momento; esto los da de alta sueltos.
 */
export function FixedExpenseModal({
  template, categories, liquidityAccounts, creditCardOptions, onClose, onSaved,
}: FixedExpenseModalProps) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const [form, setForm] = useState({
    name: template?.name ?? '',
    amount: template?.amount?.toString() ?? '',
    frequency: (template?.frequency ?? 'monthly') as RecurringFrequency,
    day_of_month: template?.day_of_month?.toString() ?? '',
    month_of_year: template?.month_of_year?.toString() ?? '1',
    custom_interval_days: template?.custom_interval_days?.toString() ?? '30',
    category_id: template?.category_id ?? categories[0]?.id ?? '',
    liquidity_asset_id: template?.liquidity_asset_id ?? liquidityAccounts[0]?.id ?? '',
    payment_source: (template?.payment_source ?? 'cash_debit') as 'cash_debit' | 'credit_card',
    liability_id: template?.liability_id ?? creditCardOptions[0]?.id ?? '',
  })
  const conTarjeta = form.payment_source === 'credit_card'
  const sinTarjetas = creditCardOptions.length === 0
  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }))

  // Qué significa el campo del día cambia según la frecuencia: día del mes,
  // día de la semana, o cantidad de días.
  const campo = campoDelDia(form.frequency)
  const dia = parseInt(form.day_of_month, 10)
  const topeDia = campo === 'dia_semana' ? 7 : 31
  const diaValido = campo === 'ninguno'
    ? true
    : Number.isInteger(dia) && dia >= 1 && dia <= topeDia

  const previa = diaValido
    ? textoDeVencimiento({
        frequency: form.frequency,
        day_of_month: campo === 'ninguno' ? 1 : dia,
        month_of_year: parseInt(form.month_of_year, 10) || 1,
        custom_interval_days: parseInt(form.custom_interval_days, 10) || 30,
        last_confirmed_at: null,
      })
    : null

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const monto = parseFloat(form.amount)
    if (!form.name.trim()) return setError('El nombre es requerido')
    if (isNaN(monto) || monto <= 0) return setError('El monto debe ser mayor a 0')
    if (!diaValido) {
      return setError(campo === 'dia_semana'
        ? 'Elegí un día de la semana'
        : `El día debe estar entre 1 y ${topeDia}`)
    }
    if (campo === 'intervalo' && !(parseInt(form.custom_interval_days, 10) > 0)) {
      return setError('El intervalo debe ser mayor a 0 días')
    }
    if (!form.category_id) return setError('Elegí una categoría')
    if (conTarjeta && !form.liability_id) return setError('Elegí la tarjeta a la que se carga')
    if (!conTarjeta && !form.liquidity_asset_id) return setError('Elegí la cuenta de la que sale')

    const payload = {
      name: form.name.trim(),
      type: 'expense' as const,
      amount: monto,
      currency: 'USD',
      frequency: form.frequency,
      day_of_month: campo === 'ninguno' ? 1 : dia,
      month_of_year: form.frequency === 'annual' ? parseInt(form.month_of_year, 10) : null,
      custom_interval_days: campo === 'intervalo' ? parseInt(form.custom_interval_days, 10) : null,
      category_id: form.category_id,
      payment_source: form.payment_source,
      liquidity_asset_id: conTarjeta ? null : form.liquidity_asset_id,
      liability_id: conTarjeta ? form.liability_id : null,
    }

    startTransition(async () => {
      const res = template
        ? await updateRecurringTemplate(template.id, payload)
        : await createRecurringTemplate(payload)
      if (res.error) return setError(res.error)
      onSaved()
    })
  }

  return (
    <div className="brujula-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 px-4 backdrop-blur-sm">
      <div className="brujula-modal-card w-full max-w-md bg-[var(--fc-surface)] rounded-2xl p-6 shadow-xl max-h-[90vh] overflow-y-auto border border-[var(--fc-line)]">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-[15px] font-semibold text-[var(--fc-text)]">
            {template ? 'Editar gasto fijo' : 'Nuevo gasto fijo'}
          </h2>
          <button onClick={onClose} className="text-[var(--fc-text-2)] hover:text-[var(--fc-text)] transition-colors text-xl leading-none">×</button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className={LABEL}>Nombre</label>
            <input type="text" value={form.name} onChange={e => set('name', e.target.value)}
              placeholder="Ej: Renta, Seguro del auto, Seguro médico" className={FIELD} />
          </div>

          <div className="brujula-form-grid grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL}>Monto mensual</label>
              <input type="number" value={form.amount} onChange={e => set('amount', e.target.value)}
                placeholder="0.00" min="0" step="0.01" className={NUM} />
            </div>
            <div>
              <label className={LABEL}>Cada cuánto</label>
              <select value={form.frequency} onChange={e => set('frequency', e.target.value)} className={FIELD}>
                {FREQ_OPTIONS.map(o => (
                  <option key={o.value} value={o.value} className="bg-[var(--fc-surface)]">{o.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* El campo cambia según la frecuencia: día del mes, día de la semana
              o cantidad de días. Antes solo se podían crear mensuales. */}
          {campo !== 'ninguno' && (
            <div className="brujula-form-grid grid grid-cols-2 gap-3">
              {campo === 'dia_semana' && (
                <div>
                  <label className={LABEL}>Qué día</label>
                  <select value={form.day_of_month} onChange={e => set('day_of_month', e.target.value)} className={FIELD}>
                    <option value="" className="bg-[var(--fc-surface)]">Elegí un día…</option>
                    {DIAS_SEMANA_OPC.map(([v, l]) => (
                      <option key={v} value={v} className="bg-[var(--fc-surface)]">{l}</option>
                    ))}
                  </select>
                </div>
              )}

              {campo === 'dia_mes' && (
                <div>
                  <label className={LABEL}>Qué día del mes</label>
                  <input type="number" value={form.day_of_month} onChange={e => set('day_of_month', e.target.value)}
                    placeholder="Ej: 1" min="1" max="31" step="1" className={NUM} />
                </div>
              )}

              {campo === 'intervalo' && (
                <div>
                  <label className={LABEL}>Cada cuántos días</label>
                  <input type="number" value={form.custom_interval_days} onChange={e => set('custom_interval_days', e.target.value)}
                    placeholder="Ej: 45" min="1" step="1" className={NUM} />
                </div>
              )}

              {form.frequency === 'annual' && (
                <div>
                  <label className={LABEL}>Qué mes</label>
                  <select value={form.month_of_year} onChange={e => set('month_of_year', e.target.value)} className={FIELD}>
                    {MESES_OPC.map((m, i) => (
                      <option key={m} value={i + 1} className="bg-[var(--fc-surface)]">{m}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {previa && <p className={HELP}>{previa}</p>}

          <div>
            <label className={LABEL}>Cómo se paga</label>
            <div className="grid grid-cols-2 gap-1.5">
              {([['cash_debit', 'De una cuenta'], ['credit_card', 'Con tarjeta']] as const).map(([val, label]) => {
                // Sin tarjetas cargadas no hay a qué cobrarlo: se deshabilita
                // con el motivo a la vista en vez de dejar elegir algo que no guarda.
                const bloqueado = val === 'credit_card' && sinTarjetas
                return (
                  <button key={val} type="button" disabled={bloqueado}
                    onClick={() => !bloqueado && set('payment_source', val)}
                    className={`py-2 rounded-lg text-[11px] font-medium border transition-colors ${
                      form.payment_source === val
                        ? 'bg-[var(--fc-accent)] text-[var(--fc-accent-ink)] border-[var(--fc-accent)]'
                        : bloqueado
                          ? 'bg-[var(--fc-surface-2)]%] text-[var(--fc-text-2)] border-[var(--fc-line)]%] cursor-not-allowed'
                          : 'bg-[var(--fc-surface-2)]%] text-[var(--fc-text-2)] border-[var(--fc-line)] hover:border-[var(--fc-accent)]'
                    }`}>
                    {label}
                  </button>
                )
              })}
            </div>
            {sinTarjetas && (
              <p className={HELP}>Para cobrarlo a una tarjeta necesitás tener al menos una cargada.</p>
            )}
          </div>

          {conTarjeta ? (
            <div>
              <label className={LABEL}>Se carga a</label>
              <select value={form.liability_id} onChange={e => set('liability_id', e.target.value)} className={FIELD}>
                <option value="" className="bg-[var(--fc-surface)]">Elegí una tarjeta…</option>
                {creditCardOptions.map(c => (
                  <option key={c.id} value={c.id} className="bg-[var(--fc-surface)]">{c.name}</option>
                ))}
              </select>
              <p className={HELP}>Al registrarlo, el monto se suma a la deuda de esa tarjeta.</p>
            </div>
          ) : (
            <div>
              <label className={LABEL}>Sale de</label>
              <select value={form.liquidity_asset_id} onChange={e => set('liquidity_asset_id', e.target.value)} className={FIELD}>
                {liquidityAccounts.map(a => (
                  <option key={a.id} value={a.id} className="bg-[var(--fc-surface)]">{a.name}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className={LABEL}>Categoría</label>
            <select value={form.category_id} onChange={e => set('category_id', e.target.value)} className={FIELD}>
              {categories.map(c => (
                <option key={c.id} value={c.id} className="bg-[var(--fc-surface)]">{c.name}</option>
              ))}
            </select>
          </div>

          <p className={HELP}>
            Los gastos fijos no son deuda: no suman a tu total de deudas ni afectan tu patrimonio neto.
          </p>

          {error && <p className="text-[var(--fc-danger)] text-[12px]">{error}</p>}

          <div className="brujula-modal-actions flex gap-3 pt-1">
            <button type="button" onClick={onClose} disabled={pending}
              className="flex-1 py-2.5 rounded-xl border border-[var(--fc-line)] text-[13px] font-medium text-[var(--fc-text-2)] hover:text-[var(--fc-text)] transition-colors">
              Cancelar
            </button>
            <button type="submit" disabled={pending}
              className="flex-1 py-2.5 rounded-xl bg-[var(--fc-accent)] text-[var(--fc-accent-ink)] text-[13px] font-medium hover:bg-[var(--fc-accent)] transition-colors disabled:opacity-60">
              {pending ? 'Guardando…' : template ? 'Guardar' : 'Agregar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
