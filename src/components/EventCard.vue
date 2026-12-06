<script setup lang="ts">
import { computed } from 'vue'

import UiIcon from './UiIcon.vue'

import type { ScheduleEvent, ScheduleGridDraft, ScheduleGridItem } from '../types/schedule.ts'

const props = withDefaults(defineProps<{
  item: ScheduleGridItem
  compact?: boolean
  movable?: boolean
  selected?: boolean
}>(), { selected: undefined })
const emit = defineEmits<{
  select: [event: ScheduleEvent]
  editBooking: [id: string]
  editDraft: [draft: ScheduleGridDraft]
}>()

const bookingLabels = {
  confirmed: 'Моя бронь',
  pending: 'На согласовании',
  draft: 'Черновик',
}

const request = computed(() => 'applicantName' in props.item ? props.item : null)
const hasConflict = computed(() => 'hasConflict' in props.item && props.item.hasConflict)
const personalStatus = computed(() => {
  const item = props.item
  if ('status' in item) return item.status
  return item.isMine && props.selected === undefined ? 'confirmed' : null
})

const title = computed(() => {
  const item = props.item
  const parts = [`${item.startTime}–${item.endTime}`]
  if ('applicantName' in item) {
    parts.push(item.applicantName, item.title)
  } else {
    parts.push(item.title, 'status' in item ? bookingLabels[item.status] : item.responsible)
  }
  if (hasConflict.value) parts.push('Пересечение')
  return parts.join(' · ')
})

const timeLabel = computed(() => {
  const { startTime, endTime } = props.item
  if (!props.compact || request.value) return `${startTime}–${endTime}`
  return `${startTime.replace(/:00$/, '')}–${endTime.replace(/:00$/, '')}`
})

function selectItem () {
  const item = props.item
  if (!('status' in item)) {
    emit('select', item)
  } else if (item.status === 'draft') {
    emit('editDraft', item)
  } else if (item.status === 'pending') {
    emit('editBooking', item.id)
  }
}
</script>

<template>
  <button
    type="button"
    class="event-card"
    :class="[
      { 'event-card--request': request, 'event-card--conflict': hasConflict },
      !request && personalStatus && ['event-card--personal', `event-card--${personalStatus}`],
    ]"
    :data-selected="selected"
    :data-move-id="movable ? item.id : undefined"
    :title="title"
    @click="selectItem"
  >
    <span class="event-card__header">
      <span class="event-card__time">{{ timeLabel }}</span>
      <span
        v-if="selected !== undefined"
        class="event-card__checkbox"
      >
        <UiIcon
          v-if="selected"
          name="check"
          :size="10"
        />
      </span>
      <UiIcon
        v-else-if="hasConflict"
        name="alert-triangle"
        :size="14"
      />
    </span>

    <template v-if="request">
      <span class="event-card__responsible">{{ request.applicantName }}</span>
      <span class="event-card__title">{{ request.title }}</span>
    </template>

    <template v-else>
      <span
        v-if="!personalStatus && 'responsible' in item"
        class="event-card__responsible"
      >{{ item.responsible }}</span>
      <span class="event-card__title">{{ item.title }}</span>
      <span
        v-if="personalStatus"
        class="event-card__status"
      >{{ bookingLabels[personalStatus] }}</span>
    </template>

    <span
      v-if="movable"
      class="event-card__drag-handle"
    >
      <UiIcon
        name="grip-vertical"
        :size="16"
      />
    </span>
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
.event-card--draft {
  color: var(--color-text-secondary);
  border: 1px dashed var(--color-border-strong);
  background: var(--color-surface-muted);
}
.event-card--draft .event-card__status {
  color: var(--color-text-primary);
}
.event-card--request {
  gap: var(--space-2-spacing);
  padding: var(--space-4-spacing) 6px;
  border: 1.5px dashed var(--color-accent);
  background: var(--color-accent-soft);
}
.event-card--conflict {
  border-color: var(--color-status-pending);
  background: var(--color-collision-bg);
  color: var(--color-text-primary);
}
.event-card__header {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4-spacing);
  min-height: 14px;
}
.event-card__header .event-card__time {
  flex: 0 1 auto;
  overflow: hidden;
  white-space: nowrap;
}
.event-card--request .event-card__time {
  color: inherit;
}
.event-card--conflict .event-card__header,
.event-card--conflict .event-card__time {
  color: var(--color-status-pending);
}
.event-card--request .event-card__title {
  font: var(--typography-caption);
}
.event-card[data-selected] {
  gap: 0;
  padding: var(--space-4-spacing);
}
.event-card[data-selected] .event-card__title {
  font: var(--typography-caption);
}
.event-card__checkbox {
  display: grid;
  flex: none;
  place-items: center;
  width: 16px;
  height: 16px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-4);
  background: var(--color-surface);
}
.event-card[data-selected="true"],
.event-card[data-selected="true"] .event-card__checkbox {
  border-color: var(--color-accent);
}
.event-card[data-selected="true"] .event-card__checkbox {
  background: var(--color-accent);
  color: var(--color-on-accent);
}
.event-card[data-move-id] {
  cursor: grab;
  user-select: none;
}
.event-card__drag-handle {
  display: none;
}
@media (any-pointer: coarse) {
  .event-card[data-move-id] {
    padding-inline-end: var(--space-24-spacing);
  }
  .event-card__drag-handle {
    position: absolute;
    inset-block: 0;
    right: 0;
    width: var(--space-24-spacing);
    display: grid;
    place-items: center;
    color: var(--color-text-secondary);
    touch-action: none;
  }
}
</style>
