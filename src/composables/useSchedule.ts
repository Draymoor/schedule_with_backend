import { useQuery } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'
import { storeToRefs } from 'pinia'

import { useSessionStore } from '../stores/session.ts'
import { useConnectionStore } from '../stores/connection.ts'
import { readCachedSchedule, saveCachedSchedule } from '../lib/schedule-cache.ts'

import type { ScheduleResponse } from '../types/schedule.ts'

export function useSchedule (date: Ref<string>) {
  const { user, ready } = storeToRefs(useSessionStore())

  const connection = useConnectionStore()
  const { offline } = storeToRefs(connection)
  const { markOffline } = connection

  const query = useQuery({
    queryKey: ['schedule', () => user.value?.id ?? null, date, offline],
    enabled: ready,
    queryFn: async ({ signal }) => {
      const selectedDate = date.value
      if (offline.value) {
        const cached = await readCachedSchedule(selectedDate)
        signal.throwIfAborted()
        return cached ? { rooms: cached.rooms, events: cached.events, bookings: [], savedAt: cached.savedAt } : null
      }

      const query = new URLSearchParams({ date: selectedDate })
      const response = await fetch(`/api/schedule?${query}`, { signal }).catch(error => {
        if (!signal.aborted) markOffline()
        throw error
      })
      if (!response.ok) throw new Error('Не удалось загрузить расписание')

      const schedule: ScheduleResponse = await response.json()
      signal.throwIfAborted()
      const savedAt = await saveCachedSchedule(selectedDate, schedule)
      signal.throwIfAborted()
      return { ...schedule, savedAt }
    },
    retry: false,
    networkMode: 'always',
  })

  return {
    schedule: computed(() => offline.value && query.data.value
      ? { ...query.data.value, bookings: [] }
      : query.data.value),
    offline,
    savedAt: computed(() => query.data.value?.savedAt ?? null),
    notCached: computed(() => offline.value && query.isSuccess.value && query.data.value === null),
    loading: query.isPending,
    error: query.error,
    refresh: query.refetch,
  }
}
