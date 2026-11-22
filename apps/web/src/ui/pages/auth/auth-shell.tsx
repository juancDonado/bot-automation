import { Bot } from 'lucide-react';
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
      <Card className="w-full max-w-md p-8">
        <p className="flex items-center gap-2.5 text-[15px] font-semibold">
          <span className="grid h-9 w-9 place-items-center rounded-md bg-primary text-primary-foreground" aria-hidden>
            <Bot className="h-5 w-5" />
          </span>
          Bot Portal
        </p>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        <div className="mt-6">{children}</div>
      </Card>
    </main>
  );
}
