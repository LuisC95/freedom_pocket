'use client'

import { useCallback, useEffect, useState } from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

const STORAGE_KEY = 'fc-theme'

/**
 * Aplica el tema al <html>.
 *
 * Escribe las DOS marcas a propósito, igual que el script inline de layout.tsx:
 * `class="dark"` es lo que lee el `darkMode: ["class"]` de Tailwind, y
 * `data-theme` es el selector de los tokens de la paleta v5. Si solo se
 * escribiera una, la mitad de la pantalla cambiaría de tema y la otra no.
 */
function aplicar(resolved: ResolvedTheme) {
  const root = document.documentElement
  root.dataset.theme = resolved
  root.classList.toggle('dark', resolved === 'dark')
  root.style.colorScheme = resolved
}

function leerPreferencia(): ThemePreference {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

function preferenciaDelSistema(): ResolvedTheme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/**
 * Lee y persiste la preferencia de tema.
 *
 * El valor inicial es 'system' en todos los casos: el estado real ya lo aplicó
 * el script inline antes del primer paint, así que leer localStorage acá sería
 * una lectura durante el render del servidor —que no existe— y rompería la
 * hidratación. El efecto sincroniza el estado apenas monta.
 */
export function useTheme() {
  const [theme, setThemeState] = useState<ThemePreference>('system')
  const [resolved, setResolved] = useState<ResolvedTheme>('dark')

  useEffect(() => {
    const pref = leerPreferencia()
    setThemeState(pref)
    setResolved(pref === 'system' ? preferenciaDelSistema() : pref)
  }, [])

  // Con 'system' el tema sigue al sistema operativo en vivo, sin recargar.
  useEffect(() => {
    if (theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => {
      const next = preferenciaDelSistema()
      setResolved(next)
      aplicar(next)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [theme])

  const setTheme = useCallback((next: ThemePreference) => {
    setThemeState(next)
    try {
      if (next === 'system') localStorage.removeItem(STORAGE_KEY)
      else localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Modo privado o storage bloqueado: el tema aplica igual, solo no persiste.
    }
    const efectivo = next === 'system' ? preferenciaDelSistema() : next
    setResolved(efectivo)
    aplicar(efectivo)
  }, [])

  return { theme, resolved, setTheme }
}
