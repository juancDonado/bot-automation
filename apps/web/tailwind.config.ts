import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

const token = (name: string): string => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: token('background'),
        foreground: token('foreground'),
        card: { DEFAULT: token('card'), foreground: token('card-foreground') },
        muted: { DEFAULT: token('muted'), foreground: token('muted-foreground') },
        border: token('border'),
        input: token('input'),
        ring: token('ring'),
        primary: { DEFAULT: token('primary'), foreground: token('primary-foreground') },
        secondary: { DEFAULT: token('secondary'), foreground: token('secondary-foreground') },
        accent: { DEFAULT: token('accent'), foreground: token('accent-foreground') },
        info: token('info'),
        success: token('success'),
        warning: token('warning'),
        destructive: { DEFAULT: token('destructive'), foreground: token('destructive-foreground') },
        sidebar: {
          DEFAULT: token('sidebar'),
          foreground: token('sidebar-foreground'),
          accent: token('sidebar-accent'),
          'accent-foreground': token('sidebar-accent-foreground'),
          border: token('sidebar-border'),
        },
        bot: token('bot'),
        whatsapp: token('whatsapp'),
        messenger: token('messenger'),
      },
      backgroundImage: {
        // Instagram brand mark (channel icon tile only).
        instagram: 'linear-gradient(135deg, #f58529, #dd2a7b, #8134af)',
      },
      borderRadius: { sm: '6px', md: '8px', lg: '12px', xl: '16px' },
      boxShadow: { card: '0 1px 2px rgb(13 13 18 / 0.04)' },
    },
  },
  plugins: [animate],
} satisfies Config;
