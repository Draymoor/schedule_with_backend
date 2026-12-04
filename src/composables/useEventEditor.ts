import { computed } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { scheduleQueryOptions } from './useSchedule.ts'
import { ApiError, requestJson } from '../api.ts'
import { bookingEditSchema } from '../lib/booking-form.ts'
import { weekStart } from '../lib/calendar.ts'
import { useConnectionStore } from '../stores/connection.ts'
import { useSessionStore } from '../stores/session.ts'

import type { BookingEditInput, EventEditInput, ScheduleEvent, ScheduleResponse } from '../types/schedule.ts'

interface EventUpdate extends EventEditInput {
  id: string
  ownerId: string | null
}

function updateEvent ({ id, original, changes }: EventUpdate) {
  return requestJson<ScheduleEvent>(`/organizer/events/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    json: { original, changes },
  })
}

export function useEventEditor () {
  const client = useQueryClient()
  const session = useSessionStore()
  const { markOffline } = useConnectionStore()

  async function refreshWeek (week: string) {
    const options = scheduleQueryOptions(week, markOffline)
    await client.cancelQueries({ queryKey: options.queryKey, exact: true })
    await client.query(options).catch(() => undefined)
  }

  async function refreshEvent ({ original, ownerId }: EventUpdate, date: string) {
    const weeks = new Set([weekStart(original.date), weekStart(date)])
    const refreshes = Array.from(weeks, refreshWeek)
    if (ownerId) {
      refreshes.push(
        client.invalidateQueries({ queryKey: ['bookings', ownerId], exact: true }),
        ...Array.from(weeks, week => client.invalidateQueries({ queryKey: ['bookings', week, ownerId], exact: true })),
        client.invalidateQueries({ queryKey: ['booking'], predicate: query => query.queryKey[2] === ownerId })
      )
    }

    await Promise.all(refreshes)
  }

  const mutation = useMutation({
    mutationFn: updateEvent,
    networkMode: 'always',
    retry: false,
    onSuccess: (saved, input) => refreshEvent(input, saved.date),
    onError: async (error, input) => {
      if (!(error instanceof ApiError)) return

      if (error.status === 401 || error.status === 403) await session.refresh()
      if (error.status === 404 || error.status === 409) await refreshEvent(input, input.changes.date)
    },
  })

  const conflict = computed(() => {
    const failure = mutation.error.value
    const input = mutation.variables.value
    if (!(failure instanceof ApiError) || !input) return
    if (failure.status === 404) return 'stale'
    if (failure.status !== 409) return

    const week = weekStart(input.original.date)
    const state = client.getQueryState<ScheduleResponse>(['schedule', week])
    if (state?.status !== 'success') return

    const event = state.data?.events.find(event => event.id === input.id)
    if (!event || bookingEditSchema.keyof().options.some(key => event[key] !== input.original[key])) return 'stale'
    return 'overlap'
  })
  const stale = computed(() => conflict.value === 'stale')
  const error = computed(() => {
    if (stale.value) return new Error('Мероприятие изменилось или уже недоступно. Выберите его в расписании заново.')
    if (conflict.value === 'overlap') return new Error('Время пересекается с другим мероприятием в этой аудитории.')
    return mutation.error.value
  })

  async function save (event: ScheduleEvent, changes: BookingEditInput) {
    if (session.user?.role !== 'organizer' || session.pending || mutation.isPending.value) return

    const { id, ownerId, title, date, roomId, startTime, endTime } = event
    const original = { title, date, roomId, startTime, endTime }
    try {
      return await mutation.mutateAsync({ id, ownerId, original, changes })
    } catch {
      return undefined
    }
  }

  return { save, saving: mutation.isPending, error, stale, reset: mutation.reset }
}
