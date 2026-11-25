import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { ADMIN, signedInAs, TENANTS, tenantsAre } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';
import { ADMIN_VIEW, summary } from '@/test/subscription-mocks';

const COMPANIES = [
  { ...TENANTS[0], subscription: summary('EXPIRING') },
  { ...TENANTS[1], subscription: summary('EXPIRED', '2026-11-03T00:00:00.000Z') },
  {
    id: 'tenant_3',
    name: 'Ferretería Norte',
    isActive: false,
    channels: [],
    userCount: 0,
    conversationsLast30Days: 0,
    subscription: null,
  },
];

const rowNames = () =>
  within(screen.getByRole('table', { name: 'Empresas' }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0]?.textContent);

describe('companies', () => {
  beforeEach(() => signedInAs(ADMIN));

  it('lists the companies with channels, users, activity, expiry and state', async () => {
    tenantsAre(COMPANIES);
    renderApp('/companies');

    const casa = within((await screen.findByRole('link', { name: 'Casa Nébula' })).closest('tr') as HTMLElement);
    expect(casa.getByText('WhatsApp')).toBeInTheDocument();
    expect(casa.getByText('44')).toBeInTheDocument();
    expect(casa.getByText('Por vencer')).toBeInTheDocument();
    expect(casa.getByText('31/12/2026')).toBeInTheDocument();
    expect(casa.getByText('Activa')).toBeInTheDocument();

    const ferreteria = within(screen.getByRole('link', { name: 'Ferretería Norte' }).closest('tr') as HTMLElement);
    expect(ferreteria.getByText('Sin suscripción')).toBeInTheDocument();
    expect(ferreteria.getByText('Desactivada')).toBeInTheDocument();
  });

  it('filters by subscription state', async () => {
    tenantsAre(COMPANIES);
    const app = renderApp('/companies');
    await screen.findByRole('link', { name: 'Casa Nébula' });

    await app.user.click(screen.getByRole('button', { name: 'Vencidas' }));
    expect(rowNames()).toEqual(['Dental Sonrisa']);

    await app.user.click(screen.getByRole('button', { name: 'Por vencer' }));
    expect(rowNames()).toEqual(['Casa Nébula']);

    await app.user.click(screen.getByRole('button', { name: 'Todas' }));
    expect(rowNames()).toEqual(['Casa Nébula', 'Dental Sonrisa', 'Ferretería Norte']);
  });

  it('creates a company and opens it', async () => {
    tenantsAre(COMPANIES);
    let body: unknown;
    server.use(
      http.post('/portal/tenants', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...ADMIN_VIEW, id: 'tenant_new', name: 'Gym Pulso', channels: [] });
      }),
      http.get('/portal/tenants/tenant_new', () =>
        HttpResponse.json({ ...ADMIN_VIEW, id: 'tenant_new', name: 'Gym Pulso', channels: [] }),
      ),
      http.get('/portal/tenants/tenant_new/subscription/payments', () =>
        HttpResponse.json({ subscription: null, payments: [] }),
      ),
      http.get('/portal/plans', () => HttpResponse.json({ plans: [] })),
    );
    const app = renderApp('/companies');

    await app.user.click(await screen.findByRole('button', { name: '+ Nueva empresa' }));
    await app.user.type(screen.getByLabelText('Nombre'), 'Gym Pulso');
    await app.user.click(screen.getByRole('button', { name: 'Crear empresa' }));

    await waitFor(() => expect(app.href()).toBe('/companies/tenant_new'));
    expect(body).toEqual({ name: 'Gym Pulso' });
  });

  it('does not create a company without a name', async () => {
    tenantsAre(COMPANIES);
    const app = renderApp('/companies');

    await app.user.click(await screen.findByRole('button', { name: '+ Nueva empresa' }));
    await app.user.click(screen.getByRole('button', { name: 'Crear empresa' }));

    expect(await screen.findByText('Ingresa el nombre de la empresa')).toBeInTheDocument();
  });
});
