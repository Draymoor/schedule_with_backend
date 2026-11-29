<script setup lang="ts">
import type { ScheduleEvent } from '../types/schedule.ts'

defineProps<{ event: ScheduleEvent }>()
defineEmits<{ select: [event: ScheduleEvent] }>()
</script>

<template>
  <button
    class="event-card"
    type="button"
    :title="`${event.startTime}–${event.endTime} · ${event.title} · ${event.responsible}`"
    @click="$emit('select', event)"
  >
    <span class="event-card__time">{{ event.startTime }}–{{ event.endTime }}</span>
    <span class="event-card__responsible">{{ event.responsible }}</span>
    <span class="event-card__title">{{ event.title }}</span>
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
</style>
