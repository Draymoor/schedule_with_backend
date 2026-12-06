<script setup lang="ts">
import { defineAsyncComponent, ref } from 'vue'

import ScheduleDayView from './ScheduleDayView.vue'
import UiFab from './UiFab.vue'

import { useCalendarSelection } from '../composables/useCalendarSelection.ts'
import { useScheduleLayout } from '../composables/useScheduleLayout.ts'

const CalendarExportSheet = defineAsyncComponent(() => import('./CalendarExportSheet.vue'))
defineEmits<{ done: [] }>()

const { schedule } = useScheduleLayout()
const { events, rooms, selectedIds, toggle } = useCalendarSelection()
const open = ref(false)
</script>

<template>
  <ScheduleDayView
    :items="schedule?.events ?? []"
    :selected-ids="selectedIds"
    @select="toggle"
  />

  <UiFab
    class="schedule-fab"
    icon="download"
    label="Экспорт в календарь"
    :count="events.length"
    :disabled="!events.length"
    @click="open = true"
  />

  <CalendarExportSheet
    v-if="open"
    v-model:open="open"
    :events="events"
    :rooms="rooms"
    @downloaded="$emit('done')"
  />
</template>
