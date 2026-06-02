import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          dark:   '#141636',
          mid:    '#37396C',
          muted:  '#8F8AB0',
          subtle: '#B9B6CD',
        },
        accent: {
          red:          '#FF4F59',
          'red-deep':   '#E63E48',
          lime:         '#ACFE00',
          'lime-hover': '#99E500',
        },
        error: {
          DEFAULT: '#FF4F59',
          bg:      '#FFF0F1',
          text:    '#C0000A',
        },
        success: {
          DEFAULT: '#ACFE00',
          bg:      '#F4FFCC',
          text:    '#3A5A00',
        },
        warning: {
          DEFAULT: '#F59E0B',
          bg:      '#FFFBEB',
          text:    '#92400E',
        },
        info: {
          DEFAULT: '#3B5BDB',
          bg:      '#EDF2FF',
          text:    '#1E3A8A',
        },
        surface: {
          white:    '#FFFFFF',
          lavender: '#F2EFFC',
          subtle:   '#F7F6FC',
        },
      },
      fontFamily: {
        display: ['"Publico Banner Web"', 'Georgia', 'serif'],
        body:    ['"Gill Sans"', '"Gill Sans Nova"', '"Trebuchet MS"', 'sans-serif'],
        sans:    ['"Gill Sans"', '"Gill Sans Nova"', '"Trebuchet MS"', 'sans-serif'],
        mono:    ['"JetBrains Mono"', '"Fira Code"', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        'xs':   ['0.75rem',  { lineHeight: '1.2'  }],
        'sm':   ['0.875rem', { lineHeight: '1.35' }],
        'base': ['1rem',     { lineHeight: '1.6'  }],
        'md':   ['1.125rem', { lineHeight: '1.6'  }],
        'lg':   ['1.333rem', { lineHeight: '1.35' }],
        'xl':   ['1.777rem', { lineHeight: '1.25' }],
        '2xl':  ['2.369rem', { lineHeight: '1.2'  }],
        '3xl':  ['3.157rem', { lineHeight: '1.1'  }],
        '4xl':  ['4.209rem', { lineHeight: '1.05' }],
      },
      borderRadius: {
        'xs':   '6px',
        'sm':   '10px',
        'md':   '14px',
        'lg':   '20px',
        'xl':   '28px',
        'full': '9999px',
      },
      spacing: {
        '1':  '0.25rem',
        '2':  '0.5rem',
        '3':  '0.75rem',
        '4':  '1rem',
        '5':  '1.25rem',
        '6':  '1.5rem',
        '8':  '2rem',
        '10': '2.5rem',
        '12': '3rem',
        '16': '4rem',
        '20': '5rem',
      },
      boxShadow: {
        'xs':     '0 1px 2px rgba(20,22,54,0.06), 0 1px 0 rgba(20,22,54,0.04)',
        'sm':     '0 2px 8px rgba(20,22,54,0.08), 0 1px 2px rgba(20,22,54,0.06)',
        'md':     '0 4px 16px rgba(20,22,54,0.10), 0 2px 4px rgba(20,22,54,0.06)',
        'lg':     '0 8px 32px rgba(20,22,54,0.12), 0 2px 8px rgba(20,22,54,0.08)',
        'xl':     '0 16px 48px rgba(20,22,54,0.16), 0 4px 16px rgba(20,22,54,0.10)',
        'accent': '0 4px 20px rgba(172,254,0,0.40)',
        'lime':   '0 2px 12px rgba(172,254,0,0.30)',
        'red':    '0 4px 20px rgba(255,79,89,0.35)',
      },
    },
  },
  plugins: [],
}

export default config
