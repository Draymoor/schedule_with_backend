import { computed, type Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { useSessionStore } from '../stores/session.ts'
import { useBookingDraftStore } from '../stores/booking-drafts.ts'
import { ApiError, requestJson } from '../api.ts'
import { draftSlotFields } from '../lib/booking-draft.ts'
import { bookingSlotSchema } from '../lib/booking-form.ts'
import { weekStart, withTimeMinutes } from '../lib/calendar.ts'

import type { BookingDraft } from '../types/booking-draft.ts'
import type { ActiveScheduleBooking, ScheduleBooking, ScheduleDay, ScheduleGridDraft, ScheduleRoom } from '../types/schedule.ts'

function getMyBookings (weekStart: string, signal: AbortSignal) {
  const params = new URLSearchParams({ weekStart })
  return requestJson<ScheduleBooking[]>(`/me/bookings?${params}`, { signal })
}

function draftItemsForDay (drafts: BookingDraft[], date: string, rooms: ScheduleRoom[]) {
  const items: ScheduleGridDraft[] = []
  for (const draft of drafts) {
    for (const index of [...draft.slots.keys(), null]) {
      const fields = draftSlotFields(draft, index)
      if (fields?.date !== date || !rooms.some(room => room.id === fields.roomId)) continue
      if (!bookingSlotSchema.safeParse(fields).success) continue

      const slot = index ?? 'fields'
      items.push({
        ...fields,
        id: `${draft.id}:${slot}`,
        draftId: draft.id,
        slot,
        title: draft.title.trim() || 'Без названия',
        status: 'draft',
      })
    }
  }
  return items.map(withTimeMinutes)
}

export function useMyBookings (date: Ref<string>, schedule: Ref<ScheduleDay | null | undefined>, active: Ref<boolean>) {
  const session = useSessionStore()
  const userId = computed(() => session.user?.id ?? null)
  const enabled = computed(() => active.value && userId.value !== null && !session.pending)

  const draftStore = useBookingDraftStore()
  const week = computed(() => weekStart(date.value))
  const query = useQuery({
    queryKey: ['bookings', week, userId] as const,
    enabled,
    queryFn: async ({ queryKey: [, weekStart], signal }) => {
      try {
        return await getMyBookings(weekStart, signal)
      } catch (error) {
        signal.throwIfAborted()
        if (error instanceof ApiError && error.status === 401) await session.refresh()
        throw error
      }
    },
    retry: false,
    networkMode: 'always',
  })

  const items = computed(() => {
    const day = schedule.value
    const ownerId = userId.value
    if (!day || !enabled.value || ownerId === null) return []

    const bookings = query.isError.value ? [] : query.data.value ?? []
    const activeBookings = bookings.filter((booking): booking is ActiveScheduleBooking => {
      if (booking.date !== date.value) return false
      if (booking.status === 'pending') return true

      return booking.status === 'confirmed' && !day.events.some(event => event.id === booking.eventId)
    })
    const drafts = draftItemsForDay(draftStore.list(ownerId), date.value, day.rooms)

    return [...activeBookings.map(withTimeMinutes), ...drafts]
  })

  return {
    items,
    loading: computed(() => enabled.value && query.isPending.value),
    error: computed(() => enabled.value ? query.error.value : null),
    refresh: query.refetch,
  }
}
