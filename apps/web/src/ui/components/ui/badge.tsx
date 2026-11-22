import type { HTMLAttributes } from 'react';
import { cn } from '@/ui/lib/cn';

/** Kit pills: soft tint of the state color with the state color as text. */
const TONES = {
  neutral: 'bg-muted text-muted-foreground ring-1 ring-inset ring-border',
  info: 'bg-info/10 text-info',
  accent: 'bg-primary text-primary-foreground',
  ok: 'bg-success/10 text-success',
  warn: 'bg-warning/10 text-warning',
  bad: 'bg-destructive/10 text-destructive',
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
        'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium',
        TONES[tone],
        className,
      )}
      {...props}
    />
  );
}
