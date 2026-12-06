import { computed, type Ref } from 'vue'
import { useQueries } from '@tanstack/vue-query'

import { useEventMoves } from './useEventMoves.ts'
import { scheduleQueryOptions } from './useSchedule.ts'
import { matchesOriginal, slotsOverlap } from '../lib/booking-form.ts'
import { weekStart, withTimeMinutes } from '../lib/calendar.ts'
import { useConnectionStore } from '../stores/connection.ts'
import { useOrganizerMovesStore } from '../stores/organizer-moves.ts'
import { useSessionStore } from '../stores/session.ts'

import type { BookingSlot, ScheduleDay, ScheduleEvent, ScheduleGridItem, ScheduleResponse } from '../types/schedule.ts'

function findConflict (event: ScheduleEvent, events: ScheduleEvent[]) {
  return events.find(other => other.id !== event.id && slotsOverlap(event, other))
}

export function useEventManagementGrid (date: Ref<string>, schedule: Ref<ScheduleDay | null | undefined>) {
  const session = useSessionStore()
  const ownerId = session.user!.id
  const store = useOrganizerMovesStore()
  const state = computed(() => store.state(ownerId, 'events'))
  const moves = computed(() => Object.entries(state.value.moves))
  const moveCount = computed(() => moves.value.length)

  const { markOffline } = useConnectionStore()
  const weeks = useQueries({
    queries: computed(() => {
      const touched = new Set(moves.value.map(([, move]) => weekStart(move.original.date)))
      return Array.from(touched, week => ({
        ...scheduleQueryOptions(week, markOffline),
        enabled: session.user?.id === ownerId,
        select: (data: ScheduleResponse) => ({ week, events: data.events }),
      }))
    }),
  })

  const { apply: submit, pending: applying, error: applyError, reset: resetApplyError } = useEventMoves()

  function project<T extends ScheduleEvent> (event: T) {
    const move = state.value.moves[event.id]
    return move && matchesOriginal(event, move.original) ? { ...event, ...move.placement } : event
  }

  const items = computed(() => {
    const events = (schedule.value?.events ?? []).map(event => {
      const proposed = project(event)
      return proposed === event ? event : withTimeMinutes(proposed)
    })
    return events.map(event => ({ ...event, hasConflict: !!findConflict(event, events) }))
  })
  const firstConflict = computed(() => {
    for (const { data } of weeks.value) {
      if (!data) continue
      const events = data.events.map(project)
      for (const event of events) {
        if (!state.value.moves[event.id]) continue
        const other = findConflict(event, events)
        if (other) return { date: event.date, title: event.title, otherTitle: other.title }
      }
    }
    return undefined
  })
  const outdated = computed(() => {
    const result = []
    for (const [id, { original, placement }] of moves.value) {
      const week = weekStart(original.date)
      const data = weeks.value.find(query => query.data?.week === week)?.data
      if (!data) continue
      const event = data.events.find(event => event.id === id)
      if (matchesOriginal(event, original)) continue
      if (state.value.requestId && matchesOriginal(event, { ...original, ...placement })) continue

      result.push({ id, title: original.title, date: event?.date ?? original.date })
    }
    return result
  })
  const canApply = computed(() => moveCount.value > 0 && !applying.value &&
    (!!state.value.requestId || (!outdated.value.length && !firstConflict.value)))

  function originalEvent (id: string) {
    return schedule.value?.events.find(event => event.id === id)
  }

  function canMove (item: ScheduleGridItem) {
    if ('status' in item || applying.value || item.date !== date.value) return false
    const move = state.value.moves[item.id]
    return !move || matchesOriginal(originalEvent(item.id), move.original)
  }

  function stage (item: ScheduleGridItem, placement: BookingSlot) {
    if (!canMove(item)) return
    const event = originalEvent(item.id)
    if (!event || placement.date !== event.date) return

    resetApplyError()
    store.stage(ownerId, 'events', event, placement)
  }

  function remove (ids: string[]) {
    if (applying.value) return
    resetApplyError()
    store.remove(ownerId, 'events', ids)
  }

  function clear () {
    if (applying.value) return
    resetApplyError()
    store.clear(ownerId, 'events')
  }

  async function apply () {
    if (!canApply.value) return
    const retrying = !!state.value.requestId
    const input = store.beginApply(ownerId)
    const result = await submit(input, retrying)
    if (result !== 'unconfirmed') store.finishApply(ownerId, input, result === 'applied')
  }

  return {
    items,
    moveCount,
    firstConflict,
    outdated,
    canApply,
    applying,
    applyError,
    canMove,
    originalEvent,
    stage,
    remove,
    clear,
    apply,
  }
}
