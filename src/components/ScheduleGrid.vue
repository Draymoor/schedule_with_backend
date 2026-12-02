<script setup lang="ts">
import { computed } from 'vue'

import EventCard from './EventCard.vue'

import { timeLabel } from '../lib/calendar.ts'

import type { ScheduleEvent, ScheduleGridItem, ScheduleRoom } from '../types/schedule.ts'

const props = defineProps<{
  rooms: ScheduleRoom[]
  items: ScheduleGridItem[]
}>()
defineEmits<{
  select: [event: ScheduleEvent]
  editBooking: [id: string]
}>()

const startHour = computed(() => {
  const firstMinute = props.items.reduce((first, item) => Math.min(first, item.startMinutes), 8 * 60)
  return Math.floor(firstMinute / 60)
})
const endHour = 24
const hourHeight = 56
const edgeOffset = 8
const contentHeight = computed(() => (endHour - startHour.value) * hourHeight + edgeOffset * 2)
const hours = computed(() => Array.from({ length: endHour - startHour.value + 1 }, (_, index) => startHour.value + index))

interface OverlapGroup {
  startMinutes: number
  laneEnds: number[]
  cards: { item: ScheduleGridItem, lane: number }[]
}

function groupItems (items: ScheduleGridItem[]) {
  const groups: OverlapGroup[] = []
  for (const item of items.sort((a, b) => a.startMinutes - b.startMinutes)) {
    let group = groups.at(-1)
    if (!group || group.laneEnds.every(end => end <= item.startMinutes)) {
      group = { startMinutes: item.startMinutes, laneEnds: [], cards: [] }
      groups.push(group)
    }

    const freeLane = group.laneEnds.findIndex(end => end <= item.startMinutes)
    const lane = freeLane === -1 ? group.laneEnds.length : freeLane
    group.laneEnds[lane] = item.endMinutes
    group.cards.push({ item, lane })
  }
  return groups
}

const columns = computed(() => props.rooms.map(room => {
  const items = props.items.filter(item => item.roomId === room.id)
  const groups = groupItems(items)
  const laneCount = Math.max(1, ...groups.map(group => group.laneEnds.length))
  const minWidth = laneCount === 1 ? 160 : Math.min(320, 64 * (laneCount + 1))
  return { room, groups, minWidth }
}))

const gridTemplateColumns = computed(() => [
  '52px',
  ...columns.value.map(column => `minmax(${column.minWidth}px, 1fr)`),
].join(' '))

function timePosition (minutes: number) {
  return edgeOffset + (minutes / 60 - startHour.value) * hourHeight
}

function cardStyle ({ startMinutes, endMinutes }: ScheduleGridItem, lane: number, laneCount: number) {
  const laneOffset = (index: number) => `calc(4px + (100% - 4px) * ${index / laneCount})`
  return {
    top: `${timePosition(startMinutes)}px`,
    height: `${(endMinutes - startMinutes) / 60 * hourHeight - 4}px`,
    left: laneOffset(lane),
    right: laneOffset(laneCount - lane - 1),
  }
}
</script>

<template>
  <section class="schedule-grid">
    <div
      class="schedule-grid__content"
      :style="{ gridTemplateColumns }"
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
        <template
          v-for="group in column.groups"
          :key="group.startMinutes"
        >
          <EventCard
            v-for="{ item, lane } in group.cards"
            :key="`${'status' in item ? 'booking' : 'event'}:${item.id}`"
            :item="item"
            :compact="group.laneEnds.length > 1"
            :style="cardStyle(item, lane, group.laneEnds.length)"
            @select="$emit('select', $event)"
            @edit-booking="$emit('editBooking', $event)"
          />
        </template>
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
