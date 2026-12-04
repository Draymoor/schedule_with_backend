import { computed } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { ApiError, requestJson } from '../api.ts'
import { weekStart } from '../lib/calendar.ts'
import { useSessionStore } from '../stores/session.ts'

import type { BookingEditInput, OrganizerBooking, ScheduleBooking } from '../types/schedule.ts'

function isStale (error: unknown) {
  return error instanceof ApiError && (error.status === 404 || error.status === 409)
}

export function useBookingRejection () {
  const client = useQueryClient()
  const session = useSessionStore()

  function refreshPersonalBookings (id: string) {
    return Promise.all([
      client.invalidateQueries({ queryKey: ['bookings'] }),
      client.invalidateQueries({ queryKey: ['booking', id] }),
    ])
  }

  const mutation = useMutation({
    mutationFn: ({ id, original }: { id: string, original: BookingEditInput }) =>
      requestJson<ScheduleBooking>(`/organizer/bookings/${encodeURIComponent(id)}/reject`, { method: 'POST', json: { original } }),
    networkMode: 'always',
    retry: false,
    onSuccess: async booking => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['organizer', 'bookings', weekStart(booking.date)] }),
        client.invalidateQueries({ queryKey: ['organizer', 'bookings', 'count'] }),
        refreshPersonalBookings(booking.id),
      ])
    },
    onError: async (error, { id }) => {
      if (!(error instanceof ApiError)) return

      if (error.status === 401 || error.status === 403) await session.refresh()
      if (isStale(error)) {
        await Promise.all([
          client.invalidateQueries({ queryKey: ['organizer', 'bookings'] }),
          client.invalidateQueries({ queryKey: ['schedule'] }),
          refreshPersonalBookings(id),
        ])
      }
    },
  })

  async function reject (booking: OrganizerBooking) {
    if (session.user?.role !== 'organizer' || mutation.isPending.value) return

    const { id, title, date, roomId, startTime, endTime } = booking
    try {
      return await mutation.mutateAsync({ id, original: { title, date, roomId, startTime, endTime } })
    } catch {
      return undefined
    }
  }

  const stale = computed(() => isStale(mutation.error.value))

  return { reject, rejecting: mutation.isPending, error: mutation.error, stale, reset: mutation.reset }
}
