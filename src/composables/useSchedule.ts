import { useQuery } from '@tanstack/vue-query'
import { computed, shallowRef, watch, type Ref } from 'vue'
import { storeToRefs } from 'pinia'

import { useMyBookings } from './useMyBookings.ts'

import { useSessionStore } from '../stores/session.ts'
import { useConnectionStore } from '../stores/connection.ts'

import { weekStart } from '../lib/calendar.ts'
import { readCachedSchedule, saveCachedWeek } from '../lib/schedule-cache.ts'

import type { ScheduleResponse } from '../types/schedule.ts'

export function useSchedule (date: Ref<string>) {
  const selectedWeekStart = computed(() => weekStart(date.value))

  const { sessionChecked } = storeToRefs(useSessionStore())
  const {
    bookings,
    error: bookingsError,
    refresh: refreshBookings,
  } = useMyBookings(selectedWeekStart, date)

  const connection = useConnectionStore()
  const { offline } = storeToRefs(connection)
  const { markOffline } = connection

  const canFetchSchedule = computed(() => sessionChecked.value && !offline.value)

  // 2. делать какое-нибудь преобразование в luxon, время в минуты и т.п.
  const weeklyScheduleQuery = useQuery({
    queryKey: ['schedule', selectedWeekStart] as const,
    enabled: canFetchSchedule,
    queryFn: async ({ queryKey: [, weekStart], signal }) => {
      const params = new URLSearchParams({ weekStart })
      const response = await fetch(`/api/schedule?${params}`, { signal }).catch(error => {
        // дубликат типа
        if (!signal.aborted) markOffline()
        throw error
      })
      if (!response.ok) throw new Error('Не удалось загрузить расписание')

      const schedule: ScheduleResponse = await response.json()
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
    if (offline.value) {
      const day = cachedDay.value
      if (!day) return day

      return { rooms: day.rooms, events: day.events, bookings: [] }
    }

    const weeklySchedule = weeklyScheduleQuery.data.value
    if (!weeklySchedule) return

    return {
      rooms: weeklySchedule.rooms,
      events: weeklySchedule.events.filter(event => event.date === date.value),
      bookings: bookings.value,
    }
  })

  return {
    schedule,
    offline,
    savedAt: computed(() => cachedDay.value?.savedAt ?? null),
    cacheMiss: computed(() => offline.value && cachedDay.value === null),
    loading: computed(() => offline.value ? cachedDay.value === undefined : weeklyScheduleQuery.isPending.value),
    error: computed(() => offline.value ? null : weeklyScheduleQuery.error.value),
    refresh: weeklyScheduleQuery.refetch,
    bookingsError,
    refreshBookings,
  }
}
