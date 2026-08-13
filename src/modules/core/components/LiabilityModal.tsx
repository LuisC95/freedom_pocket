'use client'

import { useState, useTransition } from 'react'
import { Hand, Zap } from 'lucide-react'
import type { Liability, LiabilityInsert, LiabilityType } from '@/modules/brujula/types'
import { LIABILITY_TYPE_LABELS } from '@/modules/brujula/types'
import { createLiability, updateLiability } from '@/modules/brujula/actions'
import { getDebtStatus, textoVencimientoCorto } from '@/modules/core/lib/debt-status'
import { iconoDeuda } from '@/modules/home/components/iconos'
import type { LiquidityAccount } from '@/types/liquidity'
import {
  ModalSheet, TipoChips, MontoHero, FilaCard, FilaInput, BorrarFila,
  Seccion, DiaStepper, ModoCard, useSecciones, useToast, money,
  type TipoOpcion,
} from './modal-kit'

interface LiabilityModalProps {
  liability?: Liability
  /** Necesarias para elegir de qué cuenta se debita en modo automático. */
  liquidityAccounts: LiquidityAccount[]
  onClose: () => void
  onSaved: () => void
  /** Si el padre lo pasa, en edición aparece la fila de borrado. */
  onDeleted?: () => void | Promise<void>
}

const MONEDAS = ['USD', 'EUR', 'MXN', 'ARS', 'COP']

/** Los seis tipos reales del dominio, con el mismo icono que usa la Home. */
const TIPOS: TipoOpcion<LiabilityType>[] = (
  Object.keys(LIABILITY_TYPE_LABELS) as LiabilityType[]
).map(v => ({
  value: v,
  // "Tarjeta de crédito" y "Préstamo estudiantil" no entran en un chip de 86px.
  label: v === 'credit_card' ? 'Tarjeta'
    : v === 'student_loan' ? 'Estudio'
    : v === 'personal_loan' ? 'Personal'
    : LIABILITY_TYPE_LABELS[v],
  icon: iconoDeuda(v),
}))

function esDiaValido(v: string): boolean {
  const n = parseInt(v, 10)
  return Number.isInteger(n) && n >= 1 && n <= 31
}

export function LiabilityModal({
  liability, liquidityAccounts, onClose, onSaved, onDeleted,
}: LiabilityModalProps) {
  // Solo cuentas bancarias: los dos caminos de pago de deuda usan
  // allowCash: false y rechazarían un débito desde efectivo.
  const cuentasBancarias = liquidityAccounts.filter(a => a.liquidity_kind === 'bank')
  const sinCuentasBancarias = cuentasBancarias.length === 0
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const { abiertas, toggle } = useSecciones()
  const { toast, flash } = useToast()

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

  const set = (k: string, v: string) => {
    setForm(p => ({ ...p, [k]: v }))
    setError(null)
  }

  /** Suma o resta un día, topeado en 1–31. Sin valor previo arranca en hoy. */
  function pasoDia(k: 'due_day' | 'statement_day', delta: number) {
    const n = parseInt(form[k], 10)
    const base = Number.isInteger(n) ? n : (k === 'due_day' ? new Date().getDate() : 1)
    set(k, String(Math.min(31, Math.max(1, base + delta))))
  }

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
  // Umbral del kit: el uso de la tarjeta es un valor, y como valor pasa de
  // positivo a urgente. Antes la barra era roja incluso al 5%.
  const usoColor = utilizationPct > 60 ? 'var(--fc-danger)'
    : utilizationPct > 30 ? 'var(--fc-warn)'
    : 'var(--fc-accent)'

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
    const urgente = daysUntilDue != null && daysUntilDue <= 0
    const pronto = daysUntilDue != null && daysUntilDue > 0 && daysUntilDue <= 3
    return {
      texto: textoVencimientoCorto(status, daysUntilDue),
      fg: urgente ? 'var(--fc-danger)' : pronto ? 'var(--fc-warn)' : 'var(--fc-text-2)',
      pill: urgente ? 'var(--fc-danger-soft)' : pronto ? 'var(--fc-warn-soft)' : 'var(--fc-surface-3)',
      // El bloque entero toma el color del estado: la urgencia se ve mientras
      // lo cargás, no recién cuando volvés a la Home.
      bloque: urgente ? 'var(--fc-danger-soft)' : pronto ? 'var(--fc-warn-soft)' : 'var(--fc-surface-2)',
    }
  })()

  function handleSubmit() {
    setError(null)
    if (!form.name.trim()) return setError('Ponle un nombre para reconocerla en la lista.')
    if (isNaN(balance) || balance < 0) return setError('El saldo tiene que ser un número mayor o igual a 0.')
    if (isCreditCard && form.credit_limit) {
      if (isNaN(creditLimit) || creditLimit < 0) return setError('El límite tiene que ser mayor o igual a 0.')
    }
    // Los días deben caer en 1–31: la DB tiene un CHECK y rechazaría el insert
    // con un error de Postgres en vez de un mensaje entendible.
    if (form.due_day && !esDiaValido(form.due_day)) {
      return setError('El día de vencimiento va del 1 al 31.')
    }
    if (form.statement_day && !esDiaValido(form.statement_day)) {
      return setError('El día de corte va del 1 al 31.')
    }
    if (form.last_four && !/^[0-9]{4}$/.test(form.last_four)) {
      return setError('Los últimos 4 son exactamente 4 números.')
    }
    // Si se debita solo, tiene que salir de algún lado: sin esto no hay forma
    // de registrar el cargo cuando lo verifiques.
    if (form.payment_mode === 'auto' && !form.auto_debit_asset_id) {
      return setError('Elegí de qué cuenta se debita.')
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
      flash(liability ? 'Guardado' : 'Deuda agregada', `${form.name.trim()} · ${money(balance)}`, onSaved)
    })
  }

  const resumenCostos = [
    form.interest_rate_pct ? `${form.interest_rate_pct}%` : null,
    form.minimum_payment ? `mín ${money(parseFloat(form.minimum_payment) || 0)}` : null,
  ].filter(Boolean).join(' · ') || '—'

  const resumenDetalles = form.last_four ? `·${form.last_four}` : (form.notes || '—')

  return (
    <ModalSheet
      titulo={liability ? 'Editar deuda' : 'Nueva deuda'}
      onClose={onClose}
      error={error}
      ctaLabel={pending ? 'Guardando…' : liability ? 'Guardar' : 'Agregar deuda'}
      onCta={handleSubmit}
      ctaDisabled={pending}
      toast={toast}
    >
      <TipoChips opciones={TIPOS} valor={form.liability_type} onChange={v => set('liability_type', v)} />

      <MontoHero
        label="Saldo"
        valor={form.current_balance}
        onChange={v => set('current_balance', v)}
        moneda={form.currency}
        monedas={MONEDAS}
        onMoneda={m => set('currency', m)}
      >
        {isCreditCard && (
          <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--fc-line)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--fc-text-2)' }}>Límite</div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, flex: '0 0 auto' }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 16, color: 'var(--fc-text-3)' }}>$</span>
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="0"
                  min="0"
                  step="0.01"
                  value={form.credit_limit}
                  onChange={e => set('credit_limit', e.target.value)}
                  style={{
                    width: 110, background: 'transparent', border: 'none', padding: 0,
                    outline: 'none', textAlign: 'right', color: 'var(--fc-text)',
                    fontFamily: 'var(--font-mono)', fontSize: 20, fontWeight: 500,
                  }}
                />
              </div>
            </div>

            {hasCreditLimit && (
              <div style={{ marginTop: 12 }}>
                <div style={{ height: 8, borderRadius: 4, background: 'var(--fc-surface-3)', overflow: 'hidden' }}>
                  <div style={{
                    width: `${Math.min(utilizationPct, 100)}%`, height: '100%',
                    borderRadius: 4, background: usoColor, transition: 'width .2s, background .2s',
                  }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginTop: 9 }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 15, fontWeight: 500, color: usoColor }}>
                    {Math.round(utilizationPct)}% usado
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--fc-text-3)' }}>
                    {money(availableCredit)} libres
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </MontoHero>

      <FilaCard>
        <FilaInput primera label="Nombre" valor={form.name} onChange={v => set('name', v)} placeholder="Visa" />
      </FilaCard>

      {/* ── Ciclo ── */}
      <div style={{
        marginTop: 12, padding: '16px 16px 18px', borderRadius: 20,
        background: previa?.bloque ?? 'var(--fc-surface-2)', transition: 'background .18s',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--fc-text)' }}>Ciclo</div>
          {previa && (
            <div style={{
              flex: '0 0 auto', padding: '5px 11px', borderRadius: 999,
              fontSize: 12, fontWeight: 600, color: previa.fg, background: previa.pill,
            }}>
              {previa.texto}
            </div>
          )}
        </div>

        {/* Vence y corte son DOS fechas distintas. Confundirlas es la causa
            más común de cobros sorpresa, por eso van explicadas abajo. */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 10, marginTop: 14 }}>
          <DiaStepper label="Vence" valor={form.due_day} onChange={v => set('due_day', v)} onPaso={d => pasoDia('due_day', d)} />
          <DiaStepper label="Corte" valor={form.statement_day} onChange={v => set('statement_day', v)} onPaso={d => pasoDia('statement_day', d)} />
        </div>
        <div style={{ marginTop: 10, fontSize: 12, fontWeight: 500, color: 'var(--fc-text-3)', lineHeight: 1.45 }}>
          Vence es el último día para pagar sin cargo. Corte es el cierre del estado de cuenta, no la fecha de pago.
          {form.due_day && esDiaValido(form.due_day) && ' Si el mes no llega a ese día, vence el último día del mes.'}
        </div>

        {/* Modo de pago: separa "informarte" de "pedirte algo". */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 10, marginTop: 12 }}>
          <ModoCard
            label="Manual"
            icono={Hand}
            on={form.payment_mode === 'manual'}
            onClick={() => set('payment_mode', 'manual')}
          />
          {/* Sin cuentas bancarias no hay de dónde debitar: se deshabilita con
              el motivo visible en vez de dejar elegir algo que no guarda. */}
          <ModoCard
            label="Automático"
            icono={Zap}
            on={form.payment_mode === 'auto'}
            disabled={sinCuentasBancarias}
            onClick={() => set('payment_mode', 'auto')}
          />
        </div>
        <div style={{ marginTop: 10, fontSize: 12, fontWeight: 500, color: 'var(--fc-text-3)', lineHeight: 1.45 }}>
          {sinCuentasBancarias
            ? 'Para usar pago automático necesitás al menos una cuenta bancaria cargada.'
            : form.payment_mode === 'auto'
              ? 'Solo te pedimos verificar que el débito salió. Si no se registra en 3 días, te avisamos.'
              : 'Te avisamos antes de que venza.'}
        </div>

        {/* De dónde sale la plata. Solo en automático: es lo que permite
            registrar el cargo contra la cuenta correcta al verificarlo. */}
        {form.payment_mode === 'auto' && !sinCuentasBancarias && (
          <div className="fc-modal-v4-body" style={{ display: 'flex', gap: 9, marginTop: 12, overflowX: 'auto' }}>
            {cuentasBancarias.map(c => {
              const on = form.auto_debit_asset_id === c.id
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => set('auto_debit_asset_id', c.id)}
                  aria-pressed={on}
                  style={{
                    flex: '1 0 auto', minWidth: 130, display: 'flex', flexDirection: 'column',
                    alignItems: 'flex-start', gap: 3, padding: '12px 14px', borderRadius: 15,
                    border: 'none', cursor: 'pointer',
                    background: on ? 'var(--fc-accent-soft)' : 'var(--fc-surface-3)',
                  }}
                >
                  <span style={{ fontSize: 13, fontWeight: 600, color: on ? 'var(--fc-accent)' : 'var(--fc-text)' }}>
                    {c.name}
                  </span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--fc-text-3)' }}>
                    {money(Number(c.current_value ?? 0))}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <FilaCard>
        <Seccion
          label="Costos"
          resumen={resumenCostos}
          abierta={!!abiertas.costos}
          onToggle={() => toggle('costos')}
        >
          <FilaInput primera label="Tasa anual" tipo="number" valor={form.interest_rate_pct} onChange={v => set('interest_rate_pct', v)} placeholder="0" />
          <FilaInput label="Pago mensual" tipo="number" valor={form.monthly_payment} onChange={v => set('monthly_payment', v)} placeholder="0" />
          <FilaInput label="Pago mínimo" tipo="number" valor={form.minimum_payment} onChange={v => set('minimum_payment', v)} placeholder="0" />
          <FilaInput label="Cargo por atraso" tipo="number" valor={form.late_fee_amount} onChange={v => set('late_fee_amount', v)} placeholder="0" />
        </Seccion>

        <Seccion
          label="Detalles"
          resumen={resumenDetalles}
          abierta={!!abiertas.detalles}
          onToggle={() => toggle('detalles')}
          ultima
        >
          {isCreditCard && (
            <FilaInput
              primera
              label="Últimos 4"
              valor={form.last_four}
              onChange={v => set('last_four', v.replace(/\D/g, ''))}
              placeholder="4432"
              maxLength={4}
              inputMode="numeric"
            />
          )}
          <FilaInput
            primera={!isCreditCard}
            label="Nota"
            valor={form.notes}
            onChange={v => set('notes', v)}
            placeholder="Chase, cierra 2035"
          />
        </Seccion>
      </FilaCard>

      {liability && onDeleted && (
        <BorrarFila
          label="Eliminar deuda"
          pregunta="¿Eliminar esta deuda?"
          onBorrar={() => startTransition(async () => {
            await onDeleted()
            flash('Eliminado', liability.name, onClose)
          })}
        />
      )}
    </ModalSheet>
  )
}
