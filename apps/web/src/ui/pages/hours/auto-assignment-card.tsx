import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FormAlert } from '@/ui/components/form-alert';
import { Card } from '@/ui/components/ui/card';
import { Switch } from '@/ui/components/ui/switch';
import { apiErrorMessage } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';

const autoAssignmentKey = (tenantId: string) => ['auto-assignment', tenantId] as const;

/** Turns automatic assignment on (saved at once) and shows who would get the next conversation. */
export function AutoAssignmentCard({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const { autoAssignment } = useServices();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: autoAssignmentKey(tenantId), queryFn: () => autoAssignment.get(tenantId) });
  const save = useMutation({
    mutationFn: (enabled: boolean) => autoAssignment.setEnabled(tenantId, enabled),
    onSuccess: (settings) => queryClient.setQueryData(autoAssignmentKey(tenantId), settings),
  });

  const enabled = save.isPending && save.variables !== undefined ? save.variables : (query.data?.enabled ?? false);
  const available = query.data?.availableNow ?? [];

  return (
    <Card role="region" aria-label={t('hours.autoAssign.title')} className="flex flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{t('hours.autoAssign.title')}</h2>
          <p className="text-xs text-muted-foreground">{t('hours.autoAssign.hint')}</p>
        </div>
        <Switch
          checked={enabled}
          label={t('hours.autoAssign.title')}
          disabled={!query.isSuccess || save.isPending}
          onCheckedChange={(next) => save.mutate(next)}
        />
      </div>
      {query.isSuccess ? (
        <p className="text-sm text-muted-foreground">
          {available.length > 0
            ? t('hours.autoAssign.availableNow', { names: available.join(', ') })
            : t('hours.autoAssign.nobody')}
        </p>
      ) : null}
      {query.isError ? <FormAlert>{t('hours.autoAssign.failed')}</FormAlert> : null}
      {save.isError ? <FormAlert>{apiErrorMessage(save.error, t('common.saveFailed'))}</FormAlert> : null}
    </Card>
  );
}
