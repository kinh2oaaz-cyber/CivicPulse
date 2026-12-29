/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f2f7f5',
          100: '#e1ece8',
          200: '#c4d9d1',
          300: '#9abfb2',
          400: '#6f9f8f',
          500: '#4f8473',
          600: '#3d6a5d',
          700: '#33564c',
          800: '#2b463f',
          900: '#17352f',
          950: '#102723',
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
        surface: '#fbfcfb',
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
