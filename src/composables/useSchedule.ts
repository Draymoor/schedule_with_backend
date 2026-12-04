import { useQuery } from '@tanstack/vue-query'
import { computed, shallowRef, watch, type Ref } from 'vue'
import { storeToRefs } from 'pinia'

import { useMyBookings } from './useMyBookings.ts'

import { useSessionStore } from '../stores/session.ts'
import { useConnectionStore } from '../stores/connection.ts'
import { useBookingDraftStore } from '../stores/booking-drafts.ts'

import { requestJson } from '../api.ts'
import { draftSlotFields } from '../lib/booking-draft.ts'
import { bookingSlotSchema } from '../lib/booking-form.ts'
import { weekStart, withTimeMinutes } from '../lib/calendar.ts'
import { readCachedSchedule, saveCachedWeek } from '../lib/schedule-cache.ts'

import type { BookingDraft } from '../types/booking-draft.ts'
import type { ActiveScheduleBooking, ScheduleGridDraft, ScheduleResponse, ScheduleRoom } from '../types/schedule.ts'

function getSchedule (weekStart: string, signal: AbortSignal, onNetworkError: () => void) {
  const params = new URLSearchParams({ weekStart })
  return requestJson<ScheduleResponse>(`/schedule?${params}`, { signal, onNetworkError })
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

export function useSchedule (date: Ref<string>, includeMyBookings: Ref<boolean>) {
  const selectedWeekStart = computed(() => weekStart(date.value))

  const { sessionChecked, user, pending } = storeToRefs(useSessionStore())
  const draftStore = useBookingDraftStore()
  const {
    bookings,
    loading: bookingsLoading,
    error: bookingsError,
    refresh: refreshBookings,
  } = useMyBookings(selectedWeekStart, date, includeMyBookings)

  const connection = useConnectionStore()
  const { offline } = storeToRefs(connection)
  const { markOffline } = connection

  const canFetchSchedule = computed(() => sessionChecked.value && !offline.value)

  const weeklyScheduleQuery = useQuery({
    queryKey: ['schedule', selectedWeekStart] as const,
    enabled: canFetchSchedule,
    queryFn: async ({ queryKey: [, weekStart], signal }) => {
      const schedule = await getSchedule(weekStart, signal, markOffline)
      signal.throwIfAborted()

      await saveCachedWeek(weekStart, schedule)
      return schedule
    },
    retry: false,
    networkMode: 'always',
    refetchOnMount: false,
  })

  const cachedDay = shallowRef<Awaited<ReturnType<typeof readCachedSchedule>>>()
  watch([offline, date], async ([disconnected, selectedDate], _, onCleanup) => {
    cachedDay.value = undefined
    if (!disconnected) return

    let active = true
    onCleanup(() => { active = false })

    const cached = await readCachedSchedule(selectedDate)
    if (active) cachedDay.value = cached
  }, { immediate: true })

  const publicDay = computed(() => {
    const source = offline.value ? cachedDay.value : weeklyScheduleQuery.data.value
    if (!source) return source

    const events = source.events
      .filter(event => event.date === date.value)
      .map(event => ({
        ...withTimeMinutes(event),
        isMine: user.value !== null && event.ownerId === user.value.id,
      }))

    return { rooms: source.rooms, events }
  })

  const schedule = computed(() => {
    const day = publicDay.value
    if (!day) return day

    const activeBookings = bookings.value.filter((booking): booking is ActiveScheduleBooking =>
      booking.status === 'pending' ||
      (booking.status === 'confirmed' && !day.events.some(event => event.id === booking.eventId))
    )
    const drafts = includeMyBookings.value && user.value && !pending.value
      ? draftItemsForDay(draftStore.list(user.value.id), date.value, day.rooms)
      : []

    return { ...day, bookings: activeBookings.map(withTimeMinutes), drafts }
  })

  return {
    schedule,
    offline,
    savedAt: computed(() => cachedDay.value?.savedAt ?? null),
    cacheMiss: computed(() => offline.value && cachedDay.value === null),
    loading: computed(() => offline.value ? cachedDay.value === undefined : weeklyScheduleQuery.isPending.value),
    error: computed(() => offline.value ? null : weeklyScheduleQuery.error.value),
    refresh: weeklyScheduleQuery.refetch,
    bookingsLoading,
    bookingsError,
    refreshBookings,
  }
}
