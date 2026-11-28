import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { ADMIN, AGENT, OWNER, signedInAs, tenantsAre } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';
import { chooseOption } from '@/test/select-menu';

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

    expect(await menuLinks()).toEqual(['Dashboard', 'Conversaciones', 'Embudo', 'Etiquetas']);
    expect(screen.queryByLabelText('Empresa')).not.toBeInTheDocument();
  });

  it('groups the pipeline and the tags under CRM, and the setup under Configuración', async () => {
    signedInAs(ADMIN);
    tenantsAre();
    renderApp('/t/tenant_1/dashboard');

    const links = (name: string) =>
      within(screen.getByRole('group', { name }))
        .getAllByRole('link')
        .map((link) => link.textContent);
    await screen.findByRole('group', { name: 'CRM' });
    expect(links('Principal')).toEqual(['Dashboard', 'Conversaciones']);
    expect(links('CRM')).toEqual(['Embudo', 'Etiquetas']);
    expect(links('Configuración')).toEqual(['Canales', 'Atención', 'Configuración del bot']);
  });

  it('shows an owner the channels too', async () => {
    signedInAs(OWNER);
    renderApp('/t/tenant_1/dashboard');

    expect(await menuLinks()).toEqual(['Dashboard', 'Conversaciones', 'Embudo', 'Etiquetas', 'Canales', 'Atención']);
  });

  it('shows the platform admin everything, with the company switcher', async () => {
    signedInAs(ADMIN);
    tenantsAre();
    renderApp('/t/tenant_1/dashboard');

    expect(await menuLinks()).toEqual([
      'Dashboard',
      'Conversaciones',
      'Embudo',
      'Etiquetas',
      'Canales',
      'Atención',
      'Configuración del bot',
      'Empresas',
      'Usuarios',
      'Planes',
    ]);
    await waitFor(() => expect(screen.getByLabelText('Empresa')).toHaveTextContent('Casa Nébula'));
  });

  it('folds and unfolds a section of the menu, remembering it', async () => {
    signedInAs(OWNER);
    const app = renderApp('/t/tenant_1/dashboard');

    const crm = await screen.findByRole('button', { name: 'CRM' });
    expect(crm).toHaveAttribute('aria-expanded', 'true');
    await app.user.click(crm);

    expect(crm).toHaveAttribute('aria-expanded', 'false');
    expect(await menuLinks()).toEqual(['Dashboard', 'Conversaciones', 'Canales', 'Atención']);
    expect(localStorage.getItem('sidebar.collapsed')).toBe('["sectionCrm"]');

    await app.user.click(crm);
    expect(await menuLinks()).toEqual(['Dashboard', 'Conversaciones', 'Embudo', 'Etiquetas', 'Canales', 'Atención']);
  });

  it('starts with the sections folded as they were left', async () => {
    localStorage.setItem('sidebar.collapsed', '["sectionSettings"]');
    signedInAs(OWNER);
    renderApp('/t/tenant_1/dashboard');

    expect(await screen.findByRole('button', { name: 'Configuración' })).toHaveAttribute('aria-expanded', 'false');
    expect(await menuLinks()).toEqual(['Dashboard', 'Conversaciones', 'Embudo', 'Etiquetas']);
  });

  it('always shows open the section of the page being seen', async () => {
    localStorage.setItem('sidebar.collapsed', '["sectionCrm"]');
    signedInAs(OWNER);
    renderApp('/t/tenant_1/tags');

    expect(await screen.findByRole('button', { name: 'CRM' })).toHaveAttribute('aria-expanded', 'true');
    expect(await menuLinks()).toContain('Etiquetas');
  });

  it('keeps the main section always open', async () => {
    signedInAs(OWNER);
    renderApp('/t/tenant_1/dashboard');

    await screen.findByRole('button', { name: 'CRM' });
    expect(screen.queryByRole('button', { name: 'Principal' })).not.toBeInTheDocument();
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
    await chooseOption(app.user, await screen.findByLabelText('Empresa'), 'Dental Sonrisa');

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

describe('portal language', () => {
  it('lets an agent say they are on shift, saved on their user', async () => {
    signedInAs(AGENT);
    let sent: unknown = null;
    server.use(
      http.patch('/portal/auth/me', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ user: { ...AGENT, isAvailable: true } });
      }),
    );
    const app = renderApp('/t/tenant_1/dashboard');

    const available = await screen.findByRole('switch', { name: 'Disponible' });
    expect(available).toHaveAttribute('aria-checked', 'false');
    await app.user.click(available);

    await waitFor(() => expect(sent).toEqual({ isAvailable: true }));
    await waitFor(() =>
      expect(screen.getByRole('switch', { name: 'Disponible' })).toHaveAttribute('aria-checked', 'true'),
    );
  });

  it('does not offer the platform admin to be on shift', async () => {
    signedInAs(ADMIN);
    tenantsAre();
    renderApp('/t/tenant_1/dashboard');

    await screen.findByRole('navigation', { name: 'Menú principal' });
    expect(screen.queryByRole('switch', { name: 'Disponible' })).not.toBeInTheDocument();
  });

  it('switches the portal to English at once and saves it on the user', async () => {
    signedInAs(AGENT);
    let body: unknown;
    server.use(
      http.patch('/portal/auth/me', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ user: { ...AGENT, locale: 'en' } });
      }),
    );
    const app = renderApp('/t/tenant_1/dashboard');
    await menuLinks();

    await chooseOption(app.user, screen.getByRole('button', { name: 'Idioma' }), 'English');

    const nav = await screen.findByRole('navigation', { name: 'Main menu' });
    expect(within(nav).getByRole('link', { name: 'Conversations' })).toBeVisible();
    await waitFor(() => expect(body).toEqual({ locale: 'en' }));
    expect(document.documentElement.lang).toBe('en');
  });

  it('opens in the language the user saved, on any device', async () => {
    signedInAs({ ...AGENT, locale: 'en' });
    renderApp('/t/tenant_1/dashboard');

    expect(await screen.findByRole('navigation', { name: 'Main menu' })).toBeVisible();
  });
});
