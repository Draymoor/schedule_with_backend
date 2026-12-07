import { computed } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { createBookings, refreshCreatedBookings } from './useBookingSubmission.ts'
import { ApiError } from '../api.ts'
import { matchesOriginal, slotFields } from '../lib/booking-form.ts'
import { weekStart } from '../lib/calendar.ts'
import { useSessionStore } from '../stores/session.ts'

import type { BookingEditInput, ScheduleEvent } from '../types/schedule.ts'

interface EventChangeRequest {
  event: ScheduleEvent
  changes: BookingEditInput
  requestId: string
}

function requestChange ({ event, changes, requestId }: EventChangeRequest) {
  return createBookings({
    requestId,
    title: changes.title,
    slots: [slotFields(changes)],
    replacesEventId: event.id,
  })
}

export function useEventChangeRequest () {
  const session = useSessionStore()
  const owner = session.user!.id
  const client = useQueryClient()

  const submission = useMutation({
    mutationFn: requestChange,
    networkMode: 'always',
    retry: false,
    onSuccess: created => refreshCreatedBookings(client, owner, created.bookings),
    onError: async (error, { event }) => {
      if (!(error instanceof ApiError) || session.user?.id !== owner) return

      if (error.status === 401) await session.refresh()
      if (error.status === 404) {
        await client.invalidateQueries({ queryKey: ['schedule', weekStart(event.date)], exact: true })
      }
    },
  })

  function submit (event: ScheduleEvent, input: BookingEditInput, onSubmitted: () => void) {
    if (session.pending || session.user?.id !== owner || event.ownerId !== owner) return
    if (submission.isPending.value || submission.isSuccess.value) return

    const previous = submission.variables.value
    const requestId = previous?.event.id === event.id && matchesOriginal(previous.changes, input)
      ? previous.requestId
      : crypto.randomUUID()

    submission.mutate({ event, changes: { ...input }, requestId }, {
      onSuccess: () => {
        if (session.user?.id === owner && !session.pending) onSubmitted()
      },
    })
  }

  const error = computed(() => {
    const failure = submission.error.value
    if (failure instanceof ApiError && failure.detail) return new Error(failure.detail)
    return failure
  })

  return { submit, sending: submission.isPending, error }
}
