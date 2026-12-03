import { computed } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { ApiError, requestJson } from '../api.ts'
import { weekStart } from '../lib/calendar.ts'
import { useSessionStore } from '../stores/session.ts'

import type { BookingPlacementInput, BookingSlot, OrganizerBooking } from '../types/schedule.ts'

function slotFields ({ date, roomId, startTime, endTime }: BookingSlot) {
  return { date, roomId, startTime, endTime }
}

function isStale (error: unknown) {
  return error instanceof ApiError && (error.status === 404 || error.status === 409)
}

export function useBookingPlacement () {
  const client = useQueryClient()
  const session = useSessionStore()

  function refreshPersonalBookings (id: string) {
    return Promise.all([
      client.invalidateQueries({ queryKey: ['bookings'] }),
      client.invalidateQueries({ queryKey: ['booking', id] }),
    ])
  }

  const mutation = useMutation({
    mutationFn: ({ id, ...input }: BookingPlacementInput & { id: string }) =>
      requestJson<OrganizerBooking>(`/organizer/bookings/${encodeURIComponent(id)}/placement`, { method: 'PATCH', json: input }),
    networkMode: 'always',
    retry: false,
    onSuccess: async (saved, { original }) => {
      const weeks = new Set([weekStart(original.date), weekStart(saved.date)])
      await Promise.all([
        ...Array.from(weeks, week => client.invalidateQueries({ queryKey: ['organizer', 'bookings', week], exact: true })),
        refreshPersonalBookings(saved.id),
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

  async function save (booking: OrganizerBooking, placement: BookingSlot) {
    if (session.user?.role !== 'organizer' || mutation.isPending.value) return

    const original = { title: booking.title, ...slotFields(booking) }
    try {
      return await mutation.mutateAsync({ id: booking.id, original, placement: slotFields(placement) })
    } catch {
      return undefined
    }
  }

  const stale = computed(() => isStale(mutation.error.value))

  return { save, saving: mutation.isPending, error: mutation.error, stale, reset: mutation.reset }
}
