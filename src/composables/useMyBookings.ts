import { computed, type Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { useSessionStore } from '../stores/session.ts'

import type { ScheduleBooking } from '../types/schedule.ts'

export function useMyBookings (week: Ref<string>, date: Ref<string>) {
  const session = useSessionStore()
  const userId = computed(() => session.user?.id ?? null)
  const enabled = computed(() => userId.value !== null && !session.pending)

  const query = useQuery({
    queryKey: ['bookings', week, userId] as const,
    enabled,
    queryFn: async ({ queryKey: [, weekStart], signal }): Promise<ScheduleBooking[]> => {
      const params = new URLSearchParams({ weekStart })
      const response = await fetch(`/api/me/bookings?${params}`, { signal })
      signal.throwIfAborted()
      if (response.status === 401) await session.refresh()
      if (!response.ok) throw new Error('Не удалось загрузить личные бронирования')
      return response.json()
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
    error: computed(() => enabled.value ? query.error.value : null),
    refresh: query.refetch,
  }
}
