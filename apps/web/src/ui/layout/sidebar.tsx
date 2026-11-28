import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useRouter } from '@tanstack/react-router';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BarChart3,
  Bell,
  BellOff,
  Bot,
  Building2,
  Clock,
  CreditCard,
  KanbanSquare,
  LogOut,
  MessagesSquare,
  PlugZap,
  Tags,
  type LucideIcon,
  Users,
} from 'lucide-react';
import { can, type PortalAction } from '@/domain/permissions';
import { Avatar } from '@/ui/components/avatar';
import { useServices } from '@/ui/services-context';
import { useSession } from '@/ui/session';
import { CompanySwitcher } from './company-switcher';
import { AvailabilitySwitch } from './availability-switch';
import { LanguageMenu } from './language-menu';

const LINK =
  'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-border hover:text-white focus-visible:ring-white focus-visible:ring-offset-sidebar';
// Active item: the kit's white pill with dark text.
const ACTIVE = { className: '!bg-sidebar-accent !text-sidebar-accent-foreground shadow-card' };

type NavLabel =
  'dashboard' | 'conversations' | 'pipeline' | 'tags' | 'channels' | 'hours' | 'bot' | 'companies' | 'users' | 'plans';

type CompanyItem = {
  to: `/t/$tenantId/${string}`;
  label: NavLabel;
  icon: LucideIcon;
  action: PortalAction;
};

/** The company's menu, by section: day to day, the sales side (CRM) and the setup. */
const COMPANY_SECTIONS = [
  {
    title: 'sectionMain',
    items: [
      { to: '/t/$tenantId/dashboard', label: 'dashboard', icon: BarChart3, action: 'metrics.read' },
      { to: '/t/$tenantId/conversations', label: 'conversations', icon: MessagesSquare, action: 'conversations.read' },
    ],
  },
  {
    title: 'sectionCrm',
    items: [
      { to: '/t/$tenantId/pipeline', label: 'pipeline', icon: KanbanSquare, action: 'conversations.read' },
      { to: '/t/$tenantId/tags', label: 'tags', icon: Tags, action: 'conversations.read' },
    ],
  },
  {
    title: 'sectionSettings',
    items: [
      { to: '/t/$tenantId/channels', label: 'channels', icon: PlugZap, action: 'channels.manage' },
      { to: '/t/$tenantId/hours', label: 'hours', icon: Clock, action: 'hours.manage' },
      { to: '/t/$tenantId/bot', label: 'bot', icon: Bot, action: 'bot.manage' },
    ],
  },
] as const satisfies readonly {
  title: 'sectionMain' | 'sectionCrm' | 'sectionSettings';
  items: readonly CompanyItem[];
}[];

const PLATFORM_ITEMS = [
  { to: '/companies', label: 'companies', icon: Building2, action: 'tenant.manage' },
  { to: '/users', label: 'users', icon: Users, action: 'users.manage' },
  { to: '/plans', label: 'plans', icon: CreditCard, action: 'plans.manage' },
] as const satisfies readonly { to: string; label: NavLabel; icon: LucideIcon; action: PortalAction }[];

interface SidebarProps {
  onNavigate?: () => void;
  /** Conversations waiting for a person with nobody on them (badge on "Conversaciones"). */
  unassigned?: number;
  alertsOn?: boolean;
  onToggleAlerts?: () => void;
}

export function Sidebar({ onNavigate, unassigned = 0, alertsOn = false, onToggleAlerts }: SidebarProps) {
  const { t } = useTranslation();
  const user = useSession();
  const { auth } = useServices();
  const queryClient = useQueryClient();
  const router = useRouter();
  const params = useParams({ strict: false });
  // Owners and agents have one company; the admin sees the one in the URL, if any.
  const tenantId = user.tenantId ?? params.tenantId;
  const isAdmin = can(user, 'tenant.manage');

  const logout = useMutation({
    mutationFn: () => auth.logout(),
    onSettled: () => {
      queryClient.clear();
      void router.navigate({ to: '/login' });
    },
  });

  const companySections =
    tenantId !== undefined
      ? COMPANY_SECTIONS.map((section) => ({
          title: section.title,
          items: section.items.filter((item) => can(user, item.action)),
        })).filter((section) => section.items.length > 0)
      : [];
  const platformItems = PLATFORM_ITEMS.filter((item) => can(user, item.action));

  return (
    <div className="flex h-full flex-col bg-sidebar px-4 py-5 text-sidebar-foreground">
      <div className="mb-6 flex items-center gap-3 px-1">
        <span className="grid h-9 w-9 place-items-center rounded-md bg-white text-sidebar" aria-hidden>
          <Bot className="h-5 w-5" />
        </span>
        <div className="leading-tight">
          <p className="text-[15px] font-semibold text-white">{t('common.appName')}</p>
          <p className="text-xs">{t('layout.tagline')}</p>
        </div>
      </div>
      {isAdmin ? <CompanySwitcher tenantId={tenantId} /> : null}
      <nav aria-label={t('layout.mainMenu')} className="flex-1 space-y-6 overflow-y-auto">
        {tenantId !== undefined
          ? companySections.map((section) => (
              <NavSection key={section.title} title={t(`layout.${section.title}`)}>
                {section.items.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    params={{ tenantId }}
                    className={LINK}
                    activeProps={ACTIVE}
                    onClick={onNavigate}
                  >
                    <item.icon className="h-4 w-4" aria-hidden />
                    {t(`layout.nav.${item.label}`)}
                    {item.to === '/t/$tenantId/conversations' && unassigned > 0 ? (
                      <span className="ml-auto rounded-full bg-warning px-1.5 text-xs font-semibold tabular-nums text-white">
                        {unassigned}
                      </span>
                    ) : null}
                  </Link>
                ))}
              </NavSection>
            ))
          : null}
        {platformItems.length > 0 ? (
          <NavSection title={t('layout.sectionPlatform')}>
            {platformItems.map((item) => (
              <Link key={item.to} to={item.to} className={LINK} activeProps={ACTIVE} onClick={onNavigate}>
                <item.icon className="h-4 w-4" aria-hidden />
                {t(`layout.nav.${item.label}`)}
              </Link>
            ))}
          </NavSection>
        ) : null}
      </nav>
      <AvailabilitySwitch className="mt-4 px-1" />
      <LanguageMenu className="mt-4 px-1" />
      <div className="mt-3 flex items-center gap-3 border-t border-sidebar-border px-1 pt-4">
        <Avatar name={user.name} className="h-9 w-9 bg-white text-sidebar" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-white">{user.name}</p>
          <p className="truncate text-xs">{t(`roles.${user.role}`)}</p>
        </div>
        {onToggleAlerts ? (
          <button
            type="button"
            aria-label={alertsOn ? t('layout.muteAlerts') : t('layout.unmuteAlerts')}
            title={alertsOn ? t('layout.muteAlertsHint') : t('layout.unmuteAlertsHint')}
            onClick={onToggleAlerts}
            className="grid h-8 w-8 flex-none place-items-center rounded-full border border-sidebar-border text-sidebar-foreground transition-colors hover:bg-sidebar-border hover:text-white focus-visible:ring-white focus-visible:ring-offset-sidebar"
          >
            {alertsOn ? <Bell className="h-4 w-4" aria-hidden /> : <BellOff className="h-4 w-4" aria-hidden />}
          </button>
        ) : null}
        <button
          type="button"
          aria-label={t('layout.logout')}
          title={t('layout.logout')}
          disabled={logout.isPending}
          onClick={() => logout.mutate()}
          className="grid h-8 w-8 flex-none place-items-center rounded-full border border-sidebar-border text-sidebar-foreground transition-colors hover:bg-sidebar-border hover:text-white focus-visible:ring-white focus-visible:ring-offset-sidebar disabled:opacity-50"
        >
          <LogOut className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** Titled group of menu links (kit "MAIN" / "OTHER"). */
function NavSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="mb-2 px-3 text-xs font-medium uppercase tracking-wide text-sidebar-foreground/70">
        {title}
      </p>
      <div className="space-y-1">{children}</div>
    </div>
  );
}
