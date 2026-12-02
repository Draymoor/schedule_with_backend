<script setup lang="ts">
import { computed } from 'vue'

import type { ScheduleEvent, ScheduleGridItem } from '../types/schedule.ts'

const props = defineProps<{ item: ScheduleGridItem, compact?: boolean }>()
const emit = defineEmits<{
  select: [event: ScheduleEvent]
  editBooking: [id: string]
}>()

const bookingLabels = {
  confirmed: 'Моя бронь',
  pending: 'На согласовании',
}

const personalStatus = computed(() => {
  const item = props.item
  if ('status' in item) return item.status
  return item.isMine ? 'confirmed' : null
})

const title = computed(() => {
  const item = props.item
  const detail = 'status' in item ? bookingLabels[item.status] : item.responsible
  return `${item.startTime}–${item.endTime} · ${item.title} · ${detail}`
})

const timeLabel = computed(() => {
  const { startTime, endTime } = props.item
  if (!props.compact) return `${startTime}–${endTime}`
  return `${startTime.replace(/:00$/, '')}–${endTime.replace(/:00$/, '')}`
})

function selectItem () {
  const item = props.item
  if ('status' in item) {
    if (item.status === 'pending') emit('editBooking', item.id)
  } else {
    emit('select', item)
  }
}
</script>

<template>
  <button
    class="event-card"
    type="button"
    :class="personalStatus && ['event-card--personal', `event-card--${personalStatus}`]"
    :title="title"
    @click="selectItem"
  >
    <span class="event-card__time">{{ timeLabel }}</span>
    <span
      v-if="!personalStatus && 'responsible' in item"
      class="event-card__responsible"
    >{{ item.responsible }}</span>
    <span class="event-card__title">{{ item.title }}</span>
    <span
      v-if="personalStatus"
      class="event-card__status"
    >{{ bookingLabels[personalStatus] }}</span>
  </button>
</template>

<style scoped>
.event-card {
  position: absolute;
  left: 4px;
  right: 4px;
  display: flex;
  flex-direction: column;
  gap: var(--space-4-spacing);
  text-align: left;
  padding: var(--space-8-spacing);
  border: 1px solid var(--color-status-confirmed);
  border-radius: var(--radius-8);
  color: var(--color-text-primary);
  background: var(--color-status-confirmed-bg);
  overflow: hidden;
  min-width: 0;
}
.event-card__time {
  flex: none;
  font: var(--typography-time);
  color: var(--color-status-confirmed);
}
.event-card__responsible {
  font: var(--typography-responsible);
}
.event-card__title {
  font: var(--typography-body-small);
  color: var(--color-text-secondary);
}
.event-card--personal {
  border-color: var(--color-accent);
  padding: var(--space-4-spacing) var(--space-8-spacing);
  gap: var(--space-2-spacing);
}
.event-card--personal .event-card__title {
  font: var(--typography-responsible);
  color: inherit;
  overflow: hidden;
}
.event-card--personal .event-card__time {
  color: inherit;
  white-space: nowrap;
}
.event-card__status {
  flex: none;
  font: var(--typography-caption);
}
.event-card--confirmed {
  background: var(--color-accent);
  color: var(--color-on-accent);
}
.event-card--pending {
  background: var(--color-accent-soft);
}
.event-card--pending .event-card__status {
  color: var(--color-accent);
}
</style>
