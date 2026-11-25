import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { can } from '@/domain/permissions';
import { Switch } from '@/ui/components/ui/switch';
import { useServices } from '@/ui/services-context';
import { SESSION_KEY, sessionQuery, useSession } from '@/ui/session';

/**
 * "Disponible": a member of a company says they are on shift, so automatic assignment may give
 * them conversations. Saved on the user (any device). The platform admin belongs to no company.
 */
export function AvailabilitySwitch({ className }: { className?: string }) {
  const { t } = useTranslation();
  const routeUser = useSession();
  const services = useServices();
  const { auth } = services;
  // The route context only changes on navigation; the session cache has the saved value at once.
  const user = useQuery(sessionQuery(services)).data ?? routeUser;
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (isAvailable: boolean) => auth.setAvailability(isAvailable),
    onSuccess: (updated) => queryClient.setQueryData(SESSION_KEY, updated),
  });
  if (user.tenantId === null || !can(user, 'conversations.reply')) return null;

  const isAvailable = save.isPending && save.variables !== undefined ? save.variables : user.isAvailable;
  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-white">{t('layout.available')}</p>
          <p className="truncate text-xs">{isAvailable ? t('layout.availableOn') : t('layout.availableOff')}</p>
        </div>
        <Switch
          checked={isAvailable}
          label={t('layout.available')}
          disabled={save.isPending}
          onCheckedChange={(next) => save.mutate(next)}
        />
      </div>
    </div>
  );
}
