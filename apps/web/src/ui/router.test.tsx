import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { ADMIN, AGENT, OWNER, signedInAs, tenantsAre, unauthorized } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';

describe('route guards', () => {
  it('sends a visitor without session to the login, remembering where they were going', async () => {
    signedInAs(null);

    const app = renderApp('/t/tenant_1/dashboard');

    await screen.findByRole('heading', { name: 'Ingresa a Bot Portal' });
    expect(app.href()).toBe('/login?redirect=%2Ft%2Ftenant_1%2Fdashboard');
  });

  it('forces a user with a temporary password to change it first', async () => {
    signedInAs({ ...OWNER, mustChangePassword: true });

    const app = renderApp('/t/tenant_1/dashboard');

    await screen.findByRole('heading', { name: 'Elige tu contraseña' });
    expect(app.href()).toBe('/change-password');
  });

  it('keeps an agent out of the channels screen', async () => {
    signedInAs(AGENT);

    const app = renderApp('/t/tenant_1/channels');

    await screen.findByRole('heading', { name: 'No tienes acceso a esta sección' });
    expect(app.href()).toBe('/forbidden');
  });

  it('brings an owner back to their own company', async () => {
    signedInAs(OWNER);

    const app = renderApp('/t/tenant_2/dashboard');

    await waitFor(() => expect(app.href()).toBe('/t/tenant_1/dashboard'));
  });

  it('sends the platform admin to the company list', async () => {
    signedInAs(ADMIN);
    tenantsAre();

    const app = renderApp('/');

    await waitFor(() => expect(app.href()).toBe('/companies'));
  });

  it('sends a signed-in user away from the login screen', async () => {
    signedInAs(OWNER);

    const app = renderApp('/login');

    await waitFor(() => expect(app.href()).toBe('/t/tenant_1/dashboard'));
  });
});

describe('a session that ends while using the portal', () => {
  it('goes to the login with an explanation and forgets everything it had loaded', async () => {
    // Signed in when the page loads; by the next request the session is gone.
    server.use(
      http.get('/portal/auth/me', () => HttpResponse.json({ user: ADMIN }), { once: true }),
      http.get('/portal/auth/me', unauthorized),
      http.get('/portal/tenants', unauthorized),
    );

    const app = renderApp('/companies');

    expect(await screen.findByText('Tu sesión terminó, ingresa de nuevo')).toBeInTheDocument();
    expect(app.href()).toBe('/login?expired=1');
    expect(app.queryClient.getQueryData(['session'])).toBeFalsy();
    expect(app.queryClient.getQueryData(['tenants'])).toBeUndefined();
  });
});
