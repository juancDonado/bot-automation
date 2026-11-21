import type { HTMLAttributes } from 'react';
import { cn } from '@/ui/lib/cn';

/** Solid tinted pills, as in the mockup (no border). */
const TONES = {
  neutral: 'bg-line/70 text-muted',
  info: 'bg-cy/15 text-cy',
  accent: 'bg-pri/20 text-pri',
  ok: 'bg-ok/15 text-ok',
  warn: 'bg-warn/15 text-warn',
  bad: 'bg-bad/15 text-bad',
} as const;

export type BadgeTone = keyof typeof TONES;

export function Badge({
  tone = 'neutral',
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-[5px] px-2 py-0.5 text-[11px] font-semibold',
        TONES[tone],
        className,
      )}
      {...props}
    />
  );
}
