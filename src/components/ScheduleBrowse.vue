<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'

import OrganizerScheduleMenu from './OrganizerScheduleMenu.vue'
import ScheduleDayView from './ScheduleDayView.vue'
import UiBanner from './UiBanner.vue'
import UiFab from './UiFab.vue'

import { useMyBookings } from '../composables/useMyBookings.ts'
import { useScheduleLayout } from '../composables/useScheduleLayout.ts'
import { useSessionStore } from '../stores/session.ts'

import type { ScheduleGridDraft } from '../types/schedule.ts'

const props = defineProps<{ date: string }>()
const route = useRoute()
const router = useRouter()

const session = useSessionStore()
const { user, pending: sessionPending } = storeToRefs(session)

const { schedule, loading, openEvent } = useScheduleLayout()
const {
  items: bookingItems,
  loading: bookingsLoading,
  error: bookingsError,
  refresh: refreshBookings,
} = useMyBookings(toRef(props, 'date'), schedule)
const items = computed(() => [...(schedule.value?.events ?? []), ...bookingItems.value])

function openDraft ({ draftId, slot }: ScheduleGridDraft) {
  router.push({
    name: 'booking-new',
    query: { draft: draftId, slot },
    state: { fromSchedule: true },
  })
}

function openOrganizerPage (name: 'booking-review' | 'event-management') {
  router.push({ name, query: { ...route.query, date: props.date }, hash: route.hash })
}
</script>

<template>
  <UiBanner
    v-if="bookingsError"
    state="error"
    text="Не удалось загрузить личные бронирования"
    action-label="Повторить"
    @action="refreshBookings()"
  />

  <ScheduleDayView
    :items="items"
    :items-ready="!bookingsLoading && !bookingsError"
    toolbar-note="Пример расписания"
    always-show-filters
    @select="openEvent"
    @edit-booking="router.push({ name: 'booking-edit', params: { id: $event } })"
    @edit-draft="openDraft"
  />

  <UiFab
    v-if="user?.role === 'user' && !loading"
    class="schedule-fab"
    label="Мои заявки"
    @click="router.push({ name: 'my-bookings', query: { entry: 'fab' } })"
  />
  <OrganizerScheduleMenu
    v-if="user?.role === 'organizer' && !sessionPending"
    v-show="!loading"
    class="schedule-fab"
    @review="openOrganizerPage('booking-review')"
    @manage="openOrganizerPage('event-management')"
  />
</template>
