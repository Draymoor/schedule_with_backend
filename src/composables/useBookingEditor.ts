import { computed, type Ref } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { ApiError, requestJson } from '../api.ts'
import { slotFields } from '../lib/booking-form.ts'
import { weekStart } from '../lib/calendar.ts'
import { useSessionStore } from '../stores/session.ts'

import type { BookingEditInput, BookingEditResponse, ScheduleBooking } from '../types/schedule.ts'

function getBooking (id: string, signal: AbortSignal) {
  return requestJson<BookingEditResponse>(`/me/bookings/${encodeURIComponent(id)}`, { signal })
}

interface BookingOperation {
  original: ScheduleBooking
  userId: string
}

function updateBooking ({ original, input }: BookingOperation & { input: BookingEditInput }) {
  return requestJson<ScheduleBooking>(`/me/bookings/${encodeURIComponent(original.id)}`, {
    method: 'PATCH',
    json: input,
  })
}

function withdrawBooking ({ original }: BookingOperation) {
  return requestJson<ScheduleBooking>(`/me/bookings/${encodeURIComponent(original.id)}/withdraw`, {
    method: 'POST',
    json: { original: { title: original.title, ...slotFields(original) } },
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

  function refreshLists ({ original, userId }: BookingOperation, date = original.date) {
    const weeks = new Set([weekStart(original.date), weekStart(date)])
    return Promise.all([
      client.resetQueries({ queryKey: ['bookings', userId], exact: true }),
      ...Array.from(weeks, week => client.resetQueries({ queryKey: ['bookings', week, userId], exact: true })),
      ...Array.from(weeks, week => client.invalidateQueries({ queryKey: ['organizer', 'bookings', week], exact: true })),
    ])
  }

  function applyBooking (saved: ScheduleBooking, operation: BookingOperation) {
    client.setQueryData<BookingEditResponse>(['booking', saved.id, operation.userId], current =>
      current && { ...current, booking: saved }
    )
    return refreshLists(operation, saved.date)
  }

  async function refreshAfterError (error: Error, operation: BookingOperation) {
    if (!(error instanceof ApiError) || operation.userId !== userId.value) return
    if (error.status === 401) await session.refresh()
    if (error.status !== 404 && error.status !== 409) return

    const queryKey = ['booking', operation.original.id, operation.userId]
    await client.invalidateQueries({ queryKey, exact: true })
    const current = client.getQueryData<BookingEditResponse>(queryKey)?.booking
    await Promise.all([
      refreshLists(operation, current?.date),
      client.invalidateQueries({ queryKey: ['organizer', 'bookings', 'count'] }),
      current?.status === 'confirmed' && client.invalidateQueries({
        queryKey: ['schedule', weekStart(current.date)], exact: true, refetchType: 'all',
      }),
    ])
  }

  const update = useMutation({
    mutationFn: updateBooking,
    networkMode: 'always',
    onSuccess: applyBooking,
    onError: refreshAfterError,
  })

  const withdrawal = useMutation({
    mutationFn: withdrawBooking,
    networkMode: 'always',
    retry: false,
    onSuccess: (saved, operation) => Promise.all([
      applyBooking(saved, operation),
      client.invalidateQueries({ queryKey: ['organizer', 'bookings', 'count'] }),
    ]),
    onError: refreshAfterError,
  })

  const canSubmit = computed(() => !session.pending && !update.isPending.value && !withdrawal.isPending.value &&
    detail.data.value?.booking.status === 'pending')

  function save (input: BookingEditInput, onSaved: (date: string) => void) {
    const original = detail.data.value?.booking
    const owner = userId.value
    if (!owner || !original || !canSubmit.value) return

    update.mutate({ original, userId: owner, input }, {
      onSuccess: saved => {
        if (id.value === saved.id && userId.value === owner) onSaved(saved.date)
      },
    })
  }

  function withdraw (original: ScheduleBooking, onWithdrawn: () => void) {
    const owner = userId.value
    if (!owner || original.id !== id.value || !canSubmit.value) return

    withdrawal.mutate({ original, userId: owner }, {
      onSuccess: saved => {
        if (id.value === saved.id && userId.value === owner) onWithdrawn()
      },
    })
  }

  const withdrawalStale = computed(() => {
    const error = withdrawal.error.value
    const operation = withdrawal.variables.value
    return error instanceof ApiError && error.status === 409 &&
      operation?.original.id === id.value && operation.userId === userId.value
  })

  return {
    detail: detail.data,
    loadError: detail.error,
    refresh: detail.refetch,
    saving: update.isPending,
    saveError: update.error,
    save,
    withdrawing: withdrawal.isPending,
    withdrawalError: withdrawal.error,
    withdrawalStale,
    resetWithdrawal: withdrawal.reset,
    withdraw,
  }
}
