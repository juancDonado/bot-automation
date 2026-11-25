import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { ADMIN, signedInAs, tenantsAre } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';
import { chooseOption } from '@/test/select-menu';

const userView = (overrides: object = {}) => ({
  id: 'user_owner',
  email: 'ana@casanebula.com',
  name: 'Ana Torres',
  role: 'TENANT_OWNER',
  tenantId: 'tenant_1',
  tenantName: 'Casa Nébula',
  isActive: true,
  mustChangePassword: false,
  lastLoginAt: '2026-11-13T10:00:00.000Z',
  ...overrides,
});
const ANA = userView();
const ME = userView({
  id: ADMIN.id,
  email: ADMIN.email,
  name: ADMIN.name,
  role: 'PLATFORM_ADMIN',
  tenantId: null,
  tenantName: null,
  lastLoginAt: null,
});

/** Answers the user list and records the query of each request. */
function usersAre(users: object[] = [ME, ANA]) {
  const queries: Record<string, string>[] = [];
  server.use(
    http.get('/portal/users', ({ request }) => {
      queries.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json({ users });
    }),
  );
  return queries;
}

/** The row of a user, found by the name in its first cell (the email is under it). */
const row = async (name: string) =>
  within(
    (await within(await screen.findByRole('table', { name: 'Usuarios' })).findByText(name)).closest(
      'tr',
    ) as HTMLElement,
  );

async function openCreate(app: ReturnType<typeof renderApp>) {
  await app.user.click(await screen.findByRole('button', { name: '+ Nuevo usuario' }));
  return within(screen.getByRole('dialog', { name: 'Nuevo usuario' }));
}

describe('users', () => {
  beforeEach(() => {
    signedInAs(ADMIN);
    tenantsAre();
  });

  it('lists the users with their company, role, last login and state', async () => {
    usersAre();
    renderApp('/users');

    const ana = await row('Ana Torres');
    expect(ana.getByText('ana@casanebula.com')).toBeInTheDocument();
    expect(ana.getByText('Casa Nébula')).toBeInTheDocument();
    expect(ana.getByText('Dueño')).toBeInTheDocument();
    expect(ana.getByText('Activo')).toBeInTheDocument();
    expect((await row(ADMIN.name)).getByText('Nunca')).toBeInTheDocument();
  });

  it('filters by company', async () => {
    const queries = usersAre();
    const app = renderApp('/users');
    await screen.findByText('Ana Torres');

    const filter = screen.getByLabelText('Filtrar por empresa');
    await chooseOption(app.user, filter, 'Dental Sonrisa');

    await waitFor(() => expect(queries.at(-1)).toEqual({ tenantId: 'tenant_2' }));
  });

  it('creates an owner and shows the temporary password only once', async () => {
    usersAre();
    let body: unknown;
    server.use(
      http.post('/portal/users', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({
          user: userView({
            id: 'user_new',
            name: 'Carla Ruiz',
            email: 'carla@casanebula.com',
            mustChangePassword: true,
          }),
          temporaryPassword: 'Tmp0123456789abc',
        });
      }),
    );
    const app = renderApp('/users');

    const form = await openCreate(app);
    await app.user.type(form.getByLabelText('Nombre'), 'Carla Ruiz');
    await app.user.type(form.getByLabelText('Email'), 'carla@casanebula.com');
    await chooseOption(app.user, form.getByLabelText('Empresa'), 'Casa Nébula');
    await app.user.click(form.getByRole('button', { name: 'Crear usuario' }));

    const secret = within(await screen.findByRole('dialog', { name: 'Contraseña temporal' }));
    expect(secret.getByText('Tmp0123456789abc')).toBeInTheDocument();
    expect(secret.getByText(/No se vuelve a mostrar/)).toBeInTheDocument();
    expect(body).toEqual({
      name: 'Carla Ruiz',
      email: 'carla@casanebula.com',
      role: 'TENANT_OWNER',
      tenantId: 'tenant_1',
    });

    await app.user.click(secret.getByRole('button', { name: 'Listo' }));
    await waitFor(() => expect(screen.queryByText('Tmp0123456789abc')).not.toBeInTheDocument());
    expect(await screen.findByText('Carla Ruiz')).toBeInTheDocument();
  });

  it('keeps the form open and explains a repeated email', async () => {
    usersAre();
    server.use(
      http.post('/portal/users', () =>
        HttpResponse.json(
          { code: 'EMAIL_TAKEN', message: 'Taken.', params: { email: 'ana@casanebula.com' } },
          { status: 409 },
        ),
      ),
    );
    const app = renderApp('/users');

    const form = await openCreate(app);
    await app.user.type(form.getByLabelText('Nombre'), 'Ana');
    await app.user.type(form.getByLabelText('Email'), 'ana@casanebula.com');
    await chooseOption(app.user, form.getByLabelText('Empresa'), 'Casa Nébula');
    await app.user.click(form.getByRole('button', { name: 'Crear usuario' }));

    expect(await form.findByRole('alert')).toHaveTextContent('Ya existe un usuario con el email ana@casanebula.com');
    expect(screen.getByRole('dialog', { name: 'Nuevo usuario' })).toBeInTheDocument();
  });

  it('a platform admin belongs to no company', async () => {
    usersAre();
    let body: unknown;
    server.use(
      http.post('/portal/users', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ user: { ...ME, id: 'user_admin2' }, temporaryPassword: 'Tmp0123456789abc' });
      }),
    );
    const app = renderApp('/users');

    const form = await openCreate(app);
    await app.user.type(form.getByLabelText('Nombre'), 'Otra Admin');
    await app.user.type(form.getByLabelText('Email'), 'otra@botportal.test');
    await chooseOption(app.user, form.getByLabelText('Rol'), 'Administrador');
    expect(form.queryByLabelText('Empresa')).not.toBeInTheDocument();
    await app.user.click(form.getByRole('button', { name: 'Crear usuario' }));

    await screen.findByRole('dialog', { name: 'Contraseña temporal' });
    expect(body).toMatchObject({ role: 'PLATFORM_ADMIN', tenantId: null });
  });

  it('asks for the company of an owner or agent before calling the API', async () => {
    usersAre();
    const app = renderApp('/users');

    const form = await openCreate(app);
    await app.user.type(form.getByLabelText('Nombre'), 'Carla');
    await app.user.type(form.getByLabelText('Email'), 'carla@casanebula.com');
    await app.user.click(form.getByRole('button', { name: 'Crear usuario' }));

    expect(await form.findByText('Elige la empresa')).toBeInTheDocument();
  });

  it('deactivates another user, but never offers it on your own row', async () => {
    usersAre();
    let body: unknown;
    server.use(
      http.patch('/portal/users/user_owner', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ user: { ...ANA, isActive: false } });
      }),
    );
    const app = renderApp('/users');

    expect((await row(ADMIN.name)).queryByRole('button', { name: /Desactivar/ })).not.toBeInTheDocument();
    await app.user.click((await row('Ana Torres')).getByRole('button', { name: 'Desactivar a Ana Torres' }));

    expect(await (await row('Ana Torres')).findByText('Inactivo')).toBeInTheDocument();
    expect(body).toEqual({ isActive: false });
  });

  it('resets a password after confirming, and shows the new temporary one', async () => {
    usersAre();
    server.use(
      http.post('/portal/users/user_owner/reset-password', () =>
        HttpResponse.json({ temporaryPassword: 'NewTmp987654321x' }),
      ),
    );
    const app = renderApp('/users');

    await app.user.click((await row('Ana Torres')).getByRole('button', { name: 'Resetear contraseña de Ana Torres' }));
    const confirm = within(screen.getByRole('dialog', { name: 'Resetear la contraseña de Ana Torres' }));
    await app.user.click(confirm.getByRole('button', { name: 'Resetear contraseña' }));

    const secret = within(await screen.findByRole('dialog', { name: 'Contraseña temporal' }));
    expect(secret.getByText('NewTmp987654321x')).toBeInTheDocument();
  });

  it('edits the name and role of a user', async () => {
    usersAre();
    let body: unknown;
    server.use(
      http.patch('/portal/users/user_owner', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ user: { ...ANA, role: 'TENANT_AGENT', name: 'Ana T.' } });
      }),
    );
    const app = renderApp('/users');

    await app.user.click((await row('Ana Torres')).getByRole('button', { name: 'Editar a Ana Torres' }));
    const form = within(screen.getByRole('dialog', { name: 'Editar usuario' }));
    expect(form.getByLabelText('Email')).toBeDisabled();
    await app.user.clear(form.getByLabelText('Nombre'));
    await app.user.type(form.getByLabelText('Nombre'), 'Ana T.');
    await chooseOption(app.user, form.getByLabelText('Rol'), 'Agente — ve mensajes y métricas');
    await app.user.click(form.getByRole('button', { name: 'Guardar' }));

    expect(await (await row('Ana T.')).findByText('Agente')).toBeInTheDocument();
    expect(body).toEqual({ name: 'Ana T.', role: 'TENANT_AGENT', tenantId: 'tenant_1' });
  });
});
