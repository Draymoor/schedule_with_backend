import { useQuery } from '@tanstack/vue-query'
import { computed, shallowRef, watch, type Ref } from 'vue'
import { storeToRefs } from 'pinia'

import { useMyBookings } from './useMyBookings.ts'

import { useSessionStore } from '../stores/session.ts'
import { useConnectionStore } from '../stores/connection.ts'

import { timeMinutes, weekStart } from '../lib/calendar.ts'
import { readCachedSchedule, saveCachedWeek } from '../lib/schedule-cache.ts'

import type { ScheduleBooking, ScheduleEvent, ScheduleResponse } from '../types/schedule.ts'

function withTimeMinutes<T extends ScheduleEvent | ScheduleBooking> (item: T) {
  return {
    ...item,
    startMinutes: timeMinutes(item.startTime),
    endMinutes: timeMinutes(item.endTime),
  }
}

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

  const publicDay = computed(() => {
    const source = offline.value ? cachedDay.value : weeklyScheduleQuery.data.value
    if (!source) return source

    const events = source.events
      .filter(event => event.date === date.value)
      .map(withTimeMinutes)

    return { rooms: source.rooms, events }
  })

  const schedule = computed(() => {
    const day = publicDay.value
    if (!day) return day

    return {
      ...day,
      bookings: offline.value ? [] : bookings.value.map(withTimeMinutes),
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
