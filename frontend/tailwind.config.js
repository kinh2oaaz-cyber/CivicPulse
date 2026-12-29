/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f3f7fb',
          100: '#e6eff7',
          200: '#c9dced',
          300: '#9fc0de',
          400: '#6ea0c9',
          500: '#4a84b3',
          600: '#356a96',
          700: '#2b557a',
          800: '#254866',
          900: '#1b344a',
          950: '#101f2e',
        },
        ink: {
          50: '#f7f7f6',
          100: '#e5e5e2',
          200: '#ccccc8',
          300: '#a9a9a3',
          400: '#86867f',
          500: '#6b6b65',
          600: '#555551',
          700: '#464643',
          800: '#3a3a38',
          900: '#2a2a28',
          950: '#1a1a18',
        },
        surface: '#f3f8fc',
      },
      fontFamily: {
        sans: ['DM Sans', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(16,39,35,0.04), 0 6px 16px rgba(16,39,35,0.04)',
      },
    },
  },
  plugins: [],
}
