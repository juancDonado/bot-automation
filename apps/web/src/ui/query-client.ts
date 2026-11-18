import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/application/errors';

/** Retries only failures that can go away by themselves (the network), never an answer of the API. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (failures, error) => error instanceof ApiError && error.code === 'NETWORK' && failures < 2,
      },
      mutations: { retry: false },
    },
  });
}
