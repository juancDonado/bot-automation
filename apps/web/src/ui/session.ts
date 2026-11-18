import { queryOptions } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import type { Services } from '@/application/services';
import type { SessionUser } from '@/domain/user';

export const SESSION_KEY = ['session'] as const;

/** Who is signed in (null = nobody). Route guards read it before every navigation. */
export function sessionQuery(services: Services) {
  return queryOptions({ queryKey: SESSION_KEY, queryFn: () => services.auth.me(), staleTime: 60_000 });
}

/** The signed-in user, inside the routes that require a session. */
export function useSession(): SessionUser {
  const { user } = useRouteContext({ strict: false });
  if (!user) throw new Error('useSession must be used in a route that requires a session.');
  return user;
}

/**
 * Where to go after signing in: only a path inside the portal. Anything else
 * (another site, `//host`, the login itself) is ignored.
 */
export function safeRedirect(target: string | undefined): string | null {
  if (!target || !target.startsWith('/') || target.startsWith('//') || target.startsWith('/login')) return null;
  return target;
}
