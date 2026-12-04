import { computed } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { ApiError, requestJson } from '../api.ts'
import { weekStart } from '../lib/calendar.ts'
import { useSessionStore } from '../stores/session.ts'

import type { BookingPublicationInput, BookingPublicationResult, OrganizerBooking } from '../types/schedule.ts'

export function useBookingPublication () {
  const client = useQueryClient()
  const session = useSessionStore()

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

  async function publish (bookings: OrganizerBooking[]) {
    if (!bookings.length || mutation.isPending.value || session.user?.role !== 'organizer') return

    const items = bookings.map(({ id, title, date, roomId, startTime, endTime }) => {
      const placement = { date, roomId, startTime, endTime }
      return { id, original: { title, ...placement }, placement }
    })

    const previous = mutation.variables.value
    const requestId = previous && JSON.stringify(previous.items) === JSON.stringify(items)
      ? previous.requestId
      : crypto.randomUUID()

    try {
      const result = await mutation.mutateAsync({ requestId, items })
      return result.publishedCount
    } catch {
      return undefined
    }
  }

  const stale = computed(() => mutation.error.value instanceof ApiError && mutation.error.value.status === 409)

  return { publish, pending: mutation.isPending, error: mutation.error, stale, reset: mutation.reset }
}
