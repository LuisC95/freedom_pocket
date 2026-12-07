/**
 * Decisión pura de identidad (Secure Foundation C-2). Sin dependencias para
 * poder probarla aislada.
 *
 * - Modo PIN (hay perfiles configurados): la cookie solo vale si es uno de ellos.
 * - Modo Supabase: la cookie solo vale si coincide con la sesión verificada.
 */
export function resolveIdentity(
  cookieValue: string | null,
  validUserIds: ReadonlySet<string>,
  sessionUserId: string | null,
): string | null {
  if (!cookieValue) return null
  if (validUserIds.size > 0) return validUserIds.has(cookieValue) ? cookieValue : null
  return sessionUserId !== null && sessionUserId === cookieValue ? sessionUserId : null
}
