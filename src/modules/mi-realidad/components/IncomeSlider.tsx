'use client'

import { useState, useRef } from 'react'
import type { Income, IncomeConEntries, IncomeEntry, IncomeType } from '../types'
import { DEDUCTION_CATEGORY_LABELS } from '../types'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt(n: number, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 0 }).format(n)
}

function fmtMoney(n: number, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 2 }).format(n)
}

function fmtDate(dateStr: string) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })
}

function fmtTime(isoStr: string) {
  return new Date(isoStr).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })
}

const INCOME_TYPE_BADGE: Record<IncomeType, string> = {
  fixed:      'Fijo',
  hourly:     'Por hora',
  commission: 'Comisión',
  project:    'Por proyecto',
  passive:    'Pasivo',
}

// ─── Group types ──────────────────────────────────────────────────────────────

interface PaymentGroup {
  key:             string
  date:            string
  registeredAt:    string   // created_at del primer entry del batch
  entries:         IncomeEntry[]
  groupName:       string
  totalEarnings:   number
  totalDeductions: number
  net:             number
  currency:        string
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface IncomeSliderProps {
  ingresos:          IncomeConEntries[]
  allEntries:        IncomeEntry[]
  periodId?:         string
  deletingId:        string | null
  onNewIncome:       () => void
  onEditIncome:      (income: Income) => void
  onDeleteIncome:    (id: string) => void
  onRegisterPayment: () => void
  onEditEntry:       (entry: IncomeEntry, isHourly: boolean) => void
  onDeleteEntry:     (id: string) => void
  onDeleteBatch:     (ids: string[]) => void
}

// ─── Component ────────────────────────────────────────────────────────────────

export function IncomeSlider({
  ingresos,
  allEntries,
  periodId,
  deletingId,
  onNewIncome,
  onEditIncome,
  onDeleteIncome,
  onRegisterPayment,
  onEditEntry,
  onDeleteEntry,
  onDeleteBatch,
}: IncomeSliderProps) {
  const [activePanel, setActivePanel]             = useState(0)
  const [expandedGroups, setExpandedGroups]       = useState<Record<string, boolean>>({})
  const [confirmingDelete, setConfirmingDelete]   = useState<string | null>(null)
  const touchStartX                         = useRef<number | null>(null)

  // Map income_id → type for isHourly check
  const incomeTypeMap = new Map<string, IncomeType>(ingresos.map(i => [i.id, i.type]))

  // Build payment groups — one group per registerPayment() call (batch_id)
  // fallback: group by minute of created_at for entries without batch_id
  const groupMap = new Map<string, {
    entries:      IncomeEntry[]
    date:         string
    registeredAt: string
    currency:     string
    incomeNames:  Set<string>
  }>()

  for (const entry of allEntries) {
    const key = entry.batch_id ?? entry.created_at.slice(0, 16)
    if (!groupMap.has(key)) {
      groupMap.set(key, {
        entries:      [],
        date:         entry.entry_date,
        registeredAt: entry.created_at,
        currency:     entry.currency,
        incomeNames:  new Set(),
      })
    }
    const g = groupMap.get(key)!
    g.entries.push(entry)
    g.incomeNames.add(entry.incomeName)
  }

  const groups: PaymentGroup[] = Array.from(groupMap.entries())
    .map(([key, { entries, date, registeredAt, currency, incomeNames }]) => {
      const totalEarnings   = entries.filter(e => e.entry_type === 'earning').reduce((s, e) => s + e.amount, 0)
      const totalDeductions = entries.filter(e => e.entry_type === 'deduction').reduce((s, e) => s + e.amount, 0)
      return {
        key,
        date,
        registeredAt,
        entries,
        groupName: [...incomeNames].join(' + '),
        totalEarnings,
        totalDeductions,
        net: totalEarnings - totalDeductions,
        currency,
      }
    })
    .sort((a, b) => new Date(b.registeredAt).getTime() - new Date(a.registeredAt).getTime())

  function toggleGroup(key: string) {
    setExpandedGroups(prev => ({ ...prev, [key]: !prev[key] }))
  }

  // ── Touch swipe ───────────────────────────────────────────────────────────

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null) return
    const dx = e.changedTouches[0].clientX - touchStartX.current
    if (Math.abs(dx) > 40) {
      if (dx < 0 && activePanel === 0) setActivePanel(1)
      if (dx > 0 && activePanel === 1) setActivePanel(0)
    }
    touchStartX.current = null
  }

  // ── Panel 0: Grouped payment entries ──────────────────────────────────────

  const entriesPanel = (
    <div className="shrink-0 w-full min-w-0">
      {groups.length === 0 ? (
        <div className="bg-[var(--fc-surface-2)] rounded-xl p-4 text-center">
          <p className="text-[13px] text-[var(--fc-text-2)]">Sin registros de pago aún</p>
          {periodId && (
            <button
              type="button"
              onClick={onRegisterPayment}
              className="mt-2 text-[12px] font-medium text-[var(--fc-accent)] hover:text-[var(--fc-accent-strong)]"
            >
              Registrar primer pago
            </button>
          )}
        </div>
      ) : (
        <div>
          {groups.map(group => {
            const isExpanded = !!expandedGroups[group.key]
            return (
              <div key={group.key} className="mi-realidad-payment-card border-[0.5px] border-[var(--fc-line)] rounded-xl mb-2 overflow-hidden bg-[var(--fc-surface)]">

                {/* Header — área de toggle + botón eliminar separado */}
                <div className="mi-realidad-payment-header flex items-center pr-[10px] hover:bg-[var(--fc-surface)] transition-colors">

                  {/* Área clickeable para expandir */}
                  <button
                    type="button"
                    className="mi-realidad-payment-toggle flex-1 flex items-center px-[14px] py-[11px] gap-[10px] text-left min-w-0"
                    onClick={() => {
                      toggleGroup(group.key)
                      if (confirmingDelete === group.key) setConfirmingDelete(null)
                    }}
                  >
                    {/* Fecha de pago + momento de registro */}
                    <div className="min-w-0">
                      <p className="font-medium text-[13px] text-[var(--fc-text)] truncate">
                        {fmtDate(group.date)}
                        <span className="font-normal text-[var(--fc-text-2)]"> · {fmtTime(group.registeredAt)}</span>
                      </p>
                      <p className="text-[11px] text-[var(--fc-text-2)] truncate">{group.groupName}</p>
                      {group.entries[0]?.registered_by_name && (
                        <p className="text-[10px] text-[var(--fc-text-2)] truncate">Registró {group.entries[0].registered_by_name}</p>
                      )}
                    </div>

                    {/* Summary: earn | div | ded | div | net */}
                    <div className="mi-realidad-payment-summary flex items-center gap-[10px] ml-auto shrink-0">
                      <span className="font-mono text-[12px] text-[var(--fc-accent)]">
                        +{fmtMoney(group.totalEarnings, group.currency)}
                      </span>

                      <div className="w-px h-3 bg-[var(--fc-surface-3)]" />

                      {group.totalDeductions > 0 ? (
                        <span className="font-mono text-[12px] text-[var(--fc-danger)]">
                          -{fmtMoney(group.totalDeductions, group.currency)}
                        </span>
                      ) : (
                        <span className="text-[12px] text-[var(--fc-text-2)]">—</span>
                      )}

                      <div className="w-px h-3 bg-[var(--fc-surface-3)]" />

                      <span className="font-mono text-[13px] font-medium text-[var(--fc-text)] min-w-[70px] text-right">
                        {fmtMoney(group.net, group.currency)}
                      </span>
                    </div>
                  </button>

                  {/* Botón eliminar batch — inline confirm */}
                  <button
                    type="button"
                    onClick={() => {
                      if (confirmingDelete === group.key) {
                        setConfirmingDelete(null)
                        onDeleteBatch(group.entries.map(e => e.id))
                      } else {
                        setConfirmingDelete(group.key)
                      }
                    }}
                    className={`mi-realidad-payment-delete shrink-0 text-[11px] px-2 py-1 rounded-md transition-colors ml-1 ${
                      confirmingDelete === group.key
                        ? 'bg-[var(--fc-danger-soft)] text-[var(--fc-danger)] font-medium'
                        : 'text-[var(--fc-text-2)] hover:text-[var(--fc-danger)]'
                    }`}
                    title="Eliminar registro completo"
                  >
                    {confirmingDelete === group.key ? '¿Eliminar?' : 'Eliminar'}
                  </button>

                  {/* Chevron */}
                  <button
                    type="button"
                    onClick={() => {
                      toggleGroup(group.key)
                      if (confirmingDelete === group.key) setConfirmingDelete(null)
                    }}
                    className="mi-realidad-payment-chevron shrink-0 ml-1 p-1"
                  >
                    <span
                      className="text-[11px] text-[var(--fc-text-2)] transition-transform duration-200"
                      style={{ display: 'inline-block', transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}
                    >
                      ▼
                    </span>
                  </button>

                </div>

                {/* Detalle expandible */}
                {isExpanded && (
                  <div className="border-t-[0.5px] border-[var(--fc-line)]">
                    {group.entries.map((entry, idx) => (
                      <div
                        key={entry.id}
                        className={`mi-realidad-entry-row flex items-center px-[14px] pl-6 py-2 gap-2 ${
                          idx < group.entries.length - 1 ? 'border-b-[0.5px] border-[var(--fc-line)]' : ''
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          {entry.entry_type === 'deduction' ? (
                            <>
                              <span className="text-[12px] text-[var(--fc-text)] font-medium truncate block">
                                {entry.deduction_category ? DEDUCTION_CATEGORY_LABELS[entry.deduction_category] : 'Deducción'}
                              </span>
                              <span className="text-[10px] text-[var(--fc-text-2)] truncate block">{entry.incomeName}</span>
                            </>
                          ) : (
                            <span className="text-[12px] text-[var(--fc-text-2)] truncate block">{entry.incomeName}</span>
                          )}
                        </div>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full shrink-0 ${
                          entry.entry_type === 'earning'
                            ? 'bg-[var(--fc-ok-soft)] text-[var(--fc-ok)]'
                            : 'bg-[var(--fc-danger-soft)] text-[var(--fc-danger)]'
                        }`}>
                          {entry.entry_type === 'earning' ? 'ganancia' : 'deducción'}
                        </span>
                        <span className={`font-mono text-[12px] font-medium shrink-0 ${
                          entry.entry_type === 'earning' ? 'text-[var(--fc-accent)]' : 'text-[var(--fc-danger)]'
                        }`}>
                          {entry.entry_type === 'earning' ? '+' : '-'}
                          {fmtMoney(entry.amount, entry.currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onEditEntry(entry, incomeTypeMap.get(entry.income_id) === 'hourly')}
                          className="text-[10px] text-[var(--fc-text-2)] hover:text-[var(--fc-accent)] transition-colors shrink-0"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          disabled={deletingId === entry.id}
                          className="text-[10px] text-[var(--fc-text-2)] hover:text-[var(--fc-danger)] transition-colors shrink-0 disabled:opacity-40"
                        >
                          {deletingId === entry.id ? '…' : 'Eliminar'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

              </div>
            )
          })}
        </div>
      )}
    </div>
  )

  // ── Panel 1: Income sources ────────────────────────────────────────────────

  const incomesPanel = (
    <div className="shrink-0 w-full min-w-0">
      {ingresos.length === 0 ? (
        <div className="bg-[var(--fc-surface-2)] rounded-xl p-4 text-center">
          <p className="text-[13px] text-[var(--fc-text-2)]">Sin fuentes de ingreso — crea una para comenzar</p>
          {periodId && (
            <button
              type="button"
              onClick={onNewIncome}
              className="mt-2 text-[12px] font-medium text-[var(--fc-accent)] hover:text-[var(--fc-accent-strong)]"
            >
              + Nueva fuente
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {ingresos.map(income => (
            <div key={income.id} className="mi-realidad-income-card bg-[var(--fc-surface)] border border-[var(--fc-line)] rounded-xl px-4 py-3">
              <div className="mi-realidad-income-card-inner flex items-center justify-between">
                <div className="min-w-0 mr-3">
                  <div className="flex items-center gap-2">
                    <p className="text-[14px] font-medium text-[var(--fc-text)] truncate">{income.label}</p>
                    <span className="text-[10px] bg-[var(--fc-surface-2)] text-[var(--fc-text-2)] px-2 py-0.5 rounded-full shrink-0">
                      {INCOME_TYPE_BADGE[income.type]}
                    </span>
                  </div>
                  <p className="text-[12px] text-[var(--fc-text-2)] mt-0.5">
                    Este mes:{' '}
                    <span className="font-mono font-semibold text-[var(--fc-text)]">
                      {fmt(income.total_mes_calculado, income.currency)}
                    </span>
                  </p>
                  {income.registered_by_name && (
                    <p className="text-[10px] text-[var(--fc-text-2)] mt-0.5">Registró {income.registered_by_name}</p>
                  )}
                </div>
                <div className="mi-realidad-income-actions flex gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onEditIncome(income)}
                    className="text-[var(--fc-text-2)] hover:text-[var(--fc-accent)] text-[12px] px-2 py-1 rounded transition-colors"
                  >
                    Configurar
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteIncome(income.id)}
                    disabled={deletingId === income.id}
                    className="text-[var(--fc-text-2)] hover:text-[var(--fc-danger)] text-[12px] px-2 py-1 rounded transition-colors disabled:opacity-40"
                  >
                    {deletingId === income.id ? '…' : 'Eliminar'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <section className="mb-4 min-w-0">
      {/* Header */}
      <div className="mi-realidad-slider-header flex items-center justify-between mb-3">
        <h2 className="text-[13px] font-semibold text-[var(--fc-text)]">
          {activePanel === 0 ? 'Registros de pago' : 'Fuentes de ingreso'}
        </h2>
        {periodId && (
          activePanel === 0 ? (
            <button
              type="button"
              onClick={onRegisterPayment}
              className="text-[12px] font-medium text-[var(--fc-accent)] hover:text-[var(--fc-accent-strong)] transition-colors"
            >
              + Registrar pago
            </button>
          ) : (
            <button
              type="button"
              onClick={onNewIncome}
              className="text-[12px] font-medium text-[var(--fc-text-2)] hover:text-[var(--fc-text)] transition-colors"
            >
              + Nueva fuente
            </button>
          )
        )}
      </div>

      {/* Slide track */}
      <div
        className="overflow-hidden"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className="flex transition-transform duration-300 ease-out min-w-0"
          style={{ transform: `translateX(-${activePanel * 100}%)` }}
        >
          {entriesPanel}
          {incomesPanel}
        </div>
      </div>

      {/* Dot indicators */}
      <div className="flex justify-center gap-2 mt-3">
        {(['Pagos', 'Fuentes'] as const).map((label, i) => (
          <button
            key={i}
            onClick={() => setActivePanel(i)}
            className="flex items-center gap-1.5 group"
          >
            <span
              className={`block w-1.5 h-1.5 rounded-full transition-colors ${
                activePanel === i ? 'bg-[var(--fc-accent)]' : 'bg-[var(--fc-surface-3)] group-hover:bg-[var(--fc-surface-2)]'
              }`}
            />
            <span
              className={`text-[10px] transition-colors ${
                activePanel === i ? 'text-[var(--fc-accent)] font-medium' : 'text-[var(--fc-text-2)] group-hover:text-[var(--fc-text)]'
              }`}
            >
              {label}
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
