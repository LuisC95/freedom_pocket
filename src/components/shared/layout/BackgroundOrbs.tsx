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
