/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          midnight: '#0B1220',
          neutral: '#F3F6FA',
          accent: '#4F7CFE',
        },
        dark: {
          canvas: '#0B1220',
          'surface-1': '#111B2B',
          'surface-2': '#172337',
          'surface-3': '#202E43',
          border: '#2B3A50',
          'text-primary': '#F3F6FA',
          'text-secondary': '#B7C2D2',
          'text-muted': '#8492A6',
          accent: '#4F7CFE',
          'accent-hover': '#6B90FF',
          'accent-subtle': 'rgba(79, 124, 254, 0.14)',
        },
        light: {
          canvas: '#F3F6FA',
          'surface-1': '#FFFFFF',
          'surface-2': '#EAF0F7',
          'surface-3': '#DFE7F1',
          border: '#D5DEEA',
          'text-primary': '#0B1220',
          'text-secondary': '#40516A',
          'text-muted': '#65758B',
          accent: '#4F7CFE',
          'accent-hover': '#315FE0',
          'accent-subtle': 'rgba(79, 124, 254, 0.10)',
        },
      },
      borderRadius: {
        btn: '6px',
        input: '6px',
        card: '10px',
        table: '10px',
        dialog: '12px',
        badge: '4px',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        'accent-focus': '0 0 0 2px rgba(79, 124, 254, 0.4)',
        'dark-elevation-1': '0 1px 3px 0 rgba(0, 0, 0, 0.4), 0 1px 2px -1px rgba(0, 0, 0, 0.4)',
        'dark-elevation-2': '0 4px 6px -1px rgba(0, 0, 0, 0.5), 0 2px 4px -2px rgba(0, 0, 0, 0.5)',
        'light-elevation-1': '0 1px 3px 0 rgba(11, 18, 32, 0.08), 0 1px 2px -1px rgba(11, 18, 32, 0.08)',
        'light-elevation-2': '0 4px 6px -1px rgba(11, 18, 32, 0.1), 0 2px 4px -2px rgba(11, 18, 32, 0.1)',
      },
    },
  },
  plugins: [],
}
