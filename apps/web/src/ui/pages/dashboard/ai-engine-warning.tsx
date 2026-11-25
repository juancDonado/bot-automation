import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { AlertTriangle } from 'lucide-react';
import { aiEngineKey } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';

/**
 * Platform admin only (the caller checks `bot.manage`): when the company's own AI engine
 * keeps failing, its customers get no reply — say so where the admin looks first.
 */
export function AiEngineWarning({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const { aiEngine } = useServices();
  const query = useQuery({ queryKey: aiEngineKey(tenantId), queryFn: () => aiEngine.get(tenantId) });
  const lastError = query.data?.lastError;
  if (!lastError) return null;

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive"
    >
      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">{t('dashboard.engineFailing', { message: lastError.message })}</span>
      <Link to="/t/$tenantId/bot" params={{ tenantId }} search={{ tab: 'engine' }} className="font-semibold underline">
        {t('dashboard.checkEngine')}
      </Link>
    </div>
  );
}
