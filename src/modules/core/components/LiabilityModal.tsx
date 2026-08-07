'use client'

import { useState, useTransition } from 'react'
import type { Liability, LiabilityInsert, LiabilityType } from '@/modules/brujula/types'
import { LIABILITY_TYPE_LABELS } from '@/modules/brujula/types'
import { createLiability, updateLiability } from '@/modules/brujula/actions'
import { colorDeEstado, getDebtStatus, textoVencimientoCorto } from '@/modules/core/lib/debt-status'
import type { LiquidityAccount } from '@/types/liquidity'

interface LiabilityModalProps {
  liability?: Liability
  /** Necesarias para elegir de qué cuenta se debita en modo automático. */
  liquidityAccounts: LiquidityAccount[]
  onClose: () => void
  onSaved: () => void
}

const NUM_CLASS = 'w-full px-3 py-2.5 rounded-lg border border-white/10 text-[14px] text-white focus:outline-none focus:border-[#3A9E6A] transition-colors font-mono bg-white/[6%]'
const LABEL_CLASS = 'block text-[11px] uppercase tracking-widest text-[#7A9A8A] mb-1'
const HELP_CLASS = 'text-[10px] text-[#7A9A8A] mt-1 leading-snug'

function esDiaValido(v: string): boolean {
  const n = parseInt(v, 10)
  return Number.isInteger(n) && n >= 1 && n <= 31
}

export function LiabilityModal({ liability, liquidityAccounts, onClose, onSaved }: LiabilityModalProps) {
  // Solo cuentas bancarias: los dos caminos de pago de deuda usan
  // allowCash: false y rechazarían un débito desde efectivo.
  const cuentasBancarias = liquidityAccounts.filter(a => a.liquidity_kind === 'bank')
  const sinCuentasBancarias = cuentasBancarias.length === 0
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const [form, setForm] = useState({
    name:              liability?.name ?? '',
    liability_type:    liability?.liability_type ?? 'personal_loan' as LiabilityType,
    current_balance:   liability?.current_balance?.toString() ?? '',
    currency:          liability?.currency ?? 'USD',
    credit_limit:      liability?.credit_limit?.toString() ?? '',
    interest_rate_pct: liability?.interest_rate_pct?.toString() ?? '',
    monthly_payment:   liability?.monthly_payment?.toString() ?? '',
    notes:             liability?.notes ?? '',
    // ── Ciclo de pago: alimenta el motor de urgencia de la Home ──
    due_day:           liability?.due_day?.toString() ?? '',
    statement_day:     liability?.statement_day?.toString() ?? '',
    payment_mode:      liability?.payment_mode ?? 'manual',
    minimum_payment:   liability?.minimum_payment?.toString() ?? '',
    late_fee_amount:   liability?.late_fee_amount?.toString() ?? '',
    last_four:         liability?.last_four ?? '',
    auto_debit_asset_id: liability?.auto_debit_asset_id ?? '',
  })

  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }))
  const isCreditCard = form.liability_type === 'credit_card'
  const balance = parseFloat(form.current_balance)
  const creditLimit = parseFloat(form.credit_limit)
  const hasCreditLimit = isCreditCard && form.credit_limit !== '' && !isNaN(creditLimit) && creditLimit > 0
  const utilizationPct = hasCreditLimit && !isNaN(balance)
    ? Math.min((balance / creditLimit) * 100, 999)
    : 0
  const availableCredit = hasCreditLimit && !isNaN(balance)
    ? Math.max(creditLimit - balance, 0)
    : 0

  // Vista previa en vivo: qué estado tendría HOY la deuda con el ciclo cargado.
  // Usa el mismo motor que la Home, así que lo que muestra el chip es
  // exactamente lo que vas a ver en la pantalla de operación.
  const previa = (() => {
    if (!form.due_day || !esDiaValido(form.due_day)) return null
    const { status, daysUntilDue } = getDebtStatus(
      {
        ...(liability ?? ({} as Liability)),
        due_day: parseInt(form.due_day, 10),
        payment_mode: form.payment_mode as 'manual' | 'auto',
        last_paid_cycle: liability?.last_paid_cycle ?? null,
      } as Liability,
      new Date()
    )
    return {
      status,
      texto: textoVencimientoCorto(status, daysUntilDue),
      color: colorDeEstado(status, daysUntilDue),
    }
  })()

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!form.name.trim()) return setError('El nombre es requerido')
    if (isNaN(balance) || balance < 0) return setError('El saldo debe ser ≥ 0')
    if (isCreditCard && form.credit_limit) {
      if (isNaN(creditLimit) || creditLimit < 0) return setError('El límite debe ser ≥ 0')
    }
    // Los días deben caer en 1–31: la DB tiene un CHECK y rechazaría el insert
    // con un error de Postgres en vez de un mensaje entendible.
    if (form.due_day && !esDiaValido(form.due_day)) {
      return setError('El día de vencimiento debe estar entre 1 y 31')
    }
    if (form.statement_day && !esDiaValido(form.statement_day)) {
      return setError('El día de corte debe estar entre 1 y 31')
    }
    if (form.last_four && !/^[0-9]{4}$/.test(form.last_four)) {
      return setError('Los últimos 4 dígitos deben ser exactamente 4 números')
    }
    // Si se debita solo, tiene que salir de algún lado: sin esto no hay forma
    // de registrar el cargo cuando lo verifiques.
    if (form.payment_mode === 'auto' && !form.auto_debit_asset_id) {
      return setError('Elegí la cuenta de la que se debita')
    }

    const payload: Omit<LiabilityInsert, 'user_id'> = {
      name:              form.name.trim(),
      liability_type:    form.liability_type,
      current_balance:   balance,
      currency:          form.currency,
      balance_in_usd:    form.currency === 'USD' ? balance : null,
      credit_limit:      isCreditCard && form.credit_limit ? creditLimit : null,
      interest_rate_pct: form.interest_rate_pct ? parseFloat(form.interest_rate_pct) : null,
      monthly_payment:   form.monthly_payment ? parseFloat(form.monthly_payment) : null,
      is_active:         true,
      is_shared:         false,
      household_id:      null,
      notes:             form.notes.trim() || null,
      due_day:           form.due_day ? parseInt(form.due_day, 10) : null,
      statement_day:     form.statement_day ? parseInt(form.statement_day, 10) : null,
      payment_mode:      form.payment_mode as 'manual' | 'auto',
      minimum_payment:   form.minimum_payment ? parseFloat(form.minimum_payment) : null,
      late_fee_amount:   form.late_fee_amount ? parseFloat(form.late_fee_amount) : null,
      last_four:         form.last_four.trim() || null,
      auto_debit_asset_id: form.payment_mode === 'auto' ? form.auto_debit_asset_id : null,
    }

    startTransition(async () => {
      const res = liability
        ? await updateLiability({ id: liability.id, ...payload })
        : await createLiability({ ...payload, user_id: '' })
      if (res.error) return setError(res.error)
      onSaved()
    })
  }

  return (
    <div className="brujula-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 px-4 backdrop-blur-sm">
      <div className="brujula-modal-card w-full max-w-md bg-[#1A2520] rounded-2xl p-6 shadow-xl max-h-[90vh] overflow-y-auto border border-white/10">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-[15px] font-semibold text-white">
            {liability ? 'Editar pasivo' : 'Nuevo pasivo'}
          </h2>
          <button onClick={onClose} className="text-[#7A9A8A] hover:text-white transition-colors text-xl leading-none">×</button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Nombre */}
          <div>
            <label className={LABEL_CLASS}>Nombre</label>
            <input type="text" value={form.name} onChange={e => set('name', e.target.value)}
              placeholder="Ej: Hipoteca casa, Tarjeta Visa" className={NUM_CLASS} />
          </div>

          {/* Tipo */}
          <div>
            <label className={LABEL_CLASS}>Tipo</label>
            <div className="brujula-option-grid grid grid-cols-3 gap-1.5">
              {(Object.entries(LIABILITY_TYPE_LABELS) as [LiabilityType, string][]).map(([val, label]) => (
                <button key={val} type="button" onClick={() => set('liability_type', val)}
                  className={`py-2 rounded-lg text-[11px] font-medium border transition-colors ${form.liability_type === val ? 'bg-[#E84434] text-white border-[#E84434]' : 'bg-white/[6%] text-[#7A9A8A] border-white/10 hover:border-[#E84434]'}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Saldo + Moneda */}
          <div>
            <label className={LABEL_CLASS}>Saldo actual</label>
            <div className="flex gap-2">
              <input type="number" value={form.current_balance} onChange={e => set('current_balance', e.target.value)}
                placeholder="0.00" min="0" step="0.01" className={`flex-1 ${NUM_CLASS}`} />
              <select value={form.currency} onChange={e => set('currency', e.target.value)}
                className="px-3 py-2.5 rounded-lg border border-white/10 text-[14px] text-white focus:outline-none focus:border-[#3A9E6A] bg-white/[6%]">
                {['USD','EUR','MXN','ARS','COP'].map(c => <option key={c} className="bg-[#1A2520]">{c}</option>)}
              </select>
            </div>
          </div>

          {isCreditCard && (
            <div className="rounded-xl border border-white/10 bg-white/[4%] p-3">
              <label className={LABEL_CLASS}>Límite de crédito</label>
              <input type="number" value={form.credit_limit} onChange={e => set('credit_limit', e.target.value)}
                placeholder="Ej: 5000.00" min="0" step="0.01" className={NUM_CLASS} />
              {hasCreditLimit && (
                <div className="mt-3">
                  <div className="flex items-center justify-between gap-3 mb-1.5">
                    <span className="text-[11px] text-[#7A9A8A]">Uso actual del límite</span>
                    <span className="font-mono text-[12px] font-semibold text-[#E84434]">{utilizationPct.toFixed(0)}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#E84434] transition-all"
                      style={{ width: `${Math.min(utilizationPct, 100)}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-[#7A9A8A] mt-1.5">
                    Disponible: {availableCredit.toLocaleString('en-US', { style: 'currency', currency: form.currency, minimumFractionDigits: 0 })}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Tasa + Pago mensual */}
          <div className="brujula-form-grid grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>Tasa interés (%)</label>
              <input type="number" value={form.interest_rate_pct} onChange={e => set('interest_rate_pct', e.target.value)}
                placeholder="5.0" min="0" step="0.01" className={NUM_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Pago mensual</label>
              <input type="number" value={form.monthly_payment} onChange={e => set('monthly_payment', e.target.value)}
                placeholder="0.00" min="0" step="0.01" className={NUM_CLASS} />
            </div>
          </div>

          {/* ── Ciclo de pago ── */}
          <div
            className="rounded-xl border p-3 space-y-3 transition-colors"
            style={{
              // El bloque entero toma el color del estado: la urgencia se ve
              // mientras la cargás, no recién cuando volvés a la Home.
              background: previa ? previa.color.bg : 'rgba(255,255,255,0.04)',
              borderColor: previa ? previa.color.border : 'rgba(255,255,255,0.10)',
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] uppercase tracking-widest text-[#3A9E6A]">Ciclo de pago</p>
              {previa && (
                <span className="flex items-center gap-1.5 text-[11px] shrink-0" style={{ color: previa.color.text }}>
                  <span className="inline-block rounded-full" style={{ width: 7, height: 7, background: previa.color.dot }} />
                  {previa.texto}
                </span>
              )}
            </div>

            {/* Vence y corte son DOS fechas distintas. Confundirlas es la causa
                más común de cobros sorpresa, por eso van explicadas. */}
            <div className="brujula-form-grid grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLASS}>Vence (día)</label>
                <input type="number" value={form.due_day} onChange={e => set('due_day', e.target.value)}
                  placeholder="Ej: 15" min="1" max="31" step="1" className={NUM_CLASS} />
                <p className={HELP_CLASS}>Último día para pagar sin cargo.</p>
              </div>
              <div>
                <label className={LABEL_CLASS}>Corte (día)</label>
                <input type="number" value={form.statement_day} onChange={e => set('statement_day', e.target.value)}
                  placeholder="Ej: 2" min="1" max="31" step="1" className={NUM_CLASS} />
                <p className={HELP_CLASS}>Cierre del estado de cuenta. No es la fecha de pago.</p>
              </div>
            </div>

            {form.due_day && esDiaValido(form.due_day) && (
              <p className="text-[10px] text-[#7A9A8A]">
                Si el mes no llega a ese día, vence el último día del mes.
              </p>
            )}

            {/* Modo de pago: separa "informarte" de "pedirte algo". */}
            <div>
              <label className={LABEL_CLASS}>Modo de pago</label>
              <div className="grid grid-cols-2 gap-1.5">
                {([['manual', 'Manual'], ['auto', 'Automático']] as const).map(([val, label]) => {
                  // Sin cuentas bancarias no hay de dónde debitar: se deshabilita
                  // con el motivo visible en vez de dejar elegir algo que no guarda.
                  const bloqueado = val === 'auto' && sinCuentasBancarias
                  return (
                    <button key={val} type="button" disabled={bloqueado}
                      onClick={() => !bloqueado && set('payment_mode', val)}
                      className={`py-2 rounded-lg text-[11px] font-medium border transition-colors ${
                        form.payment_mode === val
                          ? 'bg-[#2E7D52] text-white border-[#3A9E6A]'
                          : bloqueado
                            ? 'bg-white/[3%] text-[#7A9A8A]/40 border-white/[6%] cursor-not-allowed'
                            : 'bg-white/[6%] text-[#7A9A8A] border-white/10 hover:border-[#3A9E6A]'
                      }`}>
                      {label}
                    </button>
                  )
                })}
              </div>
              <p className={HELP_CLASS}>
                {sinCuentasBancarias
                  ? 'Para usar pago automático necesitás al menos una cuenta bancaria cargada.'
                  : form.payment_mode === 'auto'
                    ? 'Home solo te va a pedir que verifiques que el débito salió. Si no se registra en 3 días, te avisa.'
                    : 'Home te va a avisar antes del vencimiento para que pagues.'}
              </p>
            </div>

            {/* De dónde sale la plata. Solo en automático: es lo que permite
                registrar el cargo contra la cuenta correcta al verificarlo. */}
            {form.payment_mode === 'auto' && !sinCuentasBancarias && (
              <div>
                <label className={LABEL_CLASS}>Se debita de</label>
                <select
                  value={form.auto_debit_asset_id}
                  onChange={e => set('auto_debit_asset_id', e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-white/10 text-[14px] text-white focus:outline-none focus:border-[#3A9E6A] bg-white/[6%]"
                >
                  <option value="" className="bg-[#1A2520]">Elegí una cuenta…</option>
                  {cuentasBancarias.map(a => (
                    <option key={a.id} value={a.id} className="bg-[#1A2520]">
                      {a.name}
                    </option>
                  ))}
                </select>
                <p className={HELP_CLASS}>
                  Al verificar el débito, el cargo se descuenta de esta cuenta y queda registrado.
                </p>
              </div>
            )}

            <div className="brujula-form-grid grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLASS}>Pago mínimo</label>
                <input type="number" value={form.minimum_payment} onChange={e => set('minimum_payment', e.target.value)}
                  placeholder="0.00" min="0" step="0.01" className={NUM_CLASS} />
              </div>
              <div>
                <label className={LABEL_CLASS}>Cargo por atraso</label>
                <input type="number" value={form.late_fee_amount} onChange={e => set('late_fee_amount', e.target.value)}
                  placeholder="0.00" min="0" step="0.01" className={NUM_CLASS} />
              </div>
            </div>

            {isCreditCard && (
              <div>
                <label className={LABEL_CLASS}>Últimos 4 dígitos</label>
                <input type="text" inputMode="numeric" maxLength={4}
                  value={form.last_four}
                  onChange={e => set('last_four', e.target.value.replace(/\D/g, ''))}
                  placeholder="4432" className={NUM_CLASS} />
                <p className={HELP_CLASS}>Para reconocerla de un vistazo: &ldquo;Visa ·4432&rdquo;.</p>
              </div>
            )}
          </div>

          {/* Notas */}
          <div>
            <label className={LABEL_CLASS}>Notas (opcional)</label>
            <input type="text" value={form.notes} onChange={e => set('notes', e.target.value)}
              placeholder="Ej: Banco Chase, vence 2035" className={NUM_CLASS} />
          </div>

          {error && <p className="text-[#E84434] text-[12px]">{error}</p>}

          <div className="brujula-modal-actions flex gap-3 pt-1">
            <button type="button" onClick={onClose} disabled={pending}
              className="flex-1 py-2.5 rounded-xl border border-white/10 text-[13px] font-medium text-[#7A9A8A] hover:text-white transition-colors">
              Cancelar
            </button>
            <button type="submit" disabled={pending}
              className="flex-1 py-2.5 rounded-xl bg-[#2E7D52] text-white text-[13px] font-medium hover:bg-[#3A9E6A] transition-colors disabled:opacity-60">
              {pending ? 'Guardando…' : liability ? 'Guardar' : 'Agregar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
