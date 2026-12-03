import { computed, type Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { useSessionStore } from '../stores/session.ts'
import { ApiError, requestJson } from '../api.ts'

import type { ScheduleBooking } from '../types/schedule.ts'

function getMyBookings (weekStart: string, signal: AbortSignal) {
  const params = new URLSearchParams({ weekStart })
  return requestJson<ScheduleBooking[]>(`/me/bookings?${params}`, { signal })
}

export function useMyBookings (week: Ref<string>, date: Ref<string>, active: Ref<boolean>) {
  const session = useSessionStore()
  const userId = computed(() => session.user?.id ?? null)
  const enabled = computed(() => active.value && userId.value !== null && !session.pending)

  const query = useQuery({
    queryKey: ['bookings', week, userId] as const,
    enabled,
    queryFn: async ({ queryKey: [, weekStart], signal }) => {
      try {
        return await getMyBookings(weekStart, signal)
      } catch (error) {
        signal.throwIfAborted()
        if (error instanceof ApiError && error.status === 401) await session.refresh()
        throw error
      }
    },
    retry: false,
    networkMode: 'always',
  })

  const bookings = computed(() => {
    if (!enabled.value || query.isError.value) return []
    return query.data.value?.filter(booking => booking.date === date.value) ?? []
  })

  return {
    bookings,
    loading: computed(() => enabled.value && query.isPending.value),
    error: computed(() => enabled.value ? query.error.value : null),
    refresh: query.refetch,
  }
}
