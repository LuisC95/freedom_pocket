import { cookies } from 'next/headers'
import { assertServerRuntime } from '@/lib/assert-server-runtime'
import { VALID_USER_IDS } from '@/lib/dev-auth'
import { createClient } from '@/lib/supabase/server'
import { resolveIdentity } from '@/lib/identity'
import { getSessionSecret, verifySession } from '@/lib/session-token'

assertServerRuntime('dev-user')

export const DEV_COOKIE = 'dev_access'

/**
 * Identidad verificada en el servidor (Secure Foundation C-2).
 *
 * Toda server action es alcanzable por POST directo (documentación de Next 16),
 * así que la identidad se valida aquí y no se depende solo de `proxy.ts`:
 *  - Modo PIN: sesión firmada y vigente de uno de los perfiles configurados.
 *  - Modo Supabase: la cookie solo vale si coincide con la sesión verificada
 *    por Supabase Auth (`auth.getUser()`, que valida el token en el servidor).
 *
 * Modo PIN: la cookie es una sesión firmada con SESSION_SECRET (C-3); conocer
 * el ID de un perfil ya no basta para suplantarlo.
 * Esto no sustituye la autorización por recurso (C-5).
 */
export async function getSessionUserId(): Promise<string | null> {
  const cookieStore = await cookies()
  const cookieValue = cookieStore.get(DEV_COOKIE)?.value ?? null

  if (VALID_USER_IDS.size > 0) {
    // C-3: la cookie es una sesión firmada; se verifica firma y caducidad
    // antes de aceptar el perfil que dice ser.
    const claimed = await verifySession(cookieValue, getSessionSecret())
    return resolveIdentity(claimed, VALID_USER_IDS, null)
  }
  if (!cookieValue) return null

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return resolveIdentity(cookieValue, VALID_USER_IDS, user?.id ?? null)
}

// Lanza si no hay identidad verificada — nunca devuelve un valor sin validar.
export async function getDevUserId(): Promise<string> {
  const userId = await getSessionUserId()
  if (!userId) throw new Error('No hay sesión activa')
  return userId
}
