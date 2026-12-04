import { computed } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { scheduleQueryOptions } from './useSchedule.ts'
import { ApiError, requestJson } from '../api.ts'
import { bookingEditSchema } from '../lib/booking-form.ts'
import { weekStart } from '../lib/calendar.ts'
import { saveCachedWeek } from '../lib/schedule-cache.ts'
import { useConnectionStore } from '../stores/connection.ts'
import { useSessionStore } from '../stores/session.ts'

import type { BookingEditInput, ScheduleEvent, ScheduleResponse } from '../types/schedule.ts'

function eventFields ({ title, date, roomId, startTime, endTime }: ScheduleEvent): BookingEditInput {
  return { title, date, roomId, startTime, endTime }
}

function updateEvent ({ event, changes }: { event: ScheduleEvent, changes: BookingEditInput }) {
  return requestJson<ScheduleEvent>(`/organizer/events/${encodeURIComponent(event.id)}`, {
    method: 'PATCH',
    json: { original: eventFields(event), changes },
  })
}

function cancelEvent (event: ScheduleEvent) {
  return requestJson<{ id: string }>(`/organizer/events/${encodeURIComponent(event.id)}/cancel`, {
    method: 'POST',
    json: { original: eventFields(event) },
  })
}

export function useEventEditor () {
  const client = useQueryClient()
  const session = useSessionStore()
  const { markOffline } = useConnectionStore()

  async function refreshWeek (week: string, cancelledId?: string) {
    const options = scheduleQueryOptions(week, markOffline)
    await client.cancelQueries({ queryKey: options.queryKey, exact: true })

    if (cancelledId) {
      const updated = client.setQueryData<ScheduleResponse>(options.queryKey, current =>
        current && { ...current, events: current.events.filter(event => event.id !== cancelledId) }
      )
      if (updated) await saveCachedWeek(week, updated)
    }

    await client.query(options).catch(() => undefined)
  }

  async function refreshEvent (event: ScheduleEvent, date: string, cancelledId?: string) {
    const { ownerId } = event
    const weeks = new Set([weekStart(event.date), weekStart(date)])
    const refreshes = Array.from(weeks, week => refreshWeek(week, cancelledId))
    if (ownerId) {
      refreshes.push(
        client.invalidateQueries({ queryKey: ['bookings', ownerId], exact: true }),
        ...Array.from(weeks, week => client.invalidateQueries({ queryKey: ['bookings', week, ownerId], exact: true })),
        client.invalidateQueries({ queryKey: ['booking'], predicate: query => query.queryKey[2] === ownerId })
      )
    }

    await Promise.all(refreshes)
  }

  async function refreshAfterError (error: Error, event: ScheduleEvent, date = event.date) {
    if (!(error instanceof ApiError)) return

    if (error.status === 401 || error.status === 403) await session.refresh()
    if (error.status === 404 || error.status === 409) await refreshEvent(event, date)
  }

  const editMutation = useMutation({
    mutationFn: updateEvent,
    networkMode: 'always',
    retry: false,
    onSuccess: (saved, { event }) => refreshEvent(event, saved.date),
    onError: (error, { event, changes }) => refreshAfterError(error, event, changes.date),
  })

  const cancelMutation = useMutation({
    mutationFn: cancelEvent,
    networkMode: 'always',
    retry: false,
    onSuccess: ({ id }, event) => refreshEvent(event, event.date, id),
    onError: (error, event) => refreshAfterError(error, event),
  })

  const editConflict = computed(() => {
    const failure = editMutation.error.value
    const original = editMutation.variables.value?.event
    if (!(failure instanceof ApiError) || !original) return
    if (failure.status === 404) return 'stale'
    if (failure.status !== 409) return

    const week = weekStart(original.date)
    const state = client.getQueryState<ScheduleResponse>(['schedule', week])
    if (state?.status !== 'success') return

    const event = state.data?.events.find(event => event.id === original.id)
    if (!event || bookingEditSchema.keyof().options.some(key => event[key] !== original[key])) return 'stale'
    return 'overlap'
  })
  const stale = computed(() => {
    const failure = cancelMutation.error.value
    return editConflict.value === 'stale' || (failure instanceof ApiError && (failure.status === 404 || failure.status === 409))
  })
  const error = computed(() => {
    if (stale.value) return new Error('Мероприятие изменилось или уже недоступно. Выберите его в расписании заново.')
    if (editConflict.value === 'overlap') return new Error('Время пересекается с другим мероприятием в этой аудитории.')
    return editMutation.error.value ?? cancelMutation.error.value
  })

  const pending = computed(() => editMutation.isPending.value || cancelMutation.isPending.value)
  const canSubmit = computed(() => session.user?.role === 'organizer' && !session.pending && !pending.value)

  async function save (event: ScheduleEvent, changes: BookingEditInput) {
    if (!canSubmit.value) return

    cancelMutation.reset()
    try {
      return await editMutation.mutateAsync({ event, changes })
    } catch {
      return undefined
    }
  }

  async function cancel (event: ScheduleEvent) {
    if (!canSubmit.value) return false

    editMutation.reset()
    try {
      await cancelMutation.mutateAsync(event)
      return true
    } catch {
      return false
    }
  }

  function reset () {
    editMutation.reset()
    cancelMutation.reset()
  }

  return { save, cancel, pending, error, stale, reset }
}
