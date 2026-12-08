import { QueryClient } from '@tanstack/react-query'
import { problemOf } from '@/api/client'

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // Retry transient failures only; 4xx responses are final.
        retry: (failureCount, error) => {
          const status = problemOf(error)?.status ?? 0
          return (status === 0 || status >= 500) && failureCount < 2
        },
      },
      mutations: { retry: false },
    },
  })
}

/** Query-key roots for data that belongs to the signed-in user (dropped on logout). */
export const USER_SCOPED_KEYS = ['cart', 'me', 'orders', 'addresses', 'wishlist', 'notifications', 'admin'] as const
