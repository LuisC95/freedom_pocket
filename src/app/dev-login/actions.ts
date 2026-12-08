'use server'

import { cookies } from 'next/headers'
import { PIN_TO_USER } from '@/lib/dev-auth'
import { safeInternalPath } from '@/lib/safe-redirect'
import { getSessionSecret, signSession, SESSION_TTL_SECONDS } from '@/lib/session-token'

export async function validateDevPin(pin: string, from: unknown) {
  const userId = PIN_TO_USER[pin]

  if (!userId) {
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
