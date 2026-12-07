import { computed, type Ref } from 'vue'

import { matchesOriginal, slotFields, slotsOverlap } from '../lib/booking-form.ts'
import { publicationProblem, publishableBookingIds } from '../lib/booking-publication.ts'
import { withTimeMinutes } from '../lib/calendar.ts'
import { useOrganizerMovesStore } from '../stores/organizer-moves.ts'
import { useSessionStore } from '../stores/session.ts'

import type {
  BookingSlot, OrganizerBooking, PlacementBatchInput, ScheduleDay, ScheduleGridItem,
} from '../types/schedule.ts'

export function useBookingReviewGrid (
  date: Ref<string>,
  bookings: Ref<OrganizerBooking[]>,
  schedule: Ref<ScheduleDay | null | undefined>
) {
  const ownerId = useSessionStore().user!.id
  const store = useOrganizerMovesStore()
  const moves = computed(() => store.state(ownerId, 'review').moves)
  const moveCount = computed(() => Object.keys(moves.value).length)
  const outdated = computed(() => {
    const result = []
    for (const [id, { original }] of Object.entries(moves.value)) {
      const current = bookings.value.find(booking => booking.id === id)
      if (original.date !== date.value && current?.date !== date.value) continue
      if (!matchesOriginal(current, original)) result.push({ id, title: original.title })
    }
    return result
  })

  function eventConflictsFor (slot: BookingSlot, replacesEventId?: string) {
    return schedule.value?.events.filter(event => event.id !== replacesEventId && slotsOverlap(slot, event)) ?? []
  }

  const requests = computed(() => {
    const dayBookings = bookings.value.filter(booking => booking.date === date.value)
    const proposed = dayBookings.map(booking => {
      const { id, title } = booking
      const move = moves.value[id]
      const hasStaleMove = !!move && !matchesOriginal(booking, move.original)
      const placement = move && !hasStaleMove ? move.placement : slotFields(booking)
      const original = move?.original ?? { title, ...placement }
      const eventConflicts = eventConflictsFor(placement, booking.replacesEventId)
      return { ...booking, ...placement, booking, publicationItem: { id, original, placement }, hasStaleMove, eventConflicts }
    })

    const publishable = publishableBookingIds(proposed)
    return proposed.map(request => {
      const bookingConflicts = proposed.filter(other => other.id !== request.id && slotsOverlap(request, other))
      const conflicts = [...request.eventConflicts, ...bookingConflicts]
      return {
        ...withTimeMinutes(request),
        conflicts,
        hasConflict: conflicts.length > 0,
        canPublish: publishable.has(request.id),
      }
    })
  })

  function canMove (item: ScheduleGridItem) {
    return 'applicantName' in item && !outdated.value.some(move => move.id === item.id)
  }

  function stage (item: ScheduleGridItem, placement: BookingSlot) {
    if ('applicantName' in item && item.date === date.value) store.stage(ownerId, 'review', item, placement)
  }

  function remove (ids: string[]) {
    store.remove(ownerId, 'review', ids)
  }

  function clear () {
    store.clear(ownerId, 'review')
  }

  function publicationConflict (items: PlacementBatchInput['items'], serverMessage: string) {
    const selected = []
    for (const { id, original, placement } of items) {
      const booking = bookings.value.find(booking => booking.id === id)
      if (!booking || !matchesOriginal(booking, original)) return `Заявка «${original.title}» изменилась или уже рассмотрена.`

      const eventConflicts = eventConflictsFor(placement, booking.replacesEventId)
      selected.push({ ...booking, ...placement, eventConflicts })
    }
    return publicationProblem(selected) || serverMessage
  }

  return { requests, moveCount, outdated, canMove, stage, remove, clear, publicationConflict }
}
