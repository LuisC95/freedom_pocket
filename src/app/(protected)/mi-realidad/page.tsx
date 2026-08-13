import { getMiRealidadData } from '@/modules/mi-realidad/actions'
import { MiRealidadClient } from '@/modules/mi-realidad/components/MiRealidadClient'

export default async function MiRealidadPage() {
  const data = await getMiRealidadData()

  return (
    <div className="mi-realidad-page">
      {/* Header */}
      <div className="mb-5">
        <h1 className="text-[22px] font-bold text-[var(--fc-text)] leading-tight">Mi Realidad</h1>
        {data.periodo_activo ? (
          <p className="text-[12px] text-[var(--fc-text-2)] mt-0.5">
            Período activo · desde{' '}
            {new Date(data.periodo_activo.start_date).toLocaleDateString('es', {
              month: 'long',
              year: 'numeric',
            })}
          </p>
        ) : (
          <p className="text-[12px] text-[var(--fc-danger)] mt-0.5">Sin período activo configurado</p>
        )}
      </div>

      {!data.periodo_activo ? (
        <div className="bg-[var(--fc-surface-2)] rounded-2xl p-6 text-center">
          <p className="text-[14px] text-[var(--fc-text-2)]">
            Necesitas un período activo para registrar datos.
          </p>
        </div>
      ) : (
        <MiRealidadClient data={data} />
      )}
    </div>
  )
}
