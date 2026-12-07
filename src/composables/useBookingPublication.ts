import { computed } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { scheduleQueryOptions } from './useSchedule.ts'
import { ApiError, requestJson } from '../api.ts'
import { weekStart } from '../lib/calendar.ts'
import { useConnectionStore } from '../stores/connection.ts'
import { useSessionStore } from '../stores/session.ts'

import type { BookingPublicationResult, PlacementBatchInput } from '../types/schedule.ts'

export function useBookingPublication () {
  const client = useQueryClient()
  const session = useSessionStore()
  const { markOffline } = useConnectionStore()
  let lastRequest: PlacementBatchInput | undefined

  async function refreshScheduleWeek (week: string) {
    const options = scheduleQueryOptions(week, markOffline)
    await client.cancelQueries({ queryKey: options.queryKey, exact: true })
    await client.query(options)
  }

  async function refreshPublication (input: PlacementBatchInput, affectedWeeks?: string[]) {
    const week = weekStart(input.items[0]!.placement.date)
    await Promise.allSettled([
      ...(affectedWeeks ?? [week]).map(refreshScheduleWeek),
      client.invalidateQueries({ queryKey: ['organizer', 'bookings', week] }),
      client.invalidateQueries({ queryKey: ['organizer', 'bookings', 'count'] }),
      client.invalidateQueries({ queryKey: ['bookings'] }),
      ...input.items.map(item => client.invalidateQueries({ queryKey: ['booking', item.id] })),
    ])
  }

  const mutation = useMutation({
    mutationFn: (input: PlacementBatchInput) =>
      requestJson<BookingPublicationResult>('/organizer/bookings/publish', { method: 'POST', json: input }),
    networkMode: 'always',
    retry: false,
    onSuccess: (result, input) => refreshPublication(input, result.affectedWeeks),
    onError: async (error, input) => {
      if (!(error instanceof ApiError)) return

      if (error.status === 401 || error.status === 403) await session.refresh()
      if (error.status === 409) await refreshPublication(input)
    },
  })

  async function publish (items: PlacementBatchInput['items']) {
    if (!items.length || mutation.isPending.value || session.user?.role !== 'organizer') return

    if (!lastRequest || JSON.stringify(lastRequest.items) !== JSON.stringify(items)) {
      lastRequest = { requestId: crypto.randomUUID(), items }
    }

    try {
      const result = await mutation.mutateAsync(lastRequest)
      lastRequest = undefined
      return result.publishedCount
    } catch {
      return undefined
    }
  }

  const conflictMessage = computed(() => {
    const error = mutation.error.value
    if (!(error instanceof ApiError) || error.status !== 409) return ''

    return error.detail || 'Расписание изменилось. Проверьте выбранные заявки.'
  })

  return { publish, pending: mutation.isPending, error: mutation.error, conflictMessage, reset: mutation.reset }
}
