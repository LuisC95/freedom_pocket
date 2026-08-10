-- ⚠️ REGISTRO DOCUMENTAL — NO ES FUENTE DE VERDAD.
-- Aplicada vía MCP `apply_migration` como `recurring_amount_two_decimals`
-- el 2026-08-10.

-- Se pasó por alto en amounts_two_decimals: esta columna guarda los montos de
-- los gastos fijos (renta, seguros) y tenía el mismo problema de escala libre.
alter table public.recurring_templates
  alter column amount type numeric(12,2),
  alter column total_debt_amount type numeric(12,2);
