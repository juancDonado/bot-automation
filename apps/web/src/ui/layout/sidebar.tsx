import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useRouter } from '@tanstack/react-router';
import {
  BarChart3,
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
import { Button } from '@/ui/components/ui/button';
import { useServices } from '@/ui/services-context';
import { useSession } from '@/ui/session';
import { CompanySwitcher } from './company-switcher';

const LINK =
  'flex items-center gap-2.5 rounded-lg px-2.5 py-[9px] text-sm text-muted transition-colors hover:bg-panel2 hover:text-text';
// Active item: raised surface, white text and the brand bar on the left edge.
const ACTIVE = { className: 'bg-panel2 !text-white shadow-[inset_3px_0_0_rgb(var(--pri))]' };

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

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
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

  return (
    <div className="flex h-full flex-col border-r bg-panel px-3.5 py-[18px]">
      <p className="mx-1.5 mb-4 flex items-center gap-2 text-[17px] font-bold">
        <span className="h-[22px] w-[22px] rounded-md bg-logo" aria-hidden />
        Bot Portal
      </p>
      {isAdmin ? <CompanySwitcher tenantId={tenantId} /> : null}
      <nav aria-label="Menú principal" className="flex-1 space-y-1 overflow-y-auto">
        {tenantId !== undefined
          ? COMPANY_ITEMS.filter((item) => can(user, item.action)).map((item) => (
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
              </Link>
            ))
          : null}
        {isAdmin && tenantId !== undefined ? <hr className="!my-2.5" /> : null}
        {PLATFORM_ITEMS.filter((item) => can(user, item.action)).map((item) => (
          <Link key={item.to} to={item.to} className={LINK} activeProps={ACTIVE} onClick={onNavigate}>
            <item.icon className="h-4 w-4" aria-hidden />
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="mt-2 flex items-center gap-2.5 p-2">
        <Avatar name={user.name} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="text-xs text-muted">{ROLE_LABEL[user.role]}</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
          disabled={logout.isPending}
          onClick={() => logout.mutate()}
        >
          <LogOut className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    </div>
  );
}
