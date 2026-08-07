-- ⚠️ REGISTRO DOCUMENTAL — NO ES FUENTE DE VERDAD.
-- Aplicada al proyecto Freedom_Pocket (rkhrwfdhivsvlronfaaf) vía MCP
-- `apply_migration` con el nombre `liability_auto_debit_account` el 2026-08-07.

-- Cuenta bancaria de la que se debita una deuda en modo automático.
-- on delete set null: borrar una cuenta no debe arrastrar la deuda.
alter table public.liabilities
  add column if not exists auto_debit_asset_id uuid
    references public.assets(id) on delete set null;

-- NOTA: la regla "si es automática, tiene que tener cuenta" se valida en
-- LiabilityModal y no con un CHECK en la DB, a propósito. Ya existen pasivos
-- reales en payment_mode='auto' sin cuenta asignada; un CHECK haría fallar
-- CUALQUIER update sobre esas filas (incluido markDebtVerified) con un error
-- crudo de Postgres, hasta que se les asigne cuenta. La validación en el modal
-- da un mensaje entendible y no deja datos existentes atrapados.

-- La Home resuelve el nombre de la cuenta en cada carga.
create index if not exists idx_liabilities_auto_debit_asset
  on public.liabilities (auto_debit_asset_id)
  where auto_debit_asset_id is not null;
