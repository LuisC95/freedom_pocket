// Autorización por recurso (Secure Foundation C-5, specs/007-c5-autorizacion).
//
// Funciones puras: deciden con el actor y la fila ya cargada. Sin red ni entorno,
// para probarlas con datos sintéticos. Denegación por defecto: todo lo que no
// está permitido explícitamente aquí se rechaza.
//
// Decisiones de producto aplicadas:
//  - D-7: ver sí (hogar), editar objetivos/negocios/ideas/horas solo el dueño.
//  - D-3: registros compartidos (gastos, ingresos, plantillas) los edita
//         cualquier miembro; BORRAR exige aprobación del titular. Como aún no
//         existe ese mecanismo, solo borra el titular.
//  - D-2: mover dinero de una cuenta ajena solo si el dueño lo permite por
//         cuenta (`account_ownership = 'joint'` o `household_manage_access`).
//         Editar la cuenta, borrarla o cambiar su titularidad: solo el dueño.
//         Deudas y tarjetas no tienen permiso por cuenta en el esquema: solo
//         el dueño las opera (propuesta de esquema aparte, sin ejecutar).

export type Actor = {
  userId: string
  householdId: string | null
  /** Miembros del hogar, incluido el actor. Sin hogar: solo el actor. */
  memberIds: readonly string[]
}

export type Owned = { user_id: string | null }

export type AccountRow = Owned & {
  account_ownership?: string | null
  household_manage_access?: boolean | null
}

export type CategoryRow = { user_id: string | null }

export function actorFromScope(
  userId: string,
  scope: { householdId: string | null; memberUserIds: readonly string[] },
): Actor {
  const members = scope.householdId ? scope.memberUserIds : [userId]
  return {
    userId,
    householdId: scope.householdId,
    memberIds: members.includes(userId) ? members : [userId, ...members],
  }
}

export function isOwner(actor: Actor, row: Owned | null | undefined): boolean {
  return Boolean(row && row.user_id && row.user_id === actor.userId)
}

/** Dueño o miembro del mismo hogar. */
export function canView(actor: Actor, row: Owned | null | undefined): boolean {
  if (!row || !row.user_id) return false
  if (row.user_id === actor.userId) return true
  return actor.householdId !== null && actor.memberIds.includes(row.user_id)
}

/** D-3: gastos, ingresos y plantillas compartidas los edita cualquier miembro. */
export function canEditSharedRecord(actor: Actor, row: Owned | null | undefined): boolean {
  return canView(actor, row)
}

/** D-3: borrar registros ajenos exige aprobación del titular (aún no existe). */
export function canDeleteRecord(actor: Actor, row: Owned | null | undefined): boolean {
  return isOwner(actor, row)
}

/** D-7: objetivos, negocios, ideas, horas reales, periodos: solo el dueño. */
export function canEditPrivate(actor: Actor, row: Owned | null | undefined): boolean {
  return isOwner(actor, row)
}

/** D-2: registrar movimientos de dinero en una cuenta. */
export function canMoveMoney(actor: Actor, account: AccountRow | null | undefined): boolean {
  if (!account || !canView(actor, account)) return false
  if (isOwner(actor, account)) return true
  return account.account_ownership === 'joint' || account.household_manage_access === true
}

/** D-2: editar datos de la cuenta, sus permisos o borrarla: solo el dueño. */
export function canEditAccount(actor: Actor, account: AccountRow | null | undefined): boolean {
  return isOwner(actor, account)
}

/** Deudas y tarjetas: cargar gastos, pagar, ajustar saldo, editar o borrar. */
export function canOperateLiability(actor: Actor, liability: Owned | null | undefined): boolean {
  return isOwner(actor, liability)
}

/** Categorías: las del sistema (sin dueño) o las visibles del hogar. */
export function canUseCategory(actor: Actor, category: CategoryRow | null | undefined): boolean {
  if (!category) return false
  if (category.user_id === null) return true
  return canView(actor, category)
}

/**
 * Campos que nunca acepta una edición enviada por el cliente: identidad,
 * titularidad y hogar los fija el servidor.
 */
export const OWNERSHIP_FIELDS = [
  'id',
  'user_id',
  'household_id',
  'contributed_by',
  'created_by',
  'created_at',
  'updated_at',
  'period_id',
] as const

export function stripOwnershipFields<T extends object>(
  fields: T,
  extra: readonly string[] = [],
): Partial<T> {
  const blocked = new Set<string>([...OWNERSHIP_FIELDS, ...extra])
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(fields ?? {})) {
    if (!blocked.has(k)) out[k] = v
  }
  return out as Partial<T>
}

/** Campos de permisos de una cuenta: solo los cambia el dueño (que es el único que edita). */
export const ACCOUNT_PERMISSION_FIELDS = ['account_ownership', 'household_manage_access', 'is_shared'] as const
