'use client'

// ============================================================
// Identidad visual por tipo — Home v2.
//
// Cada fila de la Home lleva un icono del TIPO de cosa que es. Antes llevaba un
// punto de color, que solo decía urgencia; el icono permite barrer deudas,
// fijos y cuentas sin leer un solo nombre.
// ============================================================
import {
  Banknote, Car, CreditCard, Droplet, Dumbbell, FileText, GraduationCap,
  HandCoins, House, Landmark, MonitorPlay, Repeat, Shield, Smartphone, Wallet,
  Wifi, Zap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { LiabilityType } from '@/modules/brujula/types'

const ICONO_DEUDA: Record<LiabilityType, LucideIcon> = {
  mortgage:      House,
  car:           Car,
  credit_card:   CreditCard,
  student_loan:  GraduationCap,
  personal_loan: HandCoins,
  other:         FileText,
}

export function iconoDeuda(tipo: LiabilityType): LucideIcon {
  return ICONO_DEUDA[tipo] ?? FileText
}

/** liquidity_kind solo distingue banco de efectivo; el resto cae en la cartera. */
export function iconoCuenta(kind: string): LucideIcon {
  if (kind === 'bank') return Landmark
  if (kind === 'cash') return Banknote
  return Wallet
}

/**
 * Los gastos fijos no tienen un campo de tipo: se reconocen por el nombre que
 * les puso el usuario o por su categoría. Es una heurística y por eso el
 * fallback (`Repeat`, el icono de recurrencia) tiene que leerse bien: es lo que
 * va a ver cualquier fijo que no entre en ninguna de estas familias.
 */
const FAMILIAS_FIJOS: { icono: typeof Repeat; palabras: string[] }[] = [
  { icono: House,       palabras: ['renta', 'alquiler', 'arriendo', 'hipoteca', 'vivienda', 'casa', 'depa'] },
  { icono: Shield,      palabras: ['seguro', 'poliza', 'póliza', 'aseguranza'] },
  { icono: Wifi,        palabras: ['internet', 'wifi', 'fibra', 'cable'] },
  { icono: Zap,         palabras: ['luz', 'electricidad', 'energia', 'energía', 'cfe'] },
  { icono: Droplet,     palabras: ['agua', 'gas'] },
  { icono: Smartphone,  palabras: ['telefono', 'teléfono', 'celular', 'movil', 'móvil', 'plan'] },
  { icono: MonitorPlay, palabras: ['netflix', 'spotify', 'streaming', 'suscripcion', 'suscripción', 'disney', 'hbo', 'youtube'] },
  { icono: Dumbbell,    palabras: ['gym', 'gimnasio', 'crossfit', 'yoga'] },
  { icono: Car,         palabras: ['auto', 'carro', 'coche', 'gasolina', 'estacionamiento'] },
]

/** Sin acentos y en minúscula: "Póliza" y "poliza" tienen que caer en la misma familia. */
function normalizar(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

export function iconoFijo(nombre: string, categoria?: string | null): LucideIcon {
  const texto = normalizar(`${nombre} ${categoria ?? ''}`)
  for (const familia of FAMILIAS_FIJOS) {
    if (familia.palabras.some(p => texto.includes(normalizar(p)))) return familia.icono
  }
  return Repeat
}
