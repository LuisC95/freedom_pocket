# 🏠 HANDOFF · Nueva Home (`/home`) — Fastlane Compass

> **Fuente de verdad para implementar la nueva pantalla Home.**
> Producto de una sesión de análisis sobre el repo real (`LuisC95/freedom_pocket`, HEAD `755594b`) y un mockup aprobado.
> Las decisiones de diseño están cerradas. **No re-discutir — ejecutar.**

---

## 📌 Qué se está construyendo y por qué

La app hoy tiene las tres acciones diarias repartidas en tres pantallas distintas: registrar gasto en Dashboard, registrar ingreso en Mi Realidad, ver saldos y deudas en Brújula. Se registra el gasto en una pantalla pero el saldo afectado se ve en otra.

La nueva Home es **la pantalla de operación diaria**: concentra las cuatro acciones frecuentes y el estado de deudas en un solo lugar. Dashboard y Brújula pasan a ser **vistas de análisis** (historial, gráficas, presupuestos, metas, score).

El elemento que define la pantalla es la **tira "Disponible" fija (sticky)**: el dinero con el que cuentas nunca sale de la vista mientras decides qué hacer con él.

---

## ⚠️ Reglas de ejecución

- **Paso a paso.** Una fase a la vez, con verificación al cierre de cada una. Pedir confirmación antes de avanzar.
- Contraseña para ejecución acelerada: `"al infinito y más allá"`.
- **Filesystem-first:** antes de escribir código, verificar el estado real de los archivos. Este documento describe el repo en el commit `755594b`; si hay commits posteriores, re-verificar.
- DB: `apply_migration` para DDL, `execute_sql` para lecturas. **Nunca mezclar** en la misma call.
- Todas las operaciones de datos usan `createAdminClient()` (service role, server-side). **Nunca** el cliente SSR.
- Idioma de todo el copy: **español latino neutro, sentence case**.
- Las fases 3 y 4 son refactors aislados: **no mezclarlas** con la construcción de la Home. Se ejecutan, se verifica que nada se rompió, y recién después se sigue.

---

## 🧭 Decisiones cerradas

| # | Decisión | Resultado |
|---|---|---|
| 1 | Ruta | `/home` |
| 2 | Pantalla de aterrizaje | Sí — la Home reemplaza a Mi Realidad como destino por defecto |
| 3 | Orbes animados de fondo | Se ocultan **solo en la Home**, vía componente `BackgroundOrbs` con `usePathname()`. Eliminación global queda como paso pendiente documentado. |
| 4 | Brújula | Modo análisis para **cuentas de liquidez y deudas** (lectura, sin acciones). **Conserva crear/editar/borrar de activos NO líquidos** — es el único lugar donde viven. Ver Fase 8. |
| 5 | Fila expandible | Componente único con prop `modo: 'operativo' \| 'analitico'`, reutilizado en Home y Brújula. |
| 6 | Modales de alta/edición | Se mueven a `modules/core`. La Home los absorbe. Brújula **sigue montando `AssetModal`** para activos no líquidos; deja de montar `LiabilityModal` y `ScanBalancesModal`. |
| 7 | Escáner de saldos con IA | Entra en el alcance, colgado de la expansión del chip de cuenta. |
| 8 | Campo de origen de transacción | Sí — `transactions.entry_method`. |
| 9 | Migración | **Una sola**, 10 campos. |

---

# FASE 0 · Verificación de estado real

**Ejecutar antes de tocar nada.** Confirmar que el repo está donde este documento asume.

```bash
git log --oneline -3
# Se espera 755594b como HEAD o commits posteriores

wc -l src/modules/brujula/components/BrujulaClient.tsx      # ~1389
wc -l src/modules/brujula/components/AssetModal.tsx          # ~348
wc -l src/modules/brujula/components/LiabilityModal.tsx      # ~183
wc -l src/modules/brujula/components/ScanBalancesModal.tsx   # ~280
wc -l src/components/shared/navigation/BottomNav.tsx         # ~110
wc -l "src/app/(protected)/layout.tsx"

# Confirmar que los 10 campos NO existen todavía
grep -rn "payment_mode\|due_day\|last_four\|sync_mode\|holder_name\|entry_method" src supabase
# Se espera: sin resultados

npx tsc --noEmit
# ⚠️ NO se espera salida limpia. Hay 2 errores pre-existentes conocidos:
#   references/RegisterPaymentModal.reference.tsx:41 — Cannot find name 'RegisterPaymentPayload'
#   src/modules/dashboard/components/TransactionSlider.tsx:98 — Cannot find name 'fmtHours'
# Criterio en TODA esta entrega: "sin errores NUEVOS respecto a esta línea base de 2".
# NO arreglarlos — están fuera de alcance.
```

**Si algo no coincide, detenerse y reportar. No improvisar.**

---

# FASE 1 · Migración SQL (10 campos)

**Una sola migración.** Todos los campos son aditivos y opcionales — no rompe nada existente.

⚠️ **Se aplica vía MCP `apply_migration`**, con nombre `home_operational_fields`.
`CONTEXT.md` es explícito: las migraciones se aplican por MCP y los archivos en `supabase/migrations/` locales están **OBSOLETOS**. Si se guarda una copia local, es **solo registro documental — no es fuente de verdad**.

```sql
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
```

### Notas sobre cada campo

| Campo | Por qué existe |
|---|---|
| `assets.holder_name` | Titular visible. Distinto de `registered_by_name` (quien la cargó en la app). |
| `assets.sync_mode` | Si el saldo se actualiza solo o a mano. Se muestra en el chip expandido. |
| `liabilities.due_day` | Día del mes en que vence. Motor de todo el sistema de urgencia. |
| `liabilities.statement_day` | Fecha de corte. **No es lo mismo que vencimiento** — confundirlas causa cobros sorpresa. Se muestran distinguidas. |
| `liabilities.payment_mode` | **El campo más importante.** Separa "informarte" de "pedirte algo". Una deuda automática no requiere acción, solo verificación. |
| `liabilities.late_fee_amount` | Alimenta el mensaje de costo de no actuar. |
| `liabilities.minimum_payment` | Distinto de `monthly_payment`. Pagar el mínimo evita el cargo pero dispara intereses sobre todo el saldo. Son dos mensajes distintos. |
| `liabilities.last_paid_cycle` | Apaga el color al pagar. Guarda la fecha del último pago registrado en el ciclo. |
| `liabilities.last_four` | Cómo el usuario identifica las tarjetas mentalmente ("Visa •4432"). |
| `transactions.entry_method` | Alimenta el contador "% de gastos con factura". Default `manual` para no romper el histórico. |

### Verificación post-migración

```sql
select table_name, column_name, data_type, column_default, is_nullable
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name = 'assets' and column_name in ('holder_name','sync_mode')) or
    (table_name = 'liabilities' and column_name in ('due_day','statement_day','payment_mode','late_fee_amount','minimum_payment','last_paid_cycle','last_four')) or
    (table_name = 'transactions' and column_name = 'entry_method')
  )
order by table_name, ordinal_position;
-- Se esperan 10 filas
```

```sql
select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid in ('public.assets'::regclass, 'public.liabilities'::regclass, 'public.transactions'::regclass)
  and contype = 'c'
  and (
    conname like '%sync_mode%' or conname like '%payment_mode%'
    or conname like '%entry_method%' or conname like '%due_day%'
    or conname like '%statement_day%' or conname like '%last_four%'
  );
```

---

# FASE 2 · Tipos TypeScript

### 2.1 — Extender interfaces existentes

`src/modules/brujula/types/index.ts`

```ts
export interface Asset {
  // ... campos existentes ...
  holder_name: string | null
  sync_mode: 'manual' | 'auto'
}

export interface Liability {
  // ... campos existentes ...
  due_day: number | null
  statement_day: number | null
  payment_mode: 'auto' | 'manual'
  late_fee_amount: number | null
  minimum_payment: number | null
  last_paid_cycle: string | null   // ISO date
  last_four: string | null
}
```

`src/modules/dashboard/types/index.ts`

```ts
export type EntryMethod = 'manual' | 'receipt_scan' | 'recurring' | 'import'

export interface Transaction {
  // ... campos existentes ...
  entry_method: EntryMethod
}
```

⚠️ `TransactionInsert` debe aceptar `entry_method?: EntryMethod` (opcional, default `'manual'`).

### 2.2 — Tipos nuevos del módulo Home

Archivo nuevo: `src/modules/home/types/index.ts`

```ts
import type { Asset, Liability } from '@/modules/brujula/types'
import type { LiquidityAccount } from '@/types/liquidity'

/** Estado derivado de una deuda. NO se persiste — se calcula en cada carga. */
export type DebtStatus = 'hoy' | 'pronto' | 'neutro' | 'auto' | 'pagado'

export interface HomeDebtRow {
  liability: Liability
  status: DebtStatus
  daysUntilDue: number | null      // negativo = vencida
  remaining: number                 // saldo actual
  creditUsagePct: number | null     // solo tarjetas con límite
  costOfInaction: string | null     // solo en 'hoy' y 'pronto'
  hoursOfLife: number | null        // saldo ÷ precio real por hora
  autoFallido: boolean              // débito automático vencido sin registrar (ver 5.2)
}

export interface HomeAccountChip {
  account: LiquidityAccount
  holderName: string | null
  syncMode: 'manual' | 'auto'
  isShared: boolean
}

export interface HomeData {
  periodo_activo: { id: string; start_date: string; end_date: string | null } | null

  // Resumen del período
  ingresos_periodo: number
  gastos_periodo: number
  neto_periodo: number
  retention_rate: number            // 0–1
  precio_real_hora: number | null
  receipt_coverage_pct: number | null  // null si no hay gastos en el período

  // Tira Disponible
  cuentas: HomeAccountChip[]
  disponible_total: number

  // Deudas
  deudas: HomeDebtRow[]
  deudas_total: number
  atencion: HomeDebtRow[]           // subset: status 'hoy' o 'pronto'

  currency: string
}
```

---

# FASE 3 · Refactor `BackgroundOrbs` (paso aislado)

**Objetivo:** que los orbes animados no se rendericen en `/home`, sin tocar el resto de las pantallas.

**Por qué no se puede hacer inline:** `src/app/(protected)/layout.tsx` es un Server Component. No puede leer la ruta del cliente.

### 3.1 — Crear el componente

`src/components/shared/layout/BackgroundOrbs.tsx`

```tsx
'use client'

import { usePathname } from 'next/navigation'

/** Rutas donde el fondo animado se suprime por costo de GPU. */
const SIN_ORBES = ['/home']

export function BackgroundOrbs() {
  const pathname = usePathname()
  if (SIN_ORBES.some(r => pathname.startsWith(r))) return null

  return (
    <div className="fc-bg-canvas" aria-hidden="true">
      <div className="fc-bg-orb fc-bg-orb-1" />
      <div className="fc-bg-orb fc-bg-orb-2" />
      <div className="fc-bg-orb fc-bg-orb-3" />
    </div>
  )
}
```

### 3.2 — Reemplazar en el layout

En `src/app/(protected)/layout.tsx`, sustituir el bloque literal de los tres divs por `<BackgroundOrbs />`. No tocar nada más del layout.

### 3.3 — Fondo alternativo en la Home

La Home **no queda con fondo plano**. Usa un gradiente estático (costo de GPU cero, se pinta una vez):

```css
background:
  radial-gradient(115% 55% at 50% -8%, rgba(46,125,82,0.22), rgba(7,14,10,0) 62%),
  linear-gradient(180deg, #0D1810 0%, #070E0A 46%);
```

### 3.4 — Verificación

- Navegar a `/dashboard`, `/brujula`, `/mi-realidad`, `/ideas`, `/configuracion` → los orbes siguen ahí.
- Navegar a `/home` → sin orbes, con el gradiente.
- `npx tsc --noEmit` sin errores **nuevos** respecto a la línea base de 2 (ver Fase 0).

### ⏳ Paso pendiente documentado

`globals.css` tiene **34 usos de `backdrop-filter`** y las clases `.fc-bg-orb*` con `blur(80px)` animado. El objetivo final es eliminar los orbes de toda la app y bajar `backdrop-filter` a 2–3 superficies simultáneas. **Fuera del alcance de esta entrega** — anotar en `CONTEXT.md` como deuda técnica abierta.

---

# FASE 4 · Mover modales a módulo compartido (paso aislado)

**Objetivo:** que Home y Brújula puedan montar los mismos formularios sin duplicar código. **No se reescribe lógica** — es mover archivos y arreglar imports.

### 4.1 — Mover

| Desde | Hacia |
|---|---|
| `src/modules/brujula/components/AssetModal.tsx` | `src/modules/core/components/AssetModal.tsx` |
| `src/modules/brujula/components/LiabilityModal.tsx` | `src/modules/core/components/LiabilityModal.tsx` |
| `src/modules/brujula/components/ScanBalancesModal.tsx` | `src/modules/core/components/ScanBalancesModal.tsx` |
| `src/modules/mi-realidad/components/RegisterPaymentModal.tsx` | `src/modules/core/components/RegisterPaymentModal.tsx` |

⚠️ **Por qué entra `RegisterPaymentModal` (690 líneas):** el botón "Ingreso" de la Home no puede llamar a `registerPayment()` directamente. Su firma real es `registerPayment(payload: RegisterPaymentPayload)`, donde el payload lleva arrays `components[]` y `liquidity_splits[]`. No es una acción simple: necesita el formulario completo. Mi Realidad lo sigue montando desde su nueva ubicación.

### 4.2 — Reglas del movimiento

- Los **server actions se quedan donde están** (`src/modules/brujula/actions/`). Solo se mueven los componentes de UI.
- Actualizar `src/modules/core/components/index.ts` para exportarlos.
- Actualizar `src/modules/brujula/components/index.ts` para dejar de exportarlos.
- Buscar y arreglar **todos** los imports: `grep -rn "AssetModal\|LiabilityModal\|ScanBalancesModal\|RegisterPaymentModal" src`.
- **No cambiar props, ni estilos, ni comportamiento.** Si algo tienta a mejorarse, anotarlo y seguir.

### 4.3 — Verificación

- `npx tsc --noEmit` sin errores **nuevos** respecto a la línea base de 2 (ver Fase 0).
- Brújula sigue funcionando exactamente igual que antes (todavía no entró la Fase 8).
- Crear una cuenta y una deuda desde Brújula → funciona.

---

# FASE 5 · Server actions del módulo Home

Archivo nuevo: `src/modules/home/actions/index.ts`

### 5.1 — `getHomeData()`

Loader único de la pantalla. **No llamar a `getDashboardData()` ni `getBrujulaData()`** — traen mucho más de lo necesario y la Home es la pantalla de arranque; tiene que ser rápida.

Debe:

1. Resolver `DEV_USER_ID` y el household scope (mismo patrón que las acciones existentes de Brújula/Dashboard).
2. Traer el período activo.
3. Traer cuentas de liquidez con `getLiquidityAccounts(supabase, userId, true)` de `@/lib/liquidity`, y sumarles `holder_name`, `sync_mode` e `is_shared` desde `assets`.
4. Traer pasivos activos (`is_active = true`).
5. Traer los agregados del período: ingresos, gastos, neto, tasa de retención, precio real por hora. Reutilizar los helpers que ya usa `getDashboardData` — no reimplementar la aritmética.
6. Calcular `receipt_coverage_pct`:
   ```
   gastos del período con entry_method = 'receipt_scan'  ÷  total de gastos del período
   ```
   ⚠️ **Solo contar gastos creados después de la fecha de la migración.** Todo el histórico previo quedó con `entry_method = 'manual'` por el default de la columna — si se cuenta, el indicador va a mostrar algo como "4% con factura" y parece un bug.
   Devolver `null` (y no mostrar el chip) si se da cualquiera de estas dos condiciones:
   - no hay gastos en el período, o
   - hay menos de 10 gastos post-migración (la muestra es demasiado chica para que el porcentaje signifique algo).
7. Derivar el estado de cada deuda (ver 5.2).
8. Ordenar `deudas` por urgencia: `hoy` → `pronto` → `neutro` → `auto` → `pagado`. Dentro de cada grupo, por `daysUntilDue` ascendente.
9. `atencion` = las deudas con estado `hoy` o `pronto`.

### 5.2 — `getDebtStatus()` — función pura

Va en `src/modules/home/lib/debt-status.ts`. **Pura y testeable, sin acceso a DB.**

```ts
export function getDebtStatus(
  liability: Liability,
  today: Date
): { status: DebtStatus; daysUntilDue: number | null; autoFallido: boolean }
```

Reglas, en este orden exacto:

1. **`pagado`** — si `last_paid_cycle` cae dentro del ciclo actual.
   El ciclo actual empieza en el último `due_day` que ya pasó (o el de este mes si todavía no llegó, retrocediendo un mes).
2. **`hoy` — débito automático que no se registró.** Si `payment_mode === 'auto'` **y** `daysUntilDue < -3` **y** `last_paid_cycle` no cae en el ciclo actual.
   Devolver además la bandera `autoFallido: true`.
3. **`auto`** — si `payment_mode === 'auto'` y no aplicó la regla 2. No requiere acción, solo verificación.
4. **`hoy`** — si `payment_mode === 'manual'` y `daysUntilDue <= 0`. (Vencida también cae acá.)
5. **`pronto`** — si `payment_mode === 'manual'` y `daysUntilDue <= 3`.
6. **`neutro`** — todo el resto (manual, más de 3 días).

⚠️ **La regla 2 no es opcional.** Sin ella, una deuda automática que venció hace diez días y nunca se cobró se sigue mostrando como `auto`: sin color, sin alerta, sin pedirte nada. Es exactamente el escenario de cobros extra que este rediseño existe para evitar — y producido por la app. El margen de 3 días existe porque los débitos automáticos suelen acreditarse con retraso.

Cuando `autoFallido` es `true`, el copy de la fila y de la sección de atención **no** es el de una deuda manual vencida:
`"El débito automático no se registró"` — y el botón principal dice `Revisar`, no `Pagar`.

Si `due_day` es `null` → `daysUntilDue = null` y el estado es `neutro` (o `pagado`/`auto` si aplican las reglas 1 y 3). **La regla 2 nunca aplica sin `due_day`**, porque exige `daysUntilDue < -3` y ese valor no existe.

**Manejo de meses cortos:** si `due_day = 31` y el mes tiene 30 días, el vencimiento es el último día del mes. Usar `Math.min(due_day, díasDelMes)`.

### 5.3 — `buildCostOfInaction()` — función pura

Mismo archivo. Solo se genera para `hoy` y `pronto`. El monto seco de la deuda no mueve a nadie; el costo del retraso sí.

- Con `late_fee_amount` e `interest_rate_pct`:
  `"Si no pagas el {due_day}: ${late_fee} de cargo + {tasa}% anual sobre ${saldo}."`
- Solo con `late_fee_amount`:
  `"Si no pagas el {due_day}: ${late_fee} de cargo por atraso."`
- Solo con `interest_rate_pct`:
  `"Si no pagas el {due_day}: {tasa}% anual sobre ${saldo}."`
- Sin ninguno de los dos → `null` (no inventar cifras).

Si `daysUntilDue <= 0`, reemplazar `"el {due_day}"` por `"hoy"`.

### 5.4 — `payDebtFromAccount()`

Envoltorio delgado sobre las acciones que **ya existen**. No reimplementar lógica financiera.

```ts
export async function payDebtFromAccount(input: {
  liability_id: string
  liquidity_asset_id: string
  amount: number
  currency: string
}): Promise<{ error: string | null }>
```

Ruteo:

- Si `liability.liability_type === 'credit_card'` →
  `payOffCreditCard({ liability_id, splits: [{ asset_id: liquidity_asset_id, amount }] })`
- Si no →
  `registerLiabilityPayment({ liability_id, liquidity_asset_id, amount, currency, transaction_date: hoy, period_id })`

**`period_id` sale del período activo** que `getHomeData()` ya carga (`periodo_activo.id`). Si no hay período activo, devolver el error `No hay un período activo` y no intentar el pago.

### ⚠️ Un pago parcial NO apaga la alerta

Después de un pago exitoso, `liabilities.last_paid_cycle` se actualiza **solo si el pago cubre el compromiso del ciclo**:

```
umbral = minimum_payment ?? monthly_payment ?? saldo_completo
si (amount >= umbral) → last_paid_cycle = hoy
si no                 → last_paid_cycle NO se toca
```

**Por qué esto importa más que ninguna otra regla de este documento:** sin la condición de monto, pagar $50 de una Visa de $890 marca la deuda como pagada, apaga el color, y la saca de "necesita tu atención". Llegás al vencimiento con $840 sin pagar y sin ninguna alerta. Es exactamente el escenario de cobros extra que motivó todo este rediseño — producido por la app.

Si el pago queda por debajo del umbral, la deuda **conserva su estado de urgencia** y la fila muestra el saldo restante ya actualizado. El toast lo dice explícitamente: `Pago parcial · quedan ${restante}`.

`revalidatePath('/home')`.

### 5.5 — `markDebtVerified()`

Para deudas en modo automático. El usuario no paga — confirma que el débito salió.

```ts
export async function markDebtVerified(liabilityId: string): Promise<{ error: string | null }>
```

Setea `last_paid_cycle = hoy` sobre el pasivo, validando ownership por household scope. `revalidatePath('/home')`.

### 5.6 — Ajuste en `createTransaction`

`createTransaction` debe aceptar y persistir `entry_method`. El flujo de escaneo de factura pasa `'receipt_scan'`; el manual, `'manual'`; el recurrente, `'recurring'`. Default `'manual'` si no viene.

---

# FASE 6 · Componentes de la Home

Estructura: `src/modules/home/components/`

```
HomeClient.tsx          orquestador, mantiene el estado de interacción
PeriodSummaryCard.tsx   neto + ingresos/gastos + barra de relación
AvailableStrip.tsx      ⭐ la tira sticky — el corazón de la pantalla
AccountChip.tsx         chip individual + su detalle expandido
AttentionSection.tsx    "necesita tu atención"
DebtRow.tsx             ⭐ fila expandible con prop de modo
ActionBar.tsx           barra fija de 4 acciones
InlinePayFlow.tsx       modo pago in-place
index.ts
```

## Regla transversal de estilos

`globals.css` **ya tiene** las clases del sistema. Usarlas en vez de estilos inline:

`.glass` · `.glass-strong` · `.fc-card` · `.fc-btn-primary` · `.fc-btn-ghost` · `.fc-label-micro` · `.fc-value-lg` · `.fc-value-xl` · `.mono` · `.section-label` · `.fc-empty-state` · `.fc-modal-sheet` · `.bp-item` · `.bp-expand` · `.bp-expand-btn`

**Solo escribir CSS nuevo cuando no exista equivalente.** El mockup usa estilos inline porque es un prototipo autocontenido; el código real no debe copiarlos literalmente.

**Presupuesto de `backdrop-filter` en esta pantalla: máximo 2.** Uno en la tira sticky, uno en la barra de acciones. Ninguno más.

---

## 6.1 — `PeriodSummaryCard`

Resumen compacto arriba de todo. No es sticky.

- Etiqueta micro: `neto del período`
- Valor grande en mono, 30px: `+$1.240` — verde `#4DC98A` si positivo, rojo `#F2675A` si negativo, `--text-muted` si cero.
- A la derecha, dos líneas chicas: `ingresos $4.850` (verde) y `gastos $3.610` (rojo).
- Barra de relación, 6px de alto: fondo rojo tenue `rgba(232,68,52,0.22)`, relleno verde con gradiente `linear-gradient(90deg,#2E7D52,#4DC98A)` cuyo ancho es `gastos ÷ ingresos` (topeado a 100%).
- Debajo, a la izquierda: `Retienes {n}% de lo que entró`. A la derecha, si hay precio por hora: `{n} h de vida` (gastos convertidos a horas).

En el header de la pantalla, arriba de esta tarjeta: `Hoy` (22px, bold) + fecha en micro mono, y a la derecha el chip de cobertura de facturas — ícono de cámara + `{pct}%` + `con factura`. **Si `receipt_coverage_pct` es `null`, el chip no se muestra.**

---

## 6.2 — `AvailableStrip` ⭐

**El elemento más importante de la pantalla. Merece el mayor cuidado.**

- `position: sticky; top: 0; z-index: 10`. Queda pegada arriba mientras el resto scrollea.
- Fondo `rgba(13,24,16,0.82)` + `backdrop-filter: blur(14px)` (uno de los dos permitidos) + borde + sombra.
- Fila superior: etiqueta micro a la izquierda, monto total en mono 19px a la derecha.
- Debajo, scroll horizontal de chips de cuenta + un chip punteado `+ Cuenta` al final.

### Los tres estados de la tira

| Estado | Etiqueta | Borde | Chips |
|---|---|---|---|
| Normal | `disponible` (muted) | `rgba(255,255,255,0.10)` | Tocables → abren detalle |
| Eligiendo origen de pago | `elige la cuenta de origen` (verde) | `rgba(58,158,106,0.55)` | Seleccionables, fondo verde tenue |
| Origen elegido | `origen: {nombre}` (verde) | `rgba(58,158,106,0.55)` | El elegido con borde `#4DC98A` |

**Esto es el núcleo del diseño:** el momento de decidir qué deuda pagar requiere ver el saldo disponible simultáneamente. La tira nunca se va.

---

## 6.3 — `AccountChip`

Chip colapsado: nombre de la cuenta (11px) sobre el saldo (mono 13px). `flex: 0 0 auto`, no se encoge.

Al tocarlo (fuera del modo pago) se abre debajo un panel con grilla de 2 columnas:

| Etiqueta | Fuente |
|---|---|
| institución | `assets.institution` |
| titular | `assets.holder_name` |
| tipo | `liquidity_kind` → "Cuenta bancaria" / "Efectivo" |
| moneda | `assets.currency` |
| actualiza | `sync_mode` → "Automático" / "Manual" |
| compartida | `is_shared` → "Sí — {nombres}" / "No" |

**Abajo del panel, dos botones:**
- `Actualizar saldo` → abre `ScanBalancesModal` (el escáner con IA, ya existente, movido en la Fase 4).
- `Editar` → abre `AssetModal` en modo edición.

El chip `+ Cuenta` abre `AssetModal` en modo creación.

---

## 6.4 — `AttentionSection`

Solo se renderiza si `atencion.length > 0`. Título: `necesita tu atención` (micro, mayúsculas).

Una tarjeta por deuda, con el color de su estado:

- Punto de color + nombre + `vence hoy` / `vence en 3 días` a la izquierda; monto de la cuota a la derecha.
- Debajo, el **costo de no actuar** en el color del estado.
- Dos botones: `Pagar` (primario chico) y `Ver detalle` (abre la fila correspondiente en la sección de deudas).

Si `costOfInaction` es `null`, la tarjeta se muestra igual pero sin esa línea.

---

## 6.5 — Sección DEUDAS y `DebtRow` ⭐ (compartido con Brújula)

### 🔴 El encabezado de la sección lleva un botón de alta permanente

```
DEUDAS                                              −$20.530   [+]
```

- Etiqueta micro `deudas` a la izquierda, total a la derecha, y un botón `+` al final.
- El `+` usa la clase `.ghost-btn` que **ya existe** en `globals.css:1580` y es el mismo patrón que Brújula usa hoy en `BrujulaClient.tsx:1249`. Abre `LiabilityModal` en modo creación.
- **Permanente.** Se muestra siempre, tenga o no deudas cargadas.

⚠️ **Por qué es obligatorio:** el botón `+ Agregar deuda` del estado vacío desaparece en cuanto cargás la primera. Y la Fase 8 le quita a Brújula el montaje de `LiabilityModal`. Sin este botón, cargás tu primera tarjeta y **nunca más podés agregar otra deuda desde ningún lado de la app**.

Con las cuentas no pasa lo mismo porque el chip `+ Cuenta` vive dentro de la tira Disponible, que está siempre visible.

### Props del componente

```ts
interface DebtRowProps {
  row: HomeDebtRow
  precioHora: number | null
  modo: 'operativo' | 'analitico'
  expanded: boolean
  onToggle: () => void
  onPay?: () => void          // solo modo operativo
  onVerify?: () => void       // solo modo operativo
  onEdit?: () => void         // solo modo operativo
  onDelete?: () => void       // solo modo operativo
}
```

**Base:** el patrón `.bp-item` / `.bp-expand` que ya funciona en `LiabilityBpItem` de Brújula. Copiar el mecanismo, no reescribirlo.

### Fila colapsada

Ancho completo. Fondo y borde según el estado. Contenido:

- Punto de color (7px) + nombre + titular
- A la derecha, saldo en mono, en el color del estado
- Debajo del nombre, línea de subtítulo compacta:
  `Vence 15 · manual · 24% · 31% de uso`
  Se arma con los campos que existan; los ausentes se omiten sin dejar separadores colgando.
- Chevron que rota 180° al expandir

### Fila expandida

- Grilla de 2 columnas con: saldo, pago mínimo, vence, corte, tasa, cargo por atraso, modo.
  **`vence` y `corte` deben distinguirse visualmente sin ambigüedad** — son dos fechas distintas y confundirlas causa cobros sorpresa.
- Si es tarjeta con límite: barra de utilización de crédito.
  `{pct}% · ${saldo} de ${límite}`. Color ámbar `#C69B30` si supera 30%, verde `#3A9E6A` si no. Arriba de 30% afecta el score crediticio aunque se pague a tiempo.
- Si hay horas de vida: `{n} h de vida`.
- Nota contextual si aplica (ej. para el mínimo: "El mínimo evita el cargo, pero deja los ${saldo} generando intereses").

### Diferencia entre modos

| | `operativo` (Home) | `analitico` (Brújula) |
|---|---|---|
| Fila colapsada | Idéntica | Idéntica |
| Expansión | Idéntica | Idéntica |
| Botones en la expansión | `Pagar` / `Marcar verificado` / `Editar` / `Eliminar` | **Ninguno** |

El botón principal cambia según el estado:
- `pagado` → `Pagado este ciclo`, deshabilitado, estilo apagado
- `auto` → `Marcar verificado` → llama `markDebtVerified()`
- `autoFallido` → `Revisar` → abre la fila expandida (ver abajo)
- resto → `Pagar ${cuota}` → arranca el modo pago in-place

### Estado `autoFallido` — dos desenlaces, dos botones

`Revisar` no resuelve nada por sí solo: el débito o salió y el sistema no lo registró, o no salió y hay que pagar. La fila expandida ofrece las dos salidas explícitas, sin que el usuario tenga que deducir cuál le toca:

```
¿Salió el débito?
[ Sí, ya salió ]   [ No, pagar ahora ]
```

- `Sí, ya salió` → `markDebtVerified()`
- `No, pagar ahora` → arranca el modo pago in-place

⚠️ **`Eliminar` es obligatorio en modo operativo.** La Fase 8 le quita el borrado a Brújula (hoy vive en `BrujulaClient.tsx:1265`, llamando a `deleteLiability`). Si la Home no lo absorbe, cancelás una tarjeta y no hay forma de sacarla de la app nunca más. Usar el patrón de confirmación en línea que ya existe (`DeleteBtn` en `BrujulaClient.tsx`), no un `confirm()` del navegador.

### Paleta de estados

```ts
const ESTADO_COLOR = {
  hoy:    { dot:'#E84434', text:'#F2675A',                bg:'rgba(232,68,52,0.10)',  border:'rgba(232,68,52,0.30)' },
  pronto: { dot:'#C69B30', text:'#C69B30',                bg:'rgba(198,155,48,0.09)', border:'rgba(198,155,48,0.30)' },
  neutro: { dot:'rgba(238,245,240,0.32)', text:'rgba(238,245,240,0.75)', bg:'rgba(255,255,255,0.045)', border:'rgba(255,255,255,0.09)' },
  auto:   { dot:'rgba(238,245,240,0.32)', text:'rgba(238,245,240,0.75)', bg:'rgba(255,255,255,0.045)', border:'rgba(255,255,255,0.09)' },
  pagado: { dot:'#2E7D52', text:'rgba(58,158,106,0.75)',  bg:'rgba(46,125,82,0.07)',  border:'rgba(46,125,82,0.22)' },
}
```

`neutro` y `auto` comparten paleta a propósito: ninguno de los dos te pide nada. Se diferencian por el texto del subtítulo (`solo verifica` vs. la fecha).

### `Actualizar saldo` también desde la deuda

`ScanBalancesModal` acepta como destino tanto `asset:<id>` como `liability:<id>` — actualiza saldos de tarjetas de crédito, no solo de cuentas bancarias. Si solo se cuelga del chip de cuenta (6.3), la función queda escondida: nadie va a buscar "actualizar el saldo de mi Visa" dentro del detalle de su cuenta de Chase.

Por eso la fila expandida en **modo operativo** también ofrece `Actualizar saldo`, abriendo el mismo modal. Son dos líneas y evita esconder algo que ya funciona.

---

## 6.6 — `InlinePayFlow` — pago sin modal

Secuencia de tres toques, **sin modal a pantalla completa**:

1. Tocas `Pagar` en una deuda → la tira cambia a estado "elige la cuenta de origen".
2. Tocas un chip → aparece el panel de monto.
3. Eliges monto → `Confirmar pago`.

Panel de monto (aparece pegado sobre la barra de acciones):

- Línea de contexto: `Pagas {deuda} desde {cuenta}`
- Dos opciones lado a lado:
  - `Pago total` → `monthly_payment` o saldo completo
  - `Pago mínimo` → `minimum_payment` **si existe**; si no, `Otro monto` (abre input libre)
- Botones `Cancelar` y `Confirmar pago`. El de confirmar está deshabilitado hasta que haya cuenta **y** monto.

Al confirmar → `payDebtFromAccount()` → toast: `Pagado · {deuda}` con subtítulo `${monto} · {n} h de vida`.

**El nombre de la acción se mantiene en todo el flujo:** el botón "Pagar" produce el mensaje "Pagado".

### Validaciones

- El monto no puede superar el saldo de la deuda.
- El monto no puede superar el saldo de la cuenta elegida → mensaje: `{cuenta} tiene ${saldo}. Elige otra cuenta o baja el monto.`
- Los errores dicen qué pasó y cómo arreglarlo.

---

## 6.7 — `ActionBar`

Barra **fija** al fondo, arriba de la nav inferior. `backdrop-filter: blur(...)` (el segundo y último permitido).

Cuatro botones **con etiqueta de texto**, no FABs. Jerarquía por frecuencia real de uso:

| Orden | Botón | Peso | Acción |
|---|---|---|---|
| 1 | Gasto | `flex: 1.5`, gradiente verde, sombra | Abre la cámara directamente |
| 2 | Pagar | `flex: 1`, ghost | Modo pago in-place |
| 3 | Transf. | `flex: 1`, ghost | `transferBetweenLiquidityAccounts` |
| 4 | Ingreso | `flex: 1`, ghost | `registerPayment` de Mi Realidad |

### Regla no negociable: los botones nunca desaparecen

Si una acción no aplica, se muestra **deshabilitada con el motivo visible debajo**:

| Botón | Condición para deshabilitar | Motivo mostrado |
|---|---|---|
| Pagar | Sin deudas activas | `Agrega una deuda` |
| Transf. | Menos de 2 cuentas de liquidez | `Necesitas 2 cuentas` |
| Ingreso | Sin fuentes de ingreso configuradas | `Configura un ingreso` |
| Gasto | Nunca se deshabilita | — |

Hoy los botones son FABs circulares sin etiqueta y algunos desaparecen condicionalmente. El usuario no los encuentra. Esto lo corrige.

### Botón Gasto

Abre la cámara **directamente**, no la galería. La foto no se guarda en la memoria local del dispositivo. Ruta manual disponible como alternativa, sin bloqueo duro.

Conecta con `scanReceipt()` (`src/modules/dashboard/actions/scan.ts`, ya implementado con Gemini Vision). La transacción resultante se crea con `entry_method: 'receipt_scan'`.

⚠️ **Queda abierto:** si la imagen de la factura se guarda en la nube para respaldo o se descarta tras extraer los datos. Lo decidido es que **no se guarda en el dispositivo**. No bloquea esta entrega.

---

## 6.8 — Estado vacío

Usuario nuevo, sin cuentas ni deudas. **Los estados vacíos son invitaciones a actuar, no disculpas.**

- Resumen del período en `$0`, con `Registra tu primer movimiento del mes`.
- Tira `Disponible` en `$0`, con solo el chip `+ Cuenta`.
- Sin sección de atención.
- En lugar de deudas: `Todavía no cargaste deudas` + botón `+ Agregar deuda`.
- Barra de acciones con `Pagar` y `Transf.` deshabilitados con su motivo.
- Al pie: `Historial, gráficas y presupuestos en Panel` con enlace a `/dashboard`.

---

# FASE 7 · Ruta, navegación y aterrizaje

### 7.1 — Ruta

`src/app/(protected)/home/page.tsx` — Server Component que llama `getHomeData()` y renderiza `<HomeClient data={...} />`.

### 7.2 — Nav inferior

En `src/components/shared/navigation/BottomNav.tsx`, agregar `Home` **como primer ítem**:

```tsx
{
  label: 'Home',
  href: '/home',
  icon: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
         strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
      <path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />
    </svg>
  ),
},
```

⚠️ **Cuidado con el ancho.** Con `Home` la nav pasa a 6 ítems (5 visibles + logout) en 380px. Verificar en móvil real. Si no entra: renombrar `Mi Realidad` a `Realidad` y `Dashboard` a `Panel` antes de sacar cualquier ítem.

Aplicar el mismo cambio en `src/components/shared/layout/Sidebar.tsx` (versión desktop).

### 7.3 — Aterrizaje

Cambiar el destino por defecto post-login a `/home`. Buscar redirects a `/mi-realidad` en:
- `src/app/dev-login/`
- `src/app/(auth)/login/`
- `src/actions/auth.ts`
- `src/app/page.tsx` si existe

`grep -rn "'/mi-realidad'" src` y revisar cada resultado. **Los enlaces de navegación a Mi Realidad se conservan** — solo cambia el destino por defecto.

---

# FASE 8 · Brújula en modo análisis

**Última fase.** No empezar hasta que la Home funcione.

### ⚠️ El corte NO es "activos y pasivos" — es más fino que eso

La Home solo maneja **cuentas de liquidez**: `getLiquidityAccounts()` filtra por `is_liquid = true` y `liquidity_kind IS NOT NULL`, o sea únicamente `bank` y `cash`.

Una inversión, una propiedad, cripto o cualquier otro activo **no líquido** nunca aparece en la Home. Si Brújula pierde el alta y edición de todos los activos, esos quedan huérfanos: no habría forma en toda la app de crear ni editar una propiedad. El chip `+ Cuenta` y el `Editar` del `AccountChip` no llegan ahí.

### Qué se saca de Brújula

- Acciones sobre **cuentas de liquidez** (`is_liquid = true`): `Editar`, `Eliminar`, actualizar saldo.
- Acciones sobre **deudas**: `Pagar`, `Editar`, `Eliminar`.
- El montaje de `ScanBalancesModal` y `LiabilityModal`.
- Los handlers asociados sobre esas dos listas.

### Qué se conserva

- **Alta, edición y borrado de activos NO líquidos** — Brújula sigue montando `AssetModal` para ellos. Esto no es negociable: es el único lugar donde viven.
- La lista completa de cuentas de liquidez y deudas, **en modo lectura**.
- `ScoreRing`, `DimPill`, `DebtMeter`.
- Negocios y metas de libertad, **con sus acciones intactas** — eso sigue siendo análisis y no se toca.
- `AssetDetailModal` y `LiabilityDetailModal` (historial de movimientos) — son lectura, se quedan.

### Cómo

Reemplazar `LiabilityBpItem` por `<DebtRow modo="analitico" />`.

Para los activos, **bifurcar por `is_liquid`**:
- `is_liquid === true` → fila sin botones de acción, con la nota que apunta a la Home.
- `is_liquid === false` → fila con `Editar` y `Eliminar`, igual que hoy.

Agregar al pie de la lista de cuentas de liquidez y de la de deudas: `Registra y edita tus cuentas desde Home` con enlace a `/home`. **No** agregarla en la lista de activos no líquidos — ahí no aplica.

### Verificación

- Brújula ya no permite editar ni borrar cuentas de liquidez ni deudas.
- **Brújula SÍ permite crear, editar y borrar activos no líquidos** (probar con una propiedad o una inversión).
- Brújula sigue permitiendo crear, editar y borrar negocios y metas.
- Los modales de historial siguen abriendo.
- Sin errores nuevos en `npx tsc --noEmit` respecto a la línea base de 2.

---

# ✅ Checklist de implementación

```
FASE 0 — Verificación
[ ] git log confirma 755594b o posterior
[ ] Los 10 campos NO existen en el repo
[ ] Línea base de tsc registrada: 2 errores pre-existentes, NO arreglarlos

FASE 1 — Migración
[ ] Aplicada vía MCP apply_migration (NO archivo local como fuente de verdad)
[ ] information_schema devuelve las 10 columnas
[ ] pg_constraint confirma los CHECK (query con paréntesis en el bloque OR)

FASE 2 — Tipos
[ ] Asset y Liability extendidos
[ ] Transaction + EntryMethod
[ ] TransactionInsert acepta entry_method opcional
[ ] src/modules/home/types/index.ts creado
[ ] HomeDebtRow incluye autoFallido: boolean
[ ] Sin errores nuevos sobre la línea base

FASE 3 — BackgroundOrbs (aislada)
[ ] Componente creado con usePathname()
[ ] Layout usa <BackgroundOrbs />
[ ] Orbes visibles en las 5 pantallas existentes
[ ] Orbes ausentes en /home
[ ] Deuda técnica anotada en CONTEXT.md

FASE 4 — Modales compartidos (aislada)
[ ] 4 modales movidos a modules/core/components (incluido RegisterPaymentModal)
[ ] Barrels actualizados en ambos lados
[ ] grep sin imports rotos
[ ] Brújula y Mi Realidad siguen funcionando igual que antes
[ ] Sin errores nuevos sobre la línea base

FASE 5 — Actions
[ ] getHomeData() con los 9 pasos
[ ] receipt_coverage_pct solo cuenta gastos post-migración, y null con <10
[ ] getDebtStatus() pura, con las 6 reglas EN ORDEN
[ ] 🔴 Regla 2 (débito automático no registrado) implementada y probada
[ ] Meses cortos manejados (due_day 31 en mes de 30)
[ ] buildCostOfInaction() con los 4 casos
[ ] payDebtFromAccount() rutea CC vs. no-CC
[ ] period_id tomado de periodo_activo.id; error claro si no hay
[ ] 🔴 last_paid_cycle SOLO se setea si amount >= umbral del ciclo
[ ] 🔴 Probado: pago parcial NO apaga la alerta ni saca la deuda de atención
[ ] markDebtVerified()
[ ] createTransaction persiste entry_method

FASE 6 — Componentes
[ ] PeriodSummaryCard
[ ] AvailableStrip sticky, con sus 3 estados
[ ] AccountChip con detalle + escáner de saldos + editar
[ ] AttentionSection (solo hoy/pronto)
[ ] 🔴 Encabezado DEUDAS con botón + permanente (.ghost-btn) que abre LiabilityModal
[ ] 🔴 Probado: se puede agregar una SEGUNDA deuda con la lista ya poblada
[ ] DebtRow con prop modo
[ ] DebtRow expone onDelete con confirmación en línea (modo operativo)
[ ] autoFallido: dos botones — Sí, ya salió / No, pagar ahora
[ ] Actualizar saldo disponible desde la expansión de DebtRow
[ ] InlinePayFlow de 3 toques, sin modal
[ ] ActionBar con 4 botones etiquetados, deshabilitados con motivo
[ ] Estado vacío completo
[ ] Máximo 2 backdrop-filter en toda la pantalla
[ ] Sin filter: blur() sobre elementos animados

FASE 7 — Ruta y nav
[ ] /home creada
[ ] Home como primer ítem de BottomNav y Sidebar
[ ] Ancho de nav verificado en 380px
[ ] Aterrizaje post-login apunta a /home

FASE 8 — Brújula analítica
[ ] Acciones removidas SOLO de cuentas de liquidez y deudas
[ ] 🔴 Activos no líquidos conservan crear/editar/borrar — probado con una propiedad
[ ] Negocios y metas intactos
[ ] Modales de historial funcionando
[ ] Enlace a /home al pie de las dos listas que corresponden

CIERRE
[ ] Sin errores nuevos en tsc sobre la línea base de 2
[ ] Probado en móvil real, 380px
[ ] Probado: se puede borrar una deuda desde la Home
[ ] Probado: se puede agregar una segunda deuda desde la Home
[ ] Probado: se puede crear un activo no líquido desde Brújula
[ ] CONTEXT.md actualizado
```

---

# 📋 Cabos sueltos documentados

| # | Tema | Estado |
|---|---|---|
| 1 | Eliminar orbes globalmente y bajar los 34 `backdrop-filter` de `globals.css` | Fuera de alcance. Deuda técnica abierta. |
| 2 | Parche de ~170 líneas al final de `globals.css` que reescribe `bg-white` a oscuro | No tocar. Lo nuevo no debe apoyarse ahí. |
| 3 | Almacenamiento de la foto de factura: nube o descarte | Sin decidir. Solo está decidido que **no** va a la memoria del dispositivo. |
| 4 | Formulario de alta rápida de cuenta (3 campos en vez de 12) | Mejora posterior. Por ahora se reutiliza el modal completo. |
| 5 | Motor de conciliación automática (auto-confirmación, revisión diaria tipo swipe) | Frente posterior. |
| 6 | Rediseño de Dashboard y Mi Realidad | Fuera de alcance. |
| 7 | Notificaciones push / PWA | Fuera de alcance. |
| 8 | Los 2 errores de tipos pre-existentes (`references/RegisterPaymentModal.reference.tsx:41`, `TransactionSlider.tsx:98`) | Fuera de alcance. No arreglarlos en esta entrega. |
| 9 | **Rebranding legal pre-lanzamiento** | Los términos de marca registrada deben reemplazarse antes del deploy público. En todo el copy nuevo: lenguaje llano, sin vocabulario de framework. |
