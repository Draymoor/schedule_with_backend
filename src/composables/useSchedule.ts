import { useQuery } from '@tanstack/vue-query'
import type { Ref } from 'vue'

import type { ScheduleResponse } from '../types/schedule.ts'

export function useSchedule (date: Ref<string>) {
  return useQuery({
    queryKey: ['schedule', date],
    queryFn: async ({ signal }): Promise<ScheduleResponse> => {
      const query = new URLSearchParams({ date: date.value })
      const response = await fetch(`/api/schedule?${query}`, { signal })
      if (!response.ok) throw new Error('Не удалось загрузить расписание')

      return response.json()
    },
    retry: false,
  })
}
