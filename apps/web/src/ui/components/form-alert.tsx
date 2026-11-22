import type { ReactNode } from 'react';

/** A message about the whole form (not one field). */
export function FormAlert({ tone = 'error', children }: { tone?: 'error' | 'info'; children: ReactNode }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={
        tone === 'error'
          ? 'rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive'
          : 'rounded-md border border-info/20 bg-info/5 px-3 py-2 text-sm text-info'
      }
    >
      {children}
    </p>
  );
}
