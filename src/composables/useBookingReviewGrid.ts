import { computed, type Ref } from 'vue'

import { bookingEditSchema, slotFields, slotsOverlap } from '../lib/booking-form.ts'
import { withTimeMinutes } from '../lib/calendar.ts'
import { useOrganizerMovesStore } from '../stores/organizer-moves.ts'
import { useSessionStore } from '../stores/session.ts'

import type {
  BookingEditInput, BookingPublicationInput, BookingSlot, OrganizerBooking, ScheduleDay, ScheduleGridItem,
} from '../types/schedule.ts'

const editableFields = bookingEditSchema.keyof().options

function matchesOriginal (booking: OrganizerBooking | undefined, original: BookingEditInput) {
  return booking && editableFields.every(key => booking[key] === original[key])
}

export function useBookingReviewGrid (
  date: Ref<string>,
  bookings: Ref<OrganizerBooking[]>,
  schedule: Ref<ScheduleDay | null | undefined>
) {
  const ownerId = useSessionStore().user!.id
  const store = useOrganizerMovesStore()
  const moves = computed(() => store.list(ownerId))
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

  const requests = computed(() => {
    const dayBookings = bookings.value.filter(booking => booking.date === date.value)
    const proposed = dayBookings.map(booking => {
      const { id, title } = booking
      const move = moves.value[id]
      const hasStaleMove = !!move && !matchesOriginal(booking, move.original)
      const placement = move && !hasStaleMove ? move.placement : slotFields(booking)
      const original = move?.original ?? { title, ...placement }
      return { ...booking, ...placement, booking, publicationItem: { id, original, placement }, hasStaleMove }
    })

    return proposed.map(request => {
      const eventConflicts = schedule.value?.events.filter(event => slotsOverlap(request, event)) ?? []
      const bookingConflicts = proposed.filter(other => other.id !== request.id && slotsOverlap(request, other))
      const conflicts = [...eventConflicts, ...bookingConflicts]
      return {
        ...withTimeMinutes(request),
        conflicts,
        hasConflict: conflicts.length > 0,
        canPublish: !request.hasStaleMove && eventConflicts.length === 0,
      }
    })
  })

  function canMove (item: ScheduleGridItem) {
    return 'applicantName' in item && !outdated.value.some(move => move.id === item.id)
  }

  function stage (item: ScheduleGridItem, placement: BookingSlot) {
    if ('applicantName' in item && item.date === date.value) store.stage(ownerId, item, placement)
  }

  function remove (ids: string[]) {
    store.remove(ownerId, ids)
  }

  function clear () {
    store.clear(ownerId)
  }

  function publicationConflict (items: BookingPublicationInput['items']) {
    for (const { id, original, placement } of items) {
      const booking = bookings.value.find(booking => booking.id === id)
      if (!matchesOriginal(booking, original)) return `Заявка «${original.title}» изменилась или уже рассмотрена.`
      const event = schedule.value?.events.find(event => slotsOverlap(event, placement))
      if (event) return `Заявка «${original.title}» пересекается с мероприятием «${event.title}».`
    }
    return 'Расписание изменилось. Проверьте выбранные заявки.'
  }

  return { requests, moveCount, outdated, canMove, stage, remove, clear, publicationConflict }
}
