import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, KeyRound, Pencil, Power, PowerOff } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Role, type PortalUser } from '@/domain/user';
import { FormAlert } from '@/ui/components/form-alert';
import { PageHeader } from '@/ui/components/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/ui/components/query-states';
import { ActiveBadge } from '@/ui/components/subscription-badge';
import { Badge } from '@/ui/components/ui/badge';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { Dialog, DialogActions } from '@/ui/components/ui/dialog';
import { SelectMenu } from '@/ui/components/ui/select-menu';
import { Table, Td, Th, Tr } from '@/ui/components/ui/table';
import { genericSaveError } from '@/ui/lib/form-errors';
import { formatDateTime } from '@/ui/lib/format';
import { TENANTS_KEY } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';
import { useSession } from '@/ui/session';
import { TemporaryPasswordDialog } from './temporary-password-dialog';
import { UserFormDialog } from './user-form-dialog';

type Shown = { userName: string; password: string } | null;

export function UsersPage() {
  const { t } = useTranslation();
  const me = useSession();
  const { users, tenants } = useServices();
  const queryClient = useQueryClient();
  const [tenantId, setTenantId] = useState('');
  const key = ['users', tenantId] as const;
  const query = useQuery({ queryKey: key, queryFn: () => users.list(tenantId ? { tenantId } : {}) });
  const companies = useQuery({ queryKey: TENANTS_KEY, queryFn: () => tenants.list() });
  // undefined: closed; null: creating; a user: editing them.
  const [editing, setEditing] = useState<PortalUser | null | undefined>(undefined);
  const [resetting, setResetting] = useState<PortalUser | null>(null);
  // The temporary password lives only here, only until the dialog is closed.
  const [shown, setShown] = useState<Shown>(null);

  /** Writes the change into the list on screen; other filtered lists reload when opened. */
  const store = (user: PortalUser, isNew = false) => {
    void queryClient.invalidateQueries({ queryKey: ['users'], refetchType: 'none' });
    queryClient.setQueryData<PortalUser[]>(key, (current = []) =>
      isNew ? [...current, user] : current.map((item) => (item.id === user.id ? user : item)),
    );
    void queryClient.invalidateQueries({ queryKey: TENANTS_KEY });
  };

  const toggle = useMutation({
    mutationFn: (user: PortalUser) => users.update(user.id, { isActive: !user.isActive }),
    onSuccess: (user) => store(user),
  });
  const reset = useMutation({
    mutationFn: (user: PortalUser) => users.resetPassword(user.id),
    onSuccess: (password, user) => {
      setResetting(null);
      setShown({ userName: user.name, password });
    },
  });

  const companyFilter = (
    <SelectMenu
      aria-label={t('users.filterByCompany')}
      className="h-9 w-auto min-w-[210px]"
      value={tenantId}
      searchPlaceholder={t('layout.searchCompany')}
      options={[
        { value: '', label: t('users.allCompanies'), icon: <Building2 className="h-4 w-4" aria-hidden /> },
        ...(companies.data?.map((company) => ({ value: company.id, label: company.name })) ?? []),
      ]}
      onChange={setTenantId}
    />
  );

  return (
    <>
      <PageHeader
        title={t('users.title')}
        description={t('users.description')}
        actions={
          <>
            {companyFilter}
            <Button onClick={() => setEditing(null)}>{t('users.new')}</Button>
          </>
        }
      />
      {toggle.isError ? (
        <div className="mb-4">
          <FormAlert>{genericSaveError()}</FormAlert>
        </div>
      ) : null}
      <Card className="overflow-hidden">
        {query.isPending ? (
          <LoadingState label={t('users.loading')} />
        ) : query.isError ? (
          <ErrorState message={t('users.failed')} onRetry={() => void query.refetch()} />
        ) : query.data.length === 0 ? (
          <EmptyState message={t('users.empty')} />
        ) : (
          <Table aria-label={t('users.title')}>
            <thead>
              <Tr>
                <Th>{t('users.colUser')}</Th>
                <Th>{t('users.colCompany')}</Th>
                <Th>{t('users.colRole')}</Th>
                <Th>{t('users.colLastLogin')}</Th>
                <Th>{t('users.colStatus')}</Th>
                <Th>
                  <span className="sr-only">{t('users.colActions')}</span>
                </Th>
              </Tr>
            </thead>
            <tbody>
              {query.data.map((user) => {
                const isSelf = user.id === me.id;
                return (
                  <Tr key={user.id}>
                    <Td>
                      <span className="font-semibold">{user.name}</span>
                      <span className="block text-xs text-muted-foreground">{user.email}</span>
                    </Td>
                    <Td>{user.tenantName ?? '—'}</Td>
                    <Td>
                      <Badge tone={user.role === Role.TENANT_AGENT ? 'neutral' : 'accent'}>
                        {t(`roles.${user.role}`)}
                      </Badge>
                    </Td>
                    <Td className="tabular-nums text-muted-foreground">
                      {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : t('users.never')}
                    </Td>
                    <Td>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <ActiveBadge isActive={user.isActive} feminine={false} />
                        {user.mustChangePassword ? <Badge tone="warn">{t('users.temporaryPassword')}</Badge> : null}
                      </span>
                    </Td>
                    <Td>
                      <span className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('users.editUser', { name: user.name })}
                          title={t('common.edit')}
                          onClick={() => setEditing(user)}
                        >
                          <Pencil className="h-4 w-4" aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('users.resetUser', { name: user.name })}
                          title={t('users.reset')}
                          onClick={() => setResetting(user)}
                        >
                          <KeyRound className="h-4 w-4" aria-hidden />
                        </Button>
                        {isSelf ? null : (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t(user.isActive ? 'users.deactivateUser' : 'users.reactivateUser', {
                              name: user.name,
                            })}
                            title={user.isActive ? t('users.deactivate') : t('users.reactivate')}
                            disabled={toggle.isPending}
                            onClick={() => toggle.mutate(user)}
                          >
                            {user.isActive ? (
                              <PowerOff className="h-4 w-4" aria-hidden />
                            ) : (
                              <Power className="h-4 w-4" aria-hidden />
                            )}
                          </Button>
                        )}
                      </span>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      <UserFormDialog
        key={editing === undefined ? 'closed' : (editing?.id ?? 'new')}
        user={editing ?? null}
        isSelf={editing?.id === me.id}
        open={editing !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined);
        }}
        onCreated={(created) => {
          store(created.user, true);
          setShown({ userName: created.user.name, password: created.temporaryPassword });
        }}
        onUpdated={(user) => store(user)}
      />
      <Dialog
        open={resetting !== null}
        onOpenChange={(open) => {
          if (!open) setResetting(null);
          reset.reset();
        }}
        title={resetting ? t('users.resetTitle', { name: resetting.name }) : t('users.reset')}
        description={t('users.resetDescription')}
      >
        {reset.isError ? <FormAlert>{genericSaveError()}</FormAlert> : null}
        <DialogActions>
          <Button variant="outline" onClick={() => setResetting(null)}>
            {t('common.cancel')}
          </Button>
          <Button disabled={reset.isPending} onClick={() => resetting && reset.mutate(resetting)}>
            {reset.isPending ? t('users.resetting') : t('users.reset')}
          </Button>
        </DialogActions>
      </Dialog>
      <TemporaryPasswordDialog shown={shown} onDone={() => setShown(null)} />
    </>
  );
}
