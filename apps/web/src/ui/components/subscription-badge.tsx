import { useTranslation } from 'react-i18next';
import { SubscriptionStatus } from '@/domain/subscription';
import { Badge, type BadgeTone } from './ui/badge';

const TONE: Readonly<Record<SubscriptionStatus, BadgeTone>> = {
  [SubscriptionStatus.ACTIVE]: 'ok',
  [SubscriptionStatus.EXPIRING]: 'warn',
  [SubscriptionStatus.GRACE]: 'bad',
  [SubscriptionStatus.EXPIRED]: 'bad',
};

/** The state of a subscription, always as text (the color only reinforces it). */
export function SubscriptionBadge({ status }: { status: SubscriptionStatus }) {
  const { t } = useTranslation();
  return <Badge tone={TONE[status]}>{t(`subscription.status.${status}`)}</Badge>;
}

export function ActiveBadge({ isActive, feminine = true }: { isActive: boolean; feminine?: boolean }) {
  const { t } = useTranslation();
  const [on, off] = feminine
    ? [t('common.activeFeminine'), t('common.inactiveFeminine')]
    : [t('common.activeMasculine'), t('common.inactiveMasculine')];
  return <Badge tone={isActive ? 'ok' : 'neutral'}>{isActive ? on : off}</Badge>;
}
