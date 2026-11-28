import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#161B2E',
        paper: '#FAF8F3',
        paper2: '#F1ECE1',
        sub: '#52596F',
        amber: '#D98E2B',
        teal: '#2B8C82',
        line: '#DDD6C6',
        bad: '#C1473B'
      }
    }
  },
  plugins: []
};
export default config;
