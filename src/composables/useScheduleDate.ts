import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { localDate, today } from '../lib/calendar.ts'

export function useScheduleDate () {
  const route = useRoute()
  const router = useRouter()

  return computed({
    get () {
      const date = route.query.date
      if (typeof date === 'string' && localDate(date).toISODate() === date) return date

      return today()
    },
    set (date: string) {
      router.replace({ query: { ...route.query, date }, hash: route.hash })
    },
  })
}
