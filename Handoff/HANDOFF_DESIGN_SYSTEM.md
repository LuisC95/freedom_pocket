# Handoff: Fastlane Compass Design System

## Overview
Este paquete contiene el design system completo de **Fastlane Compass** — una app web de finanzas personales basada en la filosofía de *The Millionaire Fastlane* (MJ DeMarco). El objetivo de la app es mostrar visualmente la relación dinero-tiempo: cada peso gastado se expresa en horas de vida.

## About the Design Files
Los archivos en este bundle son **referencias de diseño creadas en HTML** — prototipos interactivos que muestran la apariencia y comportamiento intencionados. La tarea es **recrear estos diseños HTML en el codebase existente** (Next.js 14 + Tailwind CSS v3 + shadcn/ui) usando sus patrones establecidos — no copiar el HTML directamente a producción.

El codebase de referencia está en: `github.com/LuisC95/freedom_pocket`

## Fidelity
**High-fidelity**: Los mockups son pixel-perfect con colores finales, tipografía, espaciado e interacciones. El desarrollador debe recrear la UI con fidelidad usando las librerías y patrones existentes del codebase (Tailwind clases, shadcn/ui components, etc.).

---

## Design Tokens

### Colores — Paleta v5 "Slate + acero"

> Reemplaza a la paleta "B Crecimiento". Los valores viven en
> `src/app/globals.css`; acá solo se documenta el reparto de roles, que es lo
> que decide qué token va en cada lugar.

**Reparto de roles.** Es la regla que ordena la pantalla:

| Rol | Cuándo | Token |
|---|---|---|
| Verde | Acción disponible y valores positivos. **Único relleno de botón.** Ya no marca "informativo" ni "activo genérico". | `--fc-accent`, `--fc-accent-strong`, `--fc-accent-soft` |
| Acero | Links, filas navegables, foco de campo, tap targets secundarios. **Nunca un estado ni un valor.** | `--fc-link`, `--fc-link-hover`, `--fc-link-soft` |
| Ámbar | Vence en 1 a 3 días. También los chips de Motor AI y gamificación. | `--fc-warn`, `--fc-warn-soft` |
| Rojo | Vencido, vence hoy, valores negativos. Si aparece en algo que no exige acción hoy, está mal usado. | `--fc-danger`, `--fc-danger-soft` |
| Slate | Todo lo que no pide nada hoy. La mayoría de la pantalla. | `--fc-text*`, `--fc-surface*`, `--fc-line*` |

**Superficies.** La jerarquía se hace con escalones de fondo, no con bordes:
`--fc-bg` → `--fc-surface` → `--fc-surface-2` → `--fc-surface-3`.

**Tinta sobre relleno saturado.** Un botón verde no lleva texto blanco: lleva
`--fc-accent-ink`. Lo mismo con `--fc-danger-ink`, `--fc-warn-ink` y
`--fc-ok-ink`. En modo oscuro los tokens de estado se aclaran y un texto blanco
encima quedaría ilegible.

**Sin gradientes.** Los tintes son alphas de estos mismos tokens. La única
excepción es `.meter-track`, donde el degradado no decora: ES la escala contra
la que se ubica el marcador.

### Temas

Claro y oscuro con el mismo nivel de acabado. El tema lo fija un script inline
en `src/app/layout.tsx` **antes del primer paint**, y escribe las dos marcas:
`class="dark"` (lo lee `darkMode: ["class"]` de Tailwind) y `data-theme="dark"`
(lo leen los tokens). La preferencia vive en `localStorage` bajo `fc-theme` y se
cambia desde Configuración → Preferencias → Apariencia (`useTheme`, en
`src/hooks/use-theme.ts`).

Es una preferencia **del dispositivo**, no de la cuenta: no viaja a la base.

### Tipografía v2 — Manrope + Instrument Serif + JetBrains Mono

Tres familias con un trabajo cada una. Se cargan con `next/font` en `layout.tsx`.

| Rol | Familia | Spec | Clase |
|---|---|---|---|
| Micro-label | JetBrains Mono | 9px / 500, `ls 0.12em`, mayúsculas | `.fc-label-micro` |
| Metadata | Manrope | 12px / 500 | `.fc-meta` |
| Cuerpo | Manrope | 13px / 500, `lh 1.5` | `.fc-body` |
| Label de fila | Manrope | 14px / 600 | `.fc-row-label` |
| Valor secundario | JetBrains Mono | 19px / 500, `ls −0.03em` | `.fc-value-xl` |
| Header de sección | Instrument Serif | 26px / 400, `lh 1.15` | `.fc-h2` |
| Título de módulo | Instrument Serif | 34px / 400, `lh 1.05` | `.fc-h1` |
| Cifra protagonista | JetBrains Mono | 46px / 700, `ls −0.05em` | `.fc-value-hero` |

> **Reglas críticas**
> - **Mono solo en cifras y micro-labels.** Las fechas, los estados y los textos
>   de ayuda son Manrope. Antes eran mono y ensuciaban el ritmo.
> - **Un peso por rol en Manrope**: 500 cuerpo y metadata, 600 labels de fila,
>   700 headers chicos, 800 botón principal. **Nada de 400.**
> - **Instrument Serif solo titula**, con un único peso (400). Entra grande y
>   sin peso extra: la cifra sigue siendo el punto de llegada porque es la única
>   en color.
> - **Tracking negativo obligatorio en cifras grandes.** JetBrains abre mucho
>   por defecto; sin `−0.05em` la cifra de 46px se desarma.
> - **Minúsculas en headers.** Sin title case. Excepciones: nombres de módulo y
>   "Precio Real por Hora".

### Tokens en SVG — la trampa

`var()` **no se resuelve en atributos de presentación SVG** en Chrome ni Safari
(sí en Firefox). Esto se ve negro o directamente invisible:

```jsx
<circle stroke="var(--fc-accent)" />        {/* ✗ no pinta */}
<stop stopColor={color} />                  {/* ✗ tampoco */}
<Icono color="var(--fc-text-2)" />          {/* ✗ lucide lo manda a stroke= */}
```

Hay que pasarlo como CSS, donde sí hay sustitución de variables:

```jsx
<circle style={{ stroke: 'var(--fc-accent)' }} />
<stop style={{ stopColor: color }} />
<Icono style={{ color: 'var(--fc-text-2)' }} />   {/* stroke queda en currentColor */}
```

**Recharts es un caso aparte**: recibe `fill`/`stroke` como props, los escribe
como atributos y además los usa para pintar la leyenda, así que no alcanza con
mover el color a `style`. Ahí los tokens se resuelven a color concreto con
`useTokenColors` (`src/hooks/use-token-colors.ts`), que relee al cambiar de tema.

### Tintes — nunca concatenar un alfa

`` `${color}22` `` funcionaba con hex y produce CSS inválido con un token:
`var(--fc-danger)22` no es un color y el elemento queda sin fondo. Usar
`color-mix`, que acepta las dos formas:

```js
background: `color-mix(in srgb, ${color} 14%, transparent)`
```

### Espaciado
`4 / 8 / 12 / 16 / 20 / 24 / 32 / 40px`

### Border Radius
| Contexto | Valor |
|---|---|
| Badges, chips | 5–6px (o `999px` para pill) |
| Inputs, elementos internos | 8px |
| Cards | 12px |
| Hero cards | 16–20px |
| Modales | 20–24px |
| Avatar, logo, nav pills | `999px` |

### Sombras
```css
/* Card estándar */
box-shadow: 0 1px 3px rgba(20,31,25,0.08), 0 1px 2px rgba(20,31,25,0.04);

/* Modal */
box-shadow: 0 20px 60px rgba(0,0,0,0.35);

/* FAB */
box-shadow: 0 4px 16px rgba(46,125,82,0.4);
```

---

## Layout

### Desktop
- Sidebar fijo izquierdo: `width: 68px`, `bg: var(--fc-surface)`
- Contenido: `margin-left: 68px`
- Max content width: `max-w-2xl` (672px), `mx-auto`, `p-4`

### Mobile
- Bottom nav flotante: `position: fixed; bottom: 12px; left: 16px; right: 16px; height: 64px; border-radius: 999px; bg: var(--fc-surface)`
- Contenido: `padding-bottom: 88px`

---

## Screens / Views

### 1. Mi Realidad (`/mi-realidad`)
**Propósito**: Calcular el "Precio Real por Hora" — verdadero valor de la hora de trabajo incluyendo commute, preparación y carga mental vs ingresos mensuales.

**Layout**: `max-w-2xl`, `p-4`, scroll vertical.

**Componentes**:

#### Hero Card Dark
- `bg: var(--fc-surface)`, `border-radius: 20px`, `p: 20px`
- Micro label 9px Mono caps (`.fc-label-micro`) `var(--fc-accent-strong)`: `"precio real por hora"`
- Valor hero 38px Mono 600 `var(--fc-accent-strong)`: `"$18.40"`
- Gold chip derecha: `bg: var(--fc-warn-soft)`, `border: 0.5px solid var(--fc-warn)40`, `border-radius: 999px`, `p: 4px 10px`, texto 11px Mono `var(--fc-warn)`: `"↑ +$2.10 vs 2024"`
- Secondary row: `bg: rgba(46,125,82,0.1)`, `border-radius: 999px`, 19px Mono values (verde/blanco)
- Desglose horas: grid 2–3 cols de mini-pills con `bg: rgba(255,255,255,0.06)`, `border-radius: 8px`

#### Income Sources Section
- Section title 13px Sans 600 + ghost button `"+ Nueva fuente"`
- Cards de superficie con `border: 1px solid var(--fc-surface-2)`, `border-radius: 12px`, p-14px
- Badges: `bg: var(--fc-surface-2)`, `color: var(--fc-text-2)`, `border-radius: 5px`
- Expandible: `border-top: 1px solid var(--fc-surface-2)`, entries con fecha + monto mono verde

**Estados**:
- `sin_datos`: Hero oscuro con valor placeholder, steps de onboarding
- `solo_ingresos`: Mensaje "Agrega tus horas reales"
- `completo`: Precio + delta + desglose completo

---

### 2. Dashboard (`/dashboard`)
**Propósito**: Tracker financiero — neto vs gastos, costo en horas de vida por transacción, presupuestos, recurrentes.

**Hero Card** (idéntico al de Mi Realidad):
- `"retenido este mes"` como label
- Neto como valor protagonista (verde si positivo, rojo si negativo)
- Gold chip: días de autonomía
- Secondary row: ingresos / gastos en 19px
- Barra retención: 6px, verde sobre rojo ghost

**Tabs** (`Gastos / Presupuestos / Recurrentes`):
- `bg: var(--fc-surface-2)`, `border-radius: 999px`, `p: 4px`
- Tab activo: `bg: white`, shadow sutil, `border-radius: 999px`

**Tab Gastos**:
- Agrupado por fecha (label micro caps)
- Card white por grupo: `border-radius: 12px`, `p: 0 14px`
- Cada transacción: dot de color de categoría + nombre/categoría + monto 14px Mono bold (verde ingreso / rojo gasto) + chip horas 9px `var(--fc-warn)`

**Tab Presupuestos**:
- Row por categoría: nombre + monto/promedio + barra progreso 5px
  - Verde `< 80%`, Gold `80–100%`, Rojo `> 100%`

**Tab Recurrentes**:
- Row: nombre + día + monto + badge estado (`activo`/`pendiente`)

**FAB**:
- `position: fixed`, `bottom: 80px` desktop / `bottom: 80px` mobile, `right: 20px`
- `width/height: 52px`, `border-radius: 999px`, `bg: var(--fc-accent)`
- Icon: `+` blanco, `box-shadow: 0 4px 16px rgba(46,125,82,0.4)`

**Modal AddTransaction** (`bg: var(--fc-surface)`, sheet desde abajo):
- Toggle Gasto/Ingreso cambia color de acción (rojo/verde)
- Campo monto: Mono 18px
- Select categoría, date picker

---

### 3. Brújula (`/brujula`)
**Propósito**: Patrimonio neto, vehículos de riqueza (activos/negocios), pasivos, metas de libertad, score Fastlane.

**Hero Card Dark**:
- Score ring SVG: `r=36`, `stroke: var(--fc-green-400)`, `strokeWidth: 6`; número 22px Mono bold
- Métricas: Días libertad (22px Mono), ingreso pasivo (16px), neto (16px `var(--fc-green-400)`)
- 4 Dimension pills: `bg: rgba(255,255,255,0.06)`, `border-radius: 12px`, barra 3px `var(--fc-green-400)`

**Summary pills**: Grid 3 cols, cards white, label micro + valor 15–16px Mono

**Tabs Activos/Negocios**: misma pill tab pattern

**Asset Card** (white card):
- Nombre 13px + badge tipo + badge Líquido (verde)
- Valor 20px Mono 600 `var(--fc-text)`
- Yield: 11px muted

**Liability Card** (white card):
- Badge deuda: `bg: #FFF0EF`, `color: var(--fc-danger)`, `border-radius: 5px`
- Valor 20px Mono 600 `var(--fc-danger)`

**Freedom Goal Row**:
- Checkbox circular: `border-radius: 50%`, completado `bg: var(--fc-accent)` + checkmark SVG blanco
- Barra progreso 5px `var(--fc-accent)`
- Completado: `bg: var(--fc-surface-2)`, texto tachado `var(--fc-text-2)`

---

### 4. Ideas (`/ideas`)
**Propósito**: Sesiones de desarrollo de ideas de negocio con IA.

- CTA primario full-width: `bg: var(--fc-accent)`, `border-radius: 999px`, 13px Sans 600
- Lista de sesiones: cards white con badge status + fecha
- Promo Motor AI: empty state con icono gold

---

## Interactions & Behavior

| Elemento | Hover | Active/Press |
|---|---|---|
| Ghost buttons | `color: var(--fc-accent-strong)` | — |
| Nav items | `color: var(--fc-accent-strong)` | `bg: var(--fc-accent-soft)` |
| Primary button | `bg: var(--fc-accent-strong)` | — |
| FAB | `bg: var(--fc-accent-strong)` | `scale(0.93)` |
| Cards | — | — |

- **Pending states**: `opacity: 0.5` + `transition: opacity 0.15s` en el contenedor
- **Modales**: `animation: slideUp 0.2s cubic-bezier(0.32,0.72,0,1)` desde abajo
- **Overlay modal**: `rgba(0,0,0,0.5)`, click fuera cierra

---

## Copy Guidelines
- **Idioma**: Español latinoamericano
- **Casing**: Labels micro en UPPERCASE vía CSS; secciones en minúsculas; módulos capitalizados
- **Pronombre**: Tú/tus (informal)
- **Números**: Siempre en JetBrains Mono, formato `Intl.NumberFormat` con símbolo de moneda
- **Positivos**: prefijo `+`, color `var(--fc-accent-strong)`
- **Negativos**: prefijo `−`, color `var(--fc-danger)`
- **Emoji**: Nunca
- **CTAs**: siempre prefijo `+` (e.g. `+ Nueva fuente`, `+ Agregar`)

---

## Iconografía
- Sin librería de iconos — todos son SVGs inline custom
- `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `strokeWidth={1.8}`, `strokeLinecap="round"`, `strokeLinejoin="round"`
- Tamaño estándar: `w-5 h-5` (20px)
- Activo: `var(--fc-accent-strong)` | Inactivo: `#6A8A7A`

---

## Assets
- `assets/icons.svg` — SVG sprite con todos los iconos de navegación
- `colors_and_type.css` — Todos los CSS vars y clases base
- `ui_kits/web_app/index.html` — Prototipo interactivo completo (referencia visual)
- `preview/` — 12 cards de preview del design system

---

## Files in this Package
```
design_handoff/
├── README.md                     ← Este archivo
├── colors_and_type.css           ← CSS vars y tokens completos
├── assets/
│   └── icons.svg                 ← SVG sprite de iconos
└── ui_kits/web_app/
    └── index.html                ← Prototipo interactivo (referencia)
```
