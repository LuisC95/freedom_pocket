'use server'

import { cookies, headers } from 'next/headers'
import { PIN_TO_USER } from '@/lib/dev-auth'
import { lookupPin } from '@/lib/pin'
import { safeInternalPath } from '@/lib/safe-redirect'
import { getSessionSecret, signSession, SESSION_TTL_SECONDS } from '@/lib/session-token'

export async function validateDevPin(pin: string, from: unknown) {
  // lookupPin rechaza tipos raros, longitudes excesivas y claves heredadas ("__proto__").
  const userId = lookupPin(PIN_TO_USER, pin)

  if (!userId) {
    // C-4: registro de intentos fallidos para detectar fuerza bruta.
    // Nunca se registra el PIN enviado. El límite efectivo de intentos vive
    // en el firewall de Vercel (no en memoria de la función).
    const h = await headers()
    const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || 'desconocida'
    console.warn('[dev-login] intento de PIN fallido', { ip, at: new Date().toISOString() })
    return { error: true as const }
  }

  // C-3: la cookie lleva una sesión firmada, no el ID en claro.
  // Sin secreto de servidor no se emiten sesiones (falla cerrado).
  const secret = getSessionSecret()
  if (!secret) {
    console.error('[dev-login] SESSION_SECRET no configurado: no se puede iniciar sesión')
    return { error: true as const }
  }
  const token = await signSession(userId, secret)

  const cookieStore = await cookies()
  cookieStore.set('dev_access', token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_TTL_SECONDS,
  })

  // Solo destinos internos: un enlace preparado no puede sacar al usuario de la app.
  return { error: false as const, redirectTo: safeInternalPath(from) }
}
