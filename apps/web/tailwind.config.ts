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
        panel2: token('panel2'),
        line: token('line'),
        text: token('text'),
        muted: token('muted'),
        pri: token('pri'),
        pri2: token('pri2'),
        cy: token('cy'),
        bot: token('bot'),
        whatsapp: token('whatsapp'),
        messenger: token('messenger'),
        ok: token('ok'),
        warn: token('warn'),
        bad: token('bad'),
      },
      backgroundImage: {
        // Buttons, active segments, avatars.
        brand: 'linear-gradient(90deg, rgb(var(--pri)), rgb(var(--pri2)))',
        // Logo mark only.
        logo: 'linear-gradient(135deg, rgb(var(--pri)), rgb(var(--cy)))',
        // Instagram brand mark (channel icon tile only).
        instagram: 'linear-gradient(135deg, #f58529, #dd2a7b, #8134af)',
      },
      borderRadius: { xl: '12px' },
    },
  },
  plugins: [animate],
} satisfies Config;
