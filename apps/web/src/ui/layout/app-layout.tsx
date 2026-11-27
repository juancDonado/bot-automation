import { Outlet, useParams, useRouterState } from '@tanstack/react-router';
import { Bot, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/components/ui/button';
import { cn } from '@/ui/lib/cn';
import { can } from '@/domain/permissions';
import { useUserLanguage } from '@/ui/i18n/use-language';
import { useSession } from '@/ui/session';
import { Sidebar } from './sidebar';
import { useInboxAlerts } from './use-inbox-alerts';
import { SubscriptionBanner } from './subscription-banner';

/** Fixed sidebar on desktop; on small screens it slides in from a menu button. */
export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { t } = useTranslation();
  const user = useSession();
  useUserLanguage(user);
  const params = useParams({ strict: false });
  const fullWidth = useRouterState({ select: (state) => state.matches.some((match) => match.staticData.fullWidth) });
  // Owners and agents have one company; the admin gets alerts for the one on screen, if any.
  const alerts = useInboxAlerts(user.tenantId ?? params.tenantId, can(user, 'conversations.reply'));

  return (
    <div className="min-h-screen md:pl-[260px] lg:flex lg:h-dvh lg:flex-col">
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-[260px] transition-transform md:translate-x-0',
          menuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <Sidebar
          onNavigate={() => setMenuOpen(false)}
          unassigned={alerts.unassigned}
          alertsOn={alerts.alertsOn}
          onToggleAlerts={alerts.toggleAlerts}
        />
      </aside>
      {menuOpen ? (
        <button
          type="button"
          aria-label={t('layout.closeMenu')}
          className="fixed inset-0 z-30 bg-foreground/40 md:hidden"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}
      <div className="sticky top-0 z-20 flex items-center gap-3 border-b bg-card/95 px-4 py-3 backdrop-blur md:hidden">
        <Button
          variant="outline"
          size="icon"
          aria-label={menuOpen ? t('layout.closeMenu') : t('layout.openMenu')}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X className="h-4 w-4" aria-hidden /> : <Menu className="h-4 w-4" aria-hidden />}
        </Button>
        <span className="flex items-center gap-2 font-semibold">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-primary text-primary-foreground" aria-hidden>
            <Bot className="h-4 w-4" />
          </span>
          {t('common.appName')}
        </span>
      </div>
      <SubscriptionBanner />
      {/* On desktop the banner and the page share the window: a page that fits uses h-full, longer ones scroll here. */}
      <main
        className={cn(
          'mx-auto w-full p-4 md:p-8 lg:min-h-0 lg:flex-1 lg:overflow-y-auto',
          fullWidth ? 'max-w-none' : 'max-w-7xl',
        )}
      >
        <Outlet />
      </main>
    </div>
  );
}
