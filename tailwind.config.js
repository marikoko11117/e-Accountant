/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        display: ['"Outfit"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        brand: {
          50: 'var(--brand-50, #fff8ed)',
          100: 'var(--brand-100, #ffedd5)',
          200: 'var(--brand-200, #fed7aa)',
          300: 'var(--brand-300, #fdba74)',
          400: 'var(--brand-400, #ffaa44)',
          500: 'var(--brand-500, #f7931e)',
          600: 'var(--brand-600, #b65e07)',
          700: 'var(--brand-700, #9a4d06)',
          800: 'var(--brand-800, #7c3d08)',
          900: 'var(--brand-900, #63310a)',
          950: 'var(--brand-950, #381803)',
        },
        cosmic: {
          950: '#100526',
          900: '#170933',
          850: '#1e0d42',
          800: '#271352',
          700: '#351c6e',
        },
        status: {
          active: '#38bdf8',
          complete: '#10b981',
          waiting: '#f59e0b',
          overdue: '#f43f5e',
          focus: '#a855f7',
        }
      },
      zIndex: {
        topbar: '20',
        nav: '30',
        dropdown: '40',
        modal: '50',
        popover: '60',
        toast: '70',
        lock: '80',
      },
    },
  },
  plugins: [],
}
