'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { AssetModal, LiabilityModal, ScanBalancesModal, RegisterPaymentModal, FixedExpenseModal } from '@/modules/core/components'
import { AddTransactionModal } from '@/modules/dashboard/components/AddTransactionModal'
import { deleteAsset, deleteLiability } from '@/modules/brujula/actions'
import { approveRecurringTransaction, deleteRecurringTemplate } from '@/modules/dashboard/actions'
import { linkTransactionToTemplate, registrarFijoSinDescontar } from '../actions'
import type { Asset } from '@/modules/brujula/types'
import type { Income } from '@/modules/mi-realidad/types'
import type { HomeAccountChip, HomeData, HomeDebtRow, HomeFixedRow } from '../types'
import { getExpenseFormData, markDebtVerified, payDebtFromAccount } from '../actions'
import { TEXTO, labelMicro, money } from './estilos'
import { NetWorthCard } from './NetWorthCard'
import { HomeHeader, PeriodRingsCard } from './PeriodRingsCard'
import { AvailableStrip } from './AvailableStrip'
import { AttentionSection } from './AttentionSection'
import { DebtRow, montoAutoDebito } from './DebtRow'
import { FixedRow } from './FixedRow'
import { ActionFab } from './ActionFab'
import { InlinePayFlow, type EstadoPago } from './InlinePayFlow'

type Modal =
  | { tipo: 'cuenta-nueva' }
  | { tipo: 'cuenta-editar'; asset: Asset }
  | { tipo: 'deuda-nueva' }
  | { tipo: 'deuda-editar'; row: HomeDebtRow }
  | { tipo: 'fijo-nuevo' }
  | { tipo: 'fijo-editar'; row: HomeFixedRow }
  | { tipo: 'escanear-saldo' }
  | { tipo: 'gasto' }
  | { tipo: 'ingreso' }
  | null

type Toast = { title: string; sub: string } | null

type DatosGasto = Awaited<ReturnType<typeof getExpenseFormData>> | null

export function HomeClient({ data, incomes }: { data: HomeData; incomes: Income[] }) {
  const router = useRouter()
  const [pendiente, startTransition] = useTransition()

  const [chipAbierto, setChipAbierto] = useState<string | null>(null)
  const [deudaExpandida, setDeudaExpandida] = useState<string | null>(null)
  const [pago, setPago] = useState<EstadoPago | null>(null)
  const [modal, setModal] = useState<Modal>(null)
  const [toast, setToast] = useState<Toast>(null)
  const [datosGasto, setDatosGasto] = useState<DatosGasto>(null)
  const [error, setError] = useState<string | null>(null)
  const filasRef = useRef<Record<string, HTMLDivElement | null>>({})

  const refrescar = () => { setModal(null); router.refresh() }
  const cuentasPlanas = data.cuentas.map(c => c.account)

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])

  // ── Flujo de pago in-place ──
  function arrancarPago(row: HomeDebtRow) {
    setChipAbierto(null)
    setDeudaExpandida(null)
    setPago({ deuda: row, cuenta: null, monto: null })
  }

  function onChipClick(chip: HomeAccountChip) {
    if (pago) {
      // Paso 2 del flujo: elegir el origen.
      setPago({ ...pago, cuenta: chip })
      return
    }
    setChipAbierto(prev => (prev === chip.account.id ? null : chip.account.id))
  }

  function confirmarPago() {
    if (!pago || !pago.cuenta || pago.monto == null) return
    const { deuda, cuenta, monto } = pago
    setError(null)
    startTransition(async () => {
      const res = await payDebtFromAccount({
        liability_id: deuda.liability.id,
        liquidity_asset_id: cuenta.account.id,
        amount: monto,
        currency: deuda.liability.currency || data.currency,
      })
      if (res.error) { setError(res.error); return }

      const horas = data.precio_real_hora && data.precio_real_hora > 0
        ? `${Math.round(monto / data.precio_real_hora).toLocaleString('en-US')} h de vida`
        : ''
      // El nombre de la acción se mantiene: el botón "Pagar" produce "Pagado".
      setToast(res.parcial
        ? { title: `Pago parcial · ${deuda.liability.name}`, sub: `quedan ${money(res.restante ?? 0)}` }
        : { title: `Pagado · ${deuda.liability.name}`, sub: [money(monto), horas].filter(Boolean).join(' · ') })
      setPago(null)
      router.refresh()
    })
  }

  function verificar(row: HomeDebtRow) {
    setError(null)
    startTransition(async () => {
      const res = await markDebtVerified(row.liability.id)
      if (res.error) { setError(res.error); return }
      // Verificar mueve plata: el toast dice cuánto y de dónde salió.
      const desde = row.autoDebitAccountName ? ` desde ${row.autoDebitAccountName}` : ''
      setToast(res.parcial
        ? { title: `Cargo parcial · ${row.liability.name}`, sub: `quedan ${money(res.restante ?? 0)}` }
        : { title: `Verificado · ${row.liability.name}`, sub: `${money(montoAutoDebito(row))}${desde}` })
      router.refresh()
    })
  }

  function eliminar(row: HomeDebtRow) {
    startTransition(async () => {
      const res = await deleteLiability(row.liability.id)
      if (res.error) { setError(res.error); return }
      setToast({ title: `Eliminada · ${row.liability.name}`, sub: 'ya no aparece en la app' })
      router.refresh()
    })
  }

  function registrarFijo(row: HomeFixedRow) {
    setError(null)
    startTransition(async () => {
      const res = await approveRecurringTransaction(row.template.id)
      if (res.error) { setError(res.error); return }
      const desde = row.accountName ? ` desde ${row.accountName}` : ''
      setToast({ title: `Registrado · ${row.template.name}`, sub: `${money(row.template.amount)}${desde}` })
      router.refresh()
    })
  }

  /** Registrar con el monto real leído de la factura. */
  function registrarFijoConMonto(row: HomeFixedRow, monto: number, vinoDeEscaneo: boolean) {
    setError(null)
    startTransition(async () => {
      const res = await approveRecurringTransaction(row.template.id, {
        amount: monto,
        entry_method: vinoDeEscaneo ? 'receipt_scan' : 'recurring',
      })
      if (res.error) { setError(res.error); return }
      const desde = row.accountName ? ` desde ${row.accountName}` : ''
      setToast({ title: `Registrado · ${row.template.name}`, sub: `${money(monto)}${desde}` })
      router.refresh()
    })
  }

  /** Anota el gasto y cierra el mes, pero deja el saldo como está. */
  function anotarSinDescontar(row: HomeFixedRow) {
    setError(null)
    startTransition(async () => {
      const res = await registrarFijoSinDescontar(row.template.id)
      if (res.error) { setError(res.error); return }
      setToast({ title: `Anotado · ${row.template.name}`, sub: `${money(row.template.amount)} · sin tocar el saldo` })
      router.refresh()
    })
  }

  /** Vincular una transacción que ya existe. NO mueve plata: ya descontó. */
  function vincularFijo(row: HomeFixedRow, transactionId: string) {
    setError(null)
    startTransition(async () => {
      const res = await linkTransactionToTemplate(transactionId, row.template.id)
      if (res.error) { setError(res.error); return }
      setToast({ title: `Vinculado · ${row.template.name}`, sub: 'no se movió dinero, ya estaba pagado' })
      router.refresh()
    })
  }

  function eliminarFijo(row: HomeFixedRow) {
    startTransition(async () => {
      const res = await deleteRecurringTemplate(row.template.id)
      if (res.error) { setError(res.error); return }
      setToast({ title: `Eliminado · ${row.template.name}`, sub: 'ya no aparece en la app' })
      router.refresh()
    })
  }

  /** El modal de fijos necesita categorías y cuentas; se cargan bajo demanda. */
  function abrirFijo(modalPedido: Modal) {
    startTransition(async () => {
      if (!datosGasto) setDatosGasto(await getExpenseFormData())
      setModal(modalPedido)
    })
  }

  function verDetalle(row: HomeDebtRow) {
    setPago(null)
    setDeudaExpandida(row.liability.id)
    setTimeout(() => filasRef.current[row.liability.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60)
  }

  function abrirGasto() {
    startTransition(async () => {
      setDatosGasto(await getExpenseFormData())
      setModal({ tipo: 'gasto' })
    })
  }

  const cuentaAsset = (chip: HomeAccountChip): Asset => ({
    id: chip.account.id,
    user_id: chip.account.user_id,
    household_id: chip.account.household_id,
    is_shared: chip.isShared,
    institution: chip.account.institution,
    liquidity_kind: chip.account.liquidity_kind,
    account_ownership: chip.account.account_ownership,
    household_manage_access: chip.account.household_manage_access,
    name: chip.account.name,
    asset_type: 'liquid',
    notes: null,
    current_value: chip.account.current_value,
    currency: chip.account.currency,
    value_in_usd: chip.account.current_value,
    monthly_yield: null,
    annual_rate_pct: null,
    ticker_symbol: null,
    quantity: null,
    is_liquid: true,
    is_active: true,
    holder_name: chip.holderName,
    sync_mode: chip.syncMode,
    created_at: '',
    updated_at: '',
  })

  return (
    <div style={{ position: 'relative', minHeight: '100%' }}>
      {/* Fondo estático — reemplaza a los orbes en /home (costo de GPU cero) */}
      <div className="fc-home-bg" aria-hidden="true" />

      <div style={{
        position: 'relative', zIndex: 1,
        // Despeja el nav + el botón flotante. Derivado de los tokens para que
        // no vuelva a quedar desfasado si alguno de los dos cambia de alto.
        paddingBottom: 'calc(var(--fc-bottomnav-outer) + var(--fc-fab-height) + 24px + env(safe-area-inset-bottom, 0px))',
      }}>
        <HomeHeader />
        <NetWorthCard data={data} />
        <PeriodRingsCard data={data} />

        <AvailableStrip
          cuentas={data.cuentas}
          total={data.disponible_total}
          modoPago={Boolean(pago)}
          cuentaElegida={pago?.cuenta ?? null}
          chipAbierto={chipAbierto}
          onChipClick={onChipClick}
          onAgregarCuenta={() => setModal({ tipo: 'cuenta-nueva' })}
          onActualizarSaldo={() => setModal({ tipo: 'escanear-saldo' })}
          onEditarCuenta={chip => setModal({ tipo: 'cuenta-editar', asset: cuentaAsset(chip) })}
        >
          {pago && (
            <InlinePayFlow
              estado={pago}
              pendiente={pendiente}
              onElegirMonto={monto => setPago({ ...pago, monto })}
              onCancelar={() => { setPago(null); setError(null) }}
              onConfirmar={confirmarPago}
            />
          )}
        </AvailableStrip>

        {error && (
          <div style={{ margin: '10px 16px 0', padding: '10px 12px', borderRadius: '10px', background: 'var(--fc-danger-soft)', border: '1px solid var(--fc-danger)', fontSize: '11px', color: TEXTO.rojo }}>
            {error}
          </div>
        )}

        <AttentionSection atencion={data.atencion} onPay={arrancarPago} onVerDetalle={verDetalle} />

        {/* ── Sección DEUDAS ── */}
        <div style={{ padding: '22px 16px 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
            <div style={labelMicro}>deudas</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: TEXTO.medio }}>
                {data.deudas_total > 0 ? `−${money(data.deudas_total)}` : '$0'}
              </div>
              {/* Botón de alta PERMANENTE. Sin él, cargás la primera deuda y no
                  podés agregar otra desde ningún lado (la Fase 8 le quita el
                  LiabilityModal a Brújula). */}
              <button type="button" className="ghost-btn" onClick={() => setModal({ tipo: 'deuda-nueva' })} aria-label="Agregar deuda">
                +
              </button>
            </div>
          </div>

          {data.deudas.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              {data.deudas.map(row => (
                <div key={row.liability.id} ref={el => { filasRef.current[row.liability.id] = el }}>
                  <DebtRow
                    row={row}
                    precioHora={data.precio_real_hora}
                    modo="operativo"
                    expanded={deudaExpandida === row.liability.id}
                    onToggle={() => setDeudaExpandida(prev => (prev === row.liability.id ? null : row.liability.id))}
                    onPay={() => arrancarPago(row)}
                    onVerify={() => verificar(row)}
                    onEdit={() => setModal({ tipo: 'deuda-editar', row })}
                    onDelete={() => eliminar(row)}
                    onActualizarSaldo={() => setModal({ tipo: 'escanear-saldo' })}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: '20px 16px', borderRadius: '16px', border: '1px dashed var(--fc-line)', background: 'var(--fc-surface-2)', textAlign: 'center' }}>
              <div style={{ fontSize: '13px', color: TEXTO.primario, marginBottom: '5px' }}>Todavía no cargaste deudas</div>
              <div style={{ fontSize: '11px', color: TEXTO.medio, lineHeight: 1.5 }}>
                Agrega una tarjeta o préstamo y vas a ver acá los vencimientos antes de que lleguen.
              </div>
              <button
                type="button"
                onClick={() => setModal({ tipo: 'deuda-nueva' })}
                style={{ marginTop: '12px', padding: '9px 14px', borderRadius: '10px', background: 'var(--fc-accent-soft)', border: '1px solid var(--fc-accent)', fontSize: '12px', color: TEXTO.verde, cursor: 'pointer' }}
              >
                + Agregar deuda
              </button>
            </div>
          )}
        </div>

        {/* ── Gastos fijos ── total propio, NO se suma a las deudas ── */}
        <div style={{ padding: '22px 16px 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
            <div style={labelMicro}>fijos del mes</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: TEXTO.medio }}>
                {money(data.fijos_total)}
              </div>
              <button type="button" className="ghost-btn" onClick={() => abrirFijo({ tipo: 'fijo-nuevo' })} aria-label="Agregar gasto fijo">
                +
              </button>
            </div>
          </div>

          {data.fijos.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              {data.fijos.map(row => (
                <FixedRow
                  key={row.template.id}
                  row={row}
                  pendiente={pendiente}
                  onRegistrar={() => registrarFijo(row)}
                  onAnotarSinDescontar={() => anotarSinDescontar(row)}
                  onRegistrarConMonto={(monto, vinoDeEscaneo) => registrarFijoConMonto(row, monto, vinoDeEscaneo)}
                  onVincular={txId => vincularFijo(row, txId)}
                  onEditar={() => abrirFijo({ tipo: 'fijo-editar', row })}
                  onEliminar={() => eliminarFijo(row)}
                />
              ))}
            </div>
          ) : (
            <div style={{ padding: '18px 16px', borderRadius: '16px', border: '1px dashed var(--fc-line)', background: 'var(--fc-surface-2)', textAlign: 'center' }}>
              <div style={{ fontSize: '13px', color: TEXTO.primario, marginBottom: '5px' }}>Sin gastos fijos cargados</div>
              <div style={{ fontSize: '11px', color: TEXTO.medio, lineHeight: 1.5 }}>
                Renta, seguros, suscripciones. No son deuda, así que no suman a tu total.
              </div>
              <button
                type="button"
                onClick={() => abrirFijo({ tipo: 'fijo-nuevo' })}
                style={{ marginTop: '12px', padding: '9px 14px', borderRadius: '10px', background: 'var(--fc-accent-soft)', border: '1px solid var(--fc-accent)', fontSize: '12px', color: TEXTO.verde, cursor: 'pointer' }}
              >
                + Agregar gasto fijo
              </button>
            </div>
          )}
        </div>

        <div style={{ padding: '16px 16px 0', textAlign: 'center' }}>
          <div style={{ fontSize: '11px', color: TEXTO.tenue }}>
            Historial, gráficas y presupuestos en{' '}
            <Link href="/dashboard" style={{ color: TEXTO.verdeOscuro }}>Panel</Link>
          </div>
        </div>
      </div>

      {toast && (
        <div style={{
          position: 'fixed', left: '16px', right: '16px',
          bottom: 'calc(var(--fc-bottomnav-outer) + var(--fc-fab-height) + 12px + env(safe-area-inset-bottom, 0px))',
          zIndex: 35,
          padding: '12px 14px', borderRadius: '12px',
          background: 'var(--fc-accent-soft)', border: '1px solid var(--fc-accent)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px',
          boxShadow: 'var(--fc-shadow-modal)',
        }}>
          <div style={{ fontSize: '12px', fontWeight: 600, color: TEXTO.primario }}>{toast.title}</div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: TEXTO.suave, flex: '0 0 auto' }}>{toast.sub}</div>
        </div>
      )}

      <ActionFab
        sinDeudas={data.deudas.length === 0}
        menosDeDosCuentas={data.cuentas.length < 2}
        sinIngresos={incomes.length === 0}
        onGasto={abrirGasto}
        onPagar={() => {
          const objetivo = data.atencion[0] ?? data.deudas.find(d => d.status !== 'pagado')
          if (objetivo) arrancarPago(objetivo)
        }}
        onTransferir={() => router.push('/dashboard')}
        onIngreso={() => setModal({ tipo: 'ingreso' })}
        onGastoFijo={() => abrirFijo({ tipo: 'fijo-nuevo' })}
      />

      {/* ── Modales ── */}
      {modal?.tipo === 'cuenta-nueva' && <AssetModal onClose={() => setModal(null)} onSaved={refrescar} />}
      {/* onDeleted habilita la fila de borrado dentro del formulario. El modal
          se encarga de la confirmación inline y del toast; acá solo se borra y
          se refresca. La lista sigue teniendo su propio camino de borrado. */}
      {modal?.tipo === 'cuenta-editar' && (
        <AssetModal
          asset={modal.asset}
          onClose={() => setModal(null)}
          onSaved={refrescar}
          onDeleted={async () => { await deleteAsset(modal.asset.id); router.refresh() }}
        />
      )}
      {modal?.tipo === 'deuda-nueva' && <LiabilityModal liquidityAccounts={cuentasPlanas} onClose={() => setModal(null)} onSaved={refrescar} />}
      {modal?.tipo === 'deuda-editar' && (
        <LiabilityModal
          liability={modal.row.liability}
          liquidityAccounts={cuentasPlanas}
          onClose={() => setModal(null)}
          onSaved={refrescar}
          onDeleted={async () => { await deleteLiability(modal.row.liability.id); router.refresh() }}
        />
      )}
      {modal?.tipo === 'escanear-saldo' && <ScanBalancesModal onClose={() => setModal(null)} onSaved={refrescar} />}

      {(modal?.tipo === 'fijo-nuevo' || modal?.tipo === 'fijo-editar') && datosGasto && (
        <FixedExpenseModal
          template={modal.tipo === 'fijo-editar' ? modal.row.template : undefined}
          categories={datosGasto.categories}
          liquidityAccounts={datosGasto.liquidityAccounts}
          creditCardOptions={datosGasto.creditCardOptions}
          onClose={() => setModal(null)}
          onSaved={refrescar}
        />
      )}

      {modal?.tipo === 'gasto' && datosGasto?.periodId && (
        <AddTransactionModal
          periodId={datosGasto.periodId}
          pricePerHour={datosGasto.pricePerHour}
          categories={datosGasto.categories}
          creditCardOptions={datosGasto.creditCardOptions}
          liquidityAccounts={datosGasto.liquidityAccounts}
          defaultPaymentSource={datosGasto.defaultPaymentSource}
          defaultLiabilityId={datosGasto.defaultLiabilityId}
          onClose={() => setModal(null)}
          onSaved={refrescar}
        />
      )}

      {modal?.tipo === 'ingreso' && data.periodo_activo && (
        <RegisterPaymentModal
          incomes={incomes}
          liquidityAccounts={data.cuentas.map(c => c.account)}
          periodId={data.periodo_activo.id}
          onClose={() => setModal(null)}
          onSaved={refrescar}
        />
      )}
    </div>
  )
}
