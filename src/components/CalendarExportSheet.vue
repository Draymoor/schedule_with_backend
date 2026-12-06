<script setup lang="ts">
import { computed } from 'vue'

import UiButton from './UiButton.vue'
import UiSheet from './UiSheet.vue'

import { generateCalendar } from '../lib/calendar-export.ts'
import { fullDate } from '../lib/calendar.ts'
import { formatCount } from '../lib/format-count.ts'

import type { ScheduleEvent, ScheduleRoom } from '../types/schedule.ts'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  events: ScheduleEvent[]
  rooms: ScheduleRoom[]
}>()
const emit = defineEmits<{ downloaded: [] }>()

const description = computed(() => {
  const count = formatCount(props.events.length, 'мероприятие', 'мероприятия', 'мероприятий')
  return `${count} · файл .ics`
})
const roomNames = computed(() => new Map(props.rooms.map(room => [room.id, room.name])))
const multipleDays = computed(() => props.events.some(event => event.date !== props.events[0]?.date))

function download () {
  if (!props.events.length) return

  const contents = generateCalendar(props.events, props.rooms)
  const file = new Blob([contents], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = 'chronograph.ics'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  emit('downloaded')
}
</script>

<template>
  <UiSheet
    v-model:open="open"
    title="Экспорт в календарь"
    :description="description"
    content-class="calendar-export-sheet"
    hide-close
  >
    <ul class="export-list">
      <li
        v-for="event in events"
        :key="event.id"
      >
        <h3>{{ event.title }}</h3>
        <p>
          <template v-if="multipleDays">
            {{ fullDate(event.date) }} ·
          </template>
          {{ event.startTime }}–{{ event.endTime }} · {{ roomNames.get(event.roomId) ?? event.roomId }} · {{ event.responsible }}
        </p>
      </li>
    </ul>

    <template #actions>
      <UiButton
        :disabled="!events.length"
        @click="download"
      >
        Скачать .ics
      </UiButton>
    </template>
  </UiSheet>
</template>

<style scoped>
:global(.ui-dialog.calendar-export-sheet) {
  padding-top: var(--space-16-spacing);
}
:global(.calendar-export-sheet .ui-dialog__grabber) {
  width: var(--space-32-sizing);
  background: var(--color-border-strong);
}
:global(.calendar-export-sheet .ui-dialog__description),
.export-list p {
  font: var(--typography-body-small);
  color: var(--color-text-secondary);
}
.export-list {
  display: grid;
  gap: var(--space-8-spacing);
  margin: 0;
  padding: 0;
  list-style: none;
}
.export-list li {
  display: grid;
  gap: var(--space-4-spacing);
  min-width: 0;
  padding: var(--space-12-spacing);
  border-radius: var(--radius-12);
  box-shadow: inset 0 0 0 1px var(--color-border);
  overflow-wrap: anywhere;
}
</style>
