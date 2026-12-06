/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f5f9fd',
          100: '#e8f1fa',
          200: '#cfdff2',
          300: '#a8c7e6',
          400: '#6f9fd0',
          500: '#3d78b5',
          600: '#255d9c',
          700: '#1c4a80',
          800: '#13315c',
          900: '#0b2545',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(11, 37, 69, 0.04), 0 4px 16px rgba(11, 37, 69, 0.06)',
      },
    },
  },
  plugins: [],
};
