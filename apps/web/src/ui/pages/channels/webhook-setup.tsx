import { useTranslation } from 'react-i18next';
import { CopyButton } from '@/ui/components/copy-button';

function Row({ label, value, copyLabel }: { label: string; value: string; copyLabel: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate rounded-md border bg-muted px-3 py-2 font-mono text-xs" title={value}>
          {value}
        </p>
        <CopyButton value={value} label={copyLabel} />
      </div>
    </div>
  );
}

/** What the owner pastes in the webhook settings of the Meta app to start receiving messages. */
export function WebhookSetup({ webhook }: { webhook: { callbackUrl: string; verifyToken: string } }) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div>
        <h3 className="text-sm font-bold">{t('channels.webhook.title')}</h3>
        <p className="text-xs text-muted-foreground">{t('channels.webhook.hint')}</p>
      </div>
      <Row
        label={t('channels.webhook.callbackUrl')}
        value={webhook.callbackUrl}
        copyLabel={t('channels.webhook.copyCallbackUrl')}
      />
      <Row
        label={t('channels.webhook.verifyToken')}
        value={webhook.verifyToken}
        copyLabel={t('channels.webhook.copyVerifyToken')}
      />
    </div>
  );
}
