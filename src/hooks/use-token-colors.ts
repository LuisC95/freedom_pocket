'use client'

import { useEffect, useState } from 'react'

/**
 * Resuelve tokens de la paleta a colores concretos.
 *
 * Existe por Recharts. El resto de la app pinta SVG con `style={{ fill: ... }}`,
 * donde `var()` se sustituye normalmente; pero Recharts recibe `fill` como prop
 * y lo escribe como ATRIBUTO de presentación, y ahí `var()` no se resuelve en
 * Chrome ni Safari — la barra sale sin color. Además usa ese mismo `fill` para
 * pintar el cuadrito de la leyenda, así que no alcanza con mover el color a CSS.
 *
 * Devuelve `null` en el primer render (servidor y cliente por igual, para que la
 * hidratación coincida) y el valor resuelto en cuanto monta.
 */
export function useTokenColors<K extends string>(
  tokens: Record<K, string>
): Record<K, string> | null {
  const [colores, setColores] = useState<Record<K, string> | null>(null)
  // Las claves y los nombres de token son estáticos en todos los usos; se
  // serializan para no re-disparar el efecto en cada render por identidad.
  const clave = JSON.stringify(tokens)

  useEffect(() => {
    const mapa = JSON.parse(clave) as Record<K, string>

    const leer = () => {
      const cs = getComputedStyle(document.documentElement)
      const out = {} as Record<K, string>
      for (const k of Object.keys(mapa) as K[]) {
        out[k] = cs.getPropertyValue(mapa[k]).trim()
      }
      setColores(out)
    }

    leer()

    // Al cambiar de tema los tokens valen otra cosa: hay que releerlos, porque
    // el color ya quedó copiado en un atributo y no se actualiza solo.
    const obs = new MutationObserver(leer)
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    })
    return () => obs.disconnect()
  }, [clave])

  return colores
}
