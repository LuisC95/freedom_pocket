-- ⚠️ REGISTRO DOCUMENTAL — NO ES FUENTE DE VERDAD.
-- Esta migración ya fue aplicada al proyecto Freedom_Pocket (rkhrwfdhivsvlronfaaf)
-- vía MCP `apply_migration` con el nombre `home_operational_fields` el 2026-08-06.
-- Los archivos de supabase/migrations/ están obsoletos según context/CONTEXT.md:
-- la fuente de verdad del esquema es la DB remota. Esta copia existe solo para
-- que el diff del repo muestre qué cambió y cuándo.
--
-- HANDOFF_HOME.md · Fase 1 — 10 campos operativos de la Home.

-- ── assets: identidad y modo de actualización de la cuenta ──
alter table public.assets
  add column if not exists holder_name text,
  add column if not exists sync_mode text not null default 'manual'
    check (sync_mode in ('manual', 'auto'));

-- ── liabilities: el ciclo de pago ──
alter table public.liabilities
  add column if not exists due_day integer
    check (due_day between 1 and 31),
  add column if not exists statement_day integer
    check (statement_day between 1 and 31),
  add column if not exists payment_mode text not null default 'manual'
    check (payment_mode in ('auto', 'manual')),
  add column if not exists late_fee_amount numeric(12,2),
  add column if not exists minimum_payment numeric(12,2),
  add column if not exists last_paid_cycle date,
  add column if not exists last_four text
    check (last_four is null or last_four ~ '^[0-9]{4}$');

-- ── transactions: de dónde vino el registro ──
alter table public.transactions
  add column if not exists entry_method text not null default 'manual'
    check (entry_method in ('manual', 'receipt_scan', 'recurring', 'import'));

-- Índice: la Home ordena deudas por urgencia en cada carga
create index if not exists idx_liabilities_due_day
  on public.liabilities (user_id, due_day)
  where is_active = true;
