import { computed, reactive } from 'vue'
import { useQueries } from '@tanstack/vue-query'

import { scheduleQueryOptions } from './useSchedule.ts'
import { weekStart } from '../lib/calendar.ts'
import { useConnectionStore } from '../stores/connection.ts'

import type { ScheduleEvent } from '../types/schedule.ts'

export function useCalendarSelection () {
  const selectedWeeks = reactive(new Map<string, string>())
  const { markOffline } = useConnectionStore()
  const schedules = useQueries({
    queries: computed(() => Array.from(new Set(selectedWeeks.values()), week => ({
      ...scheduleQueryOptions(week, markOffline),
      // Выбор использует недели, уже загруженные при просмотре сетки.
      enabled: false,
    }))),
  })

  const events = computed(() => schedules.value
    .flatMap(query => query.data?.events ?? [])
    .filter(event => selectedWeeks.has(event.id) && selectedWeeks.get(event.id) === weekStart(event.date))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.title.localeCompare(b.title, 'ru')))
  const selectedIds = computed(() => new Set(events.value.map(event => event.id)))
  const rooms = computed(() => schedules.value.flatMap(query => query.data?.rooms ?? []))

  function toggle (event: ScheduleEvent) {
    const week = weekStart(event.date)
    if (selectedWeeks.get(event.id) === week) {
      selectedWeeks.delete(event.id)
    } else {
      selectedWeeks.set(event.id, week)
    }
  }

  function clear () {
    selectedWeeks.clear()
  }

  return { events, rooms, selectedIds, toggle, clear }
}
