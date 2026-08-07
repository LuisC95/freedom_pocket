import { createAdminClient } from '@/lib/supabase/server'
import { getDevUserId } from '@/lib/dev-user'
import { getHouseholdVisibilityScope } from '@/lib/household'
import { getHomeData } from '@/modules/home/actions'
import { HomeClient } from '@/modules/home/components'
import type { Income } from '@/modules/mi-realidad/types'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const data = await getHomeData()

  // Fuentes de ingreso: alimentan el modal de "Ingreso" y la regla que
  // deshabilita ese botón con su motivo visible.
  const DEV_USER_ID = await getDevUserId()
  const supabase = createAdminClient()
  const scope = await getHouseholdVisibilityScope(supabase, DEV_USER_ID)

  const { data: incomesRaw } = scope.visibleIncomePeriodIds.length > 0
    ? await supabase
        .from('incomes')
        .select('*')
        .in('user_id', scope.visibleIncomeUserIds)
        .in('period_id', scope.visibleIncomePeriodIds)
    : { data: [] }

  const incomes = ((incomesRaw ?? []) as Income[]).map(i => ({ ...i, amount: Number(i.amount) }))

  return <HomeClient data={data} incomes={incomes} />
}
