import type { ReactNode } from 'react';

/** A message about the whole form (not one field). */
export function FormAlert({ tone = 'error', children }: { tone?: 'error' | 'info'; children: ReactNode }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={
        tone === 'error'
          ? 'rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-sm text-bad'
          : 'rounded-lg border border-cy/40 bg-cy/10 px-3 py-2 text-sm text-cy'
      }
    >
      {children}
    </p>
  );
}
