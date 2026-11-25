import { http, HttpResponse } from 'msw';
import { Role } from '@/domain/user';
import { server } from '@/test/msw-server';
import { createApiClient } from './api-client';
import { createAuthApi } from './auth.api';

const USER = {
  id: 'u1',
  email: 'ana@casanebula.com',
  name: 'Ana Torres',
  role: 'TENANT_OWNER',
  tenantId: 'tenant_1',
  mustChangePassword: false,
};

describe('auth API', () => {
  const auth = createAuthApi(createApiClient(() => undefined));

  it('me() is null when nobody is signed in', async () => {
    server.use(http.get('/portal/auth/me', () => HttpResponse.json({ message: 'Unauthorized' }, { status: 401 })));

    await expect(auth.me()).resolves.toBeNull();
  });

  it('me() returns the signed-in user', async () => {
    server.use(http.get('/portal/auth/me', () => HttpResponse.json({ user: USER })));

    await expect(auth.me()).resolves.toEqual({ ...USER, role: Role.TENANT_OWNER, locale: null, isAvailable: false });
  });

  it('login sends the credentials and returns the user', async () => {
    let body: unknown;
    server.use(
      http.post('/portal/auth/login', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ user: USER });
      }),
    );

    const user = await auth.login('ana@casanebula.com', 'secret-pass');

    expect(body).toEqual({ email: 'ana@casanebula.com', password: 'secret-pass' });
    expect(user.id).toBe('u1');
  });

  it('changePassword sends both passwords', async () => {
    let body: unknown;
    server.use(
      http.post('/portal/auth/change-password', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ user: USER });
      }),
    );

    await auth.changePassword('old-pass', 'a-brand-new-password');

    expect(body).toEqual({ currentPassword: 'old-pass', newPassword: 'a-brand-new-password' });
  });

  it('reads the language the user chose and ignores one this build does not know', async () => {
    server.use(http.get('/portal/auth/me', () => HttpResponse.json({ user: { ...USER, locale: 'en' } })));
    expect((await auth.me())?.locale).toBe('en');

    server.use(http.get('/portal/auth/me', () => HttpResponse.json({ user: { ...USER, locale: 'fr' } })));
    expect((await auth.me())?.locale).toBeNull();
  });

  it('setLanguage saves the language on the user', async () => {
    let body: unknown;
    server.use(
      http.patch('/portal/auth/me', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ user: { ...USER, locale: 'en' } });
      }),
    );

    const user = await auth.setLanguage('en');

    expect(body).toEqual({ locale: 'en' });
    expect(user.locale).toBe('en');
  });

  it('logout resolves on 204', async () => {
    server.use(http.post('/portal/auth/logout', () => new HttpResponse(null, { status: 204 })));

    await expect(auth.logout()).resolves.toBeUndefined();
  });
});
