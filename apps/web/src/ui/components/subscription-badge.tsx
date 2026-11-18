import { SUBSCRIPTION_STATUS_LABEL, SubscriptionStatus } from '@/domain/subscription';
import { Badge, type BadgeTone } from './ui/badge';

const TONE: Readonly<Record<SubscriptionStatus, BadgeTone>> = {
  [SubscriptionStatus.ACTIVE]: 'ok',
  [SubscriptionStatus.EXPIRING]: 'warn',
  [SubscriptionStatus.GRACE]: 'bad',
  [SubscriptionStatus.EXPIRED]: 'bad',
};

/** The state of a subscription, always as text (the color only reinforces it). */
export function SubscriptionBadge({ status }: { status: SubscriptionStatus }) {
  return <Badge tone={TONE[status]}>{SUBSCRIPTION_STATUS_LABEL[status]}</Badge>;
}

export function ActiveBadge({ isActive, feminine = true }: { isActive: boolean; feminine?: boolean }) {
  const [on, off] = feminine ? ['Activa', 'Desactivada'] : ['Activo', 'Inactivo'];
  return <Badge tone={isActive ? 'ok' : 'neutral'}>{isActive ? on : off}</Badge>;
}
