'use client'

import { useTransition } from 'react'
import { approveRecurringTransaction } from '../actions'
import type { RecurringTemplate } from '../types'

function fmt(n: number, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 0 }).format(n)
}

interface RecurringBannerProps {
  pending: RecurringTemplate[]
  onApproved: () => void
}

export function RecurringBanner({ pending, onApproved }: RecurringBannerProps) {
  if (!pending.length) return null

  return (
    <div style={{ backgroundColor: 'var(--fc-surface)', borderRadius: '12px', padding: '12px 16px', borderLeft: '3px solid var(--fc-warn)' }} className="mb-4">
      <p style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--fc-warn)' }} className="mb-2.5">
        Gastos habituales pendientes
      </p>
      {pending.map(t => (
        <BannerItem key={t.id} template={t} onApproved={onApproved} />
      ))}
    </div>
  )
}

function BannerItem({ template, onApproved }: { template: RecurringTemplate; onApproved: () => void }) {
  const [pending, startTransition] = useTransition()

  function handleApprove() {
    startTransition(async () => {
      await approveRecurringTransaction(template.id)
      onApproved()
    })
  }

  const dotColor = template.category?.color ?? 'var(--fc-text-2)'

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 0', borderBottom: '0.5px solid var(--fc-accent)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: dotColor, flexShrink: 0 }} />
        <div>
          <p style={{ fontFamily: 'var(--font-sans)', fontSize: '12px', color: 'var(--fc-text)' }}>{template.name}</p>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--fc-text-2)' }}>
            {`${fmt(template.amount, template.currency)} · día ${template.day_of_month}`}
          </p>
        </div>
      </div>
      <button
        onClick={handleApprove}
        disabled={pending}
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: '10px',
          color: 'var(--fc-accent-strong)',
          backgroundColor: 'var(--fc-accent-soft)',
          border: '0.5px solid var(--fc-accent)',
          padding: '3px 10px',
          borderRadius: '5px',
          cursor: 'pointer',
          opacity: pending ? 0.5 : 1,
          whiteSpace: 'nowrap',
        }}
      >
        {pending ? '…' : '✓ Registrar'}
      </button>
    </div>
  )
}
