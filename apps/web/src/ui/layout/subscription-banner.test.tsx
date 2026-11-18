import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { AGENT, OWNER, signedInAs } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';
import { summary } from '@/test/subscription-mocks';

function companySubscriptionIs(subscription: object | null) {
  server.use(
    http.get('/portal/tenants/tenant_1', () =>
      HttpResponse.json({ id: 'tenant_1', name: 'Casa Nébula', isActive: true, channels: [], subscription }),
    ),
    http.get('/portal/tenants/tenant_1/conversations', () =>
      HttpResponse.json({ conversations: [], nextCursor: null }),
    ),
  );
}

describe('subscription banner', () => {
  it('warns the owner, on every screen, that the subscription is about to expire', async () => {
    signedInAs(OWNER);
    companySubscriptionIs(summary('EXPIRING'));
    renderApp('/t/tenant_1/conversations');

    const banner = await screen.findByRole('status', { name: 'Aviso de suscripción' });
    expect(banner).toHaveTextContent('Tu suscripción vence el 31/12/2026');
  });

  it('tells the owner in red when the service will be suspended', async () => {
    signedInAs(OWNER);
    companySubscriptionIs(summary('GRACE', '2026-11-10T00:00:00.000Z', '2026-11-20T00:00:00.000Z'));
    renderApp('/t/tenant_1/conversations');

    const banner = await screen.findByRole('alert', { name: 'Aviso de suscripción' });
    expect(banner).toHaveTextContent('Tu servicio se suspenderá el 20/11/2026');
  });

  it('shows nothing while the subscription is up to date', async () => {
    signedInAs(OWNER);
    companySubscriptionIs(summary('ACTIVE'));
    renderApp('/t/tenant_1/conversations');

    await screen.findByText('No hay conversaciones que coincidan');
    expect(screen.queryByLabelText('Aviso de suscripción')).not.toBeInTheDocument();
  });

  it('never shows to an agent', async () => {
    signedInAs(AGENT);
    companySubscriptionIs(summary('GRACE'));
    renderApp('/t/tenant_1/conversations');

    await screen.findByText('No hay conversaciones que coincidan');
    expect(screen.queryByLabelText('Aviso de suscripción')).not.toBeInTheDocument();
  });
});
