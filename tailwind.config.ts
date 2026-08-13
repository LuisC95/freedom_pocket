import type { Config } from "tailwindcss";

const config: Config = {
  // El script de tema en layout.tsx escribe `class="dark"` y `data-theme="dark"`
  // a la vez, así que basta con la estrategia de clase.
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/modules/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",

        // ── Paleta v5 "Slate + acero" ──
        // Los tokens semánticos cambian con el tema; las escalas crudas no.
        // Reparto de roles (ver el kit "Paleta v5"):
        //   verde → acción y valores positivos. Único relleno de botón.
        //   acero → links e interactivos. Nunca un estado ni un valor.
        //   ámbar → vence en 1 a 3 días, y Motor AI.
        //   rojo  → vencido, vence hoy, valores negativos.
        //   slate → todo lo demás. La mayoría de la pantalla.
        fc: {
          // Semánticos (siguen al tema)
          bg:            'var(--fc-bg)',
          surface:       'var(--fc-surface)',
          'surface-2':   'var(--fc-surface-2)',
          'surface-3':   'var(--fc-surface-3)',
          line:          'var(--fc-line)',
          'line-strong': 'var(--fc-line-strong)',
          text:          'var(--fc-text)',
          'text-2':      'var(--fc-text-2)',
          'text-3':      'var(--fc-text-3)',
          accent:        'var(--fc-accent)',
          'accent-strong': 'var(--fc-accent-strong)',
          'accent-soft': 'var(--fc-accent-soft)',
          'accent-ink':  'var(--fc-accent-ink)',
          link:          'var(--fc-link)',
          'link-hover':  'var(--fc-link-hover)',
          'link-soft':   'var(--fc-link-soft)',
          'link-line':   'var(--fc-link-line)',
          danger:        'var(--fc-danger)',
          'danger-soft': 'var(--fc-danger-soft)',
          warn:          'var(--fc-warn)',
          'warn-soft':   'var(--fc-warn-soft)',
          ok:            'var(--fc-ok)',
          'ok-soft':     'var(--fc-ok-soft)',

          // Escalas crudas (fijas, no siguen al tema)
          green: {
            950: '#0A1D14', 800: '#16352A', 700: '#1E5637', 600: '#2E7D52',
            500: '#3A9E6A', 400: '#5DCAA5', 300: '#8BE0C0', 100: '#E3F6EC',
          },
          slate: {
            0: '#FFFFFF', 50: '#F4F6F7', 100: '#E9EDEF', 200: '#D7DDE0',
            300: '#B9C3C8', 400: '#7E8C93', 500: '#64727A', 600: '#4C5A61',
            700: '#364248', 800: '#232D33', 850: '#1A2328', 900: '#10171B',
            950: '#0B1014',
          },
          steel: {
            950: '#0E1D24', 900: '#12252E', 700: '#2B5F78', 600: '#3D7F9E',
            400: '#7FB4CE', 300: '#A8CFE2', 100: '#E4EEF3',
          },
          amber: {
            950: '#2E2410', 700: '#8A6A18', 600: '#C69B30', 400: '#E0B44E', 100: '#F6E9C6',
          },
          red: {
            950: '#2E1512', 700: '#A62B1F', 600: '#E84434', 400: '#F0776A', 100: '#FBDDD8',
          },
        },
      },
      fontFamily: {
        // Manrope: la voz de la interfaz.
        sans:  ['var(--font-sans)', 'system-ui', 'sans-serif'],
        // Instrument Serif: solo titulares.
        serif: ['var(--font-serif)', 'Georgia', 'serif'],
        // JetBrains Mono: solo cifras y micro-labels.
        mono:  ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        'fc-micro': '9px',
        'fc-xs':    '10px',
        'fc-sm':    '11px',
        'fc-base':  '13px',
        'fc-md':    '14px',
        'fc-lg':    '16px',
        'fc-xl':    '19px',
        'fc-2xl':   '22px',
        'fc-serif-lg':  '26px',
        'fc-serif-xl':  '34px',
        'fc-hero':  '46px',
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        'fc-sm':   '6px',
        'fc-md':   '8px',
        'fc-lg':   '12px',
        'fc-xl':   '16px',
        'fc-2xl':  '20px',
        'fc-3xl':  '22px',
        'fc-full': '9999px',
      },
      boxShadow: {
        'fc-card':  'var(--fc-shadow-card)',
        'fc-modal': 'var(--fc-shadow-modal)',
      },
    },
  },
  plugins: [],
};

export default config;
