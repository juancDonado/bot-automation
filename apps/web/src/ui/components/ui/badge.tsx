import type { HTMLAttributes } from 'react';
import { cn } from '@/ui/lib/cn';

const TONES = {
  neutral: 'border-line text-muted',
  info: 'border-cy/40 bg-cy/10 text-cy',
  accent: 'border-pri/40 bg-pri/10 text-pri',
  ok: 'border-ok/40 bg-ok/10 text-ok',
  warn: 'border-warn/40 bg-warn/10 text-warn',
  bad: 'border-bad/40 bg-bad/10 text-bad',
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
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium',
        TONES[tone],
        className,
      )}
      {...props}
    />
  );
}
