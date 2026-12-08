// Destino seguro tras iniciar sesión (specs/003-redireccion-segura).
// Solo se aceptan rutas internas de la propia app; cualquier otra cosa
// (otro dominio, "//", barras invertidas, esquemas, caracteres de control,
// codificaciones sospechosas) se sustituye por el destino por defecto.
// Función pura: se usa en el servidor (acción del PIN) y en el cliente.

const MAX_LENGTH = 2048
const PSEUDO_ORIGIN = 'https://fp.invalid'
const AUTH_PATHS = ['/dev-login', '/login']

function looksUnsafe(path: string): boolean {
  if (!path.startsWith('/')) return true
  if (path[1] === '/' || path[1] === '\\') return true
  if (path.includes('\\')) return true
  // Espacios y caracteres de control (incluidos tab y saltos de línea).
  return /[\u0000- \u007f]/.test(path)
}

export function safeInternalPath(from: unknown, fallback = '/home'): string {
  if (typeof from !== 'string' || from.length === 0 || from.length > MAX_LENGTH) return fallback
  if (looksUnsafe(from)) return fallback

  let decoded: string
  try {
    decoded = decodeURIComponent(from)
  } catch {
    return fallback
  }
  if (looksUnsafe(decoded)) return fallback

  let url: URL
  try {
    url = new URL(from, PSEUDO_ORIGIN)
  } catch {
    return fallback
  }
  if (url.origin !== PSEUDO_ORIGIN) return fallback
  if (AUTH_PATHS.some(p => url.pathname === p || url.pathname.startsWith(p + '/'))) return fallback

  return url.pathname + url.search + url.hash
}
