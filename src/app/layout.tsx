import type { Metadata } from 'next'
import { Manrope, Instrument_Serif, JetBrains_Mono } from 'next/font/google'
import './globals.css'

// ── Tipografía v2 ─────────────────────────────────────────────────────────────
// Tres familias con un trabajo cada una (ver el kit "Tipografia v2"):
//   · Manrope         → la voz de la interfaz. 500 cuerpo, 600 labels de fila,
//                       700 headers chicos, 800 botón principal. Nada de 400.
//   · Instrument Serif→ SOLO titulares (h1 de módulo, headers de sección,
//                       títulos de modal). Un único peso.
//   · JetBrains Mono  → SOLO cifras y micro-labels en mayúsculas. Las fechas y
//                       los textos de estado, que antes eran mono, son Manrope.
//
// Se cargan con next/font (self-hosted) en vez del @import de Google Fonts que
// había en globals.css: sin request a un tercero y sin flash de fuente.
const manrope = Manrope({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
})

const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-serif',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Fastlane Compass',
  description: 'Tu brújula de crecimiento personal y profesional',
}

// El tema se resuelve ANTES del primer paint. Si esto corriera en un efecto de
// React, quien tenga el sistema en claro y la app en oscuro vería un destello
// blanco en cada carga. Escribe las DOS marcas a propósito: `class="dark"` es lo
// que lee el `darkMode: ["class"]` de Tailwind, y `data-theme` es el selector
// que usan los tokens de la paleta v5.
const THEME_SCRIPT = `
(function () {
  try {
    var stored = localStorage.getItem('fc-theme');
    var pref = stored === 'light' || stored === 'dark'
      ? stored
      : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    var root = document.documentElement;
    root.dataset.theme = pref;
    root.classList.toggle('dark', pref === 'dark');
    root.style.colorScheme = pref;
  } catch (e) {}
})();
`

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${manrope.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  )
}
