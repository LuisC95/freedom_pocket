'use client'

import { useState, useTransition } from 'react'
import { Banknote, Landmark, TrendingUp } from 'lucide-react'
import type { Asset, AssetInsert, AssetType } from '@/modules/brujula/types'
import { ASSET_TYPE_LABELS } from '@/modules/brujula/types'
import { createAsset, updateAsset } from '@/modules/brujula/actions'
import {
  ModalSheet, TipoChips, MontoHero, FilaCard, FilaInput, BorrarFila,
  Seccion, Segmento, Switch, useSecciones, useToast, money,
  type TipoOpcion,
} from './modal-kit'

interface AssetModalProps {
  asset?: Asset
  onClose: () => void
  onSaved: () => void
  /**
   * Si el padre lo pasa, en edición aparece la fila de borrado.
   * Es opcional porque Home y Brújula ya tienen su propio camino de borrado en
   * la lista, y no todos los contextos quieren ofrecerlo desde el formulario.
   */
  onDeleted?: () => void | Promise<void>
}

type AssetEntryMode = 'bank' | 'cash' | 'other'

/** Las tres formas de registrar un activo. Mapean a `entry_mode`. */
const TIPOS: TipoOpcion<AssetEntryMode>[] = [
  { value: 'bank',  label: 'Banco',    icon: Landmark },
  { value: 'cash',  label: 'Efectivo', icon: Banknote },
  { value: 'other', label: 'Inversión', icon: TrendingUp },
]

const MONEDAS = ['USD', 'EUR', 'MXN', 'ARS', 'COP']

export function AssetModal({ asset, onClose, onSaved, onDeleted }: AssetModalProps) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const { abiertas, toggle } = useSecciones()
  const { toast, flash } = useToast()

  const initialMode: AssetEntryMode = asset?.liquidity_kind === 'bank'
    ? 'bank'
    : asset?.liquidity_kind === 'cash'
      ? 'cash'
      : 'other'

  const [form, setForm] = useState({
    entry_mode:      initialMode,
    name:            asset?.name ?? '',
    asset_type:      asset?.asset_type ?? (initialMode === 'other' ? 'variable_yield' : 'liquid') as AssetType,
    current_value:   asset?.current_value?.toString() ?? '',
    currency:        asset?.currency ?? 'USD',
    institution:     asset?.institution ?? (initialMode === 'cash' ? 'Cash' : ''),
    liquidity_kind:  asset?.liquidity_kind ?? (initialMode === 'cash' ? 'cash' : 'bank') as 'bank' | 'cash',
    account_ownership: asset?.account_ownership ?? 'regular' as 'regular' | 'joint',
    household_manage_access: asset?.household_manage_access ?? true,
    monthly_yield:   asset?.monthly_yield?.toString() ?? '',
    annual_rate_pct: asset?.annual_rate_pct?.toString() ?? '',
    is_liquid:       asset?.is_liquid ?? initialMode !== 'other',
    notes:           asset?.notes ?? '',
  })

  const set = (k: string, v: string | boolean) => {
    setForm(p => ({ ...p, [k]: v }))
    setError(null)
  }

  function setEntryMode(mode: AssetEntryMode) {
    setError(null)
    setForm(prev => ({
      ...prev,
      entry_mode: mode,
      is_liquid: mode === 'other' ? prev.is_liquid : true,
      asset_type: mode === 'other' ? prev.asset_type : 'liquid',
      liquidity_kind: mode === 'cash' ? 'cash' : 'bank',
      institution: mode === 'cash'
        ? 'Cash'
        : mode === 'bank' && prev.institution === 'Cash'
          ? ''
          : prev.institution,
      name: mode === 'cash' && !prev.name.trim() ? 'Cash' : prev.name,
    }))
  }

  function toggleLiquid() {
    setError(null)
    setForm(prev => {
      const nextIsLiquid = !prev.is_liquid
      return {
        ...prev,
        is_liquid: nextIsLiquid,
        asset_type: nextIsLiquid ? 'liquid' : prev.asset_type,
        institution: nextIsLiquid && !prev.institution.trim()
          ? (prev.liquidity_kind === 'cash' ? 'Cash' : '')
          : prev.institution,
      }
    })
  }

  const esOtro = form.entry_mode === 'other'
  // Banco y efectivo SIEMPRE son líquidos; "inversión" lo decide el switch.
  const isLiquidityAccount = !esOtro || form.is_liquid

  function handleSubmit() {
    setError(null)
    if (!form.name.trim()) return setError('Ponle un nombre para reconocerlo en la lista.')
    if (isLiquidityAccount && !form.institution.trim()) return setError('Falta la institución.')
    const value = parseFloat(form.current_value)
    if (isNaN(value) || value < 0) return setError('El valor actual tiene que ser un número mayor o igual a 0.')

    const payload: Omit<AssetInsert, 'user_id'> = {
      name:            form.name.trim(),
      asset_type:      form.asset_type,
      current_value:   value,
      currency:        form.currency,
      institution:     isLiquidityAccount ? form.institution.trim() : null,
      liquidity_kind:  isLiquidityAccount ? form.liquidity_kind : null,
      account_ownership: form.account_ownership,
      household_manage_access: form.household_manage_access,
      value_in_usd:    form.currency === 'USD' ? value : null,
      monthly_yield:   form.monthly_yield ? parseFloat(form.monthly_yield) : null,
      annual_rate_pct: form.annual_rate_pct ? parseFloat(form.annual_rate_pct) : null,
      is_liquid:       isLiquidityAccount,
      is_active:       true,
      is_shared:       false,
      household_id:    null,
      ticker_symbol:   null,
      quantity:        null,
      notes:           form.notes.trim() || null,
    }

    startTransition(async () => {
      const res = asset
        ? await updateAsset({ id: asset.id, ...payload })
        : await createAsset({ ...payload, user_id: '' })
      if (res.error) return setError(res.error)
      // El toast confirma con el nombre y el monto antes de cerrar: es la
      // única prueba de que se guardó lo que se escribió.
      flash(asset ? 'Guardado' : 'Activo agregado', `${form.name.trim()} · ${money(value)}`, onSaved)
    })
  }

  const resumenPropiedad = form.account_ownership === 'joint' ? 'Mancomunada' : 'Regular'
  const resumenRend = form.annual_rate_pct ? `${form.annual_rate_pct}%` : '—'
  const resumenDetalles = esOtro
    ? `${ASSET_TYPE_LABELS[form.asset_type]}${form.is_liquid ? ' · líquido' : ''}`
    : '—'

  return (
    <ModalSheet
      titulo={asset ? 'Editar activo' : 'Nuevo activo'}
      onClose={onClose}
      error={error}
      ctaLabel={pending ? 'Guardando…' : asset ? 'Guardar' : 'Agregar activo'}
      onCta={handleSubmit}
      ctaDisabled={pending}
      toast={toast}
    >
      <TipoChips opciones={TIPOS} valor={form.entry_mode} onChange={setEntryMode} />

      <MontoHero
        label="Valor actual"
        valor={form.current_value}
        onChange={v => set('current_value', v)}
        moneda={form.currency}
        monedas={MONEDAS}
        onMoneda={m => set('currency', m)}
      />

      <FilaCard>
        <FilaInput
          primera
          label="Nombre"
          valor={form.name}
          onChange={v => set('name', v)}
          placeholder={
            form.entry_mode === 'cash' ? 'Efectivo casa'
              : esOtro ? 'S&P 500 ETF'
              : 'Chase Checking'
          }
        />
        {isLiquidityAccount && (
          <FilaInput
            label="Institución"
            valor={form.institution}
            onChange={v => set('institution', v)}
            placeholder={form.liquidity_kind === 'cash' ? 'Efectivo' : 'Chase Bank'}
          />
        )}
      </FilaCard>

      <FilaCard>
        <Seccion
          label="Propiedad"
          resumen={resumenPropiedad}
          abierta={!!abiertas.propiedad}
          onToggle={() => toggle('propiedad')}
        >
          <Segmento
            opciones={[
              { value: 'regular', label: 'Regular' },
              { value: 'joint', label: 'Mancomunada' },
            ]}
            valor={form.account_ownership}
            onChange={v => set('account_ownership', v)}
          />
          <Switch
            label="La casa puede manejarla"
            ayuda="Si está apagado, otros perfiles solo pueden verla."
            on={form.household_manage_access}
            onToggle={() => set('household_manage_access', !form.household_manage_access)}
          />
        </Seccion>

        <Seccion
          label="Rendimiento"
          resumen={resumenRend}
          abierta={!!abiertas.rendimiento}
          onToggle={() => toggle('rendimiento')}
        >
          <FilaInput label="Mensual" tipo="number" valor={form.monthly_yield} onChange={v => set('monthly_yield', v)} placeholder="0" primera />
          <FilaInput label="Tasa anual" tipo="number" valor={form.annual_rate_pct} onChange={v => set('annual_rate_pct', v)} placeholder="0" />
        </Seccion>

        {/* Solo para "inversión": banco y efectivo no eligen sub-tipo ni
            liquidez, ya está implícito en el chip que se tocó arriba. */}
        {esOtro && (
          <Seccion
            label="Detalles"
            resumen={resumenDetalles}
            abierta={!!abiertas.detalles}
            onToggle={() => toggle('detalles')}
          >
            <div style={{
              display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 9,
              padding: '13px 0', borderTop: '1px solid var(--fc-line)',
            }}>
              {(Object.entries(ASSET_TYPE_LABELS) as [AssetType, string][]).map(([val, label]) => {
                const on = form.asset_type === val
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => set('asset_type', val)}
                    aria-pressed={on}
                    style={{
                      padding: '11px 10px', borderRadius: 13, border: 'none', cursor: 'pointer',
                      fontSize: 13, fontWeight: 600, textAlign: 'center',
                      background: on ? 'var(--fc-accent-soft)' : 'var(--fc-surface-3)',
                      color: on ? 'var(--fc-accent)' : 'var(--fc-text-2)',
                    }}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
            <Switch
              label="Activo líquido"
              ayuda="Su saldo se usa para ingresos, gastos y pagos de tarjeta."
              on={form.is_liquid}
              onToggle={toggleLiquid}
            />
          </Seccion>
        )}

        <Seccion
          label="Nota"
          resumen={form.notes || '—'}
          abierta={!!abiertas.nota}
          onToggle={() => toggle('nota')}
          ultima
        >
          <FilaInput label="Nota" valor={form.notes} onChange={v => set('notes', v)} placeholder="Vanguard, VOO" primera />
        </Seccion>
      </FilaCard>

      {asset && onDeleted && (
        <BorrarFila
          label="Eliminar activo"
          pregunta="¿Eliminar esta cuenta?"
          onBorrar={() => startTransition(async () => {
            await onDeleted()
            flash('Eliminado', asset.name, onClose)
          })}
        />
      )}
    </ModalSheet>
  )
}
