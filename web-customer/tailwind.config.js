/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#FAF8F4',
        parchment: '#F3EEE6',
        stone: {
          border: '#E5DEC9',
        },
        burgundy: {
          DEFAULT: '#7F1D2D',
          dark: '#631522',
          soft: '#F9ECEE',
        },
        brass: {
          DEFAULT: '#A67C2E',
          soft: '#F7F1E3',
        },
        espresso: '#1C1917',
        sage: '#2F6F4E',
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
