import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { RouterProvider, type RouterHistory } from '@tanstack/react-router';
import type { Services } from '@/application/services';
import './i18n/i18n';
import { createQueryClient } from './query-client';
import { createAppRouter, type AppRouter } from './router';
import { ServicesProvider } from './services-provider';

interface AppOptions {
  /** Builds the services; receives what to do when a request finds the session gone. */
  createServices: (onUnauthorized: () => void) => Services;
  /** Defaults to the browser history; tests pass a memory history. */
  history?: RouterHistory;
}

/**
 * A request found the session gone (expired, user or company deactivated,
 * password reset): forget everything loaded and ask to sign in again.
 */
function sessionLost(queryClient: QueryClient, router: AppRouter): void {
  if (router.state.location.pathname === '/login') return;
  queryClient.clear();
  void router.navigate({ to: '/login', search: { expired: 1 } });
}

/** Wires the app: query cache, services and router. */
export function createApp({ createServices, history }: AppOptions) {
  const queryClient = createQueryClient();
  const services = createServices(() => sessionLost(queryClient, router));
  const router: AppRouter = createAppRouter({ queryClient, services }, history);
  const element = (
    <QueryClientProvider client={queryClient}>
      <ServicesProvider services={services}>
        <RouterProvider router={router} />
      </ServicesProvider>
    </QueryClientProvider>
  );
  return { queryClient, services, router, element };
}
