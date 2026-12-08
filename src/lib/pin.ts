// Búsqueda segura de PIN (Secure Foundation C-4, specs/006-c4-completar).
// Función pura: sin entorno ni red, para poder probarla con datos sintéticos.

export const MIN_PIN_DIGITS = 4
export const MAX_PIN_DIGITS = 12
const MAX_PIN_LENGTH = 64

/** Devuelve el perfil del PIN, o undefined. Nunca acepta claves heredadas. */
export function lookupPin(map: Readonly<Record<string, string>>, pin: unknown): string | undefined {
  if (typeof pin !== 'string' || pin.length === 0 || pin.length > MAX_PIN_LENGTH) return undefined
  if (!Object.hasOwn(map, pin)) return undefined
  const userId = map[pin]
  return typeof userId === 'string' && userId.length > 0 ? userId : undefined
}
