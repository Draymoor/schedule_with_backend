import { computed, type Ref } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { ApiError, requestJson } from '../api.ts'
import { weekStart } from '../lib/calendar.ts'
import { useSessionStore } from '../stores/session.ts'

import type { BookingEditInput, BookingEditResponse, ScheduleBooking } from '../types/schedule.ts'

function getBooking (id: string, signal: AbortSignal) {
  return requestJson<BookingEditResponse>(`/me/bookings/${encodeURIComponent(id)}`, { signal })
}

interface BookingUpdate {
  original: ScheduleBooking
  userId: string
  input: BookingEditInput
}

function updateBooking ({ original, input }: BookingUpdate) {
  return requestJson<ScheduleBooking>(`/me/bookings/${encodeURIComponent(original.id)}`, {
    method: 'PATCH',
    json: input,
  })
}

export function useBookingEditor (id: Ref<string>) {
  const session = useSessionStore()
  const userId = computed(() => session.user?.id)
  const client = useQueryClient()

  const detail = useQuery({
    queryKey: ['booking', id, userId] as const,
    enabled: computed(() => !!userId.value && !session.pending),
    queryFn: async ({ queryKey: [, bookingId], signal }) => {
      try {
        return await getBooking(bookingId, signal)
      } catch (error) {
        signal.throwIfAborted()
        if (error instanceof ApiError && error.status === 401) await session.refresh()
        throw error
      }
    },
    retry: false,
    networkMode: 'always',
    refetchOnWindowFocus: false,
  })

  const update = useMutation({
    mutationFn: updateBooking,
    networkMode: 'always',
    onSuccess: async (saved, { original, userId }) => {
      client.setQueryData<BookingEditResponse>(['booking', saved.id, userId], current =>
        current && { ...current, booking: saved }
      )

      const weeks = new Set([weekStart(original.date), weekStart(saved.date)])
      await Promise.all([
        client.invalidateQueries({ queryKey: ['bookings', userId], exact: true }),
        ...Array.from(weeks, week =>
          client.resetQueries({ queryKey: ['bookings', week, userId], exact: true })
        ),
      ])
    },
    onError: async (error, operation) => {
      if (!(error instanceof ApiError) || operation.userId !== userId.value) return
      if (error.status === 401) await session.refresh()
      if (error.status === 404 || error.status === 409) {
        await client.invalidateQueries({ queryKey: ['booking', operation.original.id, operation.userId], exact: true })
      }
    },
  })

  function save (input: BookingEditInput, onSaved: (date: string) => void) {
    const original = detail.data.value?.booking
    const owner = userId.value
    if (!owner || !original || original.status !== 'pending' || update.isPending.value) return

    update.mutate({ original, userId: owner, input }, {
      onSuccess: saved => {
        if (id.value === saved.id && userId.value === owner) onSaved(saved.date)
      },
    })
  }

  return {
    detail: detail.data,
    loadError: detail.error,
    refresh: detail.refetch,
    saving: update.isPending,
    saveError: update.error,
    save,
  }
}
