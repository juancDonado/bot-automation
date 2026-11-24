import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, KeyRound, Pencil, Power, PowerOff } from 'lucide-react';
import { useState } from 'react';
import { Role, ROLE_LABEL, type PortalUser } from '@/domain/user';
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
import { GENERIC_SAVE_ERROR } from '@/ui/lib/form-errors';
import { formatDateTime } from '@/ui/lib/format';
import { TENANTS_KEY } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';
import { useSession } from '@/ui/session';
import { TemporaryPasswordDialog } from './temporary-password-dialog';
import { UserFormDialog } from './user-form-dialog';

type Shown = { userName: string; password: string } | null;

export function UsersPage() {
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
      aria-label="Filtrar por empresa"
      className="h-9 w-auto min-w-[210px]"
      value={tenantId}
      searchPlaceholder="Buscar empresa…"
      options={[
        { value: '', label: 'Todas las empresas', icon: <Building2 className="h-4 w-4" aria-hidden /> },
        ...(companies.data?.map((company) => ({ value: company.id, label: company.name })) ?? []),
      ]}
      onChange={setTenantId}
    />
  );

  return (
    <>
      <PageHeader
        title="Usuarios"
        description="Quiénes entran al portal de cada empresa"
        actions={
          <>
            {companyFilter}
            <Button onClick={() => setEditing(null)}>+ Nuevo usuario</Button>
          </>
        }
      />
      {toggle.isError ? (
        <div className="mb-4">
          <FormAlert>{GENERIC_SAVE_ERROR}</FormAlert>
        </div>
      ) : null}
      <Card className="overflow-hidden">
        {query.isPending ? (
          <LoadingState label="Cargando usuarios…" />
        ) : query.isError ? (
          <ErrorState message="No pudimos cargar los usuarios" onRetry={() => void query.refetch()} />
        ) : query.data.length === 0 ? (
          <EmptyState message="No hay usuarios" />
        ) : (
          <Table aria-label="Usuarios">
            <thead>
              <Tr>
                <Th>Usuario</Th>
                <Th>Empresa</Th>
                <Th>Rol</Th>
                <Th>Último ingreso</Th>
                <Th>Estado</Th>
                <Th>
                  <span className="sr-only">Acciones</span>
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
                        {ROLE_LABEL[user.role]}
                      </Badge>
                    </Td>
                    <Td className="tabular-nums text-muted-foreground">
                      {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'Nunca'}
                    </Td>
                    <Td>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <ActiveBadge isActive={user.isActive} feminine={false} />
                        {user.mustChangePassword ? <Badge tone="warn">Contraseña temporal</Badge> : null}
                      </span>
                    </Td>
                    <Td>
                      <span className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Editar a ${user.name}`}
                          title="Editar"
                          onClick={() => setEditing(user)}
                        >
                          <Pencil className="h-4 w-4" aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Resetear contraseña de ${user.name}`}
                          title="Resetear contraseña"
                          onClick={() => setResetting(user)}
                        >
                          <KeyRound className="h-4 w-4" aria-hidden />
                        </Button>
                        {isSelf ? null : (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`${user.isActive ? 'Desactivar' : 'Reactivar'} a ${user.name}`}
                            title={user.isActive ? 'Desactivar' : 'Reactivar'}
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
        title={resetting ? `Resetear la contraseña de ${resetting.name}` : 'Resetear contraseña'}
        description="Se cierran sus sesiones abiertas y va a tener que elegir una nueva contraseña al entrar."
      >
        {reset.isError ? <FormAlert>{GENERIC_SAVE_ERROR}</FormAlert> : null}
        <DialogActions>
          <Button variant="outline" onClick={() => setResetting(null)}>
            Cancelar
          </Button>
          <Button disabled={reset.isPending} onClick={() => resetting && reset.mutate(resetting)}>
            {reset.isPending ? 'Reseteando…' : 'Resetear contraseña'}
          </Button>
        </DialogActions>
      </Dialog>
      <TemporaryPasswordDialog shown={shown} onDone={() => setShown(null)} />
    </>
  );
}
