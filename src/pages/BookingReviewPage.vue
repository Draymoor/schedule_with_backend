<script setup lang="ts">
import { computed, onScopeDispose, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { refAutoReset } from '@vueuse/core'

import BookingPlacementSheet from '../components/BookingPlacementSheet.vue'
import BookingPublicationSheet from '../components/BookingPublicationSheet.vue'
import BookingReviewBar from '../components/BookingReviewBar.vue'
import ScheduleGrid from '../components/ScheduleGrid.vue'
import UiBanner from '../components/UiBanner.vue'
import WeekNavigation from '../components/WeekNavigation.vue'

import { useOrganizerBookings } from '../composables/useOrganizerBookings.ts'
import { useBookingPlacement } from '../composables/useBookingPlacement.ts'
import { useBookingPublication } from '../composables/useBookingPublication.ts'
import { useBookingRejection } from '../composables/useBookingRejection.ts'
import { useScheduleLayout } from '../composables/useScheduleLayout.ts'
import { slotsOverlap } from '../lib/booking-form.ts'
import { weekStart, withTimeMinutes } from '../lib/calendar.ts'
import { formatCount } from '../lib/format-count.ts'

import type { BookingSlot, OrganizerBooking, ScheduleEvent } from '../types/schedule.ts'

defineEmits<{ select: [event: ScheduleEvent] }>()

const route = useRoute()
const router = useRouter()
const { date, schedule, loading, error: scheduleError, refresh: refreshSchedule } = useScheduleLayout()

const week = computed(() => weekStart(date.value))
const { bookings, loading: bookingsLoading, error, refresh } = useOrganizerBookings(week)

const counts = computed(() => {
  const result: Record<string, number> = {}
  for (const booking of bookings.value) {
    result[booking.date] = (result[booking.date] ?? 0) + 1
  }
  return result
})
const otherDays = computed(() => Object.keys(counts.value).filter(day => day !== date.value).length)
const count = computed(() => bookingsLoading.value || error.value ? undefined : counts.value[date.value] ?? 0)

const requests = computed(() => {
  const dayBookings = bookings.value.filter(booking => booking.date === date.value)
  const events = schedule.value?.events ?? []

  return dayBookings.map(booking => {
    const eventConflicts = events.filter(event => slotsOverlap(booking, event))
    const bookingConflicts = dayBookings.filter(other => other.id !== booking.id && slotsOverlap(booking, other))
    const conflicts = [...eventConflicts, ...bookingConflicts]

    return {
      ...withTimeMinutes(booking),
      conflicts,
      hasConflict: conflicts.length > 0,
      hasEventConflict: eventConflicts.length > 0,
    }
  })
})
const items = computed(() => [...(schedule.value?.events ?? []), ...requests.value])
const conflicts = computed(() => requests.value.filter(request => request.hasConflict).length)
const publishable = computed(() => {
  if (!schedule.value || scheduleError.value || count.value === undefined) return undefined

  return requests.value.filter(request => !request.hasEventConflict).length
})

const { publish, pending, error: publishError, stale, reset } = useBookingPublication()
const publication = shallowRef<typeof requests.value>()
const notice = refAutoReset('', 4000)

const { save, saving, error: placementError, stale: placementStale, reset: resetPlacement } = useBookingPlacement()
const { reject, rejecting, error: rejectionError, stale: rejectionStale, reset: resetRejection } = useBookingRejection()
const editing = shallowRef<(typeof requests.value)[number]>()

onScopeDispose(() => { editing.value = undefined })

watch(date, () => {
  editing.value = undefined
  resetPlacement()
  resetRejection()
  publication.value = undefined
  notice.value = ''
  reset()
})

function openPlacement (id: string) {
  const booking = requests.value.find(item => item.id === id)
  if (!booking) return

  resetPlacement()
  resetRejection()
  editing.value = booking
}

async function savePlacement (placement: BookingSlot) {
  const sheet = editing.value
  if (!sheet) return

  const saved = await save(sheet, placement)
  if (editing.value !== sheet) return

  if (saved) {
    editing.value = undefined
    date.value = saved.date
  } else if (placementStale.value) {
    editing.value = undefined
  }
}

async function confirmRejection () {
  const booking = editing.value
  if (!booking) return

  const rejected = await reject(booking)
  if (editing.value !== booking) return

  if (rejected) {
    editing.value = undefined
    notice.value = 'Заявка отклонена'
  } else if (rejectionStale.value) {
    editing.value = undefined
  }
}

function openPublication () {
  if (!publishable.value || pending.value) return

  reset()
  notice.value = ''
  publication.value = requests.value
}

async function confirmPublication (selected: OrganizerBooking[]) {
  const sheet = publication.value
  const published = await publish(selected)
  if (sheet !== publication.value) return

  if (published !== undefined) {
    publication.value = undefined
    notice.value = `Опубликовано ${formatCount(published, 'мероприятие', 'мероприятия', 'мероприятий')}`
  } else if (stale.value) {
    publication.value = undefined
  }
}
</script>

<template>
  <WeekNavigation
    v-model="date"
    :counts="counts"
  />
  <div class="review-toolbar">
    Аудитории
  </div>

  <UiBanner
    v-if="scheduleError"
    state="error"
    text="Не удалось загрузить расписание"
    action-label="Повторить"
    @action="refreshSchedule()"
  />
  <UiBanner
    v-if="error"
    state="error"
    text="Не удалось загрузить входящие заявки"
    action-label="Повторить"
    @action="refresh()"
  />
  <UiBanner
    v-if="stale && !publication"
    state="stale"
    text="Заявки или расписание изменились. Проверьте выбор перед публикацией."
  />
  <UiBanner
    v-if="(placementStale || rejectionStale) && !editing"
    state="stale"
    text="Заявка изменилась или уже рассмотрена. Проверьте обновлённую сетку."
  />

  <ScheduleGrid
    :rooms="schedule?.rooms ?? []"
    :items="items"
    :loading="loading"
    @select="$emit('select', $event)"
    @edit-booking="openPlacement"
  />

  <BookingReviewBar
    :count="count"
    :other-days="otherDays"
    :conflicts="conflicts"
    :publishable="publishable"
    @exit="router.push({ name: 'schedule', query: { ...route.query, date }, hash: route.hash })"
    @publish="openPublication"
  />

  <div
    v-if="notice"
    class="review-notice"
  >
    {{ notice }}
  </div>

  <BookingPlacementSheet
    v-if="editing"
    open
    :booking="editing"
    :rooms="schedule?.rooms ?? []"
    :conflicts="editing.conflicts"
    :saving="saving"
    :error="placementError?.message"
    :rejecting="rejecting"
    :rejection-error="rejectionError?.message"
    @save="savePlacement"
    @start-rejection="resetRejection"
    @reject="confirmRejection"
    @update:open="editing = undefined"
  />

  <BookingPublicationSheet
    v-if="publication"
    open
    :bookings="publication"
    :rooms="schedule?.rooms ?? []"
    :pending="pending"
    :error="publishError?.message ?? ''"
    :unavailable="publishable === undefined"
    @confirm="confirmPublication"
    @update:open="publication = undefined"
  />
</template>

<style scoped>
.review-toolbar {
  display: flex;
  align-items: center;
  flex: none;
  height: 40px;
  padding-inline: var(--space-16-spacing);
  color: var(--color-text-secondary);
  font: var(--typography-label);
}
.review-notice {
  position: absolute;
  inset-inline: var(--space-16-spacing);
  bottom: 112px;
  z-index: 4;
  max-width: 560px;
  margin-inline: auto;
  padding: var(--space-12-spacing) var(--space-16-spacing);
  border-radius: var(--radius-12);
  box-shadow: var(--shadow-sheet);
  color: var(--color-on-accent);
  background: var(--color-text-primary);
  font: var(--typography-button);
  text-align: center;
  pointer-events: none;
}
</style>
