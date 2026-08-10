-- ⚠️ REGISTRO DOCUMENTAL — NO ES FUENTE DE VERDAD.
-- Aplicada vía MCP `apply_migration` como `amounts_two_decimals` el 2026-08-10.

-- Estas seis columnas eran `numeric` sin escala, así que aceptaban la basura
-- de punto flotante que manda JS (9.45999999999998). El cast redondea lo que ya
-- está guardado y a partir de acá Postgres redondea en cada escritura.
-- Las que ya tenían (12,2) —credit_limit, minimum_payment, transactions.amount,
-- liquidity_movements.amount— nunca tuvieron el problema.

alter table public.assets
  alter column current_value type numeric(12,2),
  alter column value_in_usd  type numeric(12,2);

alter table public.liabilities
  alter column current_balance type numeric(12,2),
  alter column balance_in_usd  type numeric(12,2),
  alter column monthly_payment type numeric(12,2);

alter table public.income_entries
  alter column amount type numeric(12,2);
