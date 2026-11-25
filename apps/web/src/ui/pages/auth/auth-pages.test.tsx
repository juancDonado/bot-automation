import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { OWNER, signedInAs } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';

async function fillLogin(app: ReturnType<typeof renderApp>, email = 'ana@casanebula.com', password = 'secret-pass') {
  await app.user.type(await screen.findByLabelText('Email'), email);
  await app.user.type(screen.getByLabelText('Contraseña'), password);
  await app.user.click(screen.getByRole('button', { name: 'Ingresar' }));
}

describe('login', () => {
  beforeEach(() => signedInAs(null));

  it('signs in and goes to the home of the user', async () => {
    let body: unknown;
    server.use(
      http.post('/portal/auth/login', async ({ request }) => {
        body = await request.json();
        signedInAs(OWNER);
        return HttpResponse.json({ user: OWNER });
      }),
    );
    const app = renderApp('/login');

    await fillLogin(app);

    await waitFor(() => expect(app.href()).toBe('/t/tenant_1/dashboard'));
    expect(body).toEqual({ email: 'ana@casanebula.com', password: 'secret-pass' });
  });

  it('goes back to the page the user was trying to open', async () => {
    server.use(
      http.post('/portal/auth/login', () => {
        signedInAs(OWNER);
        return HttpResponse.json({ user: OWNER });
      }),
    );
    const app = renderApp('/login?redirect=%2Ft%2Ftenant_1%2Fconversations');

    await fillLogin(app);

    await waitFor(() => expect(app.href()).toBe('/t/tenant_1/conversations'));
  });

  it('ignores a redirect to another site', async () => {
    server.use(
      http.post('/portal/auth/login', () => {
        signedInAs(OWNER);
        return HttpResponse.json({ user: OWNER });
      }),
    );
    const app = renderApp('/login?redirect=%2F%2Fevil.example.com');

    await fillLogin(app);

    await waitFor(() => expect(app.href()).toBe('/t/tenant_1/dashboard'));
  });

  it('says the credentials are wrong on 401', async () => {
    server.use(
      http.post('/portal/auth/login', () =>
        HttpResponse.json({ message: 'Invalid email or password.' }, { status: 401 }),
      ),
    );
    const app = renderApp('/login');

    await fillLogin(app);

    expect(await screen.findByRole('alert')).toHaveTextContent('Email o contraseña incorrectos');
    expect(app.href()).toBe('/login');
  });

  it('asks to wait when there were too many attempts', async () => {
    server.use(http.post('/portal/auth/login', () => HttpResponse.json({ message: 'Too many' }, { status: 429 })));
    const app = renderApp('/login');

    await fillLogin(app);

    expect(await screen.findByRole('alert')).toHaveTextContent('Demasiados intentos, espera unos minutos');
  });

  it('does not call the API with an empty form', async () => {
    const app = renderApp('/login');

    await app.user.click(await screen.findByRole('button', { name: 'Ingresar' }));

    expect(await screen.findByText('Ingresa tu email')).toBeInTheDocument();
  });
});

describe('change password', () => {
  const TEMPORARY = { ...OWNER, mustChangePassword: true };

  async function fill(app: ReturnType<typeof renderApp>, current: string, next: string, repeat = next) {
    await app.user.type(await screen.findByLabelText('Contraseña actual'), current);
    await app.user.type(screen.getByLabelText('Contraseña nueva'), next);
    await app.user.type(screen.getByLabelText('Repite la contraseña nueva'), repeat);
    await app.user.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
  }

  it('changes the password and enters the portal', async () => {
    signedInAs(TEMPORARY);
    let body: unknown;
    server.use(
      http.post('/portal/auth/change-password', async ({ request }) => {
        body = await request.json();
        signedInAs(OWNER);
        return HttpResponse.json({ user: OWNER });
      }),
    );
    const app = renderApp('/change-password');

    await fill(app, 'Tmp0123456789abc', 'una-clave-bien-larga');

    await waitFor(() => expect(app.href()).toBe('/t/tenant_1/dashboard'));
    expect(body).toEqual({ currentPassword: 'Tmp0123456789abc', newPassword: 'una-clave-bien-larga' });
  });

  it('requires at least 12 characters and both passwords to match, before calling the API', async () => {
    signedInAs(TEMPORARY);
    const app = renderApp('/change-password');

    await fill(app, 'Tmp0123456789abc', 'corta', 'distinta');

    expect(await screen.findByText('Usa al menos 12 caracteres')).toBeInTheDocument();
    expect(screen.getByText('Las contraseñas no coinciden')).toBeInTheDocument();
  });

  it('shows a wrong current password on its field and keeps the session', async () => {
    signedInAs(TEMPORARY);
    server.use(
      http.post('/portal/auth/change-password', () =>
        HttpResponse.json({ message: 'Invalid email or password.' }, { status: 401 }),
      ),
    );
    const app = renderApp('/change-password');

    await fill(app, 'equivocada', 'una-clave-bien-larga');

    expect(await screen.findByText('La contraseña actual no es correcta')).toBeInTheDocument();
    expect(app.href()).toBe('/change-password');
  });

  it('shows why the API rejected the new password', async () => {
    signedInAs(TEMPORARY);
    server.use(
      http.post('/portal/auth/change-password', () =>
        HttpResponse.json({ message: 'The new password must be different from the current one.' }, { status: 400 }),
      ),
    );
    const app = renderApp('/change-password');

    await fill(app, 'una-clave-bien-larga', 'una-clave-bien-larga');

    expect(await screen.findByText('The new password must be different from the current one.')).toBeInTheDocument();
  });
});
