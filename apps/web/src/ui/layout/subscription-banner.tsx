import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { can } from '@/domain/permissions';
import { subscriptionBanner } from '@/domain/subscription';
import { cn } from '@/ui/lib/cn';
import { formatUtcDay } from '@/ui/lib/format';
import { useServices } from '@/ui/services-context';
import { useSession } from '@/ui/session';

/**
 * Owner-only notice on every screen when the subscription is about to expire
 * or already in its grace period (spec §4.7). Agents and the platform admin never see it.
 */
export function SubscriptionBanner() {
  const { t } = useTranslation();
  const user = useSession();
  const { tenants } = useServices();
  const tenantId = user.tenantId;
  const shouldAsk = tenantId !== null && can(user, 'subscription.read');
  const company = useQuery({
    queryKey: ['tenant', tenantId],
    queryFn: () => tenants.get(tenantId ?? ''),
    enabled: shouldAsk,
    staleTime: 5 * 60_000,
  });

  const banner = company.data ? subscriptionBanner(user, company.data.subscription) : null;
  if (!banner) return null;

  const danger = banner.tone === 'danger';
  const Icon = danger ? AlertTriangle : Clock;
  return (
    <div
      role={danger ? 'alert' : 'status'}
      aria-label={t('subscription.bannerLabel')}
      className={cn(
        'flex items-center gap-2 border-b px-4 py-2.5 text-sm md:px-8',
        danger
          ? 'border-destructive/20 bg-destructive/5 text-destructive'
          : 'border-warning/20 bg-warning/5 text-warning',
      )}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      <span>
        {t(banner.kind === 'expiring' ? 'subscription.expiresOn' : 'subscription.suspendsOn', {
          date: formatUtcDay(banner.date),
        })}
        . {t('subscription.renewHint')}
      </span>
    </div>
  );
}
