import { ref, shallowRef } from 'vue'
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/vue-query'

import { ApiError, requestJson } from '../api.ts'
import { today, weekStart } from '../lib/calendar.ts'
import { useBookingDraftStore } from '../stores/booking-drafts.ts'
import { useSessionStore } from '../stores/session.ts'

import type { BookingDraft } from '../types/booking-draft.ts'
import type { BookingBatchInput, BookingBatchResult, MyBookingsResponse, ScheduleBooking } from '../types/schedule.ts'

export function createBookings (input: BookingBatchInput) {
  return requestJson<BookingBatchResult>('/me/bookings', { method: 'POST', json: input })
}

export async function refreshCreatedBookings (client: QueryClient, owner: string, bookings: ScheduleBooking[]) {
  client.setQueryData<MyBookingsResponse>(['bookings', owner], current => {
    if (!current) return
    const knownIds = new Set(current.bookings.map(booking => booking.id))
    const newBookings = bookings.filter(booking => !knownIds.has(booking.id))
    return { ...current, bookings: [...newBookings, ...current.bookings] }
  })

  const weeks = new Set(bookings.map(booking => weekStart(booking.date)))
  await Promise.all([
    ...Array.from(weeks, week => client.resetQueries({ queryKey: ['bookings', week, owner], exact: true })),
    ...Array.from(weeks, week => client.invalidateQueries({ queryKey: ['organizer', 'bookings', week], exact: true })),
    client.invalidateQueries({ queryKey: ['organizer', 'bookings', 'count'], exact: true }),
  ])
}

export function useBookingSubmission (draftId: string, createIfMissing: boolean) {
  const session = useSessionStore()
  const owner = session.user!.id
  const client = useQueryClient()

  const drafts = useBookingDraftStore()
  const existing = drafts.list(owner).find(item => item.id === draftId)
  const draft = shallowRef(existing)
  const saveStatus = ref<'saved' | 'unsaved'>()

  if (existing) {
    saveStatus.value = drafts.hasUnsavedChanges(owner, draftId) ? 'unsaved' : 'saved'
  } else if (createIfMissing) {
    draft.value = {
      id: draftId,
      title: '',
      fields: { roomId: '', date: today(), startTime: '', endTime: '' },
      slots: [],
      editingIndex: null,
    }
  }

  function saveDraft (next: BookingDraft) {
    saveStatus.value = drafts.save(owner, next) ? 'saved' : 'unsaved'
    draft.value = next
  }

  const submission = useMutation({
    mutationFn: createBookings,
    networkMode: 'always',
    retry: false,
    onSuccess: async (created, input) => {
      const sent = drafts.list(owner).find(item => item.requestId === input.requestId)
      if (sent) drafts.remove(owner, sent.id)
      saveStatus.value = undefined

      await refreshCreatedBookings(client, owner, created.bookings)
    },
    onError: async (error, input) => {
      if (!(error instanceof ApiError) || error.status >= 500) return

      const sent = drafts.list(owner).find(item => item.requestId === input.requestId)
      if (sent) {
        const unlocked = { ...sent }
        delete unlocked.requestId
        saveDraft(unlocked)
      }

      if (error.status === 401 && session.user?.id === owner) await session.refresh()
    },
  })

  function submit (onSubmitted: () => void) {
    const current = draft.value
    if (!current?.slots.length || submission.isPending.value || submission.isSuccess.value) return

    const requestId = current.requestId ?? current.id
    saveDraft({ ...current, requestId })
    submission.mutate({ title: current.title, slots: current.slots, requestId }, { onSuccess: onSubmitted })
  }

  return {
    draft,
    saveDraft,
    saveStatus,
    submit,
    sending: submission.isPending,
    error: submission.error,
    result: submission.data,
  }
}
