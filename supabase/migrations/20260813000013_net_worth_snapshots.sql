-- ============================================================================
-- Historial de patrimonio neto.
--
-- Hasta ahora `historial_patrimonio` venía hardcodeado a `[]` en getHomeData y
-- la tarjeta de la Home mostraba siempre "sin historial". Esta tabla guarda una
-- foto mensual por usuario; getHomeData hace upsert del mes en curso en cada
-- carga, así que la serie crece sola.
--
-- `source` distingue lo medido de lo inferido:
--   · 'live'     → se leyeron los saldos reales de ese mes.
--   · 'backfill' → se reconstruyó hacia atrás desde los movimientos.
--
-- El backfill de ACTIVOS es exacto: todo cambio de saldo pasa por
-- adjustLiquidityBalance (src/lib/liquidity.ts), que escribe el delta firmado
-- en liquidity_movements. Verificado: 10.284,44 − 2.897,52 = 7.386,92, idéntico
-- al saldo actual.
--
-- El de PASIVOS NO lo es. updateLiability solo hace .update(fields) sin dejar
-- rastro, y los 9 pasivos existentes se corrigieron a mano, así que la
-- reconstrucción le atribuye esas correcciones a cargos que nunca ocurrieron.
-- Por eso quedan marcados 'backfill' y la UI los dibuja punteados: son una
-- estimación, no una medición.
-- ============================================================================

create table if not exists public.net_worth_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  household_id uuid references public.households(id) on delete set null,
  -- Siempre el día 1 del mes que representa.
  snapshot_month date not null,
  assets_total numeric(14, 2) not null,
  liabilities_total numeric(14, 2) not null,
  net_worth numeric(14, 2) not null,
  currency text not null default 'USD',
  source text not null default 'live' check (source in ('live', 'backfill')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, snapshot_month)
);

create index if not exists net_worth_snapshots_user_month_idx
  on public.net_worth_snapshots(user_id, snapshot_month);

alter table public.net_worth_snapshots enable row level security;

drop policy if exists "net_worth_snapshots: owner access" on public.net_worth_snapshots;
create policy "net_worth_snapshots: owner access"
  on public.net_worth_snapshots for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ── Backfill ────────────────────────────────────────────────────────────────
-- Idempotente: `on conflict do nothing` deja intactas las filas que ya existan,
-- así que re-aplicar la migración no pisa nada medido en vivo.
with base as (
  select user_id, date_trunc('month', min(created_at))::date as primer_mes
  from (
    select user_id, created_at from public.assets      where is_active
    union all
    select user_id, created_at from public.liabilities where is_active
  ) t
  group by user_id
),
meses as (
  -- Arranca el mes SIGUIENTE al alta de la primera cuenta: antes de esa fecha
  -- no había nada que medir y la resta de movimientos daría números inventados.
  select b.user_id, m::date as mes
  from base b
  cross join lateral generate_series(
    b.primer_mes + interval '1 month',
    date_trunc('month', current_date) - interval '1 month',
    interval '1 month'
  ) as m
),
calc as (
  select
    mm.user_id,
    mm.mes,
    -- Activos: saldo de hoy menos todo lo que se movió desde `mes`. El `amount`
    -- de liquidity_movements es un delta firmado, así que restarlo retrocede.
    greatest(
      coalesce((select sum(a.current_value) from public.assets a
                where a.user_id = mm.user_id and a.is_active and a.created_at < mm.mes), 0)
      - coalesce((select sum(lm.amount) from public.liquidity_movements lm
                  join public.assets a on a.id = lm.asset_id
                  where a.user_id = mm.user_id
                    and a.created_at < mm.mes
                    and lm.created_at >= mm.mes), 0),
      0
    ) as activos,
    -- Pasivos: saldo de hoy, deshaciendo los pagos (que lo bajaron) y los
    -- cargos a tarjeta (que lo subieron) posteriores a `mes`.
    greatest(
      coalesce((select sum(l.current_balance) from public.liabilities l
                where l.user_id = mm.user_id and l.is_active and l.created_at < mm.mes), 0)
      - coalesce((select sum(lm.amount) from public.liquidity_movements lm
                  where lm.user_id = mm.user_id
                    and lm.movement_type = 'credit_card_payment'
                    and lm.related_liability_id is not null
                    and lm.created_at >= mm.mes), 0)
      - coalesce((select sum(t.amount) from public.transactions t
                  where t.user_id = mm.user_id
                    and t.liability_id is not null
                    and t.transaction_date >= mm.mes), 0),
      0
    ) as pasivos
  from meses mm
)
insert into public.net_worth_snapshots
  (user_id, household_id, snapshot_month, assets_total, liabilities_total, net_worth, source)
select
  c.user_id,
  (select hm.household_id from public.household_members hm where hm.user_id = c.user_id limit 1),
  c.mes,
  round(c.activos::numeric, 2),
  round(c.pasivos::numeric, 2),
  round((c.activos - c.pasivos)::numeric, 2),
  'backfill'
from calc c
where c.activos <> 0 or c.pasivos <> 0
on conflict (user_id, snapshot_month) do nothing;
