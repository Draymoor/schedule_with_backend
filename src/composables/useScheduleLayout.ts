import { ref, shallowRef } from 'vue'
import { createInjectionState } from '@vueuse/core'

import { useSchedule } from './useSchedule.ts'
import { useScheduleDate } from './useScheduleDate.ts'

import type { ScheduleEvent } from '../types/schedule.ts'

const [provideScheduleLayout, injectScheduleLayout] = createInjectionState(() => {
  const date = useScheduleDate()
  const schedule = useSchedule(date)
  const search = ref('')
  const roomId = ref('')
  const selectedEvent = shallowRef<ScheduleEvent>()
  const exporting = ref(false)

  function openEvent (event: ScheduleEvent) {
    selectedEvent.value = event
  }

  return { date, ...schedule, search, roomId, selectedEvent, openEvent, exporting }
})

export { provideScheduleLayout }

export function useScheduleLayout () {
  const layout = injectScheduleLayout()
  if (!layout) throw new Error('ScheduleLayout is required')
  return layout
}
