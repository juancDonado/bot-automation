import type { ReactNode } from 'react';
import { Card } from '@/ui/components/ui/card';

/** Centered card used by the screens outside the layout (login, change password). */
export function AuthShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <Card className="w-full max-w-sm p-6">
        <p className="bg-accent bg-clip-text text-sm font-semibold uppercase tracking-widest text-transparent">
          Bot Portal
        </p>
        <h1 className="mt-2 text-2xl font-semibold">{title}</h1>
        <p className="mt-1 text-sm text-muted">{description}</p>
        <div className="mt-6">{children}</div>
      </Card>
    </main>
  );
}
