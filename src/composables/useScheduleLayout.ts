import { ref } from 'vue'
import { createInjectionState } from '@vueuse/core'

import { useSchedule } from './useSchedule.ts'
import { useScheduleDate } from './useScheduleDate.ts'

const [provideScheduleLayout, injectScheduleLayout] = createInjectionState(() => {
  const date = useScheduleDate()
  const schedule = useSchedule(date)
  const search = ref('')
  const roomId = ref('')

  return { date, ...schedule, search, roomId }
})

export { provideScheduleLayout }

export function useScheduleLayout () {
  const layout = injectScheduleLayout()
  if (!layout) throw new Error('ScheduleLayout is required')
  return layout
}
