<script setup lang="ts">
import { computed, onUpdated, useTemplateRef, watch } from 'vue'

import EventCard from './EventCard.vue'
import UiSkeleton from './UiSkeleton.vue'

import { useScheduleDrag } from '../composables/useScheduleDrag.ts'
import { slotsOverlap } from '../lib/booking-form.ts'
import { timeLabel } from '../lib/calendar.ts'

import type { BookingSlot, ScheduleEvent, ScheduleGridDraft, ScheduleGridItem, ScheduleRoom } from '../types/schedule.ts'

const props = defineProps<{
  rooms: ScheduleRoom[]
  items: ScheduleGridItem[]
  selectedIds?: ReadonlySet<string>
  loading?: boolean
  canMove?: (item: ScheduleGridItem) => boolean
}>()
const emit = defineEmits<{
  select: [event: ScheduleEvent]
  editBooking: [id: string]
  editDraft: [draft: ScheduleGridDraft]
  move: [item: ScheduleGridItem, placement: BookingSlot]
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

const grid = useTemplateRef('grid')

let pendingScrollTop: number | undefined
watch(startHour, (hour, previous) => {
  const top = grid.value?.scrollTop
  if (top) pendingScrollTop = top + (previous - hour) * hourHeight
})
onUpdated(() => {
  if (pendingScrollTop === undefined || !grid.value) return

  grid.value.scrollTop = pendingScrollTop
  pendingScrollTop = undefined
})

const { preview, updatePreview, suppressDragClick } = useScheduleDrag(grid, {
  hourHeight,
  firstMinute: () => startHour.value * 60,
  findItem: id => props.items.find(item => item.id === id && props.canMove?.(item)),
  drop: (item, placement) => emit('move', item, placement),
})
const previewConflict = computed(() => {
  const slot = preview.value
  return slot && props.items.some(item => (item.id !== slot.id || !props.canMove?.(item)) && slotsOverlap(slot, item))
})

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

const skeletonColumns = Array.from({ length: 3 }, (_, index) => {
  const staggered = index % 2 === 1
  const hours = staggered ? [11, 15, 19] : [9, 13, 17, 21]
  const duration = staggered ? 120 : 90
  const skeletons = hours.map(hour => ({ startMinutes: hour * 60, endMinutes: hour * 60 + duration }))

  return { id: `skeleton-${index}`, name: '', minWidth: 128, groups: [], skeletons }
})

const columns = computed(() => {
  if (props.loading) return skeletonColumns

  return props.rooms.map(room => {
    const items = props.items.filter(item => item.roomId === room.id)
    const groups = groupItems(items)
    const laneCount = Math.max(1, ...groups.map(group => group.laneEnds.length))
    const minWidth = laneCount === 1 ? 160 : Math.min(320, 64 * (laneCount + 1))
    return { ...room, groups, minWidth, skeletons: [] }
  })
})

const gridTemplateColumns = computed(() => [
  '52px',
  ...columns.value.map(column => `minmax(${column.minWidth}px, 1fr)`),
].join(' '))

function timePosition (minutes: number) {
  return edgeOffset + (minutes / 60 - startHour.value) * hourHeight
}

function cardStyle (
  { startMinutes, endMinutes }: Pick<ScheduleGridItem, 'startMinutes' | 'endMinutes'>,
  lane = 0,
  laneCount = 1
) {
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
  <section
    ref="grid"
    class="schedule-grid"
    @click.capture="suppressDragClick"
    @scroll.passive="updatePreview"
  >
    <div
      class="schedule-grid__content"
      :style="{ gridTemplateColumns }"
    >
      <div class="schedule-grid__corner" />
      <div
        v-for="column in columns"
        :key="column.id"
        class="schedule-grid__heading"
      >
        <UiSkeleton
          v-if="loading"
          class="schedule-grid__room-skeleton"
        />
        <h2 v-else>
          {{ column.name }}
        </h2>
      </div>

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
        :key="column.id"
        class="schedule-grid__column"
        :data-room-id="column.id"
      >
        <div
          v-for="hour in hours"
          :key="hour"
          class="schedule-grid__line"
          :style="{ top: `${timePosition(hour * 60)}px` }"
        />

        <UiSkeleton
          v-for="slot in column.skeletons"
          :key="slot.startMinutes"
          type="card"
          class="schedule-grid__card-skeleton"
          :style="cardStyle(slot)"
        />

        <template
          v-for="group in column.groups"
          :key="group.startMinutes"
        >
          <EventCard
            v-for="{ item, lane } in group.cards"
            :key="`${'status' in item ? item.status : 'event'}:${item.id}`"
            :item="item"
            :selected="selectedIds?.has(item.id)"
            :movable="canMove?.(item)"
            :compact="group.laneEnds.length > 1"
            :style="cardStyle(item, lane, group.laneEnds.length)"
            :class="{ 'schedule-grid__drag-source': preview?.id === item.id && canMove?.(item) }"
            @select="$emit('select', $event)"
            @edit-booking="$emit('editBooking', $event)"
            @edit-draft="$emit('editDraft', $event)"
          />
        </template>
        <div
          v-if="preview?.roomId === column.id"
          class="schedule-grid__preview"
          :class="{ 'schedule-grid__preview--conflict': previewConflict }"
          :style="cardStyle(preview)"
        >
          <span>{{ preview.startTime }}–{{ preview.endTime }}</span>
        </div>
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
}
.schedule-grid__heading h2 {
  font: var(--typography-label);
}
.schedule-grid__room-skeleton {
  width: 48px;
  height: 12px;
  border-radius: var(--radius-4);
}
.schedule-grid__card-skeleton {
  position: absolute;
  width: auto;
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
  isolation: isolate;
  border-left: 1px solid var(--color-border);
}
.schedule-grid__drag-source {
  opacity: 0.4;
}
.schedule-grid__preview {
  position: absolute;
  pointer-events: none;
  padding-inline: var(--space-4-spacing);
  border: 2px solid currentColor;
  border-radius: var(--radius-8);
  color: var(--color-accent);
  background: var(--color-accent-soft);
  font: var(--typography-time);
}
.schedule-grid__preview--conflict {
  color: var(--color-status-pending);
  background: var(--color-collision-bg);
}
.schedule-grid__preview span {
  background: inherit;
}
.schedule-grid__line {
  position: absolute;
  left: 0;
  right: 0;
  height: 1px;
  background: var(--color-border);
}
</style>
