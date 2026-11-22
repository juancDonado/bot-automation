import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { ADMIN, AGENT, OWNER, signedInAs, tenantsAre } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';

/** Texts of the links of the main menu, in order. */
async function menuLinks(): Promise<(string | null)[]> {
  const nav = await screen.findByRole('navigation', { name: 'Menú principal' });
  return within(nav)
    .getAllByRole('link')
    .map((link) => link.textContent);
}

describe('sidebar', () => {
  it('shows an agent only messages and metrics', async () => {
    signedInAs(AGENT);
    renderApp('/t/tenant_1/dashboard');

    expect(await menuLinks()).toEqual(['Dashboard', 'Conversaciones']);
    expect(screen.queryByLabelText('Empresa')).not.toBeInTheDocument();
  });

  it('shows an owner the channels too', async () => {
    signedInAs(OWNER);
    renderApp('/t/tenant_1/dashboard');

    expect(await menuLinks()).toEqual(['Dashboard', 'Conversaciones', 'Canales']);
  });

  it('shows the platform admin everything, with the company switcher', async () => {
    signedInAs(ADMIN);
    tenantsAre();
    renderApp('/t/tenant_1/dashboard');

    expect(await menuLinks()).toEqual([
      'Dashboard',
      'Conversaciones',
      'Canales',
      'Configuración del bot',
      'Empresas',
      'Usuarios',
      'Planes',
    ]);
    await waitFor(() => expect(screen.getByLabelText('Empresa')).toHaveValue('tenant_1'));
  });

  it('hides the company sections from the admin until a company is chosen', async () => {
    signedInAs(ADMIN);
    tenantsAre();
    renderApp('/companies');

    expect(await menuLinks()).toEqual(['Empresas', 'Usuarios', 'Planes']);
  });

  it('switching company keeps the admin in the same section', async () => {
    signedInAs(ADMIN);
    tenantsAre();
    const app = renderApp('/t/tenant_1/conversations');

    // The companies load after the layout appears.
    await screen.findByRole('option', { name: 'Dental Sonrisa' });
    await app.user.selectOptions(screen.getByLabelText('Empresa'), 'Dental Sonrisa');

    await waitFor(() => expect(app.href()).toBe('/t/tenant_2/conversations'));
  });

  it('shows who is signed in and signs out', async () => {
    signedInAs(OWNER);
    let loggedOut = false;
    server.use(
      http.post('/portal/auth/logout', () => {
        loggedOut = true;
        signedInAs(null);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const app = renderApp('/t/tenant_1/dashboard');

    expect(await screen.findByText('Ana Torres')).toBeInTheDocument();
    expect(screen.getByText('Dueño')).toBeInTheDocument();
    await app.user.click(screen.getByRole('button', { name: 'Cerrar sesión' }));

    await waitFor(() => expect(app.href()).toBe('/login'));
    expect(loggedOut).toBe(true);
    expect(app.queryClient.getQueryData(['session'])).toBeFalsy();
  });
});

describe('sidebar sections', () => {
  it('titles the company and platform sections for the admin', async () => {
    signedInAs(ADMIN);
    tenantsAre();
    renderApp('/t/tenant_1/dashboard');

    await menuLinks();
    expect(screen.getByText('Principal')).toBeVisible();
    expect(screen.getByText('Plataforma')).toBeVisible();
  });

  it('shows an agent no platform section title', async () => {
    signedInAs(AGENT);
    renderApp('/t/tenant_1/dashboard');

    await menuLinks();
    expect(screen.getByText('Principal')).toBeVisible();
    expect(screen.queryByText('Plataforma')).toBeNull();
  });

  it('shows the admin no company section title until a company is chosen', async () => {
    signedInAs(ADMIN);
    tenantsAre();
    renderApp('/companies');

    await menuLinks();
    expect(screen.queryByText('Principal')).toBeNull();
    expect(screen.getByText('Plataforma')).toBeVisible();
  });
});
