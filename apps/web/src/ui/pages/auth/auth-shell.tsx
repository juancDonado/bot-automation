import { Bot } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/ui/components/ui/card';
import { GuestLanguageMenu } from '@/ui/layout/language-menu';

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
  const { t } = useTranslation();
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <Card className="w-full max-w-md p-8">
        <div className="flex items-center justify-between gap-4">
          <p className="flex items-center gap-2.5 text-[15px] font-semibold">
            <span className="grid h-9 w-9 place-items-center rounded-md bg-primary text-primary-foreground" aria-hidden>
              <Bot className="h-5 w-5" />
            </span>
            {t('common.appName')}
          </p>
          <GuestLanguageMenu className="w-36 text-muted-foreground" />
        </div>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        <div className="mt-6">{children}</div>
      </Card>
    </main>
  );
}
