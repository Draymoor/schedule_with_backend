import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { ApiError, requestJson } from '../api.ts'
import { useSessionStore } from '../stores/session.ts'

import type { MyBookingsResponse } from '../types/schedule.ts'

export function useBookingList () {
  const session = useSessionStore()
  const userId = computed(() => session.user?.id)

  const query = useQuery({
    queryKey: ['bookings', userId],
    enabled: computed(() => !!userId.value && !session.pending),

    queryFn: async ({ signal }) => {
      try {
        return await requestJson<MyBookingsResponse>('/me/bookings', { signal })
      } catch (error) {
        signal.throwIfAborted()
        if (error instanceof ApiError && error.status === 401) await session.refresh()
        throw error
      }
    },
    retry: false,
    networkMode: 'always',
  })

  return { data: query.data, loading: query.isPending, error: query.error, refresh: query.refetch }
}
