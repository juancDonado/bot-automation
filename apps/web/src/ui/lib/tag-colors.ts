import type { TagColor } from '@/domain/tag';

/** Soft tint of each palette color, readable in both themes (same shape as the kit's badges). */
export const TAG_TONES: Readonly<Record<TagColor, string>> = {
  gray: 'bg-muted text-muted-foreground ring-1 ring-inset ring-border',
  blue: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  green: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  yellow: 'bg-amber-400/20 text-amber-700 dark:text-amber-300',
  orange: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  red: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  purple: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  pink: 'bg-pink-500/15 text-pink-700 dark:text-pink-300',
};

/** The dot of each color, for the color picker. */
export const TAG_DOTS: Readonly<Record<TagColor, string>> = {
  gray: 'bg-slate-400',
  blue: 'bg-sky-500',
  green: 'bg-emerald-500',
  yellow: 'bg-amber-400',
  orange: 'bg-orange-500',
  red: 'bg-rose-500',
  purple: 'bg-violet-500',
  pink: 'bg-pink-500',
};
