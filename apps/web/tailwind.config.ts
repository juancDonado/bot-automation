import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

const token = (name: string): string => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: token('bg'),
        panel: token('panel'),
        line: token('line'),
        text: token('text'),
        muted: token('muted'),
        pri: token('pri'),
        cy: token('cy'),
        ok: token('ok'),
        warn: token('warn'),
        bad: token('bad'),
      },
      backgroundImage: { accent: 'linear-gradient(90deg, rgb(var(--pri)), rgb(var(--cy)))' },
      borderRadius: { xl: '14px' },
    },
  },
  plugins: [animate],
} satisfies Config;
