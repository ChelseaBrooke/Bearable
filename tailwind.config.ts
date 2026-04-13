import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        bear: {
          50: '#FFF8F0',
          100: '#FFEED9',
          200: '#FFDDB3',
          300: '#FFC880',
          400: '#E5A853',
          500: '#C4883A',
          600: '#9E6B2A',
          700: '#7A5221',
          800: '#5C3D19',
          900: '#3D2C1E',
        },
        honey: {
          50: '#FFFDF5',
          100: '#FFF9E6',
          200: '#FFF0C2',
          300: '#FFE08A',
          400: '#FFD054',
          500: '#F0B429',
        },
        sky: {
          50: '#F0F7FF',
          100: '#DCEEFF',
          200: '#B8DBFF',
          300: '#85C1FF',
          400: '#6B9BD2',
          500: '#4A7AB5',
          600: '#335D8E',
        },
        violet: {
          50: '#F5F3FF',
          100: '#EDE8FF',
          200: '#D5CCFF',
          300: '#B5A8F0',
          400: '#8B7EC8',
          500: '#6B5CA8',
          600: '#524590',
        },
        coral: {
          50: '#FFF5F2',
          100: '#FFE8E0',
          200: '#FFD0C2',
          300: '#FFB099',
          400: '#E8896B',
          500: '#D06B4D',
        },
        teal: {
          50: '#F0FBF9',
          100: '#D4F3ED',
          200: '#A8E6DB',
          300: '#6DD4C3',
          400: '#4DB8A4',
          500: '#339985',
        },
      },
      fontFamily: {
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
        body: ['var(--font-body)', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        'bear': '1.25rem',
      },
      boxShadow: {
        'soft': '0 2px 16px rgba(61, 44, 30, 0.08)',
        'soft-lg': '0 4px 24px rgba(61, 44, 30, 0.12)',
        'glow': '0 0 20px rgba(229, 168, 83, 0.2)',
      },
    },
  },
  plugins: [
    require('@tailwindcss/forms'),
  ],
};

export default config;
