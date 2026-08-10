// ============================================================
// Categorías de transacción compartidas entre flujos de pago.
//
// Vive acá y no en un módulo de actions porque esos son 'use server' y solo
// pueden exportar funciones async públicas; esto es un helper que recibe el
// cliente admin por parámetro y lo necesitan los dos caminos de pago de deuda.
// ============================================================
import type { createAdminClient } from '@/lib/supabase/server'

type AdminClient = ReturnType<typeof createAdminClient>

/**
 * Categoría con la que se registran los pagos de deuda.
 * `transactions.category_id` es NOT NULL: todo insert de un pago tiene que
 * pasar por acá o la fila es rechazada por la DB.
 */
export async function getOrCreateLiabilityPaymentCategory(
  supabase: AdminClient,
  userId: string
): Promise<{ id: string } | null> {
  let { data: category } = await supabase
    .from('transaction_categories')
    .select('id')
    .eq('user_id', userId)
    .eq('name', 'Pago de deuda')
    .maybeSingle()

  if (!category) {
    const { data: legacyCategory } = await supabase
      .from('transaction_categories')
      .select('id')
      .eq('user_id', userId)
      .eq('name', 'Pago de tarjeta')
      .maybeSingle()
    category = legacyCategory
  }

  if (!category) {
    const { data: created, error } = await supabase
      .from('transaction_categories')
      .insert({ user_id: userId, name: 'Pago de deuda', applies_to: 'expense', is_custom: true })
      .select('id')
      .single()
    if (error) return null
    category = created
  }

  return category
}
