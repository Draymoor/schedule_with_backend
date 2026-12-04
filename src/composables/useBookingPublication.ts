import { computed } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { ApiError, requestJson } from '../api.ts'
import { weekStart } from '../lib/calendar.ts'
import { useSessionStore } from '../stores/session.ts'

import type { BookingPublicationInput, BookingPublicationResult } from '../types/schedule.ts'

export function useBookingPublication () {
  const client = useQueryClient()
  const session = useSessionStore()
  let lastRequest: BookingPublicationInput | undefined

  async function refreshPublication (input: BookingPublicationInput) {
    const week = weekStart(input.items[0]!.placement.date)
    await Promise.all([
      client.invalidateQueries({ queryKey: ['schedule', week], exact: true, refetchType: 'all' }),
      client.invalidateQueries({ queryKey: ['organizer', 'bookings', week] }),
      client.invalidateQueries({ queryKey: ['organizer', 'bookings', 'count'] }),
      client.invalidateQueries({ queryKey: ['bookings'] }),
      ...input.items.map(item => client.invalidateQueries({ queryKey: ['booking', item.id] })),
    ])
  }

  const mutation = useMutation({
    mutationFn: (input: BookingPublicationInput) =>
      requestJson<BookingPublicationResult>('/organizer/bookings/publish', { method: 'POST', json: input }),
    networkMode: 'always',
    retry: false,
    onSuccess: (_result, input) => refreshPublication(input),
    onError: async (error, input) => {
      if (!(error instanceof ApiError)) return

      if (error.status === 401 || error.status === 403) await session.refresh()
      if (error.status === 409) await refreshPublication(input)
    },
  })

  async function publish (items: BookingPublicationInput['items']) {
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

  const stale = computed(() => mutation.error.value instanceof ApiError && mutation.error.value.status === 409)

  return { publish, pending: mutation.isPending, error: mutation.error, stale, reset: mutation.reset }
}
