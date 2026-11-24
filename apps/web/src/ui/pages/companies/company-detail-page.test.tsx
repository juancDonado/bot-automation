import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { ADMIN, signedInAs, tenantsAre } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';
import { chooseOption } from '@/test/select-menu';
import { ADMIN_VIEW, BASIC_PLAN, PAYMENT, PRO_PLAN, subscriptionDetails } from '@/test/subscription-mocks';

const BASE = '/portal/tenants/tenant_1';

function companyIs(view: object = ADMIN_VIEW, details: object | null = null, payments: object[] = []) {
  server.use(
    http.get(BASE, () => HttpResponse.json(view)),
    http.get(`${BASE}/subscription/payments`, () => HttpResponse.json({ subscription: details, payments })),
    http.get('/portal/plans', () => HttpResponse.json({ plans: [PRO_PLAN, BASIC_PLAN] })),
  );
}

const section = async (name: string) => within(await screen.findByRole('region', { name }));

describe('company detail', () => {
  beforeEach(() => {
    signedInAs(ADMIN);
    tenantsAre();
  });

  afterEach(() => vi.useRealTimers());

  it('renames the company', async () => {
    companyIs();
    let body: unknown;
    server.use(
      http.patch(BASE, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...ADMIN_VIEW, name: 'Casa Nébula SRL' });
      }),
    );
    const app = renderApp('/companies/tenant_1');
    const data = await section('Datos de la empresa');

    await app.user.clear(data.getByLabelText('Nombre'));
    await app.user.type(data.getByLabelText('Nombre'), 'Casa Nébula SRL');
    await app.user.click(data.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByRole('heading', { name: 'Casa Nébula SRL' })).toBeInTheDocument();
    expect(body).toEqual({ name: 'Casa Nébula SRL' });
  });

  it('only deactivates the company after typing its exact name', async () => {
    companyIs();
    const bodies: unknown[] = [];
    server.use(
      http.patch(BASE, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ ...ADMIN_VIEW, isActive: false });
      }),
    );
    const app = renderApp('/companies/tenant_1');

    await app.user.click(await screen.findByRole('button', { name: 'Desactivar empresa' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Desactivar Casa Nébula' }));
    expect(dialog.getByText(/El bot dejará de contestar a los clientes de Casa Nébula/)).toBeInTheDocument();
    await app.user.type(dialog.getByLabelText('Escribí "Casa Nébula" para confirmar'), 'casa nebula');
    expect(dialog.getByRole('button', { name: 'Desactivar' })).toBeDisabled();
    await app.user.clear(dialog.getByLabelText('Escribí "Casa Nébula" para confirmar'));
    await app.user.type(dialog.getByLabelText('Escribí "Casa Nébula" para confirmar'), 'Casa Nébula');
    await app.user.click(dialog.getByRole('button', { name: 'Desactivar' }));

    expect(await screen.findByText('Desactivada')).toBeInTheDocument();
    expect(bodies).toEqual([{ isActive: false }]);
    expect(screen.getByRole('button', { name: 'Reactivar empresa' })).toBeInTheDocument();
  });

  it('reactivates without the strong confirmation', async () => {
    companyIs({ ...ADMIN_VIEW, isActive: false });
    let body: unknown;
    server.use(
      http.patch(BASE, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(ADMIN_VIEW);
      }),
    );
    const app = renderApp('/companies/tenant_1');

    await app.user.click(await screen.findByRole('button', { name: 'Reactivar empresa' }));

    expect(await screen.findByRole('button', { name: 'Desactivar empresa' })).toBeInTheDocument();
    expect(body).toEqual({ isActive: true });
  });

  it('gives a company without subscription a plan and dates', async () => {
    companyIs();
    let body: unknown;
    server.use(
      http.put(`${BASE}/subscription`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(subscriptionDetails('2026-12-01T00:00:00.000Z'));
      }),
    );
    const app = renderApp('/companies/tenant_1');
    const subscription = await section('Suscripción');

    expect(subscription.getByText('Esta empresa no tiene suscripción: no vence nunca.')).toBeInTheDocument();
    await chooseOption(app.user, subscription.getByLabelText('Plan'), 'Pro');
    await app.user.clear(subscription.getByLabelText('Desde'));
    await app.user.type(subscription.getByLabelText('Desde'), '2026-11-01');
    await app.user.clear(subscription.getByLabelText('Vence'));
    await app.user.type(subscription.getByLabelText('Vence'), '2026-12-01');
    await app.user.click(subscription.getByRole('button', { name: 'Guardar suscripción' }));

    expect(await subscription.findByText('Al día')).toBeInTheDocument();
    expect(body).toEqual({
      planId: 'plan_pro',
      startsAt: '2026-11-01T00:00:00.000Z',
      expiresAt: '2026-12-01T00:00:00.000Z',
      notes: '',
    });
  });

  it('proposes paying from today when the subscription already expired', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-14T15:00:00Z'), toFake: ['Date'] });
    companyIs(ADMIN_VIEW, subscriptionDetails('2026-11-03T00:00:00.000Z', 'EXPIRED'));
    const app = renderApp('/companies/tenant_1');

    await app.user.click(await screen.findByRole('button', { name: 'Registrar pago' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Registrar pago' }));

    expect(dialog.getByLabelText('Período desde')).toHaveValue('2026-11-14');
    expect(dialog.getByLabelText('Período hasta')).toHaveValue('2026-12-14');
    expect(dialog.getByLabelText('Monto')).toHaveValue('49.90');
    expect(dialog.getByText('Registrar un pago no reactiva la empresa.')).toBeInTheDocument();
  });

  it('proposes continuing from the current expiry when it is still ahead', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-20T10:00:00Z'), toFake: ['Date'] });
    companyIs(ADMIN_VIEW, subscriptionDetails('2026-12-31T00:00:00.000Z', 'EXPIRING'));
    const app = renderApp('/companies/tenant_1');

    await app.user.click(await screen.findByRole('button', { name: 'Registrar pago' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Registrar pago' }));

    expect(dialog.getByLabelText('Período desde')).toHaveValue('2026-12-31');
    expect(dialog.getByLabelText('Período hasta')).toHaveValue('2027-01-31');
  });

  it('records a payment and shows it in the history with the new expiry', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-20T12:00:00Z'), toFake: ['Date'] });
    companyIs(ADMIN_VIEW, subscriptionDetails('2026-12-01T00:00:00.000Z'), [PAYMENT]);
    let body: unknown;
    const recorded = {
      ...PAYMENT,
      id: 'pay_2',
      paidAt: '2026-11-30T00:00:00.000Z',
      periodFrom: '2026-12-01T00:00:00.000Z',
      periodTo: '2027-01-01T00:00:00.000Z',
      note: '',
    };
    server.use(
      http.post(`${BASE}/subscription/payments`, async ({ request }) => {
        body = await request.json();
        server.use(
          http.get(`${BASE}/subscription/payments`, () =>
            HttpResponse.json({
              subscription: subscriptionDetails('2027-01-01T00:00:00.000Z'),
              payments: [recorded, PAYMENT],
            }),
          ),
        );
        return HttpResponse.json({ ...subscriptionDetails('2027-01-01T00:00:00.000Z'), payment: recorded });
      }),
    );
    const app = renderApp('/companies/tenant_1');

    await app.user.click(await screen.findByRole('button', { name: 'Registrar pago' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Registrar pago' }));
    await app.user.clear(dialog.getByLabelText('Pagado el'));
    await app.user.type(dialog.getByLabelText('Pagado el'), '2026-11-30');
    await app.user.click(dialog.getByRole('button', { name: 'Registrar pago' }));

    const history = within(await screen.findByRole('table', { name: 'Historial de pagos' }));
    await waitFor(() => expect(history.getAllByRole('row')).toHaveLength(3));
    expect(body).toEqual({
      amount: '49.90',
      currency: 'USD',
      paidAt: '2026-11-30T00:00:00.000Z',
      periodFrom: '2026-12-01T00:00:00.000Z',
      periodTo: '2027-01-01T00:00:00.000Z',
      note: '',
    });
    expect((await section('Suscripción')).getByText('01/01/2027')).toBeInTheDocument();
  });

  it('does not record a payment with an amount that is not money', async () => {
    companyIs(ADMIN_VIEW, subscriptionDetails('2026-12-01T00:00:00.000Z'));
    const app = renderApp('/companies/tenant_1');

    await app.user.click(await screen.findByRole('button', { name: 'Registrar pago' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Registrar pago' }));
    await app.user.clear(dialog.getByLabelText('Monto'));
    await app.user.type(dialog.getByLabelText('Monto'), '49,999');
    await app.user.click(dialog.getByRole('button', { name: 'Registrar pago' }));

    expect(await dialog.findByText('Ingresá un monto como 49.90')).toBeInTheDocument();
  });

  it('says so when the company does not exist', async () => {
    server.use(
      http.get('/portal/tenants/nope', () =>
        HttpResponse.json({ message: 'Tenant "nope" was not found.' }, { status: 404 }),
      ),
    );
    renderApp('/companies/nope');

    expect(await screen.findByText('No encontramos esa empresa')).toBeInTheDocument();
  });
});
