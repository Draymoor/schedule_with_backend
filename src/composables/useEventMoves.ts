import { computed } from 'vue'
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/vue-query'

import { scheduleQueryOptions } from './useSchedule.ts'
import { ApiError, requestJson } from '../api.ts'
import { matchesOriginal } from '../lib/booking-form.ts'
import { weekStart } from '../lib/calendar.ts'
import { updateCachedEvents } from '../lib/schedule-cache.ts'
import { useConnectionStore } from '../stores/connection.ts'
import { useSessionStore } from '../stores/session.ts'

import type { BookingEditResponse, EventMoveResult, PlacementBatchInput, ScheduleEvent } from '../types/schedule.ts'

interface ApplyEventMoves {
  input: PlacementBatchInput
  retrying: boolean
}

function moveEvents ({ input }: ApplyEventMoves) {
  return requestJson<EventMoveResult>('/organizer/events/move', { method: 'POST', json: input })
}

export function useEventMoves () {
  const client = useQueryClient()
  const session = useSessionStore()
  const { markOffline } = useConnectionStore()

  const mutationKey = ['organizer', 'events', 'move', session.user!.id]
  const mutationCount = useIsMutating({ mutationKey, exact: true })
  const pending = computed(() => mutationCount.value > 0)

  async function refresh (input: PlacementBatchInput, newlyApplied: boolean) {
    const moves = new Map(input.items.map(item => [item.id, item]))
    const dates = new Set(input.items.flatMap(({ original, placement }) => [original.date, placement.date]))
    const weeks = new Set(Array.from(dates, weekStart))
    const queries = Array.from(weeks, week => scheduleQueryOptions(week, markOffline))
    await Promise.all(queries.map(({ queryKey }) => client.cancelQueries({ queryKey, exact: true })))

    if (newlyApplied) {
      function updateEvents (events: ScheduleEvent[]) {
        return events.map(event => {
          const move = moves.get(event.id)
          if (!move || move.placement.date !== event.date) return event
          if (!matchesOriginal(event, move.original)) return event
          return { ...event, ...move.placement }
        })
      }

      for (const { queryKey } of queries) {
        client.setQueryData(queryKey, current => current && { ...current, events: updateEvents(current.events) })
      }
      await Promise.all(Array.from(dates, date => updateCachedEvents(date, updateEvents)))
    }

    await Promise.allSettled([
      ...queries.map(options => client.query(options)),
      client.invalidateQueries({
        queryKey: ['bookings'],
        predicate: ({ queryKey }) => queryKey.length === 2 || weeks.has(String(queryKey[1])),
      }),
      client.invalidateQueries({
        queryKey: ['booking'],
        predicate: ({ state }) => {
          const detail = state.data as BookingEditResponse | undefined
          const id = detail?.booking.eventId
          return !!id && moves.has(id)
        },
      }),
    ])
  }

  const mutation = useMutation({
    mutationKey,
    mutationFn: moveEvents,
    networkMode: 'always',
    retry: false,
    onSuccess: (_result, { input, retrying }) => refresh(input, !retrying),
    onError: async (failure, { input }) => {
      if (!(failure instanceof ApiError)) return

      if (failure.status === 401 || failure.status === 403) await session.refresh()
      if (failure.status === 404 || failure.status === 409) await refresh(input, false)
    },
  })

  const error = computed(() => {
    const failure = mutation.error.value
    if (failure instanceof ApiError && failure.detail) return new Error(failure.detail)
    return failure
  })

  async function apply (input: PlacementBatchInput, retrying: boolean): Promise<'applied' | 'rejected' | 'unconfirmed'> {
    if (!input.items.length || pending.value || session.pending || session.user?.role !== 'organizer') return 'unconfirmed'

    try {
      await mutation.mutateAsync({ input, retrying })
      return 'applied'
    } catch (failure) {
      if (failure instanceof ApiError && failure.status < 500) return 'rejected'
      return 'unconfirmed'
    }
  }

  return { apply, pending, error, reset: mutation.reset }
}
