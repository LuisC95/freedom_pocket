// src/modules/ideas/constants.ts — M4 v2
// Single source of truth para Ideas de Negocio v2.

export const IDEA_STATUSES_V2 = [
  { key: 'nueva',             label: 'Nueva',              color: 'var(--fc-accent)' },
  { key: 'en_sprint',         label: 'En sprint',          color: 'var(--fc-warn)' },
  { key: 'sprint_completado', label: 'Sprint completado',  color: 'var(--fc-accent-strong)' },
  { key: 'promovida',         label: 'Promovida',          color: 'var(--fc-accent)' },
  { key: 'descartada',        label: 'Descartada',         color: 'var(--fc-danger)' },
] as const

export const IDEA_SOURCES = [
  { key: 'cazador', label: '👂 Cazador' },
  { key: 'mapa',    label: '🗺️ Mapa'   },
  { key: 'manual',  label: '✍️ Manual'  },
] as const

export const SPRINT_STATUSES = [
  { key: 'active',    label: 'Activo'    },
  { key: 'completed', label: 'Completado' },
  { key: 'abandoned', label: 'Abandonado' },
] as const

export const BUSINESS_MODELS = [
  { key: 'saas',            label: 'App o software' },
  { key: 'producto_fisico', label: 'Producto físico' },
  { key: 'servicio',        label: 'Servicio profesional' },
  { key: 'contenido',       label: 'Contenido (blog, video, curso…)' },
  { key: 'renta',           label: 'Renta (alquiler, inmuebles)' },
  { key: 'custom',          label: 'Otro modelo' },
] as const

export const CAMINOS = [
  {
    id:      'servicios',
    emoji:   '🔧',
    color:   'var(--fc-accent)',
    titulo:  'Monetiza lo que ya sabes',
    sub:     'El camino más rápido al primer ingreso',
    tiempo:  '2-4 semanas',
    barrera: 'Baja',
    desc:    'Tienes habilidades que otros pagan por no tener que aprender.',
  },
  {
    id:      'problemas',
    emoji:   '🎯',
    color:   'var(--fc-link)',
    titulo:  'Resuelve un problema real',
    sub:     'El camino más sostenible a largo plazo',
    tiempo:  '4-8 semanas',
    barrera: 'Media',
    desc:    'Convierte una queja cotidiana en un negocio con demanda probada.',
  },
  {
    id:      'contenido',
    emoji:   '📱',
    color:   'var(--fc-warn)',
    titulo:  'Construye una audiencia',
    sub:     'El camino con mayor potencial de escala',
    tiempo:  '3-6 meses',
    barrera: 'Muy baja',
    desc:    'Activos que generan ingreso mientras duermes.',
  },
] as const

export const AI_USAGE_FEATURES = {
  PATTERN_DETECTION: 'm4_pattern_detection',
  SPRINT_GENERATION: 'm4_sprint_generation',
  MINI_CHAT:         'm4_mini_chat',
} as const

// Máximo mensajes del mini chat para usuarios no-admin
export const MINI_CHAT_FREE_LIMIT = 3
