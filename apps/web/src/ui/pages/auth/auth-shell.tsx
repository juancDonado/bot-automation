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
        <p className="flex items-center gap-2 text-[17px] font-bold">
          <span className="h-[22px] w-[22px] rounded-md bg-logo" aria-hidden />
          Bot Portal
        </p>
        <h1 className="mt-4 text-[22px] font-bold">{title}</h1>
        <p className="mt-1 text-sm text-muted">{description}</p>
        <div className="mt-6">{children}</div>
      </Card>
    </main>
  );
}
