import { computed, type Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { ApiError, requestJson } from '../api.ts'
import { useSessionStore } from '../stores/session.ts'

import type { OrganizerBooking } from '../types/schedule.ts'

export function useOrganizerBookings (weekStart: Ref<string>) {
  const session = useSessionStore()

  const query = useQuery({
    queryKey: ['organizer', 'bookings', weekStart] as const,
    queryFn: async ({ queryKey: [, , week], signal }) => {
      const params = new URLSearchParams({ weekStart: week })
      try {
        return await requestJson<OrganizerBooking[]>(`/organizer/bookings?${params}`, { signal })
      } catch (error) {
        signal.throwIfAborted()
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) await session.refresh()
        throw error
      }
    },
    retry: false,
    networkMode: 'always',
  })

  const bookings = computed(() => query.isError.value ? [] : query.data.value ?? [])

  return { bookings, loading: query.isPending, error: query.error, refresh: query.refetch }
}
