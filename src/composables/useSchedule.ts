import { queryOptions, useQuery } from '@tanstack/vue-query'
import { computed, shallowRef, watch, type Ref } from 'vue'
import { storeToRefs } from 'pinia'

import { useSessionStore } from '../stores/session.ts'
import { useConnectionStore } from '../stores/connection.ts'
import { requestJson } from '../api.ts'
import { weekStart, withTimeMinutes } from '../lib/calendar.ts'
import { readCachedSchedule, saveCachedWeek } from '../lib/schedule-cache.ts'

import type { ScheduleResponse } from '../types/schedule.ts'

export function scheduleQueryOptions (weekStart: string, onNetworkError: () => void) {
  return queryOptions({
    queryKey: ['schedule', weekStart] as const,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ weekStart })
      const schedule = await requestJson<ScheduleResponse>(`/schedule?${params}`, { signal, onNetworkError })
      signal.throwIfAborted()

      await saveCachedWeek(weekStart, schedule)
      return schedule
    },
    retry: false,
    networkMode: 'always',
    refetchOnMount: false,
  })
}

export function useSchedule (date: Ref<string>) {
  const { sessionChecked, user } = storeToRefs(useSessionStore())

  const connection = useConnectionStore()
  const { offline } = storeToRefs(connection)
  const { markOffline } = connection

  const weeklyScheduleQuery = useQuery(() => ({
    ...scheduleQueryOptions(weekStart(date.value), markOffline),
    enabled: sessionChecked.value && !offline.value,
  }))

  const cachedDay = shallowRef<Awaited<ReturnType<typeof readCachedSchedule>>>()
  watch([offline, date], async ([disconnected, selectedDate], _, onCleanup) => {
    cachedDay.value = undefined
    if (!disconnected) return

    let active = true
    onCleanup(() => { active = false })

    const cached = await readCachedSchedule(selectedDate)
    if (active) cachedDay.value = cached
  }, { immediate: true })

  const schedule = computed(() => {
    const source = offline.value ? cachedDay.value : weeklyScheduleQuery.data.value
    if (!source) return source

    const events = source.events
      .filter(event => event.date === date.value)
      .map(event => ({
        ...withTimeMinutes(event),
        isMine: user.value !== null && event.ownerId === user.value.id,
      }))

    return { rooms: source.rooms, events }
  })

  return {
    schedule,
    offline,
    savedAt: computed(() => cachedDay.value?.savedAt ?? null),
    cacheMiss: computed(() => offline.value && cachedDay.value === null),
    loading: computed(() => offline.value ? cachedDay.value === undefined : weeklyScheduleQuery.isPending.value),
    error: computed(() => offline.value ? null : weeklyScheduleQuery.error.value),
    refresh: weeklyScheduleQuery.refetch,
  }
}
