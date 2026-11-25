import { z, type ZodType, type ZodTypeDef } from 'zod';
import { ApiError } from '@/application/errors';

type Schema<T> = ZodType<T, ZodTypeDef, unknown>;
type Query = Readonly<Record<string, string | number | boolean | undefined>>;
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiClient {
  get<T>(path: string, schema: Schema<T>, query?: Query): Promise<T>;
  post<T>(path: string, schema: Schema<T>, body?: unknown): Promise<T>;
  put<T>(path: string, schema: Schema<T>, body?: unknown): Promise<T>;
  patch<T>(path: string, schema: Schema<T>, body?: unknown): Promise<T>;
  /** For endpoints that answer without a body (204). */
  send(method: Method, path: string, body?: unknown): Promise<void>;
}

/** A 401 from these is an answer to the request itself, not a session that ended. */
const SESSION_ENDPOINTS = ['/portal/auth/login', '/portal/auth/me', '/portal/auth/change-password'];

const paramsSchema = z.record(z.union([z.string(), z.number()]));

const errorBodySchema = z.object({
  message: z.string().optional(),
  code: z.string().optional(),
  params: paramsSchema.optional(),
  errors: z
    .array(z.object({ field: z.string(), code: z.string().optional(), params: paramsSchema.optional() }))
    .optional(),
});

function withQuery(path: string, query?: Query): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) params.set(key, String(value));
  }
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}

async function toApiError(response: Response): Promise<ApiError> {
  const parsed = errorBodySchema.safeParse(await response.json().catch(() => null));
  const body = parsed.success ? parsed.data : {};
  const fieldErrors = Object.fromEntries(
    (body.errors ?? []).map((error) => [error.field, { code: error.code ?? 'INVALID', params: error.params ?? {} }]),
  );
  return new ApiError(
    response.status,
    body.message ?? `HTTP ${response.status}`,
    body.code ?? null,
    fieldErrors,
    body.params ?? {},
  );
}

/**
 * Talks to the portal API on the same origin (Caddy in production, the Vite
 * proxy in development), so the httpOnly session cookie travels by itself.
 * `onUnauthorized` runs when a request finds the session gone.
 */
export function createApiClient(onUnauthorized: () => void): ApiClient {
  async function request(method: Method, path: string, body?: unknown): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(path, {
        method,
        credentials: 'same-origin',
        headers:
          body === undefined
            ? { Accept: 'application/json' }
            : { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, 'No se pudo conectar con el servidor.', 'NETWORK');
    }
    if (response.ok) return response;
    if (response.status === 401 && !SESSION_ENDPOINTS.some((endpoint) => path.startsWith(endpoint))) {
      onUnauthorized();
    }
    throw await toApiError(response);
  }

  async function json<T>(method: Method, path: string, schema: Schema<T>, body?: unknown): Promise<T> {
    const response = await request(method, path, body);
    const parsed = schema.safeParse(await response.json().catch(() => undefined));
    if (!parsed.success) {
      throw new ApiError(0, `La respuesta de ${path} no tiene el formato esperado.`, 'BAD_RESPONSE');
    }
    return parsed.data;
  }

  return {
    get: (path, schema, query) => json('GET', withQuery(path, query), schema),
    post: (path, schema, body) => json('POST', path, schema, body),
    put: (path, schema, body) => json('PUT', path, schema, body),
    patch: (path, schema, body) => json('PATCH', path, schema, body),
    send: async (method, path, body) => {
      await request(method, path, body);
    },
  };
}
