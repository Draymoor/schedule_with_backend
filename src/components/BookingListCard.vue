<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import UiBadge from './UiBadge.vue'

import { localDate } from '../lib/calendar.ts'

import type { BookingEditInput, ScheduleBooking, ScheduleRoom } from '../types/schedule.ts'

const props = defineProps<{
  booking: BookingEditInput & { status: ScheduleBooking['status'] | 'draft' }
  rooms: ScheduleRoom[]
  to?: RouteLocationRaw
}>()
const intervalLabel = computed(() => {
  const { date, startTime, endTime } = props.booking
  const day = localDate(date)
  if (!day.isValid || !startTime || !endTime) return 'Выберите дату и время'
  return `${day.toFormat('ccc, d MMMM')} · ${startTime}–${endTime}`
})
const roomDescription = computed(() => {
  const room = props.rooms.find(room => room.id === props.booking.roomId)
  return room?.name ? `Аудитория ${room.name}` : 'Аудитория не выбрана'
})
</script>

<template>
  <component
    :is="to ? RouterLink : 'article'"
    :to="to"
    class="booking-card"
  >
    <h3 :class="{ 'booking-card__title--empty': !booking.title.trim() }">
      {{ booking.title.trim() || 'Без названия' }}
    </h3>
    <p>{{ intervalLabel }}</p>
    <div class="booking-card__footer">
      <span>
        {{ roomDescription }}
      </span>
      <UiBadge :value="booking.status" />
    </div>
  </component>
</template>

<style scoped>
.booking-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  width: 100%;
  min-width: 0;
  gap: 8px;
  padding: 16px;
  box-shadow: inset 0 0 0 1px var(--color-border);
  border-radius: var(--radius-12);
  background: var(--color-surface);
  color: var(--color-text-primary);
  text-decoration: none;
  text-align: left;
}
h3 {
  overflow-wrap: anywhere;
}
.booking-card__title--empty {
  color: var(--color-text-tertiary);
}
p,
.booking-card__footer {
  color: var(--color-text-secondary);
  font: var(--typography-body-small);
}
p::first-letter {
  text-transform: uppercase;
}
.booking-card__footer {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
}
.booking-card__footer > span:first-child {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
