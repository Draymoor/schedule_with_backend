<script setup lang="ts">
import { computed } from 'vue'

import BookingReviewBar from './BookingReviewBar.vue'
import ScheduleGrid from './ScheduleGrid.vue'
import UiBanner from './UiBanner.vue'
import WeekNavigation from './WeekNavigation.vue'

import { useOrganizerBookings } from '../composables/useOrganizerBookings.ts'
import { weekStart, withTimeMinutes } from '../lib/calendar.ts'

import type { ScheduleEvent, ScheduleGridItem, ScheduleRoom } from '../types/schedule.ts'

const date = defineModel<string>('date', { required: true })
const props = defineProps<{
  schedule?: { rooms: ScheduleRoom[], events: Extract<ScheduleGridItem, ScheduleEvent>[] } | null
  loading: boolean
  failed: boolean
}>()
defineEmits<{ exit: [], retrySchedule: [], select: [event: ScheduleEvent] }>()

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

const requests = computed(() => bookings.value
  .filter(booking => booking.date === date.value)
  .map(booking => ({
    ...withTimeMinutes(booking),
    hasConflict: props.schedule?.events.some(event =>
      event.roomId === booking.roomId && event.startTime < booking.endTime && booking.startTime < event.endTime
    ) ?? false,
  })))
const items = computed(() => [...(props.schedule?.events ?? []), ...requests.value])
const publishable = computed(() => {
  if (!props.schedule || props.failed || count.value === undefined) return undefined

  return requests.value.filter(request => !request.hasConflict).length
})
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
    v-if="failed"
    state="error"
    text="Не удалось загрузить расписание"
    action-label="Повторить"
    @action="$emit('retrySchedule')"
  />
  <UiBanner
    v-if="error"
    state="error"
    text="Не удалось загрузить входящие заявки"
    action-label="Повторить"
    @action="refresh()"
  />

  <ScheduleGrid
    :rooms="schedule?.rooms ?? []"
    :items="items"
    :loading="loading"
    @select="$emit('select', $event)"
  />

  <BookingReviewBar
    :count="count"
    :other-days="otherDays"
    :publishable="publishable"
    @exit="$emit('exit')"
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
</style>
