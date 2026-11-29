import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // RISA Labs brand palette (sampled from risalabs.ai): white base with
        // hints of near-black and #0F5BFF brand blue — not a dark theme.
        brand: '#0F5BFF', // RISA's --color-brand — primary actions, active states
        brand2: '#2F6FEF', // secondary blue accent, tuned to stay readable on white
        ink: '#0B0E14', // primary text — a hint of near-black, not pure black
        paper: '#FFFFFF', // page background — white
        paper2: '#F3F6FC', // card/surface background — a hint of blue-gray
        sub: '#5B6472', // muted/secondary text
        amber: '#C97E1E', // caution / approaching-threshold signal
        teal: '#2F6FEF', // kept for existing teal-* classes; same as brand2
        line: '#E2E6ED', // borders/dividers on light surfaces
        bad: '#C1473B' // over-threshold / stop signal
      }
    }
  },
  plugins: []
};
export default config;
