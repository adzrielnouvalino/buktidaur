/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          50: '#EAF3EE',
          100: '#D3E6DC',
          200: '#A9CEBB',
          500: '#237A52',
          600: '#196442',
          700: '#145338',
          800: '#0F422C',
          900: '#0B3120',
        },
        canvas: {
          DEFAULT: '#F3F5F3',
          subtle: '#F8F9F8',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(16, 24, 20, 0.04), 0 1px 2px rgba(16, 24, 20, 0.02)',
      },
    },
  },
  plugins: [],
};
