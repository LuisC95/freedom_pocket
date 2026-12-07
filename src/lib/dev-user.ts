import { cookies } from 'next/headers'
import { assertServerRuntime } from '@/lib/assert-server-runtime'
import { VALID_USER_IDS } from '@/lib/dev-auth'
import { createClient } from '@/lib/supabase/server'
import { resolveIdentity } from '@/lib/identity'

assertServerRuntime('dev-user')

export const DEV_COOKIE = 'dev_access'

/**
 * Identidad verificada en el servidor (Secure Foundation C-2).
 *
 * Toda server action es alcanzable por POST directo (documentación de Next 16),
 * así que la identidad se valida aquí y no se depende solo de `proxy.ts`:
 *  - Modo PIN: la cookie solo vale si es uno de los perfiles configurados.
 *  - Modo Supabase: la cookie solo vale si coincide con la sesión verificada
 *    por Supabase Auth (`auth.getUser()`, que valida el token en el servidor).
 *
 * Límite conocido: en modo PIN la cookie aún no va firmada, así que quien
 * conozca el ID de un perfil configurado puede suplantarlo. Lo cierra C-3.
 * Esto tampoco sustituye la autorización por recurso (C-5).
 */
export async function getSessionUserId(): Promise<string | null> {
  const cookieStore = await cookies()
  const cookieValue = cookieStore.get(DEV_COOKIE)?.value ?? null

  if (VALID_USER_IDS.size > 0 || !cookieValue) {
    return resolveIdentity(cookieValue, VALID_USER_IDS, null)
  }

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
