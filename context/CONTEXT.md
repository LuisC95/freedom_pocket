# Freedom Pocket — Contexto de Desarrollo

## Estado Actual (10-ago-2026)

### Git
- Branch de trabajo: `feat/home-operacion-diaria` (`main` local apunta al mismo commit)
- **`origin/main` está en `755594b`: al remoto le faltan los dos commits de la Home.**
  El push queda pendiente porque la clave SSH tiene passphrase y no hay `ssh-agent`.

### Commits recientes relevantes
| SHA | Descripción |
|-----|-------------|
| `4016524` | Pago de tarjetas, decimales, gastos fijos y mínimo estimado |
| `69d4a4a` | Home — pantalla de operación diaria (fases 1–8 de `HANDOFF_HOME.md`) |
| `755594b` | Último commit en el remoto |
| `9d06a76` | Rediseña M4 Ideas como flujo Mapa/Cazador/Banco/Sprint |

---

## Home — pantalla de operación diaria

`/home` es el destino post-login y concentra las acciones diarias. Dashboard y
Brújula pasaron a ser **vistas de análisis**. Fuente de verdad del diseño:
`Handoff/HANDOFF_HOME.md`.

### Estructura
- `src/modules/home/` — `actions/`, `components/` (11 componentes), `types/`
- `src/modules/core/` — módulo **compartido**: los 4 modales de alta/edición
  (`AssetModal`, `LiabilityModal`, `ScanBalancesModal`, `RegisterPaymentModal`),
  el nuevo `FixedExpenseModal`, y `lib/debt-status.ts`
- `src/modules/dashboard/lib/` — helpers que no pueden vivir en un módulo
  `'use server'` porque este solo exporta funciones async: `metrics.ts`
  (`countsAsLiquidityExpense`, `getPricePerHour`, `usdAmount`, `redondear2`,
  `ventanaRodante`) y `categories.ts`

### Motor de urgencia (`core/lib/debt-status.ts`)
Lógica pura, sin DB. Lo comparten la Home, `LiabilityModal` y los gastos fijos.

- `getDebtStatus()` — 6 reglas **en orden**. La regla 2 (débito automático
  vencido hace más de 3 días y sin registrar → `hoy` + `autoFallido`) no es
  opcional: sin ella una deuda automática que nunca se cobró no pide nada.
- `colorDeEstado()` — el color sale de la **fecha**, no del modo de pago. Una
  deuda automática que vence en dos días es tan inminente como una manual.
- `minimoDelCiclo()` — dato real primero; para tarjetas sin datos estima
  `max($25, 2% del saldo)` topeado al saldo, y marca el resultado como estimado.
- Meses cortos: `due_day 31` en un mes de 30 vence el último día.

### Reglas de dinero que no se deben aflojar
- **Un pago parcial no apaga la alerta**: `last_paid_cycle` solo se setea si el
  monto llega al mínimo del ciclo.
- **Verificar un débito automático registra el cargo real** contra la cuenta
  atada (`liabilities.auto_debit_asset_id`). Si solo marcara una bandera, el
  banco cobraría y el saldo de la cuenta quedaría inflado.
- **Los gastos fijos no son deuda.** Van en `recurring_templates`, no en
  `liabilities`, justamente para que no puedan sumar a `deudas_total`,
  `patrimonio_neto` ni `debt_ratio`.

### Migraciones aplicadas (por MCP; los `.sql` locales son registro documental)
| Nombre | Qué hace |
|---|---|
| `home_operational_fields` | 10 campos operativos + índice por `due_day` |
| `liability_auto_debit_account` | `auto_debit_asset_id` con FK a `assets` |
| `amounts_two_decimals` | 6 columnas de monto a `numeric(12,2)` |
| `recurring_amount_two_decimals` | ídem para `recurring_templates` |

`liability_auto_debit_account` **no lleva CHECK** que exija cuenta cuando
`payment_mode = 'auto'`: ya existían pasivos en ese estado sin cuenta, y un
CHECK haría fallar cualquier `update` sobre esas filas con un error crudo de
Postgres. La regla se valida en `LiabilityModal`.

### Pruebas
Suite pura de **56 casos** en `test-debt-status.js` (scratchpad, no versionada):
estados, meses cortos, cruce de año, bordes del ciclo, color por urgencia y
mínimo estimado. Recompilar con:
```
npx tsc src/modules/core/lib/debt-status.ts --outDir <dir> --module commonjs --target es2020 --skipLibCheck
```

### ⚠️ `tsc` puede mentir con el dev server corriendo
Next genera `.next/dev/types/validator.ts` con un comentario mal formado que
**aborta `tsc` y enmascara errores reales del código**. Verificar siempre con un
tsconfig que excluya `.next/`, o con el dev server apagado y `.next` borrado.

---

## M4 Ideas — Estado Vigente

M4 v1 fue reemplazado. El flujo anterior de chat por fases, resumen de idea, deep dive y transitions ya no es la interfaz principal.

### Filosofía v2
- El usuario típico es empleado y puede no tener una idea clara.
- La app empuja acción concreta, no una conversación larga.
- El módulo se divide en 4 pantallas conectadas:
  1. **Mapa de Oportunidades** — entrada personalizada usando datos de M1/M3.
  2. **Cazador de Problemas** — registrar observaciones/quejas reales.
  3. **Banco de Ideas** — crear, revisar y seleccionar ideas.
  4. **Sprint** — plan AI de 5 días para validar una idea.
- El chat queda como apoyo flotante contextual, no como protagonista.

### Rutas actuales
| Ruta | Componente | Propósito |
|------|------------|-----------|
| `/ideas` | `MapaPage` | Landing operativa del módulo con caminos sugeridos |
| `/ideas/cazador` | `CazadorPage` | Registro diario de observaciones y racha |
| `/ideas/banco` | `BancoPage` | Banco de ideas, filtros y creación manual |
| `/ideas/sprint/[sprintId]` | `SprintPage` | Ejecución del sprint de 5 días |
| `/ideas/new` | redirect | Redirige a `/ideas/banco` |
| `/ideas/[ideaId]` | redirect | Redirige a `/ideas/banco` |

Todas las rutas M4 usan `requireAdmin()` por ahora.

### Componentes actuales
- `MapaPage.tsx` — hero con hora real, horas libres, gap mensual y 3 caminos.
- `CazadorPage.tsx` — input de observaciones, racha, patrón detectado y lista.
- `BancoPage.tsx` — filtros, cards de ideas, modal de creación y lanzamiento de sprint.
- `SprintPage.tsx` — timeline de 5 días, notas, progreso y cierre/abandono.
- `MiniChat.tsx` — burbuja flotante con contexto por pantalla.

### Server Actions actuales
- `mapa.ts` — `getMapaData()`.
- `observations.ts` — `addObservation()`, `getObservations()`, `deleteObservation()`, `getStreak()`.
- `patterns.ts` — `detectPatterns()`, `getLatestPattern()`, `convertPatternToIdea()`.
- `ideas.ts` — `createIdea()`, `listIdeas()`, `updateIdea()`, `discardIdea()`.
- `sprints.ts` — `generateSprint()`, `getSprint()`, `getActiveSprintForIdea()`, `completeDayProgress()`, `updateDayNotes()`, `completeSprint()`, `abandonSprint()`.
- `chat.ts` — `sendChatMessage()` para el mini chat contextual.

### AI
- Se mantiene `src/modules/ideas/ai/provider.ts` con `AnthropicProvider` y `DeepSeekProvider`.
- El rediseño usa AI para:
  - Detectar patrones en observaciones.
  - Generar sprints de 5 días.
  - Responder el mini chat contextual.
- `ai_usage_logs` registra consumo con features:
  - `m4_pattern_detection`
  - `m4_sprint_generation`
  - `m4_mini_chat`

### Layout/UX
- Se agregó un shell responsive común `ideas-v2-page` para las rutas principales de M4.
- El shell define ancho máximo, padding lateral y padding inferior suficiente para bottom nav + mini chat.
- `MiniChat` usa clases `ideas-mini-chat-fab` y `ideas-mini-chat-panel` para respetar safe areas, bottom nav en móvil y sidebar en desktop.

---

## DB Esperada Para M4 v2

El código actual asume estas tablas/campos:

- `ideas`
  - Reutiliza `title`, `concept`, `business_model`, `status`.
  - Campos esperados adicionales/compatibles: `source`, `potential_score`, `discard_reason`.
- `observations`
  - `id`, `user_id`, `content`, `category`, `potential_score`, `pattern_id`, `created_at`.
- `observation_patterns`
  - `id`, `user_id`, `title`, `description`, `idea_id`, `observation_count`, `created_at`, `updated_at`.
- `sprints`
  - `id`, `user_id`, `idea_id`, `status`, `tasks_json`, `started_at`, `completed_at`, `created_at`.
- `sprint_day_progress`
  - `id`, `sprint_id`, `day_number`, `notes`, `completed`, `completed_at`, `created_at`.
- `streaks`
  - `id`, `user_id`, `feature`, `current_count`, `longest_count`, `last_activity`.

Pendiente confirmar/aplicar migraciones reales para estas tablas si no existen en Supabase.

---

## Verificación Reciente

- `tsc` en 0 y `npm run build` limpio (20 rutas) al cierre de `4016524`.
- Las 6 pantallas responden 200 sin errores en el log del dev server.
- Probado contra la DB real y revertido a la línea base: alta/edición/borrado de
  cuentas y deudas, registro de pago, cargo de un débito automático, pago de
  tarjeta y de préstamo, y que un gasto fijo no mueva ningún total de deuda.
- El código local ya no referencia componentes principales de M4 v1 como `IdeaChat`, `IdeasPage`, `ChatPageClient`, `PhaseBar`, etc.

---

## Capa de diseño — Paleta v5, Tipografía v2 y Modales v4 (2026-08-12)

Se aplicaron los tres kits de `Handoff/design/design_handoff/ui_kits/`. Cambia
toda la capa visual; la lógica de dominio no se tocó.

- **Paleta v5 "Slate + acero"** con reparto de roles estricto: verde = acción y
  positivos (único relleno de botón), acero = links e interactivos, ámbar =
  vence en 1–3 días y Motor AI, rojo = vencido/negativos, slate = el resto.
  Ver `Handoff/HANDOFF_DESIGN_SYSTEM.md`.
- **Modo claro y oscuro** con toggle en Configuración → Preferencias →
  Apariencia. El tema lo fija un script inline en `layout.tsx` antes del primer
  paint y vive en `localStorage` (`fc-theme`): es preferencia del dispositivo,
  no de la cuenta, y no viaja a la base.
- **Tipografía v2**: Manrope (interfaz), Instrument Serif (solo titulares),
  JetBrains Mono (solo cifras y micro-labels). Reemplaza a IBM Plex.
- **Modales v4**: `AssetModal` y `LiabilityModal` reconstruidos como hoja a
  pantalla completa, sobre las piezas compartidas de
  `src/modules/core/components/modal-kit.tsx`.

## Patrimonio neto — medidor e historial (2026-08-13)

### El medidor estaba orientado al revés

El arco de `NetWorthCard` posicionaba el marcador en `clamp01(patrimonio / activos)`:
izquierda = todo deuda, derecha = sin deuda. Eso es **lo opuesto** a `DebtMeter`
(Brújula) y a la convención documentada en `.meter-track` de `globals.css`, donde
izquierda = 0% de deuda y derecha = 100%. Como las dos comparten el gradiente
verde→ámbar→rojo, en la Home el marcador caía en la zona verde justo cuando peor
estabas; y con patrimonio negativo `clamp01` lo clavaba en 0, contradiciendo a su
propia etiqueta ("109% en deuda" con el marcador en el extremo bueno).

Ahora el arco es un **medidor de ratio de deuda** con la misma lectura que Brújula,
y las zonas de color son fijas (transiciones centradas en los umbrales 30% / 60%
que ya usaban `saludTexto` y `DebtMeter`), así que se lee como una escala. Con más
de 100% de deuda el marcador va al tope derecho y se pinta rojo; la etiqueta sigue
mostrando el porcentaje real **sin topar**.

> Detalle pendiente: Brújula topea el porcentaje que muestra en 100% y la Home
> muestra el real (109%). Los dos marcan igual y para el mismo lado, pero el número
> difiere. Unificar cuando se toque `DebtMeter`.

### El historial ahora es real

`historial_patrimonio` estaba hardcodeado a `[]`. Ahora sale de la tabla
**`net_worth_snapshots`** (migración `20260813000013`), una fila por usuario y mes:

- **Captura**: `getHomeData` hace upsert del mes en curso en cada carga, con los
  totales por usuario y `source='live'`. Es idempotente. No hace falta cron.
- **Backfill**: la migración sembró may–jul reconstruyendo hacia atrás desde
  `liquidity_movements` y `transactions`, con `source='backfill'`.
- **Lectura**: se suman los miembros visibles por mes; un mes queda marcado como
  estimado si *cualquier* miembro aportó un punto reconstruido.

**El backfill de activos es exacto** — todo cambio pasa por `adjustLiquidityBalance`
(`src/lib/liquidity.ts`), que escribe el delta firmado. **El de pasivos no**:
`updateLiability` solo hace `.update(fields)` sin dejar rastro, y los 9 pasivos se
corrigieron a mano, así que la reconstrucción les atribuye esas correcciones a cargos
inexistentes. Por eso esos puntos van marcados y la curva los dibuja **punteados**,
con la etiqueta `N meses · M est.` y el delta anotado `(est.)`.

> Si en algún momento se quiere que el pasado sea reconstruible de verdad, el paso
> es registrar un movimiento de ajuste cuando se edita un saldo a mano desde
> `AssetModal` / `LiabilityModal`.

**Límite conocido**: un mes en el que nunca se abra la app no genera punto y la
serie queda con un hueco. Se resuelve con un cron mensual que llame a la misma
función, si llega a molestar.

---

### Deuda técnica cerrada por el rediseño

Lo anotado en la Fase 3 de `HANDOFF_HOME.md` (2026-08-06) quedó resuelto:

- Los orbes animados (`.fc-bg-orb*`) y `BackgroundOrbs.tsx` **se eliminaron**.
  El fondo es plano en toda la app.
- Los **34 usos de `backdrop-filter`** bajaron a **cero**: la v5 hace la
  jerarquía con escalones de superficie, no con blur.
- Se borró el bloque de ~200 líneas de overrides legacy de `globals.css` (las
  21 reglas con `!important` que forzaban a oscuro las clases Tailwind claras).
  Era lo que hacía imposible el modo claro.
- Los **836 hexes hardcodeados** en 39 archivos pasaron a tokens. Los únicos
  colores literales que quedan son `CATEGORY_COLORS` en `AddTransactionModal`
  (paleta categórica que se guarda en `categories.color`, no puede ser un
  token) y `src/lib/client-image.ts`, que pinta sobre canvas y no lee CSS.

---

## Pendientes

### Home
- **Pushear los dos commits**: `origin/main` está en `755594b`. Requiere
  `ssh-agent` con la passphrase de `~/.ssh/id_ed25519`.
- Verificación visual en móvil real a 380px: la nav con 6 ítems, la barra de
  acciones, y la sección de fijos con las 13 plantillas ya cargadas — puede
  quedar larga y quizás convenga colapsarla.
- Probar a mano lo que no se puede automatizar sin navegador: que los activos
  **no líquidos** conserven Editar/Eliminar en Brújula, y el flujo de pago de
  3 toques de punta a punta.
- `Handoff/HANDOFF_HOME.md` § Cabos sueltos: decidir si la foto de la factura se
  guarda en la nube o se descarta (solo está decidido que **no** va al
  dispositivo); alta rápida de cuenta con 3 campos; motor de conciliación.

### Anteriores
- Confirmar que el deploy Vercel está usando `9d06a76` o superior.
- Aplicar/verificar schema DB para M4 v2.
- Probar end-to-end:
  - `/ideas`
  - `/ideas/cazador`
  - `/ideas/banco`
  - generación y ejecución de `/ideas/sprint/[sprintId]`
- Validar visualmente responsive en móvil y desktop después del shell `ideas-v2-page`.
- Si se conserva el nombre público del producto, revisar rebranding legal pre-deploy.
