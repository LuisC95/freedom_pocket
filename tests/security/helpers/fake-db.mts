// Base de datos falsa en memoria para probar guards con datos sintéticos.
// Implementa solo lo que usan los guards: from().select().eq().in().maybeSingle(),
// y registra cualquier intento de escritura para comprobar que no hay ninguno.
type Row = Record<string, unknown>

export function fakeDb(tables: Record<string, Row[]>) {
  const writes: string[] = []
  function builder(table: string) {
    const filters: Array<(r: Row) => boolean> = []
    const api: any = {
      select: () => api,
      eq: (c: string, v: unknown) => { filters.push(r => r[c] === v); return api },
      in: (c: string, vs: unknown[]) => { filters.push(r => vs.includes(r[c])); return api },
      insert: () => { writes.push(`insert:${table}`); return api },
      update: () => { writes.push(`update:${table}`); return api },
      delete: () => { writes.push(`delete:${table}`); return api },
      upsert: () => { writes.push(`upsert:${table}`); return api },
      maybeSingle: async () => {
        const rows = (tables[table] ?? []).filter(r => filters.every(f => f(r)))
        return { data: rows[0] ?? null, error: null }
      },
      then: (res: (v: unknown) => void) => res({ data: (tables[table] ?? []).filter(r => filters.every(f => f(r))), error: null }),
    }
    return api
  }
  return { db: { from: (t: string) => builder(t) }, writes }
}
