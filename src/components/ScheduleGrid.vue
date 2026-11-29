<script setup lang="ts">
import { computed } from 'vue'

import EventCard from './EventCard.vue'

import { timeMinutes, timeLabel } from '../lib/calendar.ts'

import type { ScheduleEvent, ScheduleRoom } from '../types/schedule.ts'

const props = defineProps<{
  rooms: ScheduleRoom[]
  events: ScheduleEvent[]
}>()
defineEmits<{ select: [event: ScheduleEvent] }>()

const startHour = 8
const endHour = 24
const hourHeight = 56
const edgeOffset = 8
const contentHeight = (endHour - startHour) * hourHeight + edgeOffset * 2
const hours = Array.from({ length: endHour - startHour + 1 }, (_, index) => startHour + index)
const columns = computed(() => props.rooms.map(room => ({
  room,
  events: props.events.filter(event => event.roomId === room.id),
})))

function timePosition (minutes: number) {
  return edgeOffset + (minutes / 60 - startHour) * hourHeight
}

function eventStyle (event: ScheduleEvent) {
  const start = timeMinutes(event.startTime)
  const end = timeMinutes(event.endTime)
  return {
    top: `${timePosition(start)}px`,
    height: `${(end - start) / 60 * hourHeight - 4}px`,
  }
}
</script>

<template>
  <section class="schedule-grid">
    <div
      class="schedule-grid__content"
      :style="{
        gridTemplateColumns: `52px repeat(${rooms.length}, minmax(160px, 1fr))`,
      }"
    >
      <div class="schedule-grid__corner" />
      <h2
        v-for="room in rooms"
        :key="room.id"
        class="schedule-grid__heading"
      >
        {{ room.name }}
      </h2>
      <div
        class="schedule-grid__times"
        :style="{ height: `${contentHeight}px` }"
      >
        <span
          v-for="hour in hours"
          :key="hour"
          :style="{ top: `${timePosition(hour * 60)}px` }"
        >{{ timeLabel(hour * 60) }}</span>
      </div>
      <div
        v-for="column in columns"
        :key="column.room.id"
        class="schedule-grid__column"
      >
        <div
          v-for="hour in hours"
          :key="hour"
          class="schedule-grid__line"
          :style="{ top: `${timePosition(hour * 60)}px` }"
        />
        <EventCard
          v-for="event in column.events"
          :key="event.id"
          :event="event"
          :style="eventStyle(event)"
          @select="$emit('select', $event)"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.schedule-grid {
  flex: 1;
  min-height: 0;
  overflow: auto;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  scrollbar-color: var(--color-border-strong) var(--color-surface-muted);
  scrollbar-width: thin;
}
.schedule-grid__content {
  display: grid;
  width: max-content;
  min-width: 100%;
}
.schedule-grid__heading,
.schedule-grid__corner {
  position: sticky;
  top: 0;
  z-index: 2;
  height: 40px;
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}
.schedule-grid__heading {
  display: grid;
  place-items: center;
  border-left: 1px solid var(--color-border);
  font: var(--typography-label);
}
.schedule-grid__corner {
  left: 0;
  z-index: 3;
}
.schedule-grid__times {
  position: sticky;
  left: 0;
  z-index: 1;
  background: var(--color-surface);
}
.schedule-grid__times span {
  position: absolute;
  right: var(--space-8-spacing);
  transform: translateY(-50%);
  text-align: right;
  font: var(--typography-caption);
  color: var(--color-text-tertiary);
}
.schedule-grid__column {
  position: relative;
  border-left: 1px solid var(--color-border);
}
.schedule-grid__line {
  position: absolute;
  left: 0;
  right: 0;
  height: 1px;
  background: var(--color-border);
}
</style>
