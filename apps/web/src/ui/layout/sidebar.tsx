import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useRouter } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import {
  BarChart3,
  Bell,
  BellOff,
  Bot,
  Building2,
  CreditCard,
  LogOut,
  MessagesSquare,
  PlugZap,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { can, type PortalAction } from '@/domain/permissions';
import { ROLE_LABEL } from '@/domain/user';
import { Avatar } from '@/ui/components/avatar';
import { useServices } from '@/ui/services-context';
import { useSession } from '@/ui/session';
import { CompanySwitcher } from './company-switcher';

const LINK =
  'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-border hover:text-white focus-visible:ring-white focus-visible:ring-offset-sidebar';
// Active item: the kit's white pill with dark text.
const ACTIVE = { className: '!bg-sidebar-accent !text-sidebar-accent-foreground shadow-card' };

const COMPANY_ITEMS = [
  { to: '/t/$tenantId/dashboard', label: 'Dashboard', icon: BarChart3, action: 'metrics.read' },
  { to: '/t/$tenantId/conversations', label: 'Conversaciones', icon: MessagesSquare, action: 'conversations.read' },
  { to: '/t/$tenantId/channels', label: 'Canales', icon: PlugZap, action: 'channels.manage' },
  { to: '/t/$tenantId/bot', label: 'Configuración del bot', icon: Bot, action: 'bot.manage' },
] as const satisfies readonly { to: string; label: string; icon: LucideIcon; action: PortalAction }[];

const PLATFORM_ITEMS = [
  { to: '/companies', label: 'Empresas', icon: Building2, action: 'tenant.manage' },
  { to: '/users', label: 'Usuarios', icon: Users, action: 'users.manage' },
  { to: '/plans', label: 'Planes', icon: CreditCard, action: 'plans.manage' },
] as const satisfies readonly { to: string; label: string; icon: LucideIcon; action: PortalAction }[];

interface SidebarProps {
  onNavigate?: () => void;
  /** Conversations waiting for a person with nobody on them (badge on "Conversaciones"). */
  unassigned?: number;
  alertsOn?: boolean;
  onToggleAlerts?: () => void;
}

export function Sidebar({ onNavigate, unassigned = 0, alertsOn = false, onToggleAlerts }: SidebarProps) {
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

  const companyItems = tenantId !== undefined ? COMPANY_ITEMS.filter((item) => can(user, item.action)) : [];
  const platformItems = PLATFORM_ITEMS.filter((item) => can(user, item.action));

  return (
    <div className="flex h-full flex-col bg-sidebar px-4 py-5 text-sidebar-foreground">
      <div className="mb-6 flex items-center gap-3 px-1">
        <span className="grid h-9 w-9 place-items-center rounded-md bg-white text-sidebar" aria-hidden>
          <Bot className="h-5 w-5" />
        </span>
        <div className="leading-tight">
          <p className="text-[15px] font-semibold text-white">Bot Portal</p>
          <p className="text-xs">Atención automatizada</p>
        </div>
      </div>
      {isAdmin ? <CompanySwitcher tenantId={tenantId} /> : null}
      <nav aria-label="Menú principal" className="flex-1 space-y-6 overflow-y-auto">
        {companyItems.length > 0 && tenantId !== undefined ? (
          <NavSection title="Principal">
            {companyItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                params={{ tenantId }}
                className={LINK}
                activeProps={ACTIVE}
                onClick={onNavigate}
              >
                <item.icon className="h-4 w-4" aria-hidden />
                {item.label}
                {item.to === '/t/$tenantId/conversations' && unassigned > 0 ? (
                  <span className="ml-auto rounded-full bg-warning px-1.5 text-xs font-semibold tabular-nums text-white">
                    {unassigned}
                  </span>
                ) : null}
              </Link>
            ))}
          </NavSection>
        ) : null}
        {platformItems.length > 0 ? (
          <NavSection title="Plataforma">
            {platformItems.map((item) => (
              <Link key={item.to} to={item.to} className={LINK} activeProps={ACTIVE} onClick={onNavigate}>
                <item.icon className="h-4 w-4" aria-hidden />
                {item.label}
              </Link>
            ))}
          </NavSection>
        ) : null}
      </nav>
      <div className="mt-4 flex items-center gap-3 border-t border-sidebar-border px-1 pt-4">
        <Avatar name={user.name} className="h-9 w-9 bg-white text-sidebar" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-white">{user.name}</p>
          <p className="truncate text-xs">{ROLE_LABEL[user.role]}</p>
        </div>
        {onToggleAlerts ? (
          <button
            type="button"
            aria-label={alertsOn ? 'Silenciar avisos' : 'Activar avisos'}
            title={alertsOn ? 'Silenciar avisos de derivaciones' : 'Activar avisos de derivaciones'}
            onClick={onToggleAlerts}
            className="grid h-8 w-8 flex-none place-items-center rounded-full border border-sidebar-border text-sidebar-foreground transition-colors hover:bg-sidebar-border hover:text-white focus-visible:ring-white focus-visible:ring-offset-sidebar"
          >
            {alertsOn ? <Bell className="h-4 w-4" aria-hidden /> : <BellOff className="h-4 w-4" aria-hidden />}
          </button>
        ) : null}
        <button
          type="button"
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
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
  return (
    <div>
      <p className="mb-2 px-3 text-xs font-medium uppercase tracking-wide text-sidebar-foreground/70">{title}</p>
      <div className="space-y-1">{children}</div>
    </div>
  );
}
