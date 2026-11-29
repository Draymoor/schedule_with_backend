import { useQuery } from '@tanstack/vue-query'
import type { Ref } from 'vue'

import { useSession } from './useSession.ts'

import type { ScheduleResponse } from '../types/schedule.ts'

export function useSchedule (date: Ref<string>) {
  const { user, ready } = useSession()
  const query = useQuery({
    queryKey: ['schedule', () => user.value?.id ?? null, date],
    enabled: ready,
    queryFn: async ({ signal }): Promise<ScheduleResponse> => {
      const query = new URLSearchParams({ date: date.value })
      const response = await fetch(`/api/schedule?${query}`, { signal })
      if (!response.ok) throw new Error('Не удалось загрузить расписание')

      return response.json()
    },
    retry: false,
  })

  return {
    schedule: query.data,
    loading: query.isPending,
    error: query.error,
    refresh: query.refetch,
  }
}
