<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'

import WeekNavigation from '../components/WeekNavigation.vue'
import ScheduleDayView from '../components/ScheduleDayView.vue'
import OrganizerScheduleMenu from '../components/OrganizerScheduleMenu.vue'
import { UiBanner, UiFab } from '../components/index.ts'

import { useScheduleLayout } from '../composables/useScheduleLayout.ts'
import { useCalendarSelection } from '../composables/useCalendarSelection.ts'
import { useMyBookings } from '../composables/useMyBookings.ts'
import { useSessionStore } from '../stores/session.ts'

import type { ScheduleEvent, ScheduleGridDraft } from '../types/schedule.ts'

const CalendarExportSheet = defineAsyncComponent(() => import('../components/CalendarExportSheet.vue'))

const router = useRouter()
const route = useRoute()

const session = useSessionStore()
const { user, pending: sessionPending } = storeToRefs(session)

const {
  date: selectedDate,
  schedule,
  offline,
  loading: scheduleLoading,
  openEvent,
  exporting,
} = useScheduleLayout()

const { events: exportEvents, rooms: exportRooms, selectedIds, toggle, clear } = useCalendarSelection()
const exportOpen = ref(false)
watch(exporting, active => {
  if (active) return

  exportOpen.value = false
  clear()
})

function selectEvent (event: ScheduleEvent) {
  if (exporting.value) {
    toggle(event)
  } else {
    openEvent(event)
  }
}

const {
  items: bookingItems,
  loading: bookingsLoading,
  error: bookingsError,
  refresh: refreshBookings,
} = useMyBookings(selectedDate, schedule)

const dayViewProps = computed(() => {
  const events = schedule.value?.events ?? []
  if (exporting.value) return { items: events, selectedIds: selectedIds.value }

  return {
    items: [...events, ...bookingItems.value],
    itemsReady: !bookingsLoading.value && !bookingsError.value,
    toolbarNote: 'Пример расписания',
    alwaysShowFilters: true,
  }
})

function openDraft ({ draftId, slot }: ScheduleGridDraft) {
  router.push({
    name: 'booking-new',
    query: { draft: draftId, slot },
    state: { fromSchedule: true },
  })
}

function openOrganizerPage (name: 'booking-review' | 'event-management') {
  router.push({ name, query: { ...route.query, date: selectedDate.value }, hash: route.hash })
}
</script>

<template>
  <WeekNavigation v-model="selectedDate" />
  <UiBanner
    v-if="bookingsError && !exporting"
    state="error"
    text="Не удалось загрузить личные бронирования"
    action-label="Повторить"
    @action="refreshBookings()"
  />
  <ScheduleDayView
    v-bind="dayViewProps"
    @select="selectEvent"
    @edit-booking="router.push({ name: 'booking-edit', params: { id: $event } })"
    @edit-draft="openDraft"
  />

  <template v-if="user && !offline">
    <UiFab
      v-if="exporting"
      class="schedule-fab"
      icon="download"
      label="Экспорт в календарь"
      :count="exportEvents.length"
      :disabled="!exportEvents.length"
      @click="exportOpen = true"
    />
    <UiFab
      v-else-if="user.role === 'user' && !scheduleLoading"
      class="schedule-fab"
      label="Мои заявки"
      @click="router.push({ name: 'my-bookings', query: { entry: 'fab' } })"
    />
    <OrganizerScheduleMenu
      v-if="user.role === 'organizer' && !sessionPending"
      v-show="!scheduleLoading && !exporting"
      class="schedule-fab"
      @review="openOrganizerPage('booking-review')"
      @manage="openOrganizerPage('event-management')"
    />
  </template>

  <CalendarExportSheet
    v-if="exporting && exportOpen"
    v-model:open="exportOpen"
    :events="exportEvents"
    :rooms="exportRooms"
    @downloaded="exporting = false"
  />
</template>

<style scoped>
.schedule-page > .schedule-fab {
  position: absolute;
  right: var(--space-16-spacing);
  bottom: var(--space-16-spacing);
  z-index: 4;
}
</style>
