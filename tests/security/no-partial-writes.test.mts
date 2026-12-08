// C-5: "sin mutaciones parciales" — en cada acción que toca varias entidades,
// todas las comprobaciones de permisos (guards) aparecen ANTES de la primera
// escritura. Prueba estructural sobre el código fuente: si alguien mueve una
// escritura por delante de un guard, falla.
// Ejecutar: node --test tests/security/no-partial-writes.test.mts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const WRITE = /\.(insert|update|upsert|delete)\(|adjustLiquidityBalance\(|adjustLiabilityBalance\(|ensureCashLiquidityAccount\(/g
const GUARD = /\b(guard[A-Z]\w*|guardAccounts|canDeleteRecord|canEditSharedRecord|loadVisible)\(/g

function body(file: string, fn: string): string {
  const src = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')
  const start = src.indexOf(`export async function ${fn}(`)
  assert.ok(start >= 0, `${fn} no encontrada en ${file}`)
  // Hasta el cierre de la función (llave en columna 0).
  const end = src.indexOf('\n}\n', start)
  return src.slice(start, end < 0 ? undefined : end)
}

function lastIndex(re: RegExp, s: string): number {
  let last = -1
  for (const m of s.matchAll(re)) last = m.index ?? last
  return last
}
function firstIndex(re: RegExp, s: string): number {
  const m = [...s.matchAll(re)][0]
  return m?.index ?? Infinity
}

const CASES: [string, string][] = [
  ['src/modules/dashboard/actions/index.ts', 'createTransaction'],
  ['src/modules/dashboard/actions/index.ts', 'updateTransaction'],
  ['src/modules/dashboard/actions/index.ts', 'deleteTransaction'],
  ['src/modules/dashboard/actions/index.ts', 'registerLiabilityPayment'],
  ['src/modules/dashboard/actions/index.ts', 'approveRecurringTransaction'],
  ['src/modules/dashboard/actions/index.ts', 'createRecurringTemplate'],
  ['src/modules/dashboard/actions/index.ts', 'updateRecurringTemplate'],
  ['src/modules/dashboard/actions/index.ts', 'transferBetweenLiquidityAccounts'],
  ['src/modules/brujula/actions/index.ts', 'updateAsset'],
  ['src/modules/brujula/actions/index.ts', 'deleteAsset'],
  ['src/modules/brujula/actions/index.ts', 'updateLiability'],
  ['src/modules/brujula/actions/index.ts', 'deleteLiability'],
  ['src/modules/brujula/actions/index.ts', 'payOffCreditCard'],
  ['src/modules/brujula/actions/scan.ts', 'applyBalanceSnapshot'],
  ['src/modules/home/actions/index.ts', 'payDebtFromAccount'],
  ['src/modules/home/actions/index.ts', 'markDebtVerified'],
  ['src/modules/home/actions/index.ts', 'linkTransactionToTemplate'],
  ['src/modules/mi-realidad/actions/index.ts', 'createIncome'],
  ['src/modules/mi-realidad/actions/index.ts', 'upsertRealHours'],
  ['src/modules/mi-realidad/actions/index.ts', 'deleteIncomeEntry'],
  ['src/modules/mi-realidad/actions/index.ts', 'deleteIncomeEntries'],
  ['src/modules/mi-realidad/actions/index.ts', 'updateIncomeEntry'],
  ['src/modules/mi-realidad/actions/index.ts', 'registerPayment'],
]

for (const [file, fn] of CASES) {
  test(`${fn}: todos los permisos se comprueban antes de escribir`, () => {
    const b = body(file, fn)
    const lastGuard = lastIndex(GUARD, b)
    const firstWrite = firstIndex(WRITE, b)
    assert.ok(lastGuard >= 0, `${fn} no tiene ninguna comprobación de permisos`)
    assert.ok(lastGuard < firstWrite, `${fn}: hay una escritura antes de la última comprobación`)
  })
}
