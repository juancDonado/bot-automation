import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { ADMIN, signedInAs, tenantsAre } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';
import { BASIC_PLAN, PRO_PLAN } from '@/test/subscription-mocks';

describe('plans', () => {
  beforeEach(() => {
    signedInAs(ADMIN);
    tenantsAre();
    server.use(http.get('/portal/plans', () => HttpResponse.json({ plans: [BASIC_PLAN, PRO_PLAN] })));
  });

  it('lists the plans with their monthly price', async () => {
    renderApp('/plans');

    const pro = within((await screen.findByRole('cell', { name: 'Pro' })).closest('tr') as HTMLElement);
    expect(pro.getByText(/49,90/)).toBeInTheDocument();
    expect(pro.getByText('Activo')).toBeInTheDocument();
  });

  it('creates a plan with the price as a decimal string', async () => {
    let body: unknown;
    server.use(
      http.post('/portal/plans', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...PRO_PLAN, id: 'plan_new', name: 'Premium', monthlyPrice: '99.00' });
      }),
    );
    const app = renderApp('/plans');

    await app.user.click(await screen.findByRole('button', { name: '+ Nuevo plan' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Nuevo plan' }));
    await app.user.type(dialog.getByLabelText('Nombre'), 'Premium');
    await app.user.type(dialog.getByLabelText('Precio mensual'), '99');
    await app.user.click(dialog.getByRole('button', { name: 'Crear plan' }));

    expect(await screen.findByRole('cell', { name: 'Premium' })).toBeInTheDocument();
    expect(body).toEqual({ name: 'Premium', monthlyPrice: '99', currency: 'USD', description: '', isActive: true });
  });

  it('keeps the form open and explains a repeated name', async () => {
    server.use(
      http.post('/portal/plans', () =>
        HttpResponse.json({ code: 'PLAN_NAME_TAKEN', message: 'Taken.', params: { name: 'Pro' } }, { status: 409 }),
      ),
    );
    const app = renderApp('/plans');

    await app.user.click(await screen.findByRole('button', { name: '+ Nuevo plan' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Nuevo plan' }));
    await app.user.type(dialog.getByLabelText('Nombre'), 'Pro');
    await app.user.type(dialog.getByLabelText('Precio mensual'), '10');
    await app.user.click(dialog.getByRole('button', { name: 'Crear plan' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent('Ya existe un plan llamado "Pro"');
  });

  it('edits a plan', async () => {
    let body: unknown;
    server.use(
      http.patch('/portal/plans/plan_pro', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...PRO_PLAN, monthlyPrice: '59.90' });
      }),
    );
    const app = renderApp('/plans');

    const row = within((await screen.findByRole('cell', { name: 'Pro' })).closest('tr') as HTMLElement);
    await app.user.click(row.getByRole('button', { name: 'Editar Pro' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Editar plan' }));
    await app.user.clear(dialog.getByLabelText('Precio mensual'));
    await app.user.type(dialog.getByLabelText('Precio mensual'), '59.90');
    await app.user.click(dialog.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText(/59,90/)).toBeInTheDocument();
    expect(body).toMatchObject({ name: 'Pro', monthlyPrice: '59.90' });
  });
});
