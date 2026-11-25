import { http, HttpResponse } from 'msw';
import { z } from 'zod';
import { ApiError } from '@/application/errors';
import { server } from '@/test/msw-server';
import { createApiClient } from './api-client';

const thing = z.object({ id: z.string() });

async function failure(run: () => Promise<unknown>): Promise<ApiError> {
  try {
    await run();
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error('Expected the request to fail.');
}

describe('createApiClient', () => {
  const onUnauthorized = vi.fn();
  const client = createApiClient(onUnauthorized);

  beforeEach(() => onUnauthorized.mockClear());

  it('returns the validated body and sends the query, skipping undefined values', async () => {
    let search = '';
    server.use(
      http.get('/portal/things', ({ request }) => {
        search = new URL(request.url).search;
        return HttpResponse.json({ id: 't1' });
      }),
    );

    await expect(
      client.get('/portal/things', thing, { limit: 10, status: undefined, onlyLeads: true }),
    ).resolves.toEqual({ id: 't1' });
    expect(search).toBe('?limit=10&onlyLeads=true');
  });

  it('sends the body as JSON', async () => {
    let received: unknown;
    server.use(
      http.post('/portal/things', async ({ request }) => {
        received = await request.json();
        return HttpResponse.json({ id: 't1' });
      }),
    );

    await client.post('/portal/things', thing, { name: 'x' });

    expect(received).toEqual({ name: 'x' });
  });

  it('turns a 400 into coded field errors', async () => {
    server.use(
      http.post('/portal/things', () =>
        HttpResponse.json(
          {
            code: 'INVALID_INPUT',
            message: 'Invalid input.',
            errors: [
              { field: 'password', code: 'TOO_SHORT', params: { minimum: 12 }, message: 'Too short' },
              { field: 'email', message: 'Invalid email' },
            ],
          },
          { status: 400 },
        ),
      ),
    );

    const error = await failure(() => client.post('/portal/things', thing, {}));

    expect(error.status).toBe(400);
    expect(error.code).toBe('INVALID_INPUT');
    expect(error.fieldErrors).toEqual({
      password: { code: 'TOO_SHORT', params: { minimum: 12 } },
      email: { code: 'INVALID', params: {} },
    });
  });

  it('keeps the values the text of an error needs', async () => {
    server.use(
      http.post('/portal/things', () =>
        HttpResponse.json(
          { code: 'EMAIL_TAKEN', message: 'The email is already in use.', params: { email: 'ana@x.com' } },
          { status: 409 },
        ),
      ),
    );

    const error = await failure(() => client.post('/portal/things', thing, {}));

    expect(error.params).toEqual({ email: 'ana@x.com' });
  });

  it('keeps the error code and message of the API', async () => {
    server.use(
      http.get('/portal/things', () =>
        HttpResponse.json(
          { code: 'PASSWORD_CHANGE_REQUIRED', message: 'Change your temporary password first.' },
          { status: 403 },
        ),
      ),
    );

    const error = await failure(() => client.get('/portal/things', thing));

    expect(error.code).toBe('PASSWORD_CHANGE_REQUIRED');
    expect(error.message).toBe('Change your temporary password first.');
  });

  it('reports a lost session once, then fails', async () => {
    server.use(http.get('/portal/tenants', () => HttpResponse.json({ message: 'Unauthorized' }, { status: 401 })));

    const error = await failure(() => client.get('/portal/tenants', thing));

    expect(error.status).toBe(401);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it.each(['/portal/auth/login', '/portal/auth/me', '/portal/auth/change-password'])(
    'a 401 from %s is an answer, not a lost session',
    async (path) => {
      server.use(http.all(path, () => HttpResponse.json({ message: 'Invalid email or password.' }, { status: 401 })));

      await failure(() => client.post(path, thing, {}));

      expect(onUnauthorized).not.toHaveBeenCalled();
    },
  );

  it('rejects a response that does not match the contract', async () => {
    server.use(http.get('/portal/things', () => HttpResponse.json({ id: 42 })));

    const error = await failure(() => client.get('/portal/things', thing));

    expect(error.code).toBe('BAD_RESPONSE');
  });

  it('resolves a 204 without a body', async () => {
    server.use(http.delete('/portal/things/t1', () => new HttpResponse(null, { status: 204 })));

    await expect(client.send('DELETE', '/portal/things/t1')).resolves.toBeUndefined();
  });

  it('reports a network failure as an ApiError', async () => {
    server.use(http.get('/portal/things', () => HttpResponse.error()));

    const error = await failure(() => client.get('/portal/things', thing));

    expect(error.code).toBe('NETWORK');
  });
});
