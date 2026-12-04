import { useQuery } from '@tanstack/vue-query'
import { computed, shallowRef, watch, type Ref } from 'vue'
import { storeToRefs } from 'pinia'

import { useSessionStore } from '../stores/session.ts'
import { useConnectionStore } from '../stores/connection.ts'
import { requestJson } from '../api.ts'
import { weekStart, withTimeMinutes } from '../lib/calendar.ts'
import { readCachedSchedule, saveCachedWeek } from '../lib/schedule-cache.ts'

import type { ScheduleResponse } from '../types/schedule.ts'

function getSchedule (weekStart: string, signal: AbortSignal, onNetworkError: () => void) {
  const params = new URLSearchParams({ weekStart })
  return requestJson<ScheduleResponse>(`/schedule?${params}`, { signal, onNetworkError })
}

export function useSchedule (date: Ref<string>) {
  const selectedWeekStart = computed(() => weekStart(date.value))
  const { sessionChecked, user } = storeToRefs(useSessionStore())

  const connection = useConnectionStore()
  const { offline } = storeToRefs(connection)
  const { markOffline } = connection

  const canFetchSchedule = computed(() => sessionChecked.value && !offline.value)

  const weeklyScheduleQuery = useQuery({
    queryKey: ['schedule', selectedWeekStart] as const,
    enabled: canFetchSchedule,
    queryFn: async ({ queryKey: [, weekStart], signal }) => {
      const schedule = await getSchedule(weekStart, signal, markOffline)
      signal.throwIfAborted()

      await saveCachedWeek(weekStart, schedule)
      return schedule
    },
    retry: false,
    networkMode: 'always',
    refetchOnMount: false,
  })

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
