import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { ApiError, requestJson } from '../api.ts'
import { useSessionStore } from '../stores/session.ts'

export function useOrganizerBookingCount () {
  const session = useSessionStore()

  const query = useQuery({
    queryKey: ['organizer', 'bookings', 'count'],
    queryFn: async ({ signal }) => {
      try {
        return await requestJson<{ count: number }>('/organizer/bookings/count', { signal })
      } catch (error) {
        signal.throwIfAborted()
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) await session.refresh()
        throw error
      }
    },
    retry: false,
    networkMode: 'always',
  })
  const count = computed(() => query.isError.value ? undefined : query.data.value?.count)

  return { count, failed: query.isError, refresh: query.refetch }
}
