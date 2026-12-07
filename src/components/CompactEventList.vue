<script setup lang="ts">
import { computed, ref } from 'vue'

import EventCard from './EventCard.vue'
import UiButton from './UiButton.vue'
import UiSheet from './UiSheet.vue'

import { fullDate } from '../lib/calendar.ts'

import type { ScheduleEvent, ScheduleGridDraft, ScheduleGridItem, ScheduleRoom } from '../types/schedule.ts'

const props = defineProps<{
  date: string
  items: ScheduleGridItem[]
  rooms: ScheduleRoom[]
  selectedIds?: ReadonlySet<string>
}>()
const emit = defineEmits<{
  select: [event: ScheduleEvent]
  editBooking: [id: string]
  editDraft: [draft: ScheduleGridDraft]
}>()

const open = ref(false)
const orderedItems = computed(() => [...props.items].sort((a, b) => a.startMinutes - b.startMinutes))
const roomNames = computed(() => new Map(props.rooms.map(room => [room.id, room.name])))

function selectEvent (event: ScheduleEvent) {
  if (!props.selectedIds) open.value = false
  emit('select', event)
}
</script>

<template>
  <UiButton
    variant="secondary"
    class="compact-events__trigger"
    @click="open = true"
  >
    Список мероприятий
  </UiButton>

  <UiSheet
    v-model:open="open"
    title="Список мероприятий"
    :description="fullDate(date)"
  >
    <ol class="compact-events__list">
      <li
        v-for="item in orderedItems"
        :key="`${'status' in item ? item.status : 'event'}:${item.id}`"
      >
        <EventCard
          class="compact-events__event"
          :item="item"
          :selected="selectedIds?.has(item.id)"
          @select="selectEvent"
          @edit-booking="$emit('editBooking', $event)"
          @edit-draft="$emit('editDraft', $event)"
        >
          <span class="compact-events__room">
            Аудитория {{ roomNames.get(item.roomId) }}
          </span>
        </EventCard>
      </li>
    </ol>
  </UiSheet>
</template>

<style scoped>
.compact-events__trigger {
  min-height: 32px;
  height: 32px;
  flex: none;
  margin-left: auto;
  white-space: nowrap;
  padding: var(--space-8-spacing) var(--space-12-spacing);
  font: var(--typography-body-small);
}
.compact-events__list {
  display: grid;
  gap: var(--space-8-spacing);
  list-style: none;
  padding: 0;
  margin: 0;
}
.compact-events__event {
  width: 100%;
  min-height: 44px;
  overflow-wrap: anywhere;
}
.compact-events__room {
  font: var(--typography-body-small);
}
</style>
