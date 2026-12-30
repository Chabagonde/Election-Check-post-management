/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        espresso: {
          DEFAULT: '#3B2314',
          dark: '#2B180D',
          light: '#5C3820',
          hover: '#4D2E1A',
        },
        bronze: {
          DEFAULT: '#A67C52',
          light: '#C8A26A',
          soft: '#D6BFA2',
        },
        beige: {
          DEFAULT: '#F3E8D6',
          light: '#FAF3E7',
          card: '#FFFBF4',
          dark: '#E4D0AE',
        },
        navy: {
          DEFAULT: '#3B2314',
          dark: '#2B180D',
          light: '#5C3820',
        },
        accent: {
          DEFAULT: '#5C3820',
          hover: '#3B2314',
        },
        surface: '#F3E8D6',
        success: '#16A34A',
        warning: '#D97706',
        danger: '#B91C1C',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 10px 30px rgba(59, 35, 20, 0.14), 0 2px 6px rgba(59, 35, 20, 0.08)',
        cardHover: '0 14px 36px rgba(59, 35, 20, 0.18)',
      },
    },
  },
  plugins: [],
};
