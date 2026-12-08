// Sesión verificable por el servidor (Secure Foundation C-3,
// specs/004-c3-sesion-verificable). Temporal hasta migrar a Supabase Auth.
//
// Formato de la cookie: v1.<userId>.<caducidad en segundos>.<firma>
// La firma es HMAC-SHA256 sobre "v1.<userId>.<caducidad>" con un secreto que
// solo conoce el servidor (SESSION_SECRET). Sin el secreto no se puede fabricar
// ni modificar una sesión; cambiar el secreto invalida todas las sesiones.
// Usa Web Crypto, disponible tanto en proxy.ts como en el servidor.

export const SESSION_VERSION = 'v1'
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30
export const MIN_SECRET_LENGTH = 32

const MAX_TOKEN_LENGTH = 512
const USER_ID_RE = /^[A-Za-z0-9-]{1,64}$/

const encoder = new TextEncoder()

function toBase64Url(bytes: ArrayBuffer): string {
  let bin = ''
  for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(s: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
    const out = new Uint8Array(new ArrayBuffer(bin.length))
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  } catch {
    return null
  }
}

function isUsableSecret(secret: string | null | undefined): secret is string {
  return typeof secret === 'string' && secret.length >= MIN_SECRET_LENGTH
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ])
}

export async function signSession(
  userId: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<string> {
  if (!isUsableSecret(secret)) throw new Error('SESSION_SECRET ausente o demasiado corto')
  if (!USER_ID_RE.test(userId)) throw new Error('Identificador de perfil no válido')
  const payload = `${SESSION_VERSION}.${userId}.${nowSeconds + SESSION_TTL_SECONDS}`
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(payload))
  return `${payload}.${toBase64Url(sig)}`
}

/** Devuelve el perfil si la sesión es auténtica y vigente; si no, null. */
export async function verifySession(
  token: string | null | undefined,
  secret: string | null | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<string | null> {
  if (!isUsableSecret(secret)) return null
  if (typeof token !== 'string' || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return null

  const parts = token.split('.')
  if (parts.length !== 4) return null
  const [version, userId, expRaw, sigRaw] = parts
  if (version !== SESSION_VERSION || !USER_ID_RE.test(userId) || !/^\d{1,12}$/.test(expRaw)) return null

  const sig = fromBase64Url(sigRaw)
  if (!sig) return null

  // subtle.verify compara en tiempo constante.
  const ok = await crypto.subtle.verify(
    'HMAC',
    await hmacKey(secret),
    sig,
    encoder.encode(`${version}.${userId}.${expRaw}`),
  )
  if (!ok) return null
  if (Number(expRaw) <= nowSeconds) return null
  return userId
}

export function getSessionSecret(): string | null {
  const s = process.env.SESSION_SECRET
  return isUsableSecret(s) ? s : null
}
