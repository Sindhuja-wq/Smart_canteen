/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          DEFAULT: '#064E3B',
          50: '#ECFDF5',
          100: '#D1FAE5',
          600: '#059669',
          700: '#047857',
          800: '#065F46',
          900: '#064E3B',
          950: '#022C22',
        },
        emerald: {
          DEFAULT: '#10B981',
          500: '#10B981',
        },
        surface: '#F8FAFC',
        ink: '#0F172A',
        muted: '#64748B',
        accent: '#F59E0B',
        borderline: '#E2E8F0',
        danger: '#DC2626',
      },
      fontFamily: {
        heading: ['Poppins', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      borderRadius: {
        xl: '12px',
        '2xl': '16px',
      },
      boxShadow: {
        card: '0 1px 3px rgba(15, 23, 42, 0.05), 0 1px 2px rgba(15, 23, 42, 0.03)',
        soft: '0 8px 24px -4px rgba(6, 78, 59, 0.08)',
      },
    },
  },
  plugins: [],
};
