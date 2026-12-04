<script setup lang="ts">
import { DialogDescription } from 'reka-ui'

import UiSheet from './UiSheet.vue'
import UiButton from './UiButton.vue'

import { fullDate } from '../lib/calendar.ts'

import type { ScheduleEvent } from '../types/schedule.ts'

const open = defineModel<boolean>('open', { default: false })
defineProps<{
  event: ScheduleEvent
  roomName?: string
}>()
</script>

<template>
  <UiSheet
    v-model:open="open"
    :title="`${event.startTime}–${event.endTime}`"
    title-size="display"
    close-variant="muted"
    :actions-layout="$slots.actions ? 'stack' : 'row'"
    content-class="event-details-sheet"
  >
    <DialogDescription as-child>
      <div class="event-details__subject">
        <p>{{ event.responsible }}</p>
        <h2>{{ event.title }}</h2>
      </div>
    </DialogDescription>
    <dl class="event-details__metadata">
      <div>
        <dt>Дата</dt>
        <dd>{{ fullDate(event.date) }}</dd>
      </div>
      <div v-if="roomName">
        <dt>Аудитория</dt>
        <dd>{{ roomName }}</dd>
      </div>
    </dl>
    <template #actions>
      <slot name="actions">
        <UiButton
          variant="secondary"
          @click="open = false"
        >
          Закрыть
        </UiButton>
      </slot>
    </template>
  </UiSheet>
</template>

<style>
.event-details-sheet {
  padding-top: var(--space-16-spacing);
}
.event-details-sheet .ui-dialog__grabber {
  width: var(--space-32-sizing);
  background: var(--color-border-strong);
}
.event-details-sheet .ui-dialog__header {
  min-height: 56px;
}
.event-details-sheet .ui-dialog__header .ui-icon-button {
  border-radius: var(--radius-full);
}
.event-details-sheet.ui-dialog--stack-actions .ui-dialog__actions {
  padding-inline: var(--space-4-spacing);
}
.event-details__subject {
  display: flex;
  flex-direction: column;
  gap: var(--space-4-spacing);
  min-height: 62px;
  overflow-wrap: anywhere;
}
.event-details__subject p {
  color: var(--color-text-secondary);
  font: var(--typography-body-default);
}
.event-details__subject h2 {
  font: var(--typography-heading-screen);
}
.event-details__metadata {
  display: flex;
  flex-direction: column;
  gap: var(--space-8-spacing);
  margin: 0;
}
.event-details__metadata div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-16-spacing);
}
.event-details__metadata dt {
  font: var(--typography-body-small);
  color: var(--color-text-secondary);
}
.event-details__metadata dd {
  margin: 0;
  text-align: right;
  font: var(--typography-body-default);
}
</style>
