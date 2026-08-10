'use client'

import { useState, useTransition } from 'react'
import { createRecurringTemplate, updateRecurringTemplate } from '@/modules/dashboard/actions'
import type { RecurringTemplate, TransactionCategory } from '@/modules/dashboard/types'
import type { LiquidityAccount } from '@/types/liquidity'
import { diasHastaVencimiento } from '@/modules/core/lib/debt-status'

interface FixedExpenseModalProps {
  template?: RecurringTemplate
  categories: TransactionCategory[]
  liquidityAccounts: LiquidityAccount[]
  onClose: () => void
  onSaved: () => void
}

const FIELD = 'w-full px-3 py-2.5 rounded-lg border border-white/10 text-[14px] text-white focus:outline-none focus:border-[#3A9E6A] transition-colors bg-white/[6%]'
const NUM = `${FIELD} font-mono`
const LABEL = 'block text-[11px] uppercase tracking-widest text-[#7A9A8A] mb-1'
const HELP = 'text-[10px] text-[#7A9A8A] mt-1 leading-snug'

/**
 * Alta y edición de gastos fijos: renta, seguros, suscripciones.
 *
 * Guardan en recurring_templates, NO en liabilities — no son deuda y no deben
 * sumar al saldo que debés. Hasta ahora los recurrentes solo se podían crear
 * desde el check "es recurrente" de AddTransactionModal, que exige registrar
 * un gasto en el momento; esto los da de alta sueltos.
 */
export function FixedExpenseModal({
  template, categories, liquidityAccounts, onClose, onSaved,
}: FixedExpenseModalProps) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const [form, setForm] = useState({
    name: template?.name ?? '',
    amount: template?.amount?.toString() ?? '',
    day_of_month: template?.day_of_month?.toString() ?? '',
    category_id: template?.category_id ?? categories[0]?.id ?? '',
    liquidity_asset_id: template?.liquidity_asset_id ?? liquidityAccounts[0]?.id ?? '',
  })
  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }))

  const dia = parseInt(form.day_of_month, 10)
  const diaValido = Number.isInteger(dia) && dia >= 1 && dia <= 31
  const dias = diaValido ? diasHastaVencimiento(dia, new Date()) : null

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const monto = parseFloat(form.amount)
    if (!form.name.trim()) return setError('El nombre es requerido')
    if (isNaN(monto) || monto <= 0) return setError('El monto debe ser mayor a 0')
    if (!diaValido) return setError('El día del mes debe estar entre 1 y 31')
    if (!form.category_id) return setError('Elegí una categoría')
    if (!form.liquidity_asset_id) return setError('Elegí la cuenta de la que sale')

    const payload = {
      name: form.name.trim(),
      type: 'expense' as const,
      amount: monto,
      currency: 'USD',
      frequency: 'monthly' as const,
      day_of_month: dia,
      category_id: form.category_id,
      payment_source: 'cash_debit' as const,
      liquidity_asset_id: form.liquidity_asset_id,
      liability_id: null,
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
      <div className="brujula-modal-card w-full max-w-md bg-[#1A2520] rounded-2xl p-6 shadow-xl max-h-[90vh] overflow-y-auto border border-white/10">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-[15px] font-semibold text-white">
            {template ? 'Editar gasto fijo' : 'Nuevo gasto fijo'}
          </h2>
          <button onClick={onClose} className="text-[#7A9A8A] hover:text-white transition-colors text-xl leading-none">×</button>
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
              <label className={LABEL}>Vence (día)</label>
              <input type="number" value={form.day_of_month} onChange={e => set('day_of_month', e.target.value)}
                placeholder="Ej: 1" min="1" max="31" step="1" className={NUM} />
              {dias != null && (
                <p className={HELP}>
                  {dias === 0 ? 'Vence hoy' : dias > 0 ? `Vence en ${dias} días` : `Venció hace ${Math.abs(dias)} días`}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className={LABEL}>Sale de</label>
            <select value={form.liquidity_asset_id} onChange={e => set('liquidity_asset_id', e.target.value)} className={FIELD}>
              {liquidityAccounts.map(a => (
                <option key={a.id} value={a.id} className="bg-[#1A2520]">{a.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={LABEL}>Categoría</label>
            <select value={form.category_id} onChange={e => set('category_id', e.target.value)} className={FIELD}>
              {categories.map(c => (
                <option key={c.id} value={c.id} className="bg-[#1A2520]">{c.name}</option>
              ))}
            </select>
          </div>

          <p className={HELP}>
            Los gastos fijos no son deuda: no suman a tu total de deudas ni afectan tu patrimonio neto.
          </p>

          {error && <p className="text-[#E84434] text-[12px]">{error}</p>}

          <div className="brujula-modal-actions flex gap-3 pt-1">
            <button type="button" onClick={onClose} disabled={pending}
              className="flex-1 py-2.5 rounded-xl border border-white/10 text-[13px] font-medium text-[#7A9A8A] hover:text-white transition-colors">
              Cancelar
            </button>
            <button type="submit" disabled={pending}
              className="flex-1 py-2.5 rounded-xl bg-[#2E7D52] text-white text-[13px] font-medium hover:bg-[#3A9E6A] transition-colors disabled:opacity-60">
              {pending ? 'Guardando…' : template ? 'Guardar' : 'Agregar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
